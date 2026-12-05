import { resolvePalette } from '../data/palettes';
import type { GardenConfig, PosterConfig } from '../types/garden';
import {
  getPosterDimensions,
  getPresetDuration,
  hasVisiblePhotoLayer,
  type PosterGardenData,
  renderPosterComposition,
  renderPosterFrame,
} from './poster';
import {
  createCanvasBackend,
  createSvgBackend,
  renderScene,
  type SceneRenderOpts,
} from './renderer';
import { buildStoredZip, slugifyWords } from './zip';
export { buildStoredZip, slugifyWords };

function validateBlob(blob: Blob | null, label: string): Blob {
  if (!blob || blob.size === 0) {
    throw new Error(`Export failed: generated ${label} is empty.`);
  }
  return blob;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportScenePng(
  opts: SceneRenderOpts,
  scale = 2,
  filename = 'letterbloom.png'
): Promise<Blob> {
  const off = document.createElement('canvas');
  off.width = Math.round(opts.W * scale);
  off.height = Math.round(opts.H * scale);
  const octx = off.getContext('2d');
  if (!octx) throw new Error('Canvas 2D context unavailable');
  octx.setTransform(scale, 0, 0, scale, 0, 0);
  renderScene(createCanvasBackend(octx), { ...opts, showCaret: false });

  const blob = await new Promise<Blob | null>((resolve) => off.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Failed to encode PNG image');
  downloadBlob(blob, filename);
  return blob;
}

export function exportSceneSvg(opts: SceneRenderOpts, filename = 'letterbloom.svg'): Blob {
  const svgBk = createSvgBackend(opts.W, opts.H, opts.transparentBg ? null : opts.pal.bg);
  renderScene(svgBk, { ...opts, showCaret: false });
  const blob = new Blob([svgBk.toSvgString()], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, filename);
  return blob;
}

export async function exportPosterPng(
  garden: PosterGardenData,
  config: GardenConfig,
  tMs: number,
  options: { scale?: number; transparentBg?: boolean; words?: string }
): Promise<Blob> {
  const scale = options.scale ?? 1;
  const off = document.createElement('canvas');
  off.width = Math.round(garden.W * scale);
  off.height = Math.round(garden.H * scale);
  const octx = off.getContext('2d');
  if (!octx) throw new Error('Canvas 2D context unavailable');
  octx.setTransform(scale, 0, 0, scale, 0, 0);
  renderPosterFrame(createCanvasBackend(octx), garden, config, tMs, {
    transparentBg: options.transparentBg,
  });
  const blob = await new Promise<Blob | null>((resolve) => off.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Failed to encode poster PNG');
  const slug = slugifyWords(options.words || 'poster');
  downloadBlob(blob, `letterbloom-${slug}-${off.width}x${off.height}.png`);
  return blob;
}

export function exportPosterSvg(
  garden: PosterGardenData,
  config: GardenConfig,
  tMs: number,
  options: { transparentBg?: boolean; words?: string }
): Blob {
  const pal = resolvePalette(config);
  const svgBk = createSvgBackend(garden.W, garden.H, options.transparentBg ? null : pal.bg);
  renderPosterFrame(svgBk, garden, config, tMs, { transparentBg: options.transparentBg });
  const blob = new Blob([svgBk.toSvgString()], { type: 'image/svg+xml;charset=utf-8' });
  const slug = slugifyWords(options.words || 'poster');
  downloadBlob(blob, `letterbloom-${slug}.svg`);
  return blob;
}

export async function exportPosterVideo(
  garden: PosterGardenData,
  config: GardenConfig,
  options: {
    fps?: number;
    qualityMbps?: number;
    words?: string;
    onProgress?: (frame: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<{ blob: Blob; ext: string; totalFrames: number }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export (MediaRecorder) is not supported in this browser.');
  }

  const fps = options.fps ?? 30;
  const durationMs = getPresetDuration(config);
  const totalFrames = Math.max(15, Math.round((durationMs / 1000) * fps));
  const bitrate = (options.qualityMbps ?? 14) * 1_000_000;

  const off = document.createElement('canvas');
  off.width = garden.W;
  off.height = garden.H;
  const octx = off.getContext('2d');
  if (!octx) throw new Error('Canvas 2D context unavailable');

  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) {
    throw new Error('No supported MP4 or WebM video codec found in this browser.');
  }
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';

  const stream = off.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      if (options.signal?.aborted) {
        reject(new DOMException('Export cancelled', 'AbortError'));
      } else {
        resolve(new Blob(chunks, { type: mime }));
      }
    };
    recorder.onerror = () => reject(new Error('MediaRecorder encoding error'));
  });

  recorder.start();
  const bk = createCanvasBackend(octx);

  for (let f = 0; f < totalFrames; f++) {
    if (options.signal?.aborted) {
      recorder.stop();
      throw new DOMException('Export cancelled', 'AbortError');
    }
    renderPosterFrame(bk, garden, config, (f / fps) * 1000);
    if (track && typeof track.requestFrame === 'function') {
      track.requestFrame();
    }
    options.onProgress?.(f + 1, totalFrames);
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }

  recorder.stop();
  const blob = await donePromise;
  const slug = slugifyWords(options.words || 'poster');
  downloadBlob(blob, `letterbloom-${slug}-${config.motionPreset}.${ext}`);
  return { blob, ext, totalFrames };
}

export async function exportPosterFramesZip(
  garden: PosterGardenData,
  config: GardenConfig,
  options: {
    fps?: number;
    transparentBg?: boolean;
    words?: string;
    onProgress?: (frame: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<number> {
  const fps = options.fps ?? 30;
  const durationMs = getPresetDuration(config);
  const totalFrames = Math.max(15, Math.round((durationMs / 1000) * fps));

  const off = document.createElement('canvas');
  off.width = garden.W;
  off.height = garden.H;
  const octx = off.getContext('2d');
  if (!octx) throw new Error('Canvas 2D context unavailable');
  const bk = createCanvasBackend(octx);

  const files: Array<{ name: string; data: Uint8Array }> = [];
  for (let f = 0; f < totalFrames; f++) {
    if (options.signal?.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }
    renderPosterFrame(bk, garden, config, (f / fps) * 1000, {
      transparentBg: options.transparentBg,
    });
    const blob = await new Promise<Blob | null>((r) => off.toBlob(r, 'image/png'));
    if (!blob) throw new Error(`Failed to encode frame ${f + 1}`);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const num = String(f + 1).padStart(4, '0');
    files.push({ name: `frame-${num}.png`, data: buf });
    options.onProgress?.(f + 1, totalFrames);
    await new Promise((r) => setTimeout(r, 0));
  }

  const zipBlob = buildStoredZip(files);
  const slug = slugifyWords(options.words || 'poster');
  downloadBlob(zipBlob, `letterbloom-${slug}-${config.motionPreset}-frames.zip`);
  return totalFrames;
}

export async function exportPosterCompositionRaster(
  posterConfig: PosterConfig,
  gardenConfig: GardenConfig,
  tMs: number,
  options: {
    format: 'png' | 'jpeg';
    scale?: number;
    quality?: number;
    transparentBg?: boolean;
    photoCache?: Map<string, HTMLImageElement>;
  }
): Promise<Blob> {
  const scale = options.scale ?? 1;
  const dims = getPosterDimensions(posterConfig);
  const off = document.createElement('canvas');
  off.width = Math.round(dims.width * scale);
  off.height = Math.round(dims.height * scale);
  try {
    const octx = off.getContext('2d');
    if (!octx) throw new Error('Canvas 2D context unavailable');
    octx.setTransform(scale, 0, 0, scale, 0, 0);
    renderPosterComposition(createCanvasBackend(octx), posterConfig, gardenConfig, tMs, {
      transparentBg: options.format === 'png' && options.transparentBg,
      photoCache: options.photoCache,
    });
    const mime = options.format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const rawBlob = await new Promise<Blob | null>((resolve) =>
      off.toBlob(resolve, mime, options.format === 'jpeg' ? (options.quality ?? 0.92) : undefined)
    );
    const blob = validateBlob(rawBlob, options.format.toUpperCase());
    const slug = slugifyWords(posterConfig.words || 'poster');
    downloadBlob(blob, `letterbloom-${slug}-${off.width}x${off.height}.${options.format}`);
    return blob;
  } finally {
    off.width = 0;
    off.height = 0;
  }
}

export function exportPosterCompositionSvg(
  posterConfig: PosterConfig,
  gardenConfig: GardenConfig,
  tMs: number,
  options: { transparentBg?: boolean }
): Blob {
  if (hasVisiblePhotoLayer(posterConfig)) {
    throw new Error('SVG export is unavailable while a raster Photo layer is visible. Hide the photo layer or export PNG/JPEG.');
  }
  const dims = getPosterDimensions(posterConfig);
  const pal = resolvePalette(gardenConfig);
  const bg = posterConfig.bgColor || pal.bg;
  const svgBk = createSvgBackend(dims.width, dims.height, options.transparentBg ? null : bg);
  renderPosterComposition(svgBk, posterConfig, gardenConfig, tMs, {
    transparentBg: options.transparentBg,
  });
  const blob = validateBlob(
    new Blob([svgBk.toSvgString()], { type: 'image/svg+xml;charset=utf-8' }),
    'SVG'
  );
  const slug = slugifyWords(posterConfig.words || 'poster');
  downloadBlob(blob, `letterbloom-${slug}.svg`);
  return blob;
}

export async function exportPosterCompositionVideo(
  posterConfig: PosterConfig,
  gardenConfig: GardenConfig,
  options: {
    fps?: number;
    qualityMbps?: number;
    photoCache?: Map<string, HTMLImageElement>;
    onProgress?: (frame: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<{ blob: Blob; ext: string; totalFrames: number }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export (MediaRecorder) is not supported in this browser.');
  }
  const dims = getPosterDimensions(posterConfig);
  const fps = options.fps ?? 30;
  const durationMs = getPresetDuration(gardenConfig);
  const totalFrames = Math.max(15, Math.round((durationMs / 1000) * fps));
  const bitrate = (options.qualityMbps ?? 14) * 1_000_000;

  const off = document.createElement('canvas');
  off.width = dims.width;
  off.height = dims.height;
  const octx = off.getContext('2d');
  if (!octx) throw new Error('Canvas 2D context unavailable');

  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) {
    throw new Error('No supported MP4 or WebM video codec found in this browser.');
  }
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';

  const stream = off.captureStream(0);
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      if (options.signal?.aborted) {
        reject(new DOMException('Export cancelled', 'AbortError'));
      } else {
        resolve(new Blob(chunks, { type: mime }));
      }
    };
    recorder.onerror = () => reject(new Error('MediaRecorder encoding error'));
  });

  const gardenCache = new Map<number, PosterGardenData>();
  try {
    recorder.start();
    const bk = createCanvasBackend(octx);

    for (let f = 0; f < totalFrames; f++) {
      if (options.signal?.aborted) {
        recorder.stop();
        throw new DOMException('Export cancelled', 'AbortError');
      }
      renderPosterComposition(bk, posterConfig, gardenConfig, (f / fps) * 1000, {
        gardenCache,
        photoCache: options.photoCache,
      });
      if (track && typeof track.requestFrame === 'function') {
        track.requestFrame();
      }
      options.onProgress?.(f + 1, totalFrames);
      await new Promise((r) => setTimeout(r, 1000 / fps));
    }

    recorder.stop();
    const blob = validateBlob(await donePromise, ext.toUpperCase());
    const slug = slugifyWords(posterConfig.words || 'poster');
    downloadBlob(blob, `letterbloom-${slug}-${gardenConfig.motionPreset}.${ext}`);
    return { blob, ext, totalFrames };
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    off.width = 0;
    off.height = 0;
  }
}

export async function exportPosterCompositionFramesZip(
  posterConfig: PosterConfig,
  gardenConfig: GardenConfig,
  options: {
    fps?: number;
    transparentBg?: boolean;
    photoCache?: Map<string, HTMLImageElement>;
    onProgress?: (frame: number, total: number) => void;
    signal?: AbortSignal;
  }
): Promise<number> {
  const dims = getPosterDimensions(posterConfig);
  const fps = options.fps ?? 30;
  const durationMs = getPresetDuration(gardenConfig);
  const totalFrames = Math.max(15, Math.round((durationMs / 1000) * fps));

  const off = document.createElement('canvas');
  off.width = dims.width;
  off.height = dims.height;
  const octx = off.getContext('2d');
  if (!octx) throw new Error('Canvas 2D context unavailable');
  const bk = createCanvasBackend(octx);
  const gardenCache = new Map<number, PosterGardenData>();

  try {
    const files: Array<{ name: string; data: Uint8Array }> = [];
    for (let f = 0; f < totalFrames; f++) {
      if (options.signal?.aborted) {
        throw new DOMException('Export cancelled', 'AbortError');
      }
      renderPosterComposition(bk, posterConfig, gardenConfig, (f / fps) * 1000, {
        transparentBg: options.transparentBg,
        gardenCache,
        photoCache: options.photoCache,
      });
      const blob = await new Promise<Blob | null>((r) => off.toBlob(r, 'image/png'));
      if (!blob || blob.size === 0) throw new Error(`Failed to encode frame ${f + 1}`);
      const buf = new Uint8Array(await blob.arrayBuffer());
      const num = String(f + 1).padStart(4, '0');
      files.push({ name: `frame-${num}.png`, data: buf });
      options.onProgress?.(f + 1, totalFrames);
      await new Promise((r) => setTimeout(r, 0));
    }

    const zipBlob = validateBlob(buildStoredZip(files), 'ZIP');
    const slug = slugifyWords(posterConfig.words || 'poster');
    downloadBlob(zipBlob, `letterbloom-${slug}-${gardenConfig.motionPreset}-frames.zip`);
    return totalFrames;
  } finally {
    off.width = 0;
    off.height = 0;
  }
}

export async function shareArtwork(
  blob: Blob,
  filename: string,
  title: string,
  text: string
): Promise<'shared' | 'copied'> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ title, text, files: [file] });
    return 'shared';
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
  }
  downloadBlob(blob, filename);
  return 'copied';
}
