import { DEFAULT_GARDEN_CONFIG } from '../data/palettes';
import type { GardenConfig, LetterNode, Point } from '../types/garden';
import {
  PORTRAIT_COLORS,
  PORTRAIT_LAYOUTS,
  type PortraitConfig,
} from '../types/portrait';
import { allocId, computeLayout, generateLetterGarden } from './botanical';
import { clamp, lerp, mulberry32 } from './math';
import { createCanvasBackend, renderScene } from './renderer';
import { isPointProtected, type SubjectAnalysis } from './subjectMask';

export function getPortraitDimensions(layoutId: PortraitConfig['layout']) {
  const found = PORTRAIT_LAYOUTS.find((l) => l.id === layoutId) || PORTRAIT_LAYOUTS[0];
  return { width: found.width, height: found.height };
}

export function resolvePortraitColors(config: PortraitConfig) {
  const base = PORTRAIT_COLORS.find((c) => c.id === config.colorMode) || PORTRAIT_COLORS[0];
  if (config.colorMode === 'custom') {
    return {
      ...base,
      bg: config.customBg,
      flower: config.customFlower,
      text: config.customText,
    };
  }
  return base;
}

function getFontFamily(font: PortraitConfig['font']): string {
  if (font === 'instrument') return '"Instrument Serif", Georgia, serif';
  if (font === 'mono') return '"DM Mono", monospace';
  return '"Playfair Display", Georgia, serif';
}

function drawTransformedPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  config: PortraitConfig,
  extraFilter = ''
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;
  const baseScale = Math.max(rw / imgW, rh / imgH);
  const drawW = imgW * baseScale * config.zoom;
  const drawH = imgH * baseScale * config.zoom;

  const cx = rx + rw * 0.5 + config.offsetX * rw;
  const cy = ry + rh * 0.5 + config.offsetY * rh;

  ctx.translate(cx, cy);
  ctx.rotate((config.rotate * Math.PI) / 180);

  const sepia = config.warmth > 0 ? config.warmth * 0.28 : 0;
  const hue = config.warmth < 0 ? config.warmth * 16 : 0;
  ctx.filter =
    `brightness(${config.brightness}) contrast(${config.contrast}) saturate(${config.saturation}) sepia(${sepia}) hue-rotate(${hue}deg) ${extraFilter}`.trim();

  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.filter = 'none';
  ctx.restore();
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement {
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const gctx = c.getContext('2d');
  if (gctx) {
    const imgData = gctx.createImageData(128, 128);
    const r = mulberry32(1337);
    for (let i = 0; i < imgData.data.length; i += 4) {
      const v = Math.floor(110 + r() * 36);
      imgData.data[i] = v;
      imgData.data[i + 1] = v - 2;
      imgData.data[i + 2] = v - 6;
      imgData.data[i + 3] = 28;
    }
    gctx.putImageData(imgData, 0, 0);
  }
  cachedGrainCanvas = c;
  return c;
}

/**
 * Stage 2 helper: Builds an alpha mask canvas from SubjectAnalysis aligned to the target rect.
 */
function buildSubjectMaskCanvas(
  analysis: SubjectAnalysis,
  targetW: number,
  targetH: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  config: PortraitConfig
): HTMLCanvasElement {
  const small = document.createElement('canvas');
  small.width = analysis.maskWidth;
  small.height = analysis.maskHeight;
  const sctx = small.getContext('2d');
  if (sctx) {
    const imgData = sctx.createImageData(analysis.maskWidth, analysis.maskHeight);
    for (let i = 0; i < analysis.maskAlpha.length; i++) {
      const off = i * 4;
      imgData.data[off] = 255;
      imgData.data[off + 1] = 255;
      imgData.data[off + 2] = 255;
      imgData.data[off + 3] = analysis.maskAlpha[i];
    }
    sctx.putImageData(imgData, 0, 0);
  }

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const octx = out.getContext('2d');
  if (octx) {
    octx.filter = `blur(${Math.max(4, Math.round(targetW * 0.014))}px)`;
    const cx = rx + rw * (0.5 + config.subjectOffsetX);
    const cy = ry + rh * (0.5 + config.subjectOffsetY);
    const drawW = rw * config.subjectScale;
    const drawH = rh * config.subjectScale;
    octx.drawImage(small, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
    octx.filter = 'none';
  }
  small.width = 0;
  small.height = 0;
  return out;
}

function drawBotanicalPoppy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  R: number,
  rot: number,
  seed: number,
  colors: ReturnType<typeof resolvePortraitColors>,
  alpha = 1,
  petalVar = 0.6
) {
  if (R <= 1 || alpha <= 0.01) return;
  const r = mulberry32(seed);
  const p1 = r() * Math.PI * 2;
  const p2 = r() * Math.PI * 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);

  const petals = [
    { cx: -0.42, cy: -0.24, rx: 0.6, ry: 0.56, r: -0.4 },
    { cx: 0.44, cy: -0.22, rx: 0.6, ry: 0.56, r: 0.4 },
    { cx: -0.38, cy: 0.24, rx: 0.6, ry: 0.5, r: 0.3 },
    { cx: 0.4, cy: 0.26, rx: 0.6, ry: 0.5, r: -0.3 },
  ];

  const crinkleMul = 0.7 + petalVar * 0.8;

  petals.forEach((pet, pIdx) => {
    const cp = Math.cos(pet.r);
    const sp = Math.sin(pet.r);
    const pts: Point[] = [];
    for (let i = 0; i < 28; i++) {
      const th = (i / 28) * Math.PI * 2;
      const cr =
        1 +
        crinkleMul *
          (0.045 * Math.sin(5 * th + p1 + pIdx) + 0.03 * Math.sin(9 * th + p2));
      const ex = Math.cos(th) * pet.rx * R * cr;
      const ey = Math.sin(th) * pet.ry * R * cr;
      pts.push({
        x: pet.cx * R + ex * cp - ey * sp,
        y: pet.cy * R + ex * sp + ey * cp,
      });
    }

    ctx.beginPath();
    const n = pts.length;
    ctx.moveTo((pts[n - 1].x + pts[0].x) * 0.5, (pts[n - 1].y + pts[0].y) * 0.5);
    for (let i = 0; i < n; i++) {
      const next = pts[(i + 1) % n];
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + next.x) * 0.5, (pts[i].y + next.y) * 0.5);
    }
    ctx.closePath();
    ctx.fillStyle = colors.flower;
    ctx.fill();

    if (R >= 10) {
      const baseAng = Math.atan2(pet.cy, pet.cx);
      const cDist = Math.hypot(pet.cx, pet.cy) * R;
      [-0.3, 0.05, 0.35].forEach((off) => {
        const ang = baseAng + off;
        const reach = cDist + 0.55 * pet.rx * R;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * reach * 0.3, Math.sin(ang) * reach * 0.3);
        ctx.lineTo(Math.cos(ang) * reach, Math.sin(ang) * reach);
        ctx.strokeStyle = colors.line;
        ctx.lineWidth = Math.max(0.6, 0.028 * R);
        ctx.lineCap = 'round';
        ctx.stroke();
      });
    }
  });

  ctx.fillStyle = colors.core;
  ctx.beginPath();
  ctx.ellipse(0, -0.02 * R, 0.24 * R, 0.21 * R, 0, 0, Math.PI * 2);
  ctx.fill();

  if (R >= 9) {
    for (let i = 0; i < 11; i++) {
      const th = (i / 11) * Math.PI * 2 + p2;
      ctx.beginPath();
      ctx.arc(Math.cos(th) * 0.33 * R, -0.02 * R + Math.sin(th) * 0.33 * R, 0.045 * R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = colors.stem;
  ctx.beginPath();
  ctx.ellipse(0, -0.02 * R, 0.085 * R, 0.075 * R, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCurvedStemAndLeaf(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  strokeW: number,
  colors: ReturnType<typeof resolvePortraitColors>,
  stemAlpha: number,
  hasLeaf: boolean
) {
  if (stemAlpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha *= stemAlpha;
  ctx.strokeStyle = colors.stem;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();

  if (hasLeaf) {
    const mx = 0.25 * x0 + 0.5 * cx + 0.25 * x1;
    const my = 0.25 * y0 + 0.5 * cy + 0.25 * y1;
    const ang = Math.atan2(y1 - y0, x1 - x0) + 0.7;
    const len = Math.hypot(x1 - x0, y1 - y0) * 0.26;
    ctx.fillStyle = colors.stem;
    ctx.beginPath();
    ctx.ellipse(
      mx + Math.cos(ang) * len * 0.5,
      my + Math.sin(ang) * len * 0.5,
      len * 0.55,
      len * 0.18,
      ang,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawFloatingPetals(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: PortraitConfig,
  colors: ReturnType<typeof resolvePortraitColors>,
  analysis?: SubjectAnalysis | null
) {
  if (config.floatingPetals <= 0.02) return;
  const count = Math.round(18 * config.floatingPetals * config.flowerDensity);
  const r = mulberry32((config.seed + 777) >>> 0);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const nx = r();
    const ny = r();
    if (
      config.protectSubject &&
      analysis &&
      isPointProtected(nx, ny, analysis, config.subjectScale * 0.85, config.subjectOffsetX, config.subjectOffsetY)
    ) {
      continue;
    }
    const rx = (8 + r() * 14) * config.flowerSize;
    const ry = rx * (0.55 + r() * 0.25);
    const rot = r() * Math.PI * 2;
    ctx.globalAlpha = (0.35 + r() * 0.45) * config.botanicalIntensity;
    ctx.fillStyle = colors.flower;
    ctx.beginPath();
    ctx.ellipse(nx * W, ny * H, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function renderOriginalPhoto(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  config: PortraitConfig
) {
  const { width: W, height: H } = getPortraitDimensions(config.layout);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#111110';
  ctx.fillRect(0, 0, W, H);
  drawTransformedPhoto(ctx, img, 0, 0, W, H, config);
}

/**
 * 8-Stage Layered Botanical Transformation Engine.
 */
export function renderPortraitArtwork(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  config: PortraitConfig,
  renderScale = 1,
  subjectAnalysis?: SubjectAnalysis | null
) {
  const { width: W, height: H } = getPortraitDimensions(config.layout);
  const targetW = Math.round(W * renderScale);
  const targetH = Math.round(H * renderScale);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);

  const colors = resolvePortraitColors(config);
  const strength = config.transformStrength;
  const botIntensity = config.botanicalIntensity;

  const isEditorial = config.style === 'editorial-bloom';
  const isPressed = config.style === 'pressed-memories';
  const isWatercolor = config.style === 'watercolor-bloom';
  const isMidnight = config.style === 'midnight-garden';
  const isDouble = config.style === 'double-exposure';
  const isDream = config.style === 'poppy-dream';

  const bgCol =
    config.colorMode === 'original'
      ? isPressed
        ? '#EFE6D5'
        : isWatercolor
          ? '#F6F1E8'
          : isEditorial
            ? '#F3EFE7'
            : isMidnight
              ? '#080A0F'
              : '#1C1C1B'
      : colors.bg;

  const textCol =
    config.textColor ||
    (config.colorMode === 'original'
      ? isPressed || isWatercolor || isEditorial
        ? '#1E1B18'
        : '#F4EFE6'
      : colors.text);

  const pad = isEditorial
    ? Math.max(0.09, config.margins * 1.4)
    : isPressed
      ? Math.max(0.07, config.margins)
      : config.margins * 0.5;
  const rx = W * pad;
  const ry = H * pad;
  const rw = W * (1 - pad * 2);
  const rh = H * (isEditorial ? 1 - pad * 2.5 : 1 - pad * 2);

  // STAGE 3: Background Composition
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = bgCol;
  ctx.fillRect(0, 0, W, H);

  // STAGE 1: Original Image Processing (into offscreen photo buffer)
  const photoCanvas = document.createElement('canvas');
  photoCanvas.width = targetW;
  photoCanvas.height = targetH;
  const pctx = photoCanvas.getContext('2d');
  if (pctx) {
    pctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    if (isDouble) {
      drawTransformedPhoto(
        pctx,
        img,
        rx,
        ry,
        rw,
        rh,
        config,
        `grayscale(${0.68 * strength}) contrast(${1 + 0.32 * strength})`
      );
    } else if (isWatercolor) {
      drawTransformedPhoto(
        pctx,
        img,
        rx,
        ry,
        rw,
        rh,
        config,
        `blur(${(2.4 * strength).toFixed(1)}px) saturate(${1 + 0.22 * strength})`
      );
      pctx.save();
      pctx.globalAlpha = 1 - 0.52 * strength;
      drawTransformedPhoto(pctx, img, rx, ry, rw, rh, config);
      pctx.restore();
    } else if (isPressed) {
      drawTransformedPhoto(
        pctx,
        img,
        rx,
        ry,
        rw,
        rh,
        config,
        `sepia(${0.44 * strength}) contrast(${1 - 0.08 * strength}) saturate(${1 - 0.25 * strength})`
      );
    } else if (isMidnight) {
      drawTransformedPhoto(
        pctx,
        img,
        rx,
        ry,
        rw,
        rh,
        config,
        `contrast(${1 + 0.24 * strength}) brightness(${1 - 0.1 * strength})`
      );
    } else {
      drawTransformedPhoto(pctx, img, rx, ry, rw, rh, config);
    }
  }

  // STAGE 2: Subject Mask Processing
  const maskCanvas =
    subjectAnalysis && config.protectSubject
      ? buildSubjectMaskCanvas(subjectAnalysis, targetW, targetH, rx, ry, rw, rh, config)
      : null;

  // STAGE 5 helper: Flower placement (supports behind-subject & around-subject with facial protection)
  const drawFlowersLayer = (layerKind: 'behind' | 'front') => {
    if (botIntensity <= 0.02) return;
    const r = mulberry32((config.seed + (layerKind === 'behind' ? 19 : 0)) >>> 0);
    const baseR = Math.min(W, H) * 0.065 * config.flowerSize;
    const totalCount = Math.round((isEditorial ? 7 : 15) * config.flowerDensity);

    for (let i = 0; i < totalCount; i++) {
      const isBackFlower = config.flowerPlacement === 'behind' || i % 3 === 0;
      if (layerKind === 'behind' && !isBackFlower) continue;
      if (layerKind === 'front' && isBackFlower && config.flowerPlacement === 'behind') continue;

      let fx = W * 0.5;
      let fy = H * 0.5;
      let sx = W * 0.5;
      let sy = H + 20;

      if (config.flowerPlacement === 'crown') {
        const u = (i + 0.5) / totalCount;
        const cx = subjectAnalysis ? subjectAnalysis.centerX + config.subjectOffsetX : 0.5;
        const cy = subjectAnalysis ? subjectAnalysis.centerY + config.subjectOffsetY : 0.4;
        fx = W * clamp(cx - 0.28 + u * 0.56, 0.1, 0.9) + (r() - 0.5) * W * 0.04;
        fy = H * clamp(cy - 0.26 - Math.sin(u * Math.PI) * 0.06, 0.08, 0.6) + (r() - 0.5) * H * 0.04;
        sx = fx + (r() - 0.5) * W * 0.08;
        sy = ry;
      } else if (config.flowerPlacement === 'frame') {
        const side = i % 4;
        if (side === 0) {
          fx = rx + (r() - 0.3) * W * 0.06;
          fy = ry + r() * rh;
        } else if (side === 1) {
          fx = rx + rw + (r() - 0.7) * W * 0.06;
          fy = ry + r() * rh;
        } else if (side === 2) {
          fx = rx + r() * rw;
          fy = ry + (r() - 0.3) * H * 0.06;
        } else {
          fx = rx + r() * rw;
          fy = ry + rh + (r() - 0.7) * H * 0.06;
        }
        sx = fx < W * 0.5 ? rx - 10 : rx + rw + 10;
        sy = fy + H * 0.12;
      } else if (config.flowerPlacement === 'overlay') {
        fx = W * (0.12 + r() * 0.76);
        fy = H * (0.12 + r() * 0.76);
        sx = fx + (r() - 0.5) * W * 0.15;
        sy = H;
      } else {
        // 'around' or 'behind' — organic halo around subject center
        const cx = subjectAnalysis ? subjectAnalysis.centerX + config.subjectOffsetX : 0.5;
        const cy = subjectAnalysis ? subjectAnalysis.centerY + config.subjectOffsetY : 0.48;
        const ang = (i / totalCount) * Math.PI * 2 + (r() - 0.5) * 0.35;
        const radX = W * (0.34 + r() * 0.12) * (config.protectSubject ? config.subjectScale : 1);
        const radY = H * (0.34 + r() * 0.12) * (config.protectSubject ? config.subjectScale : 1);
        fx = clamp(W * cx + Math.cos(ang) * radX, W * 0.06, W * 0.94);
        fy = clamp(H * cy + Math.sin(ang) * radY, H * 0.06, H * 0.94);
        sx = fx < W * 0.5 ? 0 : W;
        sy = fy + H * 0.16;
      }

      // Protect important facial features from foreground flowers
      if (
        layerKind === 'front' &&
        config.protectSubject &&
        config.flowerPlacement !== 'overlay' &&
        subjectAnalysis &&
        isPointProtected(
          fx / W,
          fy / H,
          subjectAnalysis,
          config.subjectScale,
          config.subjectOffsetX,
          config.subjectOffsetY
        )
      ) {
        continue;
      }

      const R = baseR * (0.68 + r() * 0.55);
      const cx = lerp(sx, fx, 0.5) + (r() - 0.5) * W * 0.08;
      const cy = lerp(sy, fy, 0.5) - H * 0.06;

      drawCurvedStemAndLeaf(
        ctx,
        sx,
        sy,
        fx,
        fy,
        cx,
        cy,
        Math.max(1.8, Math.min(W, H) * 0.004),
        colors,
        config.stemVisibility * botIntensity,
        r() < 0.75
      );

      const alpha = (isDouble ? 0.76 : isWatercolor ? 0.86 : 0.95) * botIntensity;
      drawBotanicalPoppy(ctx, fx, fy, R, (r() - 0.5) * 0.9, config.seed + i * 97, colors, alpha, config.petalVariation);
    }
  };

  // Composite base photo + behind-subject botanical layer
  if (maskCanvas && (isDream || isMidnight || config.flowerPlacement === 'behind')) {
    // Draw dimmed/atmospheric full photo, then behind-subject flowers, then sharp masked subject
    ctx.save();
    ctx.globalAlpha = isMidnight ? 0.65 : 0.82;
    ctx.drawImage(photoCanvas, 0, 0, W, H);
    ctx.restore();

    drawFlowersLayer('behind');

    // Composite masked subject cleanly over behind-flowers
    const maskedSubj = document.createElement('canvas');
    maskedSubj.width = targetW;
    maskedSubj.height = targetH;
    const mctx = maskedSubj.getContext('2d');
    if (mctx) {
      mctx.drawImage(photoCanvas, 0, 0);
      mctx.globalCompositeOperation = 'destination-in';
      mctx.drawImage(maskCanvas, 0, 0);
      ctx.drawImage(maskedSubj, 0, 0, W, H);
    }
    maskedSubj.width = 0;
    maskedSubj.height = 0;
  } else {
    ctx.drawImage(photoCanvas, 0, 0, W, H);
    drawFlowersLayer('behind');
  }

  photoCanvas.width = 0;
  photoCanvas.height = 0;
  if (maskCanvas) {
    maskCanvas.width = 0;
    maskCanvas.height = 0;
  }

  // STAGE 4: Botanical Texture Generation
  if (isDouble && strength > 0.05) {
    const botLayer = document.createElement('canvas');
    botLayer.width = targetW;
    botLayer.height = targetH;
    const bctx = botLayer.getContext('2d');
    if (bctx) {
      bctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
      const r = mulberry32((config.seed + 101) >>> 0);
      const count = Math.round(14 * config.flowerDensity);
      for (let i = 0; i < count; i++) {
        const px = W * (0.15 + r() * 0.7);
        const py = H * (0.15 + r() * 0.7);
        const R = Math.min(W, H) * (0.06 + r() * 0.09) * config.flowerSize;
        drawBotanicalPoppy(bctx, px, py, R, r() - 0.5, config.seed + i * 31, colors, 0.75, config.petalVariation);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.65 * strength * botIntensity;
      ctx.drawImage(botLayer, 0, 0, W, H);
      ctx.restore();
    }
    botLayer.width = 0;
    botLayer.height = 0;
  }

  if (isPressed || isWatercolor) {
    const grain = getGrainCanvas();
    const pat = ctx.createPattern(grain, 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalAlpha = (isPressed ? 0.85 : 0.65) * strength;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  // STAGE 7: Typography ("Photo + Words = Living Artwork")
  const drawWordsAndLetterStems = () => {
    const words = config.words.trim();
    if (!words) return;

    const r = mulberry32((config.seed + 333) >>> 0);
    let wSeed = (r() * 0xffffffff) >>> 0;
    let idxInWord = 0;

    const pLetters: LetterNode[] = [];
    for (const ch of words) {
      const isSp = ch === ' ' || ch === '\n';
      pLetters.push({
        id: allocId(),
        ch,
        wordSeed: wSeed,
        indexInWord: idxInWord,
        isFirstInWord: !isSp && idxInWord === 0,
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
      if (isSp) {
        wSeed = (r() * 0xffffffff) >>> 0;
        idxInWord = 0;
      } else {
        idxInWord++;
      }
    }

    const gCfg: GardenConfig = {
      ...DEFAULT_GARDEN_CONFIG,
      density: config.flowerDensity * 0.85,
      flowerSize: config.flowerSize * 0.85,
      stemLength: 0.85,
      petalVariation: config.petalVariation,
      fontSizeScale: 0.42 * config.textSize,
      textAlign: config.textAlign,
    };

    const layout = computeLayout(pLetters, W, H, false, {
      fontSizeScale: gCfg.fontSizeScale,
      textAlign: config.textAlign,
      textPosition: config.textPosition,
      margins: 0.08,
    });

    pLetters.forEach((l) => {
      const pos = layout.positions.get(l.id);
      if (pos) {
        l.tx = pos.tx;
        l.ty = pos.ty;
        l.tw = pos.tw;
        l.cx = pos.tx;
        l.cy = pos.ty;
        l.cw = pos.tw;
      }
    });

    pLetters.forEach((l, i) => {
      if (l.ch === ' ' || l.ch === '\n') return;
      const prev = i > 0 ? pLetters[i - 1] : null;
      const wS = l.tw / Math.max(1, layout.S);
      const prevOff = prev ? (prev.tx - l.tx) / Math.max(1, layout.S) : 0;
      l.garden = generateLetterGarden(l, prev, wS, prevOff, gCfg);
    });

    const pal = {
      name: colors.label,
      bg: bgCol,
      flower: colors.flower,
      stem: colors.stem,
      flowerLine: colors.line,
      type: textCol,
      core: colors.core,
    };

    const bk = createCanvasBackend(ctx);
    bk.drawLetter = (ch, x, y, sz, col) => {
      ctx.fillStyle = col;
      ctx.font = `${config.textWeight} ${sz}px ${getFontFamily(config.font)}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(ch, x, y);
    };

    ctx.save();
    if (config.layerOrder === 'blended') ctx.globalAlpha = 0.88;
    renderScene(bk, {
      W,
      H,
      pal,
      S: layout.S,
      now: 10000,
      boilFrame: 0,
      noBoil: true,
      transparentBg: true,
      isReducedMotion: true,
      letterStates: pLetters.map((l, idx) => ({
        letter: l,
        cx: l.cx,
        cy: l.cy,
        S: layout.S,
        elapsedMs: 10000,
        witherScale: 1,
        birthT: -1,
        leanX: 0,
        leanY: 0,
        faceX: 0,
        faceY: 0,
        isLastInWord: idx === pLetters.length - 1,
        cutElapsedMs: -1,
        tendrilMaxFrac: 1,
        showLetter: true,
      })),
      extraPoppies: [],
      extraButterflies: [],
      lightDisc: null,
      showCaret: false,
      caretPos: { x: 0, y: 0 },
      caretH: 0,
      caretW: 0,
    });
    ctx.restore();
  };

  // STAGE 6: Foreground Decoration + STAGE 7: Typography ordering
  if (config.layerOrder === 'text-over') {
    drawFlowersLayer('front');
    drawFloatingPetals(ctx, W, H, config, colors, subjectAnalysis);
    drawWordsAndLetterStems();
  } else {
    drawWordsAndLetterStems();
    drawFlowersLayer('front');
    drawFloatingPetals(ctx, W, H, config, colors, subjectAnalysis);
  }

  // STAGE 8: Final Color Grading & Framing
  if (isDream && strength > 0.05) {
    ctx.save();
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.4, W * 0.1, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
    grad.addColorStop(0, 'rgba(255, 220, 200, 0.04)');
    grad.addColorStop(1, `rgba(217, 96, 58, ${(0.28 * strength).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (isMidnight) {
    ctx.save();
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.42, W * 0.14, W * 0.5, H * 0.5, Math.max(W, H) * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.65, `rgba(8,10,15,${(0.45 * strength).toFixed(2)})`);
    vig.addColorStop(1, `rgba(5,6,9,${(0.92 * strength).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    const pr = mulberry32((config.seed + 505) >>> 0);
    const pCount = Math.round(36 * config.floatingPetals + 10);
    for (let i = 0; i < pCount; i++) {
      ctx.fillStyle = colors.line;
      ctx.globalAlpha = (0.15 + pr() * 0.45) * strength;
      ctx.beginPath();
      ctx.arc(pr() * W, pr() * H, 1.5 + pr() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (isEditorial) {
    ctx.save();
    ctx.strokeStyle = textCol;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = Math.max(1.5, W * 0.002);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }
}
