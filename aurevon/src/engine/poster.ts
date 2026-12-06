import { DEFAULT_POSTER_CONFIG, isLightBg, MOTION_PRESETS, POSTER_FORMATS, resolvePalette } from '../data/palettes';
import type {
  GardenConfig,
  LetterNode,
  Palette,
  PosterConfig,
  PosterLayer,
  PosterTextLayer,
  Stem,
} from '../types/garden';
import {
  addCutBloomsToLetter,
  allocId,
  computeLayout,
  generateLetterGarden,
} from './botanical';
import { easeOutCubic, lerp, mulberry32, smoothstep } from './math';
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

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${alpha})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function drawPosterBackdrop(
  bk: RenderBackend,
  posterConfig: PosterConfig,
  pal: Palette,
  bg: string,
  W: number,
  H: number
) {
  const style = posterConfig.backdropStyle ?? 'solid';
  if (style === 'solid') return;
  const light = isLightBg(bg);

  if (style === 'vignette') {
    if (!bk.isSvg && bk.ctx) {
      const c = bk.ctx;
      c.save();
      const grad = c.createRadialGradient(
        W * 0.5,
        H * 0.48,
        Math.min(W, H) * 0.12,
        W * 0.5,
        H * 0.5,
        Math.hypot(W, H) * 0.58
      );
      if (light) {
        grad.addColorStop(0, 'rgba(255,255,255,0.22)');
        grad.addColorStop(1, 'rgba(0,0,0,0.16)');
      } else {
        grad.addColorStop(0, hexToRgba(pal.type, 0.06));
        grad.addColorStop(1, 'rgba(0,0,0,0.48)');
      }
      c.fillStyle = grad;
      c.fillRect(0, 0, W, H);
      c.restore();
    } else {
      bk.fillStyle(light ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)');
      bk.fillEllipse(W * 0.5, H * 0.48, W * 0.42, H * 0.36);
    }
    return;
  }

  if (style === 'glow') {
    if (!bk.isSvg && bk.ctx) {
      const c = bk.ctx;
      c.save();
      const g1 = c.createRadialGradient(W * 0.5, H * 0.46, 0, W * 0.5, H * 0.46, Math.max(W, H) * 0.52);
      g1.addColorStop(0, hexToRgba(pal.flower, light ? 0.16 : 0.14));
      g1.addColorStop(0.55, hexToRgba(pal.stem, light ? 0.08 : 0.06));
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g1;
      c.fillRect(0, 0, W, H);
      c.restore();
    } else {
      bk.fillStyle(hexToRgba(pal.flower, 0.08));
      bk.fillEllipse(W * 0.5, H * 0.46, W * 0.38, H * 0.3);
    }
    return;
  }

  if (style === 'arch') {
    const padX = Math.max(24, W * (posterConfig.margins + 0.04));
    const padY = Math.max(28, H * (posterConfig.margins + 0.04));
    const ax0 = padX;
    const ax1 = W - padX;
    const ay1 = H - padY;
    const rx = (ax1 - ax0) * 0.5;
    const archTop = padY;
    const archSpringY = archTop + Math.min(rx, (ay1 - archTop) * 0.38);

    const pts: Array<{ x: number; y: number }> = [];
    pts.push({ x: ax0, y: ay1 });
    pts.push({ x: ax0, y: archSpringY });
    for (let i = 0; i <= 24; i++) {
      const th = Math.PI + (i / 24) * Math.PI;
      pts.push({
        x: W * 0.5 + Math.cos(th) * rx,
        y: archSpringY + Math.sin(th) * (archSpringY - archTop),
      });
    }
    pts.push({ x: ax1, y: ay1 });

    bk.fillStyle(light ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.035)');
    bk.fillSmoothClosed(pts);
    bk.strokeStyle(hexToRgba(pal.type, 0.18), Math.max(1, Math.min(W, H) * 0.0014));
    bk.strokePolyline([...pts, pts[0]]);
    return;
  }

  if (style === 'paper') {
    if (!bk.isSvg && bk.ctx) {
      const c = bk.ctx;
      c.save();
      const grad = c.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, light ? 'rgba(255,248,235,0.28)' : 'rgba(255,244,228,0.04)');
      grad.addColorStop(1, light ? 'rgba(180,165,140,0.14)' : 'rgba(0,0,0,0.28)');
      c.fillStyle = grad;
      c.fillRect(0, 0, W, H);
      const r = mulberry32((posterConfig.seed + 313) >>> 0);
      c.fillStyle = hexToRgba(pal.type, light ? 0.04 : 0.035);
      for (let i = 0; i < 140; i++) {
        const px = r() * W;
        const py = r() * H;
        const sz = 0.8 + r() * 1.6;
        c.fillRect(px, py, sz, sz);
      }
      c.restore();
    } else {
      bk.fillStyle(hexToRgba(pal.type, 0.025));
      bk.fillRect(0, 0, W, H);
    }
  }
}

function drawPosterAmbient(
  bk: RenderBackend,
  posterConfig: PosterConfig,
  pal: Palette,
  W: number,
  H: number,
  tMs: number,
  isReduced: boolean
) {
  const mode = posterConfig.ambientStyle ?? 'none';
  if (mode === 'none') return;
  const r = mulberry32((posterConfig.seed + 777) >>> 0);
  const unit = Math.min(W, H);

  if (mode === 'petals') {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const baseX = (0.1 + r() * 0.8) * W;
      const inUpper = i % 2 === 0;
      const baseY = (inUpper ? 0.08 + r() * 0.22 : 0.7 + r() * 0.22) * H;
      const rot = r() * Math.PI * 2;
      const drift = isReduced ? 0 : Math.sin(tMs * 0.0012 + i * 1.3) * unit * 0.012;
      const rx = unit * (0.006 + r() * 0.009);
      const ry = rx * (0.45 + r() * 0.35);
      bk.fillStyle(hexToRgba(i % 3 === 0 ? pal.stem : pal.flower, 0.26 + r() * 0.24));
      bk.fillEllipse(baseX + drift, baseY - drift * 0.5, rx, ry, rot + drift * 0.02);
    }
    return;
  }

  if (mode === 'corners') {
    const pad = Math.max(22, unit * (posterConfig.margins + 0.015));
    const reach = unit * 0.11;
    const corners = [
      { x: pad, y: pad, sx: 1, sy: 1 },
      { x: W - pad, y: pad, sx: -1, sy: 1 },
      { x: pad, y: H - pad, sx: 1, sy: -1 },
      { x: W - pad, y: H - pad, sx: -1, sy: -1 },
    ];
    const lineW = Math.max(1, unit * 0.0016);
    corners.forEach((cn, idx) => {
      const sway = isReduced ? 0 : Math.sin(tMs * 0.0015 + idx) * unit * 0.003;
      const stemPts = [
        { x: cn.x, y: cn.y + cn.sy * reach * 0.75 },
        { x: cn.x + cn.sx * reach * 0.18, y: cn.y + cn.sy * reach * 0.25 },
        { x: cn.x + cn.sx * reach * 0.72 + sway, y: cn.y + cn.sy * reach * 0.06 },
      ];
      bk.strokeStyle(hexToRgba(pal.stem, 0.55), lineW);
      bk.strokePolyline(stemPts);

      // Tiny accent bud & leaves
      bk.fillStyle(hexToRgba(pal.flower, 0.75));
      bk.fillCircle(
        cn.x + cn.sx * reach * 0.72 + sway,
        cn.y + cn.sy * reach * 0.06,
        Math.max(2.5, unit * 0.0065)
      );
      bk.fillStyle(hexToRgba(pal.stem, 0.5));
      bk.fillEllipse(
        cn.x + cn.sx * reach * 0.24,
        cn.y + cn.sy * reach * 0.22,
        unit * 0.009,
        unit * 0.004,
        cn.sx * cn.sy * 0.7
      );
    });
  }
}

function drawPosterFrame(
  bk: RenderBackend,
  posterConfig: PosterConfig,
  pal: Palette,
  W: number,
  H: number
) {
  const frame = posterConfig.frameStyle ?? 'none';
  if (frame === 'none') return;
  const unit = Math.min(W, H);
  const pad = Math.max(16, unit * Math.max(0.035, posterConfig.margins * 0.65));
  const strokeW = Math.max(1, unit * 0.0014);
  const col = hexToRgba(pal.type, 0.26);

  const drawRectStroke = (x0: number, y0: number, x1: number, y1: number, w: number, cStr: string) => {
    bk.strokeStyle(cStr, w);
    bk.strokePolyline([
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
      { x: x0, y: y0 },
    ]);
  };

  if (frame === 'hairline') {
    drawRectStroke(pad, pad, W - pad, H - pad, strokeW, col);
    return;
  }

  if (frame === 'editorial') {
    drawRectStroke(pad, pad, W - pad, H - pad, strokeW, col);
    const inner = pad + Math.max(8, unit * 0.012);
    drawRectStroke(inner, inner, W - inner, H - inner, strokeW * 0.85, hexToRgba(pal.type, 0.14));
    return;
  }

  if (frame === 'ornate') {
    drawRectStroke(pad, pad, W - pad, H - pad, strokeW, col);
    const tick = unit * 0.018;
    bk.fillStyle(hexToRgba(pal.flower, 0.7));
    bk.fillCircle(W * 0.5, pad, Math.max(2.5, unit * 0.0045));
    bk.fillCircle(W * 0.5, H - pad, Math.max(2.5, unit * 0.0045));
    bk.strokeStyle(hexToRgba(pal.stem, 0.45), strokeW);
    bk.strokePolyline([
      { x: pad - tick * 0.4, y: pad + tick },
      { x: pad + tick, y: pad - tick * 0.4 },
    ]);
    bk.strokePolyline([
      { x: W - pad + tick * 0.4, y: pad + tick },
      { x: W - pad - tick, y: pad - tick * 0.4 },
    ]);
    bk.strokePolyline([
      { x: pad - tick * 0.4, y: H - pad - tick },
      { x: pad + tick, y: H - pad + tick * 0.4 },
    ]);
    bk.strokePolyline([
      { x: W - pad + tick * 0.4, y: H - pad - tick },
      { x: W - pad - tick, y: H - pad + tick * 0.4 },
    ]);
  }
}

function drawPosterCaption(
  bk: RenderBackend,
  posterConfig: PosterConfig,
  pal: Palette,
  W: number,
  H: number
) {
  if (!posterConfig.showCaption) return;
  const label = (posterConfig.captionText || '').trim() || `BOTANICAL STUDY · ${pal.name.toUpperCase()}`;
  const unit = Math.min(W, H);
  const fontSize = Math.max(10, Math.round(unit * 0.014));
  const y = H - Math.max(22, unit * Math.max(0.032, posterConfig.margins * 0.46));

  if (!bk.isSvg && bk.ctx) {
    const c = bk.ctx;
    c.save();
    c.fillStyle = hexToRgba(pal.type, 0.5);
    c.font = `400 ${fontSize}px "DM Mono", monospace`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if ('letterSpacing' in c) {
      (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0.22em';
    }
    c.fillText(label, W * 0.5, y);
    if ('letterSpacing' in c) {
      (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
    }
    c.restore();
  } else {
    bk.drawLetter(label, W * 0.5, y, fontSize, hexToRgba(pal.type, 0.5));
  }
}

/**
 * Renders a complete multi-layer poster composition (background + botanical/text layers).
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
  }
) {
  const { width: W, height: H } = getPosterDimensions(posterConfig);
  const pal = resolvePalette(gardenConfig);
  const bg = posterConfig.bgColor || pal.bg;

  if (!options?.transparentBg) {
    bk.fillStyle(bg);
    bk.fillRect(0, 0, W, H);
    drawPosterBackdrop(bk, posterConfig, pal, bg, W, H);
  }

  drawPosterAmbient(bk, posterConfig, pal, W, H, tMs, Boolean(options?.isReducedMotion));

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
    } else if (layer.kind === 'text') {
      drawTextLayer(bk, layer, W, H, pal.type);
    }
  });

  drawPosterFrame(bk, posterConfig, pal, W, H);
  drawPosterCaption(bk, posterConfig, pal, W, H);
}
