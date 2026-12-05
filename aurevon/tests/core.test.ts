import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clamp,
  easeOutCubic,
  hash2,
  lerp,
  mulberry32,
  smoothstep,
  springScale,
} from '../src/engine/math.ts';
import {
  getHashForSection,
  parseSectionFromHash,
  resolveInitialSection,
} from '../src/state/navigation.ts';
import {
  DEFAULT_GARDEN_CONFIG,
  DEFAULT_POSTER_CONFIG,
  isLightBg,
  PALETTES,
  resolvePalette,
} from '../src/data/palettes.ts';
import {
  DEFAULT_PORTRAIT_CONFIG,
  PORTRAIT_LAYOUTS,
} from '../src/types/portrait.ts';
import { buildStoredZip, slugifyWords } from '../src/engine/zip.ts';
import {
  computeSaliencyAnalysis,
  isPointProtected,
} from '../src/engine/subjectMask.ts';
import {
  createHistoryState,
  pushSnapshot,
  stepRedo,
  stepUndo,
} from '../src/state/history.ts';
import { filterAndSortCreations } from '../src/storage/gardenDb.ts';

test('mulberry32 produces deterministic [0, 1) sequences', () => {
  const r1 = mulberry32(42);
  const r2 = mulberry32(42);
  for (let i = 0; i < 10; i++) {
    const v1 = r1();
    const v2 = r2();
    assert.equal(v1, v2);
    assert.ok(v1 >= 0 && v1 < 1);
  }
});

test('hash2 returns deterministic values in [0, 1)', () => {
  const a = hash2(10, 5);
  const b = hash2(10, 5);
  const c = hash2(10, 6);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a >= 0 && a < 1);
});

test('math helpers clamp, lerp, smoothstep, easeOutCubic, springScale', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(lerp(10, 20, 0.5), 15);
  assert.equal(smoothstep(0), 0);
  assert.equal(smoothstep(1), 1);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(springScale(0, 14, 8), 0);
  assert.equal(springScale(4, 14, 8), 1);
});

test('navigation hash parsing and initial section resolution', () => {
  assert.equal(parseSectionFromHash('#type'), 'type');
  assert.equal(parseSectionFromHash('#poster'), 'poster');
  assert.equal(parseSectionFromHash('#portrait'), 'portrait');
  assert.equal(parseSectionFromHash('#discover'), 'discover');
  assert.equal(parseSectionFromHash('#garden'), 'library');
  assert.equal(parseSectionFromHash('#unknown'), null);

  assert.equal(getHashForSection('library'), '#garden');
  assert.equal(resolveInitialSection('', false), 'intro');
  assert.equal(resolveInitialSection('', true), 'type');
  assert.equal(resolveInitialSection('#portrait', false), 'portrait');
});

test('palette resolution and light background detection', () => {
  assert.equal(isLightBg('#F1EBE0'), true); // Linen
  assert.equal(isLightBg('#1C1C1B'), false); // Ember

  const custom = resolvePalette({
    ...DEFAULT_GARDEN_CONFIG,
    paletteIdx: 0,
    customFlower: '#123456',
  });
  assert.equal(custom.bg, PALETTES[0].bg);
  assert.equal(custom.flower, '#123456');
});

test('slugifyWords and buildStoredZip generate valid ZIP structure', async () => {
  assert.equal(slugifyWords('Red Poppy!'), 'red-poppy');
  assert.equal(slugifyWords('   '), 'garden');

  const data = new Uint8Array([1, 2, 3, 4]);
  const blob = buildStoredZip([{ name: 'frame-0001.png', data }]);
  const buf = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(buf.buffer);

  // Local file header signature PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of central directory signature PK\x05\x06 at tail
  assert.equal(view.getUint32(buf.length - 22, true), 0x06054b50);
});

test('computeSaliencyAnalysis detects center subject and transparent cutouts', () => {
  const w = 32;
  const h = 32;
  const opaque = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inCenter = Math.hypot(x - 16, y - 14) < 8;
      opaque[i] = inCenter ? 220 : 20;
      opaque[i + 1] = inCenter ? 160 : 25;
      opaque[i + 2] = inCenter ? 140 : 20;
      opaque[i + 3] = 255;
    }
  }
  const sal = computeSaliencyAnalysis(opaque, w, h);
  assert.equal(sal.method, 'saliency-mask');
  assert.equal(sal.hasTransparency, false);
  assert.ok(sal.centerX > 0.35 && sal.centerX < 0.65);

  const cutout = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inCenter = Math.hypot(x - 16, y - 16) < 7;
      cutout[i] = 200;
      cutout[i + 1] = 180;
      cutout[i + 2] = 170;
      cutout[i + 3] = inCenter ? 255 : 0;
    }
  }
  const alphaRes = computeSaliencyAnalysis(cutout, w, h);
  assert.equal(alphaRes.method, 'alpha-cutout');
  assert.equal(alphaRes.hasTransparency, true);

  const analysis = { ...sal, faceBoxes: [] };
  assert.equal(isPointProtected(sal.centerX, sal.centerY, analysis, 1, 0, 0), true);
  assert.equal(isPointProtected(0.02, 0.02, analysis, 1, 0, 0), false);
});

test('history stack supports push, undo, and redo', () => {
  let h = createHistoryState();
  h = pushSnapshot(h, { text: '', seed: 1 });
  h = pushSnapshot(h, { text: 'a', seed: 1 });
  h = pushSnapshot(h, { text: 'ab', seed: 1 });

  const u1 = stepUndo(h, { text: 'abc', seed: 1 });
  assert.equal(u1.target?.text, 'ab');

  const r1 = stepRedo(u1.nextState, { text: 'ab', seed: 1 });
  assert.equal(r1.target?.text, 'abc');
});

test('filterAndSortCreations filters by kind/query and sorts properly', () => {
  const mk = (id: string, title: string, kind: 'garden' | 'poster' | 'portrait', ts: number) => ({
    id,
    title,
    kind,
    text: title,
    seed: 1,
    config: DEFAULT_GARDEN_CONFIG,
    thumbnailDataUrl: '',
    createdAt: ts,
    updatedAt: ts,
  });
  const items = [
    mk('1', 'Zebra Bloom', 'garden', 100),
    mk('2', 'Alpha Portrait', 'portrait', 300),
    mk('3', 'Meadow Poster', 'poster', 200),
  ];

  assert.equal(filterAndSortCreations(items, '', 'portrait', 'newest').length, 1);
  assert.equal(filterAndSortCreations(items, 'meadow', 'all', 'newest')[0].id, '3');
  assert.equal(filterAndSortCreations(items, '', 'all', 'oldest')[0].id, '1');
  assert.equal(filterAndSortCreations(items, '', 'all', 'title')[0].id, '2');
});

test('portrait and poster layout configs have valid dimensions and defaults', () => {
  assert.equal(DEFAULT_POSTER_CONFIG.layers.length, 1);
  assert.equal(DEFAULT_POSTER_CONFIG.layers[0].kind, 'botanical');
  PORTRAIT_LAYOUTS.forEach((l) => {
    assert.ok(l.width >= 320 && l.height >= 320);
  });
  assert.equal(DEFAULT_PORTRAIT_CONFIG.protectSubject, true);
});
