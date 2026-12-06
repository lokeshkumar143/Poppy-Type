import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clamp,
  easeOutCubic,
  getPollinatorsForSpecies,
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
  DISCOVER_SAMPLES,
  ensureContrastPalette,
  FLOWER_SPECIES,
  isLightBg,
  PALETTES,
  POSTER_CREATIVE_PRESETS,
  resolvePalette,
} from '../src/data/palettes.ts';
import { buildStoredZip, slugifyWords } from '../src/engine/zip.ts';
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
  assert.equal(parseSectionFromHash('#discover'), 'discover');
  assert.equal(parseSectionFromHash('#garden'), 'library');
  assert.equal(parseSectionFromHash('#unknown'), null);

  assert.equal(getHashForSection('library'), '#garden');
  assert.equal(resolveInitialSection('', false), 'intro');
  assert.equal(resolveInitialSection('', true), 'type');
  assert.equal(resolveInitialSection('#poster', false), 'poster');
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
  const mk = (id: string, title: string, kind: 'garden' | 'poster', ts: number) => ({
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
    mk('2', 'Alpha Garden', 'garden', 300),
    mk('3', 'Meadow Poster', 'poster', 200),
  ];

  assert.equal(filterAndSortCreations(items, '', 'poster', 'newest').length, 1);
  assert.equal(filterAndSortCreations(items, 'meadow', 'all', 'newest')[0].id, '3');
  assert.equal(filterAndSortCreations(items, '', 'all', 'oldest')[0].id, '1');
  assert.equal(filterAndSortCreations(items, '', 'all', 'title')[0].id, '2');
});

test('poster default config has valid botanical layer', () => {
  assert.equal(DEFAULT_POSTER_CONFIG.layers.length, 1);
  assert.equal(DEFAULT_POSTER_CONFIG.layers[0].kind, 'botanical');
});

test('ensureContrastPalette adapts light text to dark ink on white background', () => {
  assert.equal(isLightBg('#FFFFFF'), true);
  assert.equal(isLightBg('#fff'), true);
  assert.equal(isLightBg('#111110'), false);
  const adapted = ensureContrastPalette(PALETTES[0], '#FFFFFF', false);
  assert.equal(adapted.type, '#181816');
  const preserved = ensureContrastPalette(PALETTES[0], '#FFFFFF', true);
  assert.equal(preserved.type, PALETTES[0].type);
});

test('getPollinatorsForSpecies matches unique creatures to each flower species', () => {
  assert.deepEqual(getPollinatorsForSpecies('daisy', 'auto'), ['bee', 'bee']);
  assert.deepEqual(getPollinatorsForSpecies('poppy', 'auto'), ['butterfly', 'butterfly']);
  assert.deepEqual(getPollinatorsForSpecies('rose', 'auto'), ['butterfly', 'ladybug']);
  assert.deepEqual(getPollinatorsForSpecies('sunburst', 'auto'), ['bee', 'dragonfly']);
  assert.deepEqual(getPollinatorsForSpecies('mixed', 'auto'), ['butterfly', 'bee', 'dragonfly']);
  assert.deepEqual(getPollinatorsForSpecies('poppy', 'none'), []);
});

test('poster creative presets cover all backdrop, frame, and ambient styles', () => {
  assert.equal(POSTER_CREATIVE_PRESETS.length, 6);
  assert.equal(DEFAULT_POSTER_CONFIG.backdropStyle, 'eclipse');
  assert.equal(DEFAULT_POSTER_CONFIG.frameStyle, 'hairline');
  assert.equal(DEFAULT_POSTER_CONFIG.ambientStyle, 'garland');
  assert.equal(DEFAULT_POSTER_CONFIG.stampStyle, 'crest');
});

test('flower species and discover templates are complete and valid', () => {
  assert.equal(FLOWER_SPECIES.length, 6);
  assert.equal(DISCOVER_SAMPLES.length, 12);
  const validSpecies = new Set(FLOWER_SPECIES.map((s) => s.id));
  for (const sample of DISCOVER_SAMPLES) {
    assert.ok(validSpecies.has(sample.species), `Invalid species on ${sample.id}`);
  }
});
