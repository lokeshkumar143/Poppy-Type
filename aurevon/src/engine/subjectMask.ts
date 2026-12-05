import { clamp } from './math.ts';

export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SubjectAnalysis {
  method: 'face-detector' | 'saliency-mask' | 'alpha-cutout';
  centerX: number; // 0..1
  centerY: number; // 0..1
  radiusX: number; // 0..1
  radiusY: number; // 0..1
  faceBoxes: NormalizedBox[];
  hasTransparency: boolean;
  maskWidth: number;
  maskHeight: number;
  maskAlpha: Uint8ClampedArray;
}

/**
 * Pure pixel-level saliency & alpha-cutout subject estimator.
 * Works deterministically on any downscaled RGBA buffer (e.g. 128x128).
 */
export function computeSaliencyAnalysis(
  rgba: Uint8ClampedArray,
  w: number,
  h: number
): Omit<SubjectAnalysis, 'faceBoxes' | 'method'> & {
  method: 'saliency-mask' | 'alpha-cutout';
} {
  const n = w * h;
  const lum = new Float32Array(n);
  let transparentPixels = 0;

  for (let i = 0; i < n; i++) {
    const off = i * 4;
    const a = rgba[off + 3];
    if (a < 230) transparentPixels++;
    lum[i] = (0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2]) / 255;
  }

  const hasTransparency = transparentPixels > n * 0.08;
  const maskAlpha = new Uint8ClampedArray(n);

  let sumW = 0;
  let sumX = 0;
  let sumY = 0;

  if (hasTransparency) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const a = rgba[idx * 4 + 3];
        maskAlpha[idx] = a;
        if (a > 32) {
          const wt = a / 255;
          sumW += wt;
          sumX += (x / w) * wt;
          sumY += (y / h) * wt;
        }
      }
    }
    const cx = sumW > 0 ? sumX / sumW : 0.5;
    const cy = sumW > 0 ? sumY / sumW : 0.45;
    return {
      method: 'alpha-cutout',
      centerX: clamp(cx, 0.2, 0.8),
      centerY: clamp(cy, 0.2, 0.8),
      radiusX: 0.26,
      radiusY: 0.32,
      hasTransparency: true,
      maskWidth: w,
      maskHeight: h,
      maskAlpha,
    };
  }

  // Compute Sobel edge energy + center-weighted saliency
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        -lum[(y - 1) * w + (x - 1)] +
        lum[(y - 1) * w + (x + 1)] -
        2 * lum[y * w + (x - 1)] +
        2 * lum[y * w + (x + 1)] -
        lum[(y + 1) * w + (x - 1)] +
        lum[(y + 1) * w + (x + 1)];
      const gy =
        -lum[(y - 1) * w + (x - 1)] -
        2 * lum[(y - 1) * w + x] -
        lum[(y - 1) * w + (x + 1)] +
        lum[(y + 1) * w + (x - 1)] +
        2 * lum[(y + 1) * w + x] +
        lum[(y + 1) * w + (x + 1)];

      const edge = Math.min(1, Math.hypot(gx, gy) * 1.4);
      const dx = (x / w - 0.5) / 0.38;
      const dy = (y / h - 0.44) / 0.44;
      const centerPrior = Math.exp(-0.5 * (dx * dx + dy * dy));

      // Warm skin / subject luminance contrast boost
      const r = rgba[idx * 4];
      const g = rgba[idx * 4 + 1];
      const b = rgba[idx * 4 + 2];
      const skinHint = r > g && g > b && r - b > 18 ? 0.22 : 0;

      const score = clamp(centerPrior * 0.68 + edge * 0.32 + skinHint * centerPrior, 0, 1);
      const alphaVal = Math.round(clamp((score - 0.18) / 0.65, 0, 1) * 255);
      maskAlpha[idx] = alphaVal;

      if (score > 0.35) {
        sumW += score;
        sumX += (x / w) * score;
        sumY += (y / h) * score;
      }
    }
  }

  const cx = sumW > 0 ? sumX / sumW : 0.5;
  const cy = sumW > 0 ? sumY / sumW : 0.44;

  return {
    method: 'saliency-mask',
    centerX: clamp(cx, 0.25, 0.75),
    centerY: clamp(cy, 0.22, 0.72),
    radiusX: 0.24,
    radiusY: 0.30,
    hasTransparency: false,
    maskWidth: w,
    maskHeight: h,
    maskAlpha,
  };
}

/**
 * Checks whether a normalized coordinate (nx, ny) falls inside the protected subject/face zone.
 */
export function isPointProtected(
  nx: number,
  ny: number,
  analysis: SubjectAnalysis,
  subjectScale: number,
  offsetX: number,
  offsetY: number
): boolean {
  const cx = analysis.centerX + offsetX;
  const cy = analysis.centerY + offsetY;
  const rx = Math.max(0.12, analysis.radiusX * subjectScale);
  const ry = Math.max(0.14, analysis.radiusY * subjectScale);

  const dx = (nx - cx) / rx;
  const dy = (ny - cy) / ry;
  if (dx * dx + dy * dy < 1.0) return true;

  for (const box of analysis.faceBoxes) {
    const bx = box.x + offsetX;
    const by = box.y + offsetY;
    const padX = box.width * 0.18 * subjectScale;
    const padY = box.height * 0.18 * subjectScale;
    if (
      nx >= bx - padX &&
      nx <= bx + box.width + padX &&
      ny >= by - padY &&
      ny <= by + box.height + padY
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Runs browser FaceDetector (if available) + saliency mask on an HTMLImageElement.
 */
export async function analyzePortraitSubject(img: HTMLImageElement): Promise<SubjectAnalysis> {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return {
      method: 'saliency-mask',
      centerX: 0.5,
      centerY: 0.44,
      radiusX: 0.24,
      radiusY: 0.30,
      faceBoxes: [],
      hasTransparency: false,
      maskWidth: size,
      maskHeight: size,
      maskAlpha: new Uint8ClampedArray(size * size).fill(255),
    };
  }

  ctx.drawImage(img, 0, 0, size, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  const saliency = computeSaliencyAnalysis(imgData.data, size, size);

  const faceBoxes: NormalizedBox[] = [];
  let method: SubjectAnalysis['method'] = saliency.method;

  const win = window as Window & {
    FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
      detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
    };
  };

  if (typeof win.FaceDetector === 'function') {
    try {
      const detector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 5 });
      const faces = await detector.detect(c);
      if (faces.length > 0) {
        method = 'face-detector';
        let sumX = 0;
        let sumY = 0;
        faces.forEach((f) => {
          const b = f.boundingBox;
          const nb = {
            x: b.x / size,
            y: b.y / size,
            width: b.width / size,
            height: b.height / size,
          };
          faceBoxes.push(nb);
          sumX += nb.x + nb.width * 0.5;
          sumY += nb.y + nb.height * 0.5;
        });
        saliency.centerX = clamp(sumX / faces.length, 0.2, 0.8);
        saliency.centerY = clamp(sumY / faces.length, 0.2, 0.75);
      }
    } catch {
      // FaceDetector failed or unsupported for this image; saliency mask remains active
    }
  }

  c.width = 0;
  c.height = 0;

  return {
    ...saliency,
    method,
    faceBoxes,
  };
}
