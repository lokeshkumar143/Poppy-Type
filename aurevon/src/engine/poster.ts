import { DEFAULT_POSTER_CONFIG, MOTION_PRESETS, POSTER_FORMATS, resolvePalette } from '../data/palettes';
import type {
  GardenConfig,
  LetterNode,
  PhotoFitMode,
  PosterConfig,
  PosterLayer,
  PosterPhotoLayer,
  PosterTextLayer,
  Stem,
} from '../types/garden';
import {
  addCutBloomsToLetter,
  allocId,
  computeLayout,
  generateLetterGarden,
} from './botanical';
import { computePhotoDrawSize, easeOutCubic, lerp, mulberry32, smoothstep } from './math';
import {
  type LetterRenderState,
  type RenderBackend,
  renderScene,
} from './renderer';

export interface PosterGardenData {
  letters: LetterNode[];
  S: number;
  W: number;
  H: number;
  poppies: Array<{ x: number; y: number; R: number }>;
}

export function getPosterDimensions(posterConfig: PosterConfig): { width: number; height: number } {
  if (posterConfig.format === 'custom') {
    return {
      width: Math.max(320, Math.min(4096, posterConfig.customWidth || 1200)),
      height: Math.max(320, Math.min(4096, posterConfig.customHeight || 1500)),
    };
  }
  const fmt = POSTER_FORMATS.find((f) => f.id === posterConfig.format) || POSTER_FORMATS[0];
  return { width: fmt.width, height: fmt.height };
}

export function getPresetDuration(config: GardenConfig): number {
  const preset = MOTION_PRESETS.find((p) => p.id === config.motionPreset) || MOTION_PRESETS[0];
  return Math.round((preset.duration * config.loopDurationMul) / config.animationSpeed);
}

export function rebuildPosterGarden(
  posterConfig: PosterConfig,
  gardenConfig: GardenConfig
): PosterGardenData {
  const { width: W, height: H } = getPosterDimensions(posterConfig);
  const text = posterConfig.words || ' ';
  const r = mulberry32(posterConfig.seed >>> 0);
  let wSeed = (r() * 0xffffffff) >>> 0;
  let idxInWord = 0;

  const pLetters: LetterNode[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '\n') {
      pLetters.push({
        id: allocId(),
        ch,
        wordSeed: wSeed,
        indexInWord: idxInWord,
        isFirstInWord: false,
        bornAt: 0,
        deadAt: null,
        cutAt: null,
        tx: 0,
        ty: 0,
        tw: 0,
        cx: 0,
        cy: 0,
        cw: 0,
        positioned: true,
        leanX: 0,
        leanY: 0,
        faceX: 0,
        faceY: 0,
        garden: { stems: [], tendril: null, cutStems: [] },
      });
      wSeed = (r() * 0xffffffff) >>> 0;
      idxInWord = 0;
    } else {
      pLetters.push({
        id: allocId(),
        ch,
        wordSeed: wSeed,
        indexInWord: idxInWord,
        isFirstInWord: idxInWord === 0,
        bornAt: 0,
        deadAt: null,
        cutAt: null,
        tx: 0,
        ty: 0,
        tw: 0,
        cx: 0,
        cy: 0,
        cw: 0,
        positioned: true,
        leanX: 0,
        leanY: 0,
        faceX: 0,
        faceY: 0,
        garden: { stems: [], tendril: null, cutStems: [] },
      });
      idxInWord++;
    }
  }

  const layout = computeLayout(pLetters, W, H, false, {
    textAlign: gardenConfig.textAlign,
    letterSpacing: gardenConfig.letterSpacing,
    fontSizeScale: gardenConfig.fontSizeScale,
    margins: posterConfig.margins,
    textPosition: posterConfig.textPosition,
  });

  pLetters.forEach((l) => {
    const pos = layout.positions.get(l.id);
    if (pos) {
      l.tx = pos.tx;
      l.ty = pos.ty;
      l.tw = pos.tw;
      l.cw = pos.tw;
    }
  });

  pLetters.forEach((l, i) => {
    if (l.ch === ' ' || l.ch === '\n') return;
    const prev = i > 0 ? pLetters[i - 1] : null;
    const wS = l.tw / Math.max(1, layout.S);
    const prevOffsetS = prev ? (prev.tx - l.tx) / Math.max(1, layout.S) : 0;
    l.garden = generateLetterGarden(l, prev, wS, prevOffsetS, gardenConfig);
    if (i + 1 < pLetters.length && (pLetters[i + 1].ch === ' ' || pLetters[i + 1].ch === '\n')) {
      addCutBloomsToLetter(l, 0, layout.S, gardenConfig);
    }
  });

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  let typeMinX = Infinity,
    typeMaxX = -Infinity,
    typeMinY = Infinity,
    typeMaxY = -Infinity;

  pLetters.forEach((l) => {
    if (l.ch === ' ' || l.ch === '\n') return;
    const lx0 = l.tx - l.tw * 0.5;
    const lx1 = l.tx + l.tw * 0.5;
    const ly0 = l.ty - layout.S * 0.75;
    const ly1 = l.ty + layout.S * 0.2;
    typeMinX = Math.min(typeMinX, lx0);
    typeMaxX = Math.max(typeMaxX, lx1);
    typeMinY = Math.min(typeMinY, ly0);
    typeMaxY = Math.max(typeMaxY, ly1);
    minX = Math.min(minX, lx0);
    maxX = Math.max(maxX, lx1);
    minY = Math.min(minY, ly0);
    maxY = Math.max(maxY, ly1);

    const scanStem = (st: Stem) => {
      st.pts.forEach((p) => {
        const wx = l.tx + p.x * layout.S;
        const wy = l.ty + p.y * layout.S;
        minX = Math.min(minX, wx);
        maxX = Math.max(maxX, wx);
        minY = Math.min(minY, wy);
        maxY = Math.max(maxY, wy);
      });
      if (st.tip && st.tip.type === 'poppy') {
        const wx = l.tx + st.tip.x * layout.S;
        const wy = l.ty + st.tip.y * layout.S;
        const rr = st.tip.R * layout.S;
        minX = Math.min(minX, wx - rr);
        maxX = Math.max(maxX, wx + rr);
        minY = Math.min(minY, wy - rr);
        maxY = Math.max(maxY, wy + rr);
      }
      if (st.branch) scanStem(st.branch);
    };
    l.garden.stems.forEach(scanStem);
    if (l.garden.cutStems) l.garden.cutStems.forEach(scanStem);
  });

  const halfBoxW = (0.5 - posterConfig.margins) * W;
  const halfBoxH = (0.5 - posterConfig.margins) * H;
  const typeCx = isFinite(typeMinX) ? (typeMinX + typeMaxX) * 0.5 : W * 0.5;
  const typeCy = isFinite(typeMinY) ? (typeMinY + typeMaxY) * 0.5 : H * 0.5;
  const targetCenterY =
    posterConfig.textPosition === 'top'
      ? H * 0.34
      : posterConfig.textPosition === 'bottom'
        ? H * 0.66
        : H * 0.5;

  const spanX = isFinite(minX) ? Math.max(typeCx - minX, maxX - typeCx) : 100;
  const spanY = isFinite(minY) ? Math.max(typeCy - minY, maxY - typeCy) : 100;
  const scale = Math.min(1.25, halfBoxW / Math.max(1, spanX), halfBoxH / Math.max(1, spanY));

  const scaledS = layout.S * scale;
  pLetters.forEach((l) => {
    l.px = W * 0.5 + (l.tx - typeCx) * scale;
    l.py = targetCenterY + (l.ty - typeCy) * scale;
    l.pw = l.tw * scale;
  });

  const sr = mulberry32((posterConfig.seed + 999) >>> 0);
  pLetters.forEach((l) => {
    l.scatterDelay = 150 + sr() * 2400;
  });

  const poppies: Array<{ x: number; y: number; R: number }> = [];
  pLetters.forEach((l) => {
    if (l.ch === ' ' || l.ch === '\n') return;
    const collect = (st: Stem) => {
      if (st.tip && st.tip.type === 'poppy') {
        poppies.push({
          x: (l.px ?? 0) + st.tip.x * scaledS,
          y: (l.py ?? 0) + st.tip.y * scaledS,
          R: st.tip.R * scaledS,
        });
      }
      if (st.branch) collect(st.branch);
    };
    l.garden.stems.forEach(collect);
  });
  poppies.sort((a, b) => a.x - b.x);

  return { letters: pLetters, S: scaledS, W, H, poppies };
}

export function renderPosterFrame(
  bk: RenderBackend,
  garden: PosterGardenData,
  gardenConfig: GardenConfig,
  tMs: number,
  options?: { transparentBg?: boolean; isReducedMotion?: boolean }
) {
  const { W, H, S, letters, poppies } = garden;
  const preset = MOTION_PRESETS.find((p) => p.id === gardenConfig.motionPreset) || MOTION_PRESETS[0];
  const baseT = preset.duration;
  const effectiveT = baseT * gardenConfig.loopDurationMul;
  const scaledTime = ((tMs * gardenConfig.animationSpeed) % effectiveT + effectiveT) % effectiveT;
  const tNorm = scaledTime / effectiveT; // 0..1
  const t = tNorm * baseT; // map onto canonical preset timeline
  const phi = 2 * Math.PI * tNorm;

  const pal = resolvePalette(gardenConfig);
  const boilFrame = Math.floor(t / 120);
  const wind = gardenConfig.windIntensity;
  const isReduced = options?.isReducedMotion || gardenConfig.reducedMotionOverride;

  const nonSpace = letters.filter((l) => l.ch !== ' ' && l.ch !== '\n');
  const n = Math.max(1, nonSpace.length);

  let lightDisc: { x: number; y: number; r: number } | null = null;
  const extraButterflies: Array<{ x: number; y: number; s: number; tilt: number; open: number }> = [];
  let showCaret = false;
  let caretPos = { x: W * 0.5, y: H * 0.5 };

  if (!isReduced && gardenConfig.motionPreset === 'reach') {
    lightDisc = {
      x: W * 0.5 + W * 0.39 * Math.sin(phi),
      y: H * 0.5 + H * 0.24 * Math.sin(2 * phi),
      r: Math.max(6, 0.09 * S),
    };
  }

  if (!isReduced && gardenConfig.motionPreset === 'visitor') {
    const p1 = poppies[Math.floor(poppies.length * 0.25)] || { x: W * 0.3, y: H * 0.4, R: 24 };
    const p2 = poppies[Math.floor(poppies.length * 0.75)] || { x: W * 0.7, y: H * 0.4, R: 24 };
    const t1 = { x: p1.x, y: p1.y - 0.55 * p1.R };
    const t2 = { x: p2.x, y: p2.y - 0.55 * p2.R };
    let bx = -50,
      by = H * 0.38,
      open = 0.4,
      tilt = 0;

    if (t < 1800) {
      const u = easeOutCubic(t / 1800);
      bx = lerp(-50, t1.x, u);
      by = lerp(H * 0.4, t1.y, u) - Math.sin(u * Math.PI) * (H * 0.13);
      open = Math.abs(Math.cos(17 * (t / 1000)));
      tilt = 0.35;
    } else if (t < 3400) {
      bx = t1.x;
      by = t1.y;
      const flap = t >= 2400 && t <= 2800;
      open = flap ? Math.abs(Math.cos(17 * (t / 1000))) : 0.25 + 0.15 * Math.sin(2.5 * (t / 1000));
    } else if (t < 4600) {
      const u = smoothstep((t - 3400) / 1200);
      bx = lerp(t1.x, t2.x, u);
      by = lerp(t1.y, t2.y, u) - Math.sin(u * Math.PI) * (H * 0.1);
      open = Math.abs(Math.cos(17 * (t / 1000)));
      tilt = 0.25;
    } else if (t < 5600) {
      bx = t2.x;
      by = t2.y;
      const flap = t >= 5000 && t <= 5300;
      open = flap ? Math.abs(Math.cos(17 * (t / 1000))) : 0.25 + 0.15 * Math.sin(2.5 * (t / 1000));
    } else {
      const u = (t - 5600) / 1400;
      bx = lerp(t2.x, W + 60, u);
      by = lerp(t2.y, -60, u) - Math.sin(u * Math.PI) * 60;
      open = Math.abs(Math.cos(17 * (t / 1000)));
      tilt = 0.4;
    }
    extraButterflies.push({ x: bx, y: by, s: Math.max(18, 0.15 * S), tilt, open });
  }

  const letterStates: LetterRenderState[] = letters.map((l, idx) => {
    let elapsedMs = 10000;
    let witherScale = 1;
    let showLetter = true;
    let leanX = 0,
      leanY = 0,
      faceX = 0,
      faceY = 0;
    let extraRot = 0;
    let extraDisplacement: LetterRenderState['extraDisplacement'];

    const nextIsSpace =
      idx + 1 < letters.length && (letters[idx + 1].ch === ' ' || letters[idx + 1].ch === '\n');
    const isLastInWord =
      l.ch !== ' ' && l.ch !== '\n' && (idx === letters.length - 1 || nextIsSpace);

    if (!isReduced) {
      if (gardenConfig.motionPreset === 'breathe' || gardenConfig.motionPreset === 'visitor') {
        extraDisplacement = (x, _y, h, cx) => ({
          dx: Math.sin(phi + 0.004 * cx + 1.1 * h) * 0.03 * S * h * wind,
          dy: Math.cos(phi + 0.003 * x) * 0.008 * S * h * wind,
        });
        extraRot = Math.sin(phi + 0.7 * l.id) * 0.12 * wind;
      } else if (gardenConfig.motionPreset === 'grow') {
        const step = Math.min(110, 3000 / n);
        const typeAt = 200 + idx * step;
        elapsedMs = t - typeAt;
        const witherStep = Math.min(60, 900 / n);
        const witherAt = 4200 + (letters.length - 1 - idx) * witherStep;
        if (t > witherAt) {
          witherScale = 1 - easeOutCubic((t - witherAt) / 600);
        }
      } else if (gardenConfig.motionPreset === 'typed') {
        if (t > 4400) {
          elapsedMs = -1;
          showLetter = false;
        } else {
          const step = Math.min(85, 3600 / n);
          const typeAt = 300 + idx * step;
          elapsedMs = t - typeAt;
          showLetter = elapsedMs >= 0;
        }
      } else if (gardenConfig.motionPreset === 'gust') {
        const frontX = lerp(-0.35 * W, 1.55 * W, t / baseT);
        extraDisplacement = (x, _y, h) => {
          const d = (frontX - x) / W;
          const idle = Math.sin(phi + 0.004 * x) * 0.012 * S * h * wind;
          if (d < 0) return { dx: idle * 0.3, dy: 0 };
          const ring = Math.exp(-2.2 * d) * Math.cos(9 * d) * 0.25 * S * h * wind;
          return { dx: idle + ring, dy: Math.abs(ring) * 0.15 };
        };
      } else if (gardenConfig.motionPreset === 'reach' && lightDisc) {
        const lx = l.px ?? 0;
        const ly = l.py ?? 0;
        const dx = lightDisc.x - lx;
        const dy = lightDisc.y - (ly - 0.6 * S);
        const dist = Math.hypot(dx, dy);
        const reachR = Math.max(560, W * 0.52);
        if (dist < reachR && dist > 0.001) {
          const str = smoothstep(1 - dist / reachR);
          leanX = (dx / dist) * str;
          leanY = (dy / dist) * str;
          faceX = leanX * Math.min(1, dist / 40);
          faceY = leanY * Math.min(1, dist / 40);
        }
      } else if (gardenConfig.motionPreset === 'scatter') {
        elapsedMs = t - (l.scatterDelay ?? 150);
        if (t > 4700) {
          witherScale = 1 - easeOutCubic((t - 4700) / 800);
        }
      }
    }

    return {
      letter: l,
      cx: l.px ?? 0,
      cy: l.py ?? 0,
      S,
      elapsedMs,
      witherScale,
      birthT: -1,
      leanX,
      leanY,
      faceX,
      faceY,
      extraRot,
      extraDisplacement,
      isLastInWord,
      cutElapsedMs: nextIsSpace ? elapsedMs : -1,
      tendrilMaxFrac: 1,
      showLetter,
    };
  });

  if (!isReduced && gardenConfig.motionPreset === 'typed' && t <= 4400) {
    const visible = letterStates.filter((ls) => ls.showLetter);
    const lastVis = visible[visible.length - 1];
    showCaret = Math.floor(t / 400) % 2 === 0;
    if (lastVis) {
      caretPos = {
        x: lastVis.cx + (lastVis.letter.pw ?? 0) * 0.5 + 0.07 * S,
        y: lastVis.cy - 0.33 * S,
      };
    }
  }

  renderScene(bk, {
    W,
    H,
    pal,
    S,
    now: t,
    boilFrame,
    noBoil: isReduced,
    transparentBg: options?.transparentBg,
    isReducedMotion: isReduced,
    letterStates,
    extraPoppies: [],
    extraButterflies,
    lightDisc,
    showCaret,
    caretPos,
    caretH: 0.8 * S,
    caretW: Math.max(2, 0.03 * S),
  });
}

function getPosterFontFamily(f: PosterTextLayer['fontFamily']): string {
  if (f === 'instrument') return '"Instrument Serif", Georgia, serif';
  if (f === 'mono') return '"DM Mono", monospace';
  return '"Playfair Display", Georgia, serif';
}

function drawTextLayer(
  bk: RenderBackend,
  layer: PosterTextLayer,
  W: number,
  H: number,
  defaultColor: string
) {
  const lines = (layer.text || '').split('\n');
  if (lines.length === 0) return;

  const baseUnit = Math.min(W, H) / 1080;
  const fontSize = Math.max(8, layer.fontSize * baseUnit * layer.scale);
  const lineH = fontSize * layer.lineHeight;
  const cx = W * (0.5 + layer.x);
  const cy = H * (0.5 + layer.y);
  const color = layer.color || defaultColor;
  const startY = cy - ((lines.length - 1) * lineH) * 0.5 + fontSize * 0.35;

  if (!bk.isSvg && bk.ctx) {
    const c = bk.ctx;
    c.save();
    c.globalAlpha *= layer.opacity;
    c.translate(cx, cy);
    c.rotate((layer.rotation * Math.PI) / 180);
    c.fillStyle = color;
    c.font = `${layer.fontWeight} ${fontSize}px ${getPosterFontFamily(layer.fontFamily)}`;
    c.textAlign = layer.align;
    c.textBaseline = 'alphabetic';
    if ('letterSpacing' in c) {
      (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${layer.letterSpacing}em`;
    }
    lines.forEach((line, idx) => {
      c.fillText(line, 0, startY - cy + idx * lineH);
    });
    if ('letterSpacing' in c) {
      (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
    }
    c.restore();
  } else {
    // SVG fallback using RenderBackend.drawLetter per line
    lines.forEach((line, idx) => {
      bk.drawLetter(line, cx, startY + idx * lineH, fontSize, color);
    });
  }
}

let photoMaskScratch: HTMLCanvasElement | null = null;

function drawPhotoLayerCanvas(
  c: CanvasRenderingContext2D,
  img: HTMLImageElement,
  layer: PosterPhotoLayer,
  W: number,
  H: number
) {
  const fitMode: PhotoFitMode = layer.fitMode ?? 'cover';
  const maskShape = layer.maskShape ?? 'radial';
  const feather = Math.max(0, Math.min(1, layer.feather ?? 0.65));
  const blendMode = layer.blendMode ?? 'screen';
  const blendStrength = Math.max(0, Math.min(1, layer.blendStrength ?? 0.85));
  const effectiveAlpha = Math.max(0, Math.min(1, layer.opacity * blendStrength));
  if (effectiveAlpha <= 0.005) return;

  const { dw, dh } = computePhotoDrawSize(
    img.naturalWidth,
    img.naturalHeight,
    W,
    H,
    fitMode,
    layer.scale
  );

  const cx = W * (0.5 + layer.x);
  const cy = H * (0.5 + layer.y);

  // Use offscreen canvas to apply shape + feather alpha mask without erasing background
  const offW = Math.max(2, Math.min(4096, Math.ceil(dw)));
  const offH = Math.max(2, Math.min(4096, Math.ceil(dh)));
  if (!photoMaskScratch && typeof document !== 'undefined') {
    photoMaskScratch = document.createElement('canvas');
  }

  if (photoMaskScratch && (feather > 0.01 || maskShape !== 'rect')) {
    photoMaskScratch.width = offW;
    photoMaskScratch.height = offH;
    const mctx = photoMaskScratch.getContext('2d');
    if (mctx) {
      mctx.clearRect(0, 0, offW, offH);
      mctx.globalCompositeOperation = 'source-over';
      mctx.drawImage(img, 0, 0, offW, offH);

      mctx.globalCompositeOperation = 'destination-in';
      const innerStop = Math.max(0, 1 - feather * 0.92);

      if (maskShape === 'arch') {
        // Clip arch silhouette first
        mctx.save();
        mctx.beginPath();
        const rx = offW * 0.5;
        const archR = Math.min(rx, offH * 0.45);
        mctx.moveTo(0, offH);
        mctx.lineTo(0, archR);
        mctx.ellipse(rx, archR, rx, archR, 0, Math.PI, 0, false);
        mctx.lineTo(offW, offH);
        mctx.closePath();
        if (feather > 0.02) {
          mctx.translate(offW * 0.5, offH * 0.5);
          mctx.scale(1, offH / Math.max(1, offW));
          const grad = mctx.createRadialGradient(0, 0, offW * 0.5 * innerStop, 0, 0, offW * 0.52);
          grad.addColorStop(0, 'rgba(255,255,255,1)');
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          mctx.setTransform(1, 0, 0, 1, 0, 0);
          mctx.fillStyle = grad;
        } else {
          mctx.fillStyle = '#fff';
        }
        mctx.fill();
        mctx.restore();
      } else if (maskShape === 'rect') {
        if (feather > 0.02) {
          mctx.save();
          mctx.translate(offW * 0.5, offH * 0.5);
          mctx.scale(1, offH / Math.max(1, offW));
          const grad = mctx.createRadialGradient(0, 0, offW * 0.52 * innerStop, 0, 0, offW * 0.62);
          grad.addColorStop(0, 'rgba(255,255,255,1)');
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          mctx.fillStyle = grad;
          mctx.fillRect(-offW, -offW, offW * 2, offW * 2);
          mctx.restore();
        }
      } else {
        // 'radial' or 'oval'
        mctx.save();
        mctx.translate(offW * 0.5, offH * 0.5);
        const radius = offW * 0.5;
        mctx.scale(1, offH / Math.max(1, offW));
        const grad = mctx.createRadialGradient(
          0,
          0,
          radius * (maskShape === 'oval' ? innerStop * 0.9 : innerStop * 0.85),
          0,
          0,
          radius
        );
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(1, feather > 0.02 ? 'rgba(255,255,255,0)' : 'rgba(255,255,255,1)');
        mctx.fillStyle = grad;
        mctx.beginPath();
        mctx.arc(0, 0, radius, 0, Math.PI * 2);
        mctx.fill();
        mctx.restore();
      }

      c.save();
      c.globalCompositeOperation = blendMode;
      c.globalAlpha *= effectiveAlpha;
      c.translate(cx, cy);
      c.rotate((layer.rotation * Math.PI) / 180);
      c.drawImage(photoMaskScratch, -dw * 0.5, -dh * 0.5, dw, dh);
      c.restore();
      return;
    }
  }

  c.save();
  c.globalCompositeOperation = blendMode;
  c.globalAlpha *= effectiveAlpha;
  c.translate(cx, cy);
  c.rotate((layer.rotation * Math.PI) / 180);
  c.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
  c.restore();
}

export function hasVisiblePhotoLayer(posterConfig: PosterConfig): boolean {
  return (posterConfig.layers || []).some((l) => l.visible && l.kind === 'photo');
}

/**
 * Renders a complete multi-layer poster composition (background + botanical/photo/text layers).
 */
export function renderPosterComposition(
  bk: RenderBackend,
  posterConfig: PosterConfig,
  gardenConfig: GardenConfig,
  tMs: number,
  options?: {
    transparentBg?: boolean;
    isReducedMotion?: boolean;
    gardenCache?: Map<number, PosterGardenData>;
    photoCache?: Map<string, HTMLImageElement>;
  }
) {
  const { width: W, height: H } = getPosterDimensions(posterConfig);
  const pal = resolvePalette(gardenConfig);
  const bg = posterConfig.bgColor || pal.bg;

  if (!options?.transparentBg) {
    bk.fillStyle(bg);
    bk.fillRect(0, 0, W, H);
  }

  const layers: PosterLayer[] =
    posterConfig.layers && posterConfig.layers.length > 0
      ? posterConfig.layers
      : DEFAULT_POSTER_CONFIG.layers;

  layers.forEach((layer) => {
    if (!layer.visible || layer.opacity <= 0.01) return;

    if (layer.kind === 'botanical') {
      const seed = (posterConfig.seed + layer.seedOffset) >>> 0;
      let garden = options?.gardenCache?.get(seed);
      if (!garden) {
        garden = rebuildPosterGarden({ ...posterConfig, seed }, gardenConfig);
        options?.gardenCache?.set(seed, garden);
      }

      if (!bk.isSvg && bk.ctx) {
        const c = bk.ctx;
        c.save();
        c.globalAlpha *= layer.opacity;
        c.translate(W * (0.5 + layer.x), H * (0.5 + layer.y));
        c.rotate((layer.rotation * Math.PI) / 180);
        c.scale(layer.scale, layer.scale);
        c.translate(-W * 0.5, -H * 0.5);
        renderPosterFrame(bk, garden, gardenConfig, tMs, {
          transparentBg: true,
          isReducedMotion: options?.isReducedMotion,
        });
        c.restore();
      } else {
        renderPosterFrame(bk, garden, gardenConfig, tMs, {
          transparentBg: true,
          isReducedMotion: options?.isReducedMotion,
        });
      }
    } else if (layer.kind === 'photo') {
      const img = options?.photoCache?.get(layer.imageDataUrl);
      if (!bk.isSvg && bk.ctx) {
        if (img && img.complete && img.naturalWidth > 0) {
          drawPhotoLayerCanvas(bk.ctx, img, layer, W, H);
        }
      } else if (bk.isSvg && bk.drawPhoto) {
        const natW = layer.naturalWidth || img?.naturalWidth || W;
        const natH = layer.naturalHeight || img?.naturalHeight || H;
        const { dw, dh } = computePhotoDrawSize(
          natW,
          natH,
          W,
          H,
          layer.fitMode ?? 'cover',
          layer.scale
        );
        const blendStrength = Math.max(0, Math.min(1, layer.blendStrength ?? 0.85));
        bk.drawPhoto({
          href: layer.imageDataUrl,
          cx: W * (0.5 + layer.x),
          cy: H * (0.5 + layer.y),
          dw,
          dh,
          rotationDeg: layer.rotation,
          opacity: layer.opacity * blendStrength,
          blendMode: layer.blendMode ?? 'screen',
          feather: layer.feather ?? 0.65,
          maskShape: layer.maskShape ?? 'radial',
        });
      }
    } else if (layer.kind === 'text') {
      drawTextLayer(bk, layer, W, H, pal.type);
    }
  });
}
