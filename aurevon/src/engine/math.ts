export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(id: number, frame: number): number {
  let h = (id * 374761393 + frame * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

export function springScale(tSec: number, freq: number, damp: number): number {
  if (tSec <= 0) return 0;
  if (tSec > 3.5) return 1;
  return 1 - Math.exp(-damp * tSec) * Math.cos(freq * tSec);
}

export function computePhotoDrawSize(
  imgW: number,
  imgH: number,
  W: number,
  H: number,
  fitMode: 'cover' | 'contain' | 'fill',
  scale: number
): { dw: number; dh: number } {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  if (fitMode === 'fill') {
    return { dw: W * scale, dh: H * scale };
  }
  const sc =
    fitMode === 'contain'
      ? Math.min(W / safeW, H / safeH) * scale
      : Math.max(W / safeW, H / safeH) * scale;
  return { dw: safeW * sc, dh: safeH * sc };
}
