import { COMPOSITION_STYLES } from '../data/palettes';
import type {
  Butterfly,
  FlowerSpeciesId,
  GardenConfig,
  LetterGarden,
  LetterNode,
  Point,
  Stem,
  StemTip,
  TextAlign,
  TextPosition,
} from '../types/garden';
import { clamp, lerp, mulberry32 } from './math';

let globalIdCounter = 1;
export function allocId(): number {
  return globalIdCounter++;
}

const FONT_SPEC = (size: number) => `600 ${size}px "Playfair Display", Georgia, serif`;

const glyphWidthCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;

export function clearGlyphWidthCache() {
  glyphWidthCache.clear();
}

export function measureGlyphRatio(ch: string): number {
  if (glyphWidthCache.has(ch)) return glyphWidthCache.get(ch)!;
  if (!measureCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    measureCtx = c.getContext('2d');
  }
  if (!measureCtx) return ch === ' ' ? 0.35 : 0.6;
  measureCtx.save();
  measureCtx.font = FONT_SPEC(100);
  let w = measureCtx.measureText(ch).width / 100;
  measureCtx.restore();
  if (ch === ' ') w *= 1.4;
  glyphWidthCache.set(ch, w);
  return w;
}

export interface LayoutResult {
  S: number;
  wrapped: boolean;
  positions: Map<number, { tx: number; ty: number; tw: number }>;
  caretX: number;
  caretY: number;
}

export function computeLayout(
  letterList: LetterNode[],
  W: number,
  H: number,
  prevWrapped: boolean,
  options?: {
    textAlign?: TextAlign;
    letterSpacing?: number;
    fontSizeScale?: number;
    compositionWidth?: number;
    margins?: number;
    textPosition?: TextPosition;
  }
): LayoutResult {
  const live = letterList.filter((l) => !l.deadAt);
  const align = options?.textAlign ?? 'center';
  const extraSpace = options?.letterSpacing ?? 0;
  const sizeScale = options?.fontSizeScale ?? 1.0;
  const compWidth = options?.compositionWidth ?? (W < 600 ? 0.68 : 0.80);
  const marginFrac = options?.margins ?? clamp((1 - compWidth) * 0.5, 0.025, 0.25);
  const textPos = options?.textPosition ?? 'center';

  if (live.length === 0) {
    return {
      S: 0.28 * H * sizeScale,
      wrapped: false,
      positions: new Map(),
      caretX: W / 2,
      caretY: H / 2,
    };
  }

  const maxW = Math.max(80, W * (1 - marginFrac * 2));
  const S0 = 0.28 * H * sizeScale;
  const ratios = live.map((l) => (l.ch === '\n' ? 0 : measureGlyphRatio(l.ch) + extraSpace));

  // Check if explicit newlines exist
  const hasExplicitNewlines = live.some((l) => l.ch === '\n');

  let endTrim = live.length;
  while (endTrim > 0 && (live[endTrim - 1].ch === ' ' || live[endTrim - 1].ch === '\n')) endTrim--;
  let singleW1 = 0;
  for (let i = 0; i < endTrim; i++) singleW1 += ratios[i];

  let S = singleW1 > 0 && !hasExplicitNewlines ? Math.min(S0, maxW / singleW1) : S0;
  let wrapped = hasExplicitNewlines;

  const hasMultipleWords = live.some(
    (l, idx) =>
      (l.ch === ' ' || l.ch === '\n') &&
      idx > 0 &&
      idx < live.length - 1 &&
      live.slice(idx + 1).some((x) => x.ch !== ' ' && x.ch !== '\n')
  );

  function wrapAtSize(size: number) {
    const lines: Array<{ tokens: Array<{ idx: number; w: number; isSpace: boolean }>; width: number }> = [];
    let curLine: Array<{ idx: number; w: number; isSpace: boolean }> = [];
    let curW = 0;

    let i = 0;
    while (i < live.length) {
      if (live[i].ch === '\n') {
        while (curLine.length > 0 && curLine[curLine.length - 1].isSpace) {
          curW -= curLine.pop()!.w;
        }
        lines.push({ tokens: curLine, width: curW });
        curLine = [];
        curW = 0;
        i++;
      } else if (live[i].ch === ' ') {
        const spIdx = i;
        const spW = ratios[i] * size;
        if (curLine.length > 0) {
          curLine.push({ idx: spIdx, w: spW, isSpace: true });
          curW += spW;
        }
        i++;
      } else {
        const wordTokens: Array<{ idx: number; w: number; isSpace: boolean }> = [];
        let wordW = 0;
        while (i < live.length && live[i].ch !== ' ' && live[i].ch !== '\n') {
          const w = ratios[i] * size;
          wordTokens.push({ idx: i, w, isSpace: false });
          wordW += w;
          i++;
        }
        const hasNonSpace = curLine.some((t) => !t.isSpace);
        if (hasNonSpace && curW + wordW > maxW) {
          while (curLine.length > 0 && curLine[curLine.length - 1].isSpace) {
            curW -= curLine.pop()!.w;
          }
          lines.push({ tokens: curLine, width: curW });
          curLine = wordTokens;
          curW = wordW;
        } else {
          curLine.push(...wordTokens);
          curW += wordW;
        }
      }
    }
    if (curLine.length > 0 || lines.length === 0) {
      lines.push({ tokens: curLine, width: curW });
    }
    return lines;
  }

  let finalLines;
  if (
    hasExplicitNewlines ||
    (hasMultipleWords && (S < 0.10 * H * sizeScale || (prevWrapped && S < 0.14 * H * sizeScale)))
  ) {
    wrapped = true;
    let lo = 0.03 * H;
    let hi = (hasExplicitNewlines ? 0.24 : 0.15) * H * sizeScale;
    for (let iter = 0; iter < 22; iter++) {
      const mid = (lo + hi) * 0.5;
      const testLines = wrapAtSize(mid);
      const fitsH = testLines.length * 2.1 * mid <= 0.82 * H;
      const fitsW = testLines.every((ln) => {
        let w = 0;
        let end = ln.tokens.length;
        while (end > 0 && ln.tokens[end - 1].isSpace) end--;
        for (let k = 0; k < end; k++) w += ln.tokens[k].w;
        return w <= maxW;
      });
      if (fitsH && fitsW) lo = mid;
      else hi = mid;
    }
    S = lo;
    finalLines = wrapAtSize(S);
  } else {
    finalLines = [
      {
        tokens: live.map((l, idx) => ({ idx, w: ratios[idx] * S, isSpace: l.ch === ' ' })),
        width: singleW1 * S,
      },
    ];
  }

  const lineHeight = 2.1 * S;
  const n = finalLines.length;
  const positions = new Map<number, { tx: number; ty: number; tw: number }>();

  const centerY =
    textPos === 'top' ? H * 0.34 : textPos === 'bottom' ? H * 0.68 : H * 0.5;

  let lastRight = W / 2;
  let lastBaseY = centerY + 0.33 * S;

  finalLines.forEach((ln, k) => {
    let end = ln.tokens.length;
    while (end > 0 && ln.tokens[end - 1].isSpace) end--;
    let visW = 0;
    for (let i = 0; i < end; i++) visW += ln.tokens[i].w;

    const leftPad = W * marginFrac;
    let cursorX =
      align === 'left'
        ? leftPad
        : align === 'right'
          ? W - leftPad - visW
          : (W - visW) * 0.5;

    const baseY = centerY + (k - (n - 1) * 0.5) * lineHeight + 0.33 * S;

    ln.tokens.forEach((tok) => {
      const letter = live[tok.idx];
      const cx = cursorX + tok.w * 0.5;
      positions.set(letter.id, { tx: cx, ty: baseY, tw: tok.w });
      cursorX += tok.w;
    });

    if (k === n - 1) {
      let fullW = 0;
      for (let i = 0; i < ln.tokens.length; i++) fullW += ln.tokens[i].w;
      const startX =
        align === 'left'
          ? leftPad
          : align === 'right'
            ? W - leftPad - visW
            : (W - visW) * 0.5;
      lastRight = startX + fullW;
      lastBaseY = baseY;
    }
  });

  return {
    S,
    wrapped,
    positions,
    caretX: lastRight + 0.07 * S,
    caretY: lastBaseY - 0.33 * S,
  };
}

function getWordParams(wordSeed: number, config: GardenConfig) {
  const r = mulberry32(wordSeed);
  const style = COMPOSITION_STYLES.find((s) => s.id === config.compositionStyle) || COMPOSITION_STYLES[0];
  return {
    poppyChance: clamp(0.24 + r() * 0.22 + style.poppyBoost, 0.1, 0.85),
    leafiness: (0.6 + r() * 0.8) * style.leafMul * config.density,
    lean: -0.3 + r() * 0.6,
    bloomScale: (0.85 + r() * 0.45) * config.flowerSize,
    curviness: (0.8 + r() * 0.6) * (0.7 + config.petalVariation * 0.6),
    bridgeChance: clamp((0.45 + r() * 0.35) * (config.compositionStyle === 'minimal' ? 0.4 : 1), 0, 0.95),
    stemMul: style.stemMul * config.stemLength,
    branchChance: clamp(style.branchChance * config.density, 0, 0.75),
    spreadAngle: style.spreadAngle,
  };
}

function buildVinePoints(
  bx: number,
  by: number,
  dir: number,
  len: number,
  curviness: number,
  r: () => number,
  isCurlTip: boolean
): { pts: Point[]; endAngle: number } {
  const steps = 40;
  const stepLen = len / steps;
  const amp = (0.35 + r() * 0.45) * curviness;
  const waves = 1 + r() * 1.6;
  const bend = -0.6 + r() * 1.2;
  const phase = r() * Math.PI * 2;

  const pts: Point[] = [{ x: bx, y: by }];
  let x = bx;
  let y = by;
  let lastHeading = dir;

  for (let i = 0; i < steps; i++) {
    const u = i / steps;
    const heading =
      dir + bend * u + amp * Math.sin(u * Math.PI * waves + phase) * Math.min(1, 3 * u);
    x += Math.cos(heading) * stepLen;
    y += Math.sin(heading) * stepLen;
    pts.push({ x, y });
    lastHeading = heading;
  }

  if (isCurlTip) {
    const side = r() < 0.5 ? 1 : -1;
    const rStart = 0.05 + r() * 0.05;
    const totalAngle = 1.6 * Math.PI * 2;
    const curlPts = 14;
    const perp = lastHeading + side * Math.PI * 0.5;
    const cx = x + Math.cos(perp) * rStart;
    const cy = y + Math.sin(perp) * rStart;
    const startAng = perp + Math.PI;
    for (let i = 1; i <= curlPts; i++) {
      const u = i / curlPts;
      const rad = rStart * (1 - 0.5 * u);
      const ang = startAng + side * totalAngle * u;
      pts.push({
        x: cx + Math.cos(ang) * rad,
        y: cy + Math.sin(ang) * rad,
      });
    }
  }

  return { pts, endAngle: lastHeading };
}

function buildBezierPoints(p0: Point, p1: Point, p2: Point, p3: Point, steps = 36): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
      y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return pts;
}

function pickTip(wp: ReturnType<typeof getWordParams>, r: () => number): 'poppy' | 'pod' | 'leaf' | 'curl' {
  if (r() < wp.poppyChance) return 'poppy';
  const rem = r();
  if (rem < 0.45) return 'pod';
  if (rem < 0.60) return 'leaf';
  return 'curl';
}

const SPECIES_POOL: Array<Exclude<FlowerSpeciesId, 'mixed'>> = [
  'poppy',
  'daisy',
  'lavender',
  'rose',
  'sunburst',
];

function createTipObject(
  tipType: 'poppy' | 'pod' | 'leaf' | 'curl',
  x: number,
  y: number,
  angle: number,
  isBranch: boolean,
  wp: ReturnType<typeof getWordParams>,
  r: () => number,
  delay: number,
  wS: number,
  petalVariation: number,
  flowerSpecies: FlowerSpeciesId
): StemTip | null {
  const id = allocId();
  if (tipType === 'poppy') {
    const resolvedSpecies: Exclude<FlowerSpeciesId, 'mixed'> =
      flowerSpecies === 'mixed'
        ? SPECIES_POOL[Math.floor(r() * SPECIES_POOL.length)]
        : flowerSpecies;
    const R = (0.17 + r() * 0.16) * wp.bloomScale * (isBranch ? 0.75 : 1);
    const overBody = y >= -0.78 && y <= 0.05 && Math.abs(x) <= 0.5 * wS;
    const layer: 0 | 1 = overBody ? (r() < 0.78 ? 0 : 1) : r() < 0.60 ? 1 : 0;
    const rot = -0.5 + r() * 1.0;
    const phase1 = r() * Math.PI * 2;
    const phase2 = r() * Math.PI * 2;
    const variant = petalVariation > 0.15 ? Math.floor(r() * 4) : 0; // 0: classic, 1: cupped, 2: ruffled, 3: layered wild
    const hasTwin = r() < 0.12;
    let twin = null;
    if (hasTwin) {
      const twinScale = 0.6 + r() * 0.3;
      const twinAng = r() * Math.PI * 2;
      const dist = R * (0.9 + r() * 0.5);
      twin = {
        id: allocId(),
        x: x + Math.cos(twinAng) * dist,
        y: y + Math.sin(twinAng) * dist,
        R: R * twinScale,
        rot: -0.5 + r() * 1.0,
        phase1: r() * Math.PI * 2,
        phase2: r() * Math.PI * 2,
        variant,
        layer,
        delayOffset: 120,
      };
    }
    return {
      type: 'poppy',
      species: resolvedSpecies,
      id,
      x,
      y,
      angle,
      R,
      rot,
      phase1,
      phase2,
      variant,
      len: 0,
      bend: 0,
      layer,
      delay,
      twin,
    };
  }
  if (tipType === 'pod') {
    return {
      type: 'pod',
      id,
      x,
      y,
      angle,
      R: 0,
      rot: 0,
      phase1: 0,
      phase2: 0,
      variant: 0,
      len: 0.11 + r() * 0.05,
      bend: 0,
      layer: 0,
      delay,
      twin: null,
    };
  }
  if (tipType === 'leaf') {
    return {
      type: 'leaf',
      id,
      x,
      y,
      angle,
      R: 0,
      rot: 0,
      phase1: 0,
      phase2: 0,
      variant: 0,
      len: 0.16 + r() * 0.16,
      bend: (r() * 2 - 1) * 0.6,
      layer: 0,
      delay,
      twin: null,
    };
  }
  return null;
}

function createStem(
  pts: Point[],
  delay: number,
  len: number,
  isBranch: boolean,
  tipType: 'poppy' | 'pod' | 'leaf' | 'curl',
  wp: ReturnType<typeof getWordParams>,
  r: () => number,
  wS: number,
  petalVariation: number,
  flowerSpecies: FlowerSpeciesId,
  forcedLayer: 0 | 1 | null = null
): Stem {
  const id = allocId();
  const drawDur = Math.max(320, len * 620);

  const cutCount = 1 + Math.floor(r() * 3);
  const cuts: number[] = [];
  for (let i = 0; i < cutCount; i++) cuts.push(0.15 + r() * 0.70);
  cuts.sort((a, b) => a - b);

  const segments: Stem['segments'] = [];
  let curLayer: 0 | 1 = forcedLayer !== null ? forcedLayer : r() < 0.5 ? 0 : 1;
  let prevU = 0;
  for (let i = 0; i <= cuts.length; i++) {
    const nextU = i < cuts.length ? cuts[i] : 1;
    const hasGap = i < cuts.length && r() < 0.30;
    const gap = hasGap ? 0.02 + r() * 0.03 : 0;
    const segEnd = Math.max(prevU, nextU - gap * 0.5);
    if (segEnd > prevU) segments.push({ u0: prevU, u1: segEnd, layer: curLayer });
    prevU = Math.min(1, nextU + gap * 0.5);
    curLayer = curLayer === 0 ? 1 : 0;
  }

  function layerAtU(u: number): 0 | 1 {
    for (let i = 0; i < segments.length; i++) {
      if (u >= segments[i].u0 && u <= segments[i].u1) return segments[i].layer;
    }
    return segments.length ? segments[segments.length - 1].layer : 0;
  }

  const hairCount = Math.floor(r() * 3);
  const hairs: Stem['hairs'] = [];
  for (let i = 0; i < hairCount; i++) {
    const u = 0.2 + r() * 0.65;
    const side = r() < 0.5 ? 1 : -1;
    hairs.push({ id: allocId(), u, side, layer: layerAtU(u) });
  }

  const leafCount = Math.min(4, Math.floor(r() * 2.8 * wp.leafiness));
  const leaves: Stem['leaves'] = [];
  let leafSide = r() < 0.5 ? 1 : -1;
  for (let i = 0; i < leafCount; i++) {
    const u = 0.25 + ((i + r() * 0.7) / Math.max(1, leafCount)) * 0.60;
    const clampedU = clamp(u, 0.25, 0.85);
    leaves.push({
      id: allocId(),
      u: clampedU,
      side: leafSide,
      angleOff: (0.55 + r() * 0.50) * leafSide,
      len: (0.14 + r() * 0.20) * (isBranch ? 0.8 : 1),
      bend: (r() * 2 - 1) * 0.6,
      layer: layerAtU(clampedU),
    });
    leafSide *= -1;
  }

  const endPt = pts[pts.length - 1];
  const prevPt = pts[Math.max(0, pts.length - 2)];
  const endAngle = Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x);
  const tipDelay = delay + drawDur * 0.8;
  const tip = createTipObject(
    tipType,
    endPt.x,
    endPt.y,
    endAngle,
    isBranch,
    wp,
    r,
    tipDelay,
    wS,
    petalVariation,
    flowerSpecies
  );
  if (tip && tip.type !== 'poppy') {
    tip.layer = layerAtU(1);
  }

  let branch: Stem | null = null;
  if (!isBranch && r() < wp.branchChance) {
    const forkU = 0.35 + r() * 0.35;
    const idx = Math.min(pts.length - 2, Math.floor(forkU * (pts.length - 1)));
    const pA = pts[idx];
    const pB = pts[idx + 1];
    const stemAng = Math.atan2(pB.y - pA.y, pB.x - pA.x);
    const side = r() < 0.5 ? 1 : -1;
    const brDir = stemAng + side * (0.4 + r() * 0.45);
    const brLen = len * (0.35 + r() * 0.20);
    const brTip = pickTip(wp, r);
    const brVine = buildVinePoints(pA.x, pA.y, brDir, brLen, wp.curviness, r, brTip === 'curl');
    const brDelay = delay + drawDur * forkU;
    branch = createStem(
      brVine.pts,
      brDelay,
      brLen,
      true,
      brTip,
      wp,
      r,
      wS,
      petalVariation,
      flowerSpecies,
      layerAtU(forkU)
    );
  }

  return { id, pts, segments, hairs, leaves, tip, branch, delay, drawDur, isBranch, len };
}

export function generateLetterGarden(
  letter: LetterNode,
  prevLetter: LetterNode | null,
  wS: number,
  prevOffsetS: number,
  config: GardenConfig
): LetterGarden {
  if (letter.ch === ' ' || letter.ch === '\n') {
    return { stems: [], tendril: null, cutStems: [] };
  }

  const r = mulberry32((letter.wordSeed + letter.indexInWord * 1013904223) >>> 0);
  const wp = getWordParams(letter.wordSeed, config);
  const stems: Stem[] = [];

  // 1. First upward stem
  {
    const bx = (r() * 2 - 1) * 0.35 * wS;
    const by = -r() * 0.3;
    const dir = -Math.PI * 0.5 + wp.lean * 0.5 + (r() * 2 - 1) * wp.spreadAngle;
    const len = (0.6 + r() * 0.5) * wp.stemMul;
    const tipType = letter.isFirstInWord ? 'poppy' : pickTip(wp, r);
    const vine = buildVinePoints(bx, by, dir, len, wp.curviness, r, tipType === 'curl');
    stems.push(createStem(vine.pts, 40, len, false, tipType, wp, r, wS, config.petalVariation, config.flowerSpecies));
  }

  // Optional 2nd (or 3rd in dense mode) upward stem
  const extraStemChance = clamp(0.45 * config.density, 0.1, 0.9);
  if (r() < extraStemChance) {
    const bx = (r() * 2 - 1) * 0.35 * wS;
    const by = -r() * 0.3;
    const dir = -Math.PI * 0.5 + wp.lean * 0.5 + (r() * 2 - 1) * wp.spreadAngle;
    const len = (0.6 + r() * 0.5) * wp.stemMul;
    const tipType = pickTip(wp, r);
    const vine = buildVinePoints(bx, by, dir, len, wp.curviness, r, tipType === 'curl');
    stems.push(createStem(vine.pts, 170, len, false, tipType, wp, r, wS, config.petalVariation, config.flowerSpecies));
  }

  // 2. Downward stem
  const downChance = config.compositionStyle === 'floating' ? 0.12 : clamp(0.40 * config.density, 0.1, 0.75);
  if (r() < downChance) {
    const bx = (r() * 2 - 1) * 0.30 * wS;
    const by = -0.1 - r() * 0.35;
    const dir = Math.PI * 0.5 + (r() * 2 - 1) * 0.4;
    const len = (0.35 + r() * 0.35) * wp.stemMul;
    const tipType = pickTip(wp, r);
    const vine = buildVinePoints(bx, by, dir, len, wp.curviness, r, tipType === 'curl');
    stems.push(createStem(vine.pts, 160, len, false, tipType, wp, r, wS, config.petalVariation, config.flowerSpecies));
  }

  // 3. Bridge to previous letter in same word
  if (prevLetter && prevLetter.ch !== ' ' && prevLetter.ch !== '\n' && r() < wp.bridgeChance) {
    const prevW = prevLetter.cw ? prevLetter.cw / Math.max(1, prevLetter.tw || 1) : wS;
    const p0 = { x: (r() * 2 - 1) * 0.25 * wS, y: -0.05 - r() * 0.55 };
    const p3 = { x: prevOffsetS + (r() * 2 - 1) * 0.25 * prevW, y: -0.05 - r() * 0.55 };
    const bulgeDir = r() < 0.5 ? -1 : 1;
    const bulge = bulgeDir * (0.4 + r() * 0.4);
    const p1 = { x: lerp(p0.x, p3.x, 0.33), y: lerp(p0.y, p3.y, 0.33) + bulge };
    const p2 = { x: lerp(p0.x, p3.x, 0.66), y: lerp(p0.y, p3.y, 0.66) + bulge };
    let pts = buildBezierPoints(p0, p1, p2, p3, 40);
    if (r() < 0.45) {
      const cutFrac = 0.70 + r() * 0.20;
      pts = pts.slice(0, Math.max(4, Math.floor(pts.length * cutFrac)));
    }
    const tr = r();
    const tipType = tr < 0.50 ? 'curl' : tr < 0.75 ? 'leaf' : 'poppy';
    if (tipType === 'curl') {
      const last = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
      const curl = buildVinePoints(last.x, last.y, ang, 0.05, wp.curviness, r, true);
      pts.push(...curl.pts.slice(1));
    }
    const len = Math.hypot(p3.x - p0.x, p3.y - p0.y);
    stems.push(createStem(pts, 90, Math.max(0.4, len), false, tipType, wp, r, wS, config.petalVariation, config.flowerSpecies));
  }

  // 4. First letter of word side curl pointing left
  if (letter.isFirstInWord) {
    const bx = -0.3 * wS;
    const by = -0.15 - r() * 0.30;
    const dir = Math.PI + (r() * 2 - 1) * 0.30;
    const len = (0.45 + r() * 0.30) * wp.stemMul;
    const vine = buildVinePoints(bx, by, dir, len, wp.curviness, r, true);
    stems.push(createStem(vine.pts, 120, len, false, 'curl', wp, r, wS, config.petalVariation, config.flowerSpecies));
  }

  // 5. Hidden tendril curl (only drawn while last letter of word)
  const tBx = 0.25 * wS;
  const tBy = -0.15 - r() * 0.30;
  const tDir = (r() * 2 - 1) * 0.7;
  const tLen = (0.45 + r() * 0.25) * wp.stemMul;
  const tVine = buildVinePoints(tBx, tBy, tDir, tLen, wp.curviness, r, true);
  const tendril = createStem(tVine.pts, 150, tLen, false, 'curl', wp, r, wS, config.petalVariation, config.flowerSpecies);
  tendril.drawDur = 450;

  return { stems, tendril, cutStems: [] };
}

export function addCutBloomsToLetter(
  letter: LetterNode,
  now: number,
  S: number,
  config: GardenConfig
) {
  if (!letter || letter.ch === ' ' || letter.ch === '\n') return;
  const r = mulberry32((letter.wordSeed ^ 0x9e3779b9 ^ letter.indexInWord) >>> 0);
  const wp = getWordParams(letter.wordSeed, config);
  const wS = letter.tw / Math.max(1, S);
  const count = 1 + Math.floor(r() * 3);
  letter.garden.cutStems = [];
  for (let i = 0; i < count; i++) {
    const bx = 0.2 * wS + r() * 0.2 * wS;
    const by = -0.15 - r() * 0.35;
    const fan = -Math.PI * 0.25 + (i - (count - 1) * 0.5) * 0.35 + (r() * 2 - 1) * 0.15;
    const len = (0.4 + r() * 0.45) * wp.stemMul;
    const tipType = i === 0 || r() < 0.5 ? 'poppy' : 'pod';
    const vine = buildVinePoints(bx, by, fan, len, wp.curviness, r, false);
    const stem = createStem(vine.pts, 0, len, false, tipType, wp, r, wS, config.petalVariation, config.flowerSpecies);
    stem.cutBornAt = now;
    letter.garden.cutStems.push(stem);
  }
  letter.cutAt = now;
}

export function findAllOpenPoppies(letters: LetterNode[]): StemTip[] {
  const out: StemTip[] = [];
  letters.forEach((l) => {
    if (l.deadAt || l.ch === ' ' || l.ch === '\n') return;
    const checkStem = (st: Stem) => {
      if (st.tip && st.tip.type === 'poppy' && (st.tip._openMs ?? 0) > 700 && (st.tip._worldR ?? 0) > 2) {
        out.push(st.tip);
      }
      if (st.branch) checkStem(st.branch);
    };
    l.garden.stems.forEach(checkStem);
    if (l.garden.cutStems) l.garden.cutStems.forEach(checkStem);
  });
  return out;
}

export function updateButterflies(
  butterflies: Butterfly[],
  letters: LetterNode[],
  curS: number,
  viewW: number,
  dt: number,
  now: number
) {
  const openPoppies = findAllOpenPoppies(letters);
  const taken = new Set<StemTip>();
  butterflies.forEach((bf) => {
    if (bf.targetPoppy && openPoppies.includes(bf.targetPoppy)) {
      taken.add(bf.targetPoppy);
    } else if (bf.state === 'perched') {
      bf.targetPoppy = null;
      bf.state = 'leaving';
    }
  });

  for (let i = butterflies.length - 1; i >= 0; i--) {
    const bf = butterflies[i];
    bf.s = Math.max(14, 0.15 * curS);
    const tSec = (now - bf.bornAt) / 1000;

    if (bf.leaving) bf.state = 'leaving';

    if (bf.state === 'flying') {
      if (!bf.targetPoppy || !openPoppies.includes(bf.targetPoppy)) {
        let best: StemTip | null = null;
        let bestDist = Infinity;
        openPoppies.forEach((p) => {
          if (taken.has(p)) return;
          const d = Math.hypot((p._worldX ?? 0) - bf.x, (p._worldY ?? 0) - bf.y);
          if (d < bestDist) {
            bestDist = d;
            best = p;
          }
        });
        bf.targetPoppy = best;
        if (best) taken.add(best);
      }

      if (bf.targetPoppy) {
        const tx = bf.targetPoppy._worldX ?? 0;
        const ty = (bf.targetPoppy._worldY ?? 0) - 0.55 * (bf.targetPoppy._worldR ?? 10);
        const dx = tx - bf.x;
        const dy = ty - bf.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          bf.state = 'perched';
          bf.x = tx;
          bf.y = ty;
        } else {
          const spd = Math.min(0.34, 0.06 + 0.0016 * dist);
          const dvx = (dx / dist) * spd + Math.sin(7 * tSec) * 0.12;
          const dvy = (dy / dist) * spd + Math.cos(4.3 * tSec) * 0.10;
          const blend = 1 - Math.pow(1 - 0.06, dt / 16);
          bf.vx = lerp(bf.vx, dvx, blend);
          bf.vy = lerp(bf.vy, dvy, blend);
          bf.x += bf.vx * dt;
          bf.y += bf.vy * dt + Math.sin(13 * tSec) * 0.6 * (dt / 16);
        }
        bf.tilt = clamp(bf.vx * 2.2, -0.5, 0.5);
        bf.open = Math.abs(Math.cos(17 * tSec));
      } else {
        if (now - bf.bornAt > 3500) {
          bf.state = 'leaving';
        } else {
          const tx = bf.wanderX + Math.cos(2.1 * tSec + bf.seed) * 45;
          const ty = bf.wanderY + Math.sin(3.3 * tSec + bf.seed) * 30;
          const dx = tx - bf.x;
          const dy = ty - bf.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const spd = Math.min(0.24, 0.05 + 0.0015 * dist);
          const blend = 1 - Math.pow(1 - 0.06, dt / 16);
          bf.vx = lerp(bf.vx, (dx / dist) * spd, blend);
          bf.vy = lerp(bf.vy, (dy / dist) * spd, blend);
          bf.x += bf.vx * dt;
          bf.y += bf.vy * dt + Math.sin(13 * tSec) * 0.6 * (dt / 16);
          bf.tilt = clamp(bf.vx * 2.2, -0.5, 0.5);
          bf.open = Math.abs(Math.cos(17 * tSec));
        }
      }
    } else if (bf.state === 'perched' && bf.targetPoppy) {
      const p = bf.targetPoppy;
      bf.x = p._worldX ?? bf.x;
      bf.y = (p._worldY ?? bf.y) - 0.55 * (p._worldR ?? 10);
      bf.tilt = lerp(bf.tilt, 0, 0.1);
      if (Math.sin(0.9 * tSec + bf.seed) > 0.75) {
        bf.open = Math.abs(Math.cos(17 * tSec));
      } else {
        bf.open = 0.25 + 0.15 * Math.sin(2.5 * tSec + bf.seed);
      }
    } else if (bf.state === 'leaving') {
      bf.vy -= 0.0005 * dt;
      bf.vx += (bf.x < viewW * 0.5 ? -0.0002 : 0.0002) * dt;
      bf.x += bf.vx * dt;
      bf.y += bf.vy * dt;
      bf.tilt = clamp(bf.vx * 2.2, -0.5, 0.5);
      bf.open = Math.abs(Math.cos(17 * tSec));
      if (bf.y < -60 || bf.x < -80 || bf.x > viewW + 80) {
        butterflies.splice(i, 1);
      }
    }
  }
}
