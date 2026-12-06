import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Box,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  Redo2,
  RotateCcw,
  Share2,
  Trash2,
  Type,
  Undo2,
  Unlock,
} from 'lucide-react';
import {
  DEFAULT_POSTER_CONFIG,
  ensureContrastPalette,
  FLOWER_SPECIES,
  MOTION_PRESETS,
  PALETTES,
  POSTER_CREATIVE_PRESETS,
  POSTER_FORMATS,
  resolvePalette,
} from '../data/palettes';
import {
  exportPosterCompositionFramesZip,
  exportPosterCompositionRaster,
  exportPosterCompositionSvg,
  exportPosterCompositionVideo,
  shareArtwork,
  slugifyWords,
} from '../engine/export';
import {
  getPosterDimensions,
  getPresetDuration,
  type PosterGardenData,
  renderPosterComposition,
} from '../engine/poster';
import { createCanvasBackend } from '../engine/renderer';
import { useDocumentVisibility } from '../state/useDocumentVisibility';
import type {
  GardenConfig,
  PosterAmbientStyle,
  PosterBackdropStyle,
  PosterConfig,
  PosterFormatId,
  PosterFrameStyle,
  PosterLayer,
  PosterPollinatorMode,
  PosterStampStyle,
  PosterTextLayer,
  TextAlign,
  TextPosition,
} from '../types/garden';
import { ColorWell, ErrorBanner, ExportProgressBar, SliderField } from './ui/Controls';

interface PosterStudioProps {
  posterConfig: PosterConfig;
  onPosterConfigChange: (patch: Partial<PosterConfig>) => void;
  gardenConfig: GardenConfig;
  onGardenConfigChange: (patch: Partial<GardenConfig>) => void;
  onSavePoster: (blobs: { thumbnailBlob: Blob; fullResBlob: Blob }) => Promise<void>;
}

type StudioSubTab = 'design' | 'layers' | 'export';

export function PosterStudio({
  posterConfig,
  onPosterConfigChange,
  gardenConfig,
  onGardenConfigChange,
  onSavePoster,
}: PosterStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const startAtRef = useRef<number>(performance.now());
  const abortRef = useRef<AbortController | null>(null);
  const gardenCacheRef = useRef<Map<number, PosterGardenData>>(new Map());
  const tiltRef = useRef({
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const [is3D, setIs3D] = useState<boolean>(false);
  const [mobileExpanded, setMobileExpanded] = useState<boolean>(false);
  const [subTab, setSubTab] = useState<StudioSubTab>('design');
  const [selectedLayerId, setSelectedLayerId] = useState<string>(
    posterConfig.layers?.[0]?.id || 'layer-botanical-main'
  );
  const [undoStack, setUndoStack] = useState<PosterConfig[]>([]);
  const [redoStack, setRedoStack] = useState<PosterConfig[]>([]);

  const [exportScale, setExportScale] = useState<number>(1);
  const [jpegQuality, setJpegQuality] = useState<number>(0.92);
  const [exportFps, setExportFps] = useState<number>(30);
  const [exportBitrate, setExportBitrate] = useState<number>(14);
  const [transparentBg, setTransparentBg] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ cur: number; total: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const isVisible = useDocumentVisibility();

  const dims = useMemo(() => getPosterDimensions(posterConfig), [posterConfig]);
  const pal = useMemo(() => {
    const base = resolvePalette(gardenConfig);
    return posterConfig.bgColor
      ? ensureContrastPalette(base, posterConfig.bgColor, Boolean(gardenConfig.customType))
      : base;
  }, [gardenConfig, posterConfig.bgColor]);
  const durationMs = getPresetDuration(gardenConfig);
  const layers = posterConfig.layers?.length ? posterConfig.layers : DEFAULT_POSTER_CONFIG.layers;
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || layers[0];

  // Clear garden cache when botanical/typography/words/format change
  useEffect(() => {
    gardenCacheRef.current.clear();
  }, [
    posterConfig.words,
    posterConfig.seed,
    posterConfig.format,
    posterConfig.customWidth,
    posterConfig.customHeight,
    posterConfig.margins,
    posterConfig.textPosition,
    gardenConfig.flowerSpecies,
    gardenConfig.compositionStyle,
    gardenConfig.density,
    gardenConfig.flowerSize,
    gardenConfig.stemLength,
    gardenConfig.petalVariation,
    gardenConfig.textAlign,
    gardenConfig.letterSpacing,
    gardenConfig.fontSizeScale,
  ]);

  useEffect(() => {
    startAtRef.current = performance.now();
  }, [gardenConfig.motionPreset]);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const reduced = systemReduced || gardenConfig.reducedMotionOverride;

    const renderOnce = (now: number) => {
      if (is3D) {
        const t = tiltRef.current;
        t.yaw += (t.targetYaw - t.yaw) * 0.14;
        t.pitch += (t.targetPitch - t.pitch) * 0.14;
        if (stageFrameRef.current) {
          const rotY = (t.yaw * 20).toFixed(2);
          const rotX = (-t.pitch * 16).toFixed(2);
          const sx = (-t.yaw * 28).toFixed(1);
          const sy = (-t.pitch * 24 + 28).toFixed(1);
          stageFrameRef.current.style.transform = `perspective(1200px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale3d(0.96,0.96,0.96)`;
          stageFrameRef.current.style.boxShadow = `${sx}px ${sy}px 64px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.12)`;
        }
        if (sheenRef.current) {
          const gx = 50 + t.yaw * 35;
          const gy = 50 + t.pitch * 35;
          sheenRef.current.style.background = `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 60%)`;
        }
      } else if (stageFrameRef.current) {
        stageFrameRef.current.style.transform = '';
        stageFrameRef.current.style.boxShadow = '';
      }

      renderPosterComposition(
        createCanvasBackend(ctx),
        posterConfig,
        gardenConfig,
        now - startAtRef.current,
        {
          transparentBg,
          isReducedMotion: reduced,
          gardenCache: gardenCacheRef.current,
          view3d: is3D ? { yaw: tiltRef.current.yaw, pitch: tiltRef.current.pitch } : undefined,
        }
      );
    };

    renderOnce(performance.now());
    if (!isVisible || (reduced && !is3D)) return;

    const loop = (now: number) => {
      renderOnce(now);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [posterConfig, gardenConfig, transparentBg, isVisible, is3D]);

  const commitChange = (patch: Partial<PosterConfig>) => {
    setUndoStack((prev) => [...prev.slice(-29), posterConfig]);
    setRedoStack([]);
    onPosterConfigChange(patch);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [posterConfig, ...s]);
    onPosterConfigChange(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setRedoStack((s) => s.slice(1));
    setUndoStack((s) => [...s, posterConfig]);
    onPosterConfigChange(next);
  };

  const handleReset = () => {
    commitChange({
      ...DEFAULT_POSTER_CONFIG,
      words: posterConfig.words,
    });
    setSelectedLayerId(DEFAULT_POSTER_CONFIG.layers[0].id);
    setStatusMsg('Reset poster layout & layers.');
  };

  const updateLayer = (id: string, patch: Partial<PosterLayer>) => {
    const nextLayers = layers.map((l) => (l.id === id ? ({ ...l, ...patch } as PosterLayer) : l));
    commitChange({ layers: nextLayers });
  };

  const moveLayer = (id: string, dir: -1 | 1) => {
    const idx = layers.findIndex((l) => l.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= layers.length) return;
    const next = [...layers];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    commitChange({ layers: next });
  };

  const duplicateLayer = (layer: PosterLayer) => {
    const copy: PosterLayer = {
      ...layer,
      id: `layer-${Date.now()}`,
      name: `${layer.name} copy`,
      x: Math.min(0.4, layer.x + 0.04),
      y: Math.min(0.4, layer.y + 0.04),
      locked: false,
    };
    commitChange({ layers: [...layers, copy] });
    setSelectedLayerId(copy.id);
  };

  const deleteLayer = (id: string) => {
    if (layers.length <= 1) return;
    const next = layers.filter((l) => l.id !== id);
    commitChange({ layers: next });
    if (selectedLayerId === id) setSelectedLayerId(next[0].id);
  };

  const addTextLayer = () => {
    const tLayer: PosterTextLayer = {
      id: `layer-text-${Date.now()}`,
      name: `Text ${layers.filter((l) => l.kind === 'text').length + 1}`,
      kind: 'text',
      visible: true,
      locked: false,
      x: 0,
      y: 0.34,
      scale: 1,
      rotation: 0,
      opacity: 1,
      text: 'Private Gallery',
      fontFamily: 'playfair',
      fontSize: 44,
      fontWeight: 600,
      align: 'center',
      lineHeight: 1.2,
      letterSpacing: 0.04,
      color: null,
    };
    commitChange({ layers: [...layers, tLayer] });
    setSelectedLayerId(tLayer.id);
  };

  const addBotanicalLayer = () => {
    const bLayer: PosterLayer = {
      id: `layer-botanical-${Date.now()}`,
      name: `Botanical ${layers.filter((l) => l.kind === 'botanical').length + 1}`,
      kind: 'botanical',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      scale: 0.85,
      rotation: 0,
      opacity: 0.85,
      seedOffset: Math.floor(Math.random() * 10000),
    };
    commitChange({ layers: [...layers, bLayer] });
    setSelectedLayerId(bLayer.id);
  };

  const cancelExport = () => abortRef.current?.abort();

  const runRasterExport = async (format: 'png' | 'jpeg') => {
    setErrorMsg('');
    setStatusMsg(`Rendering ${format.toUpperCase()}…`);
    try {
      await exportPosterCompositionRaster(
        posterConfig,
        gardenConfig,
        performance.now() - startAtRef.current,
        {
          format,
          scale: exportScale,
          quality: jpegQuality,
          transparentBg,
        }
      );
      setStatusMsg(`Saved ${dims.width * exportScale}×${dims.height * exportScale} ${format.toUpperCase()}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `${format.toUpperCase()} export failed.`);
      setStatusMsg('');
    }
  };

  const runSvgExport = () => {
    setErrorMsg('');
    try {
      exportPosterCompositionSvg(posterConfig, gardenConfig, performance.now() - startAtRef.current, {
        transparentBg,
      });
      setStatusMsg('Saved vector SVG.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'SVG export failed.');
    }
  };

  const runVideoExport = async () => {
    if (isExporting) return;
    setErrorMsg('');
    setStatusMsg('');
    setIsExporting(true);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const res = await exportPosterCompositionVideo(posterConfig, gardenConfig, {
        fps: exportFps,
        qualityMbps: exportBitrate,
        signal: ac.signal,
        onProgress: (cur, total) => setProgress({ cur, total }),
      });
      setStatusMsg(`Saved ${res.ext.toUpperCase()} · ${res.totalFrames} frames.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMsg('Export cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Video export failed.');
      }
    } finally {
      setIsExporting(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const runZipExport = async () => {
    if (isExporting) return;
    setErrorMsg('');
    setStatusMsg('');
    setIsExporting(true);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const total = await exportPosterCompositionFramesZip(posterConfig, gardenConfig, {
        fps: exportFps,
        transparentBg,
        signal: ac.signal,
        onProgress: (cur, tot) => setProgress({ cur, total: tot }),
      });
      setStatusMsg(`Saved ${total} PNG frames (.zip).`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMsg('Export cancelled.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'ZIP export failed.');
      }
    } finally {
      setIsExporting(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setErrorMsg('');
    setStatusMsg('Saving draft to My Garden…');
    const thumbCanvas = document.createElement('canvas');
    try {
      const fullResBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (!fullResBlob) throw new Error('Failed to encode poster artwork.');

      const maxDim = 540;
      const sc = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
      thumbCanvas.width = Math.round(canvas.width * sc);
      thumbCanvas.height = Math.round(canvas.height * sc);
      const tctx = thumbCanvas.getContext('2d');
      if (tctx) tctx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const thumbnailBlob = await new Promise<Blob | null>((r) => thumbCanvas.toBlob(r, 'image/png'));
      if (!thumbnailBlob) throw new Error('Failed to encode poster thumbnail.');

      await onSavePoster({ thumbnailBlob, fullResBlob });
      setStatusMsg('Saved poster draft to My Garden.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save poster draft.');
      setStatusMsg('');
    } finally {
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setErrorMsg('');
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return;
    const slug = slugifyWords(posterConfig.words);
    const desc = `"${posterConfig.words}" — created with Poppy Type (${PALETTES[gardenConfig.paletteIdx].name}, ${gardenConfig.motionPreset})`;
    try {
      const res = await shareArtwork(blob, `letterbloom-${slug}.png`, 'Poppy Type Poster', desc);
      setStatusMsg(res === 'shared' ? 'Shared via system sheet.' : 'Downloaded PNG & copied description.');
    } catch {
      setStatusMsg('Share cancelled.');
    }
  };

  return (
    <div className="h-full bg-[#111110] text-[#EDEDED] font-mono-ui text-xs tracking-[0.03em] flex flex-col md:grid md:grid-cols-[minmax(320px,380px)_1fr] overflow-hidden">
      {/* Left Studio Panel (scrollable bottom half on mobile, left sidebar on desktop) */}
      <aside
        ref={asideRef}
        className="order-2 md:order-1 flex-1 min-h-0 overflow-hidden bg-[#161615] md:border-r border-[#262624] flex flex-col md:pt-24 lg:pt-16"
      >
        <div className="shrink-0 px-5 py-3 md:py-4 border-b border-[#262624] flex items-center justify-between gap-2">
          <div>
            <h1 className="font-playfair font-semibold text-xl leading-tight text-white">
              Poster Studio
            </h1>
            <div className="text-[10px] text-[#8C8C88]">
              {dims.width} × {dims.height} · {(durationMs / 1000).toFixed(1)}s · {layers.length} layer{layers.length === 1 ? '' : 's'}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              title="Undo poster edit"
              aria-label="Undo poster edit"
              className="p-1.5 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              title="Redo poster edit"
              aria-label="Redo poster edit"
              className="p-1.5 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Reset poster"
              aria-label="Reset poster"
              className="p-1.5 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="shrink-0 grid grid-cols-3 border-b border-[#262624] text-[11px]">
          {(
            [
              ['design', 'Design'],
              ['layers', `Layers (${layers.length})`],
              ['export', 'Export'],
            ] as Array<[StudioSubTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`py-2.5 text-center border-b-2 transition-colors ${
                subTab === id
                  ? 'border-white text-white bg-[#1B1B19]'
                  : 'border-transparent text-[#8C8C88] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 pb-12 md:pb-6 space-y-6">
          {subTab === 'design' && (
            <>
              {/* Words & Draft */}
              <section className="space-y-2.5">
                <label htmlFor="poster-words" className="block text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                  BOTANICAL WORDS
                </label>
                <textarea
                  id="poster-words"
                  rows={2}
                  maxLength={60}
                  value={posterConfig.words}
                  onChange={(e) => commitChange({ words: e.target.value })}
                  className="w-full bg-[#0E0E0D] border border-[#2E2E2C] focus:border-white rounded-[10px] px-3 py-2 text-white font-playfair font-semibold text-[20px] leading-snug outline-none resize-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => commitChange({ seed: (Math.random() * 0xffffffff) >>> 0 })}
                    className="px-3.5 py-2 rounded-full border border-[#2E2E2C] text-xs text-[#EDEDED] hover:border-white"
                  >
                    Regrow
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-3.5 py-2 rounded-full border border-[#2E2E2C] text-xs text-[#EDEDED] hover:border-white inline-flex items-center gap-1.5"
                  >
                    <Bookmark className="w-3.5 h-3.5" /> Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="px-3.5 py-2 rounded-full border border-[#2E2E2C] text-xs text-[#EDEDED] hover:border-white inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share
                  </button>
                </div>
              </section>

              {/* Creative Poster Styles */}
              <section className="space-y-3">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">CREATIVE STYLES</div>
                <div className="grid grid-cols-2 gap-2">
                  {POSTER_CREATIVE_PRESETS.map((pr) => {
                    const active =
                      (posterConfig.backdropStyle ?? 'eclipse') === pr.backdropStyle &&
                      (posterConfig.frameStyle ?? 'hairline') === pr.frameStyle &&
                      (posterConfig.ambientStyle ?? 'garland') === pr.ambientStyle &&
                      (posterConfig.stampStyle ?? 'crest') === pr.stampStyle;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() =>
                          commitChange({
                            backdropStyle: pr.backdropStyle,
                            frameStyle: pr.frameStyle,
                            ambientStyle: pr.ambientStyle,
                            stampStyle: pr.stampStyle,
                            showCaption: pr.showCaption,
                          })
                        }
                        aria-pressed={active}
                        className={`text-left px-3 py-2 rounded-[10px] border transition-colors ${
                          active
                            ? 'border-white bg-[#1E1E1C]'
                            : 'border-[#2E2E2C] hover:border-[#666662]'
                        }`}
                      >
                        <div className="text-xs text-white">{pr.label}</div>
                        <div className="text-[10px] text-[#8C8C88]">{pr.description}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[10px] text-[#8C8C88]">
                    Backdrop
                    <select
                      value={posterConfig.backdropStyle ?? 'eclipse'}
                      onChange={(e) =>
                        commitChange({ backdropStyle: e.target.value as PosterBackdropStyle })
                      }
                      className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-[11px]"
                    >
                      <option value="eclipse">Eclipse Halo</option>
                      <option value="arch">Arch Mat</option>
                      <option value="glow">Aura Glow</option>
                      <option value="duotone">Duotone</option>
                      <option value="paper">Archival Paper</option>
                      <option value="vignette">Vignette</option>
                      <option value="solid">Solid</option>
                    </select>
                  </label>
                  <label className="text-[10px] text-[#8C8C88]">
                    Accents
                    <select
                      value={posterConfig.ambientStyle ?? 'garland'}
                      onChange={(e) =>
                        commitChange({ ambientStyle: e.target.value as PosterAmbientStyle })
                      }
                      className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-[11px]"
                    >
                      <option value="garland">Floral Garlands</option>
                      <option value="meadow">Wild Meadow</option>
                      <option value="corners">Corner Vines</option>
                      <option value="constellation">Specimen Grid</option>
                      <option value="petals">Drifting Petals</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                  <label className="text-[10px] text-[#8C8C88]">
                    Frame
                    <select
                      value={posterConfig.frameStyle ?? 'hairline'}
                      onChange={(e) =>
                        commitChange({ frameStyle: e.target.value as PosterFrameStyle })
                      }
                      className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-[11px]"
                    >
                      <option value="hairline">Hairline</option>
                      <option value="editorial">Double Rule</option>
                      <option value="ornate">Ornate</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                  <label className="text-[10px] text-[#8C8C88]">
                    Botanical Seal
                    <select
                      value={posterConfig.stampStyle ?? 'crest'}
                      onChange={(e) =>
                        commitChange({ stampStyle: e.target.value as PosterStampStyle })
                      }
                      className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-[11px]"
                    >
                      <option value="crest">Botanical Crest</option>
                      <option value="wax">Wax Seal</option>
                      <option value="compass">Compass Mark</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                  <label className="text-[10px] text-[#8C8C88] col-span-2">
                    Pollinators (Matches Flower Species)
                    <select
                      value={posterConfig.pollinatorMode ?? 'auto'}
                      onChange={(e) =>
                        commitChange({ pollinatorMode: e.target.value as PosterPollinatorMode })
                      }
                      className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-[11px]"
                    >
                      <option value="auto">Auto (Match Flower Species)</option>
                      <option value="bee">Honey Bees</option>
                      <option value="butterfly">Butterflies</option>
                      <option value="ecosystem">Full Ecosystem (Bee, Butterfly, Dragonfly, Ladybug)</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center justify-between text-[11px] text-[#CFCFC9] cursor-pointer">
                    <span>Exhibition footer caption</span>
                    <input
                      type="checkbox"
                      checked={Boolean(posterConfig.showCaption)}
                      onChange={(e) => commitChange({ showCaption: e.target.checked })}
                      className="accent-white w-4 h-4"
                    />
                  </label>
                  {posterConfig.showCaption && (
                    <input
                      type="text"
                      value={posterConfig.captionText || ''}
                      onChange={(e) => commitChange({ captionText: e.target.value })}
                      placeholder={`BOTANICAL STUDY · ${pal.name.toUpperCase()}`}
                      className="w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-white placeholder:text-[#666662]"
                    />
                  )}
                </div>
              </section>

              {/* Format & Layout */}
              <section className="space-y-2.5">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">FORMAT &amp; LAYOUT</div>
                <div className="grid grid-cols-2 gap-2">
                  {POSTER_FORMATS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => commitChange({ format: f.id as PosterFormatId })}
                      aria-pressed={posterConfig.format === f.id}
                      className={`text-left px-3 py-2 rounded-[10px] border transition-colors ${
                        posterConfig.format === f.id
                          ? 'border-white bg-[#1E1E1C]'
                          : 'border-[#2E2E2C] hover:border-[#666662]'
                      }`}
                    >
                      <div className="text-xs text-white">{f.label}</div>
                      <div className="text-[10px] text-[#8C8C88]">{f.sub}</div>
                    </button>
                  ))}
                </div>

                {posterConfig.format === 'custom' && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="text-[10px] text-[#8C8C88]">
                      Width (px)
                      <input
                        type="number"
                        min={320}
                        max={4096}
                        value={posterConfig.customWidth}
                        onChange={(e) => commitChange({ customWidth: Number(e.target.value) || 1200 })}
                        className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2.5 py-1.5 text-white text-xs"
                      />
                    </label>
                    <label className="text-[10px] text-[#8C8C88]">
                      Height (px)
                      <input
                        type="number"
                        min={320}
                        max={4096}
                        value={posterConfig.customHeight}
                        onChange={(e) => commitChange({ customHeight: Number(e.target.value) || 1500 })}
                        className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2.5 py-1.5 text-white text-xs"
                      />
                    </label>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  {(['top', 'center', 'bottom'] as TextPosition[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => commitChange({ textPosition: pos })}
                      aria-pressed={posterConfig.textPosition === pos}
                      className={`flex-1 py-1.5 rounded-lg border text-[11px] capitalize ${
                        posterConfig.textPosition === pos
                          ? 'border-white bg-[#1E1E1C] text-white'
                          : 'border-[#2E2E2C] text-[#8C8C88]'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>

                <SliderField
                  label="Margins"
                  value={posterConfig.margins}
                  min={0.04}
                  max={0.16}
                  step={0.01}
                  display={`${Math.round(posterConfig.margins * 100)}%`}
                  onChange={(v) => commitChange({ margins: v })}
                />
              </section>

              {/* Motion */}
              <section className="space-y-2.5">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">MOTION</div>
                <div className="grid grid-cols-2 gap-2">
                  {MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onGardenConfigChange({ motionPreset: preset.id })}
                      aria-pressed={gardenConfig.motionPreset === preset.id}
                      className={`text-left px-3 py-2 rounded-[10px] border transition-colors ${
                        gardenConfig.motionPreset === preset.id
                          ? 'border-white bg-[#1E1E1C]'
                          : 'border-[#2E2E2C] hover:border-[#666662]'
                      }`}
                    >
                      <div className="text-xs text-white">{preset.label}</div>
                      <div className="text-[10px] text-[#8C8C88]">{preset.sub}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Flower Species */}
              <section className="space-y-2.5">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">FLOWER SPECIES</div>
                <div className="grid grid-cols-2 gap-2">
                  {FLOWER_SPECIES.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onGardenConfigChange({ flowerSpecies: sp.id })}
                      aria-pressed={gardenConfig.flowerSpecies === sp.id}
                      className={`text-left px-3 py-2 rounded-[10px] border transition-colors ${
                        gardenConfig.flowerSpecies === sp.id
                          ? 'border-white bg-[#1E1E1C]'
                          : 'border-[#2E2E2C] hover:border-[#666662]'
                      }`}
                    >
                      <div className="text-xs text-white">{sp.label}</div>
                      <div className="text-[10px] text-[#8C8C88]">{sp.description}</div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Palette & Background */}
              <section className="space-y-2.5">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">PALETTE &amp; BACKGROUND</div>
                <div className="grid grid-cols-2 gap-2">
                  {PALETTES.map((p, i) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => {
                        onGardenConfigChange({
                          paletteIdx: i,
                          customBg: null,
                          customFlower: null,
                          customType: null,
                        });
                        commitChange({ bgColor: null });
                      }}
                      aria-pressed={gardenConfig.paletteIdx === i && !posterConfig.bgColor}
                      className={`bg-[#111110] border rounded-xl p-1.5 pb-2 flex flex-col gap-1.5 text-left ${
                        gardenConfig.paletteIdx === i && !posterConfig.bgColor
                          ? 'border-white'
                          : 'border-[#2E2E2C]'
                      }`}
                    >
                      <div
                        className="h-9 rounded-[7px] flex items-center justify-between px-2.5"
                        style={{ backgroundColor: p.bg }}
                      >
                        <div className="flex items-center">
                          <span className="w-4 h-4 rounded-full z-10" style={{ backgroundColor: p.flower }} />
                          <span className="w-2.5 h-2.5 rounded-full -ml-1" style={{ backgroundColor: p.stem }} />
                        </div>
                        <span className="font-playfair font-semibold text-base" style={{ color: p.type }}>
                          Aa
                        </span>
                      </div>
                      <span className="px-1 text-[10px] text-[#CFCFC9]">{p.name}</span>
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <ColorWell
                    label="Custom background override"
                    value={posterConfig.bgColor || pal.bg}
                    onChange={(v) => commitChange({ bgColor: v })}
                  />
                  {posterConfig.bgColor && (
                    <button
                      type="button"
                      onClick={() => commitChange({ bgColor: null })}
                      className="text-[10px] text-[#8C8C88] hover:text-white underline underline-offset-2"
                    >
                      Reset to palette background
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          {subTab === 'layers' && (
            <div className="space-y-5">
              {/* Add Layer Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={addTextLayer}
                  className="py-2 px-2 rounded-xl border border-[#2E2E2C] hover:border-white text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <Type className="w-3.5 h-3.5" /> + Text
                </button>
                <button
                  type="button"
                  onClick={addBotanicalLayer}
                  className="py-2 px-2 rounded-xl border border-[#2E2E2C] hover:border-white text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> + Bloom
                </button>
              </div>

              {/* Layer Stack (top-most first visually) */}
              <div className="space-y-1.5">
                {[...layers].reverse().map((l) => {
                  const isSel = l.id === selectedLayer?.id;
                  return (
                    <div
                      key={l.id}
                      onClick={() => setSelectedLayerId(l.id)}
                      className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between gap-2 ${
                        isSel ? 'border-white bg-[#1E1E1C]' : 'border-[#2E2E2C] bg-[#111110]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-white truncate">{l.name}</div>
                        <div className="text-[10px] text-[#8C8C88] uppercase">{l.kind}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => moveLayer(l.id, 1)} aria-label="Move layer up" className="p-1 text-[#8C8C88] hover:text-white">
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => moveLayer(l.id, -1)} aria-label="Move layer down" className="p-1 text-[#8C8C88] hover:text-white">
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => updateLayer(l.id, { visible: !l.visible })} aria-label="Toggle visibility" className="p-1 text-[#8C8C88] hover:text-white">
                          {l.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button type="button" onClick={() => updateLayer(l.id, { locked: !l.locked })} aria-label="Toggle lock" className="p-1 text-[#8C8C88] hover:text-white">
                          {l.locked ? <Lock className="w-3.5 h-3.5 text-[#D9603A]" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <button type="button" onClick={() => duplicateLayer(l)} aria-label="Duplicate layer" className="p-1 text-[#8C8C88] hover:text-white">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {layers.length > 1 && (
                          <button type="button" onClick={() => deleteLayer(l.id)} aria-label="Delete layer" className="p-1 text-[#8C8C88] hover:text-[#E5989B]">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selected Layer Properties */}
              {selectedLayer && (
                <div className="border-t border-[#262624] pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                      Layer Properties
                    </span>
                    {selectedLayer.locked && (
                      <span className="text-[10px] text-[#D9603A]">Locked</span>
                    )}
                  </div>

                  {!selectedLayer.locked && (
                    <>
                      <label className="block space-y-1">
                        <span className="text-[10px] uppercase tracking-[0.06em] text-[#8C8C88]">
                          Layer name
                        </span>
                        <input
                          type="text"
                          value={selectedLayer.name}
                          onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                          className="w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-white"
                        />
                      </label>

                      <SliderField label="Position X" value={selectedLayer.x} min={-0.5} max={0.5} step={0.02} display={`${Math.round(selectedLayer.x * 100)}%`} onChange={(v) => updateLayer(selectedLayer.id, { x: v })} />
                      <SliderField label="Position Y" value={selectedLayer.y} min={-0.5} max={0.5} step={0.02} display={`${Math.round(selectedLayer.y * 100)}%`} onChange={(v) => updateLayer(selectedLayer.id, { y: v })} />
                      <SliderField label="Scale" value={selectedLayer.scale} min={0.3} max={2.5} step={0.05} display={`${Math.round(selectedLayer.scale * 100)}%`} onChange={(v) => updateLayer(selectedLayer.id, { scale: v })} />
                      <SliderField label="Rotation" value={selectedLayer.rotation} min={-180} max={180} step={1} display={`${selectedLayer.rotation}°`} onChange={(v) => updateLayer(selectedLayer.id, { rotation: v })} />
                      <SliderField label="Opacity" value={selectedLayer.opacity} min={0} max={1} step={0.05} display={`${Math.round(selectedLayer.opacity * 100)}%`} onChange={(v) => updateLayer(selectedLayer.id, { opacity: v })} />

                      {selectedLayer.kind === 'text' && (
                        <div className="space-y-3 pt-3 border-t border-[#262624]">
                          <textarea
                            rows={2}
                            value={selectedLayer.text}
                            onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                            className="w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-xl px-3 py-2 text-white font-playfair text-base outline-none resize-none"
                          />
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['playfair', 'instrument', 'mono'] as const).map((ff) => (
                              <button
                                key={ff}
                                type="button"
                                onClick={() => updateLayer(selectedLayer.id, { fontFamily: ff })}
                                className={`py-1.5 rounded-lg border text-[10px] capitalize ${
                                  selectedLayer.fontFamily === ff ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                                }`}
                              >
                                {ff}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['left', 'center', 'right'] as TextAlign[]).map((al) => (
                              <button
                                key={al}
                                type="button"
                                onClick={() => updateLayer(selectedLayer.id, { align: al })}
                                className={`py-1.5 rounded-lg border text-[10px] capitalize ${
                                  selectedLayer.align === al ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                                }`}
                              >
                                {al}
                              </button>
                            ))}
                          </div>
                          <SliderField label="Font size" value={selectedLayer.fontSize} min={16} max={180} step={2} display={`${selectedLayer.fontSize}px`} onChange={(v) => updateLayer(selectedLayer.id, { fontSize: v })} />
                          <SliderField label="Line height" value={selectedLayer.lineHeight} min={0.9} max={2.2} step={0.05} display={selectedLayer.lineHeight.toFixed(2)} onChange={(v) => updateLayer(selectedLayer.id, { lineHeight: v })} />
                          <SliderField label="Letter spacing" value={selectedLayer.letterSpacing} min={-0.05} max={0.3} step={0.01} display={`${selectedLayer.letterSpacing.toFixed(2)}em`} onChange={(v) => updateLayer(selectedLayer.id, { letterSpacing: v })} />
                          <ColorWell label="Text color" value={selectedLayer.color || pal.type} onChange={(v) => updateLayer(selectedLayer.id, { color: v })} />
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {subTab === 'export' && (
            <div className="space-y-4">
              <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                EXPORT · {dims.width} × {dims.height}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-[#8C8C88]">
                  Resolution
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(Number(e.target.value))}
                    className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-xs"
                  >
                    <option value={1}>1× ({dims.width}×{dims.height})</option>
                    <option value={2}>2× ({dims.width * 2}×{dims.height * 2})</option>
                  </select>
                </label>
                <label className="text-[10px] text-[#8C8C88]">
                  JPEG Quality
                  <select
                    value={jpegQuality}
                    onChange={(e) => setJpegQuality(Number(e.target.value))}
                    className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-xs"
                  >
                    <option value={0.8}>80%</option>
                    <option value={0.92}>92%</option>
                    <option value={1}>100%</option>
                  </select>
                </label>
                <label className="text-[10px] text-[#8C8C88]">
                  FPS
                  <select
                    value={exportFps}
                    onChange={(e) => setExportFps(Number(e.target.value))}
                    className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-xs"
                  >
                    <option value={24}>24 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </label>
                <label className="text-[10px] text-[#8C8C88]">
                  Loop Duration
                  <select
                    value={gardenConfig.loopDurationMul}
                    onChange={(e) => onGardenConfigChange({ loopDurationMul: Number(e.target.value) })}
                    className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-xs"
                  >
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1.0×</option>
                    <option value={1.5}>1.5×</option>
                    <option value={2}>2.0×</option>
                  </select>
                </label>
              </div>

              <label className="text-[10px] text-[#8C8C88] block">
                Video Bitrate
                <select
                  value={exportBitrate}
                  onChange={(e) => setExportBitrate(Number(e.target.value))}
                  className="mt-1 w-full bg-[#0E0E0D] border border-[#2E2E2C] rounded-lg px-2 py-1.5 text-white text-xs"
                >
                  <option value={8}>8 Mbps (Compact)</option>
                  <option value={14}>14 Mbps (Standard)</option>
                  <option value={24}>24 Mbps (Master)</option>
                </select>
              </label>

              <label className="flex items-center justify-between text-[11px] text-[#CFCFC9] cursor-pointer">
                <span>Transparent background (PNG / SVG / ZIP)</span>
                <input
                  type="checkbox"
                  checked={transparentBg}
                  onChange={(e) => setTransparentBg(e.target.checked)}
                  className="accent-white w-4 h-4"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <button type="button" disabled={isExporting} onClick={() => runRasterExport('png')} className="py-2.5 rounded-full border border-[#2E2E2C] text-xs text-white hover:border-white disabled:opacity-50">
                  PNG
                </button>
                <button type="button" disabled={isExporting} onClick={() => runRasterExport('jpeg')} className="py-2.5 rounded-full border border-[#2E2E2C] text-xs text-white hover:border-white disabled:opacity-50">
                  JPEG
                </button>
                <button type="button" disabled={isExporting} onClick={runSvgExport} className="py-2.5 rounded-full border border-[#2E2E2C] text-xs text-white hover:border-white disabled:opacity-50">
                  SVG
                </button>
              </div>

              <button
                type="button"
                disabled={isExporting}
                onClick={runVideoExport}
                className="w-full py-3 px-3.5 rounded-full bg-white text-black font-medium text-xs hover:bg-white/90 disabled:opacity-60"
              >
                {progress ? `Rendering ${progress.cur}/${progress.total}…` : 'Export MP4 loop'}
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={runZipExport}
                className="w-full py-2.5 px-3.5 rounded-full border border-[#2E2E2C] text-xs text-[#EDEDED] hover:border-white disabled:opacity-50"
              >
                PNG frames (.zip)
              </button>

              {isExporting && progress && (
                <ExportProgressBar current={progress.cur} total={progress.total} onCancel={cancelExport} />
              )}

              <ErrorBanner message={errorMsg || null} onDismiss={() => setErrorMsg('')} />
              <div className="min-h-[16px] text-[11px] text-[#8C8C88]" aria-live="polite">
                {statusMsg}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Right Stage (pinned top preview on mobile so edits update live in view) */}
      <main
        className="order-1 md:order-2 shrink-0 md:shrink relative flex flex-col items-center justify-center px-4 sm:px-6 pt-[98px] sm:pt-[92px] pb-3 md:p-10 md:pt-24 lg:pt-20 border-b border-[#262624] md:border-b-0 bg-[#111110] overflow-hidden select-none"
        onPointerDown={(e) => {
          if (!is3D) return;
          tiltRef.current.dragging = true;
          tiltRef.current.lastX = e.clientX;
          tiltRef.current.lastY = e.clientY;
        }}
        onPointerMove={(e) => {
          if (!is3D) return;
          const t = tiltRef.current;
          if (t.dragging) {
            const dx = e.clientX - t.lastX;
            const dy = e.clientY - t.lastY;
            t.lastX = e.clientX;
            t.lastY = e.clientY;
            t.targetYaw = Math.max(-1, Math.min(1, t.targetYaw + dx * 0.008));
            t.targetPitch = Math.max(-1, Math.min(1, t.targetPitch + dy * 0.008));
          } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
            t.targetYaw = Math.max(-0.85, Math.min(0.85, nx * 0.75));
            t.targetPitch = Math.max(-0.85, Math.min(0.85, ny * 0.75));
          }
        }}
        onPointerUp={() => {
          tiltRef.current.dragging = false;
        }}
        onPointerLeave={() => {
          tiltRef.current.dragging = false;
          if (is3D) {
            tiltRef.current.targetYaw = 0;
            tiltRef.current.targetPitch = 0;
          }
        }}
      >
        {/* 2D / 3D View Toggle & Mobile Size Toggle */}
        <div className="w-full flex justify-between md:justify-end mb-2 md:mb-0 md:w-auto md:absolute md:top-20 md:right-6 z-20 items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            aria-pressed={mobileExpanded}
            className="md:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#161615]/90 border border-[#2E2E2C] text-[11px] text-[#EDEDED] hover:border-white"
          >
            {mobileExpanded ? (
              <>
                <Minimize2 className="w-3 h-3" /> Split View
              </>
            ) : (
              <>
                <Maximize2 className="w-3 h-3" /> Full Poster
              </>
            )}
          </button>
          <div className="flex items-center gap-2 ml-auto">
          {is3D && (
            <button
              type="button"
              onClick={() => {
                tiltRef.current.targetYaw = 0;
                tiltRef.current.targetPitch = 0;
              }}
              className="px-2.5 py-1.5 rounded-full bg-[#161615]/90 border border-[#2E2E2C] text-[10px] text-[#CFCFC9] hover:border-white hover:text-white backdrop-blur-md"
            >
              Reset angle
            </button>
          )}
          <div className="inline-flex items-center rounded-full bg-[#161615]/90 border border-[#2E2E2C] p-0.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                setIs3D(false);
                tiltRef.current.yaw = 0;
                tiltRef.current.pitch = 0;
                tiltRef.current.targetYaw = 0;
                tiltRef.current.targetPitch = 0;
              }}
              aria-pressed={!is3D}
              className={`px-3 py-1 rounded-full text-[11px] transition-colors ${
                !is3D ? 'bg-white text-black font-medium' : 'text-[#9A9A95] hover:text-white'
              }`}
            >
              2D
            </button>
            <button
              type="button"
              onClick={() => {
                setIs3D(true);
                tiltRef.current.targetYaw = 0.28;
                tiltRef.current.targetPitch = -0.18;
              }}
              aria-pressed={is3D}
              className={`px-3 py-1 rounded-full text-[11px] inline-flex items-center gap-1 transition-colors ${
                is3D ? 'bg-white text-black font-medium' : 'text-[#9A9A95] hover:text-white'
              }`}
            >
              <Box className="w-3 h-3" /> 3D
            </button>
          </div>
          </div>
        </div>

        <div
          ref={stageFrameRef}
          className={`relative border border-[#262624] shadow-2xl flex items-center justify-center transition-shadow duration-200 ${
            is3D ? 'cursor-grab active:cursor-grabbing will-change-transform' : ''
          }`}
          style={{
            backgroundColor: transparentBg ? 'transparent' : (posterConfig.bgColor || pal.bg),
            backgroundImage: transparentBg
              ? 'linear-gradient(45deg, #1b1b1a 25%, transparent 25%), linear-gradient(-45deg, #1b1b1a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b1b1a 75%), linear-gradient(-45deg, transparent 75%, #1b1b1a 75%)'
              : undefined,
            backgroundSize: transparentBg ? '20px 20px' : undefined,
            backgroundPosition: transparentBg ? '0 0, 0 10px, 10px -10px, -10px 0px' : undefined,
          }}
        >
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            className={`block max-w-full w-auto h-auto transition-all duration-200 ${
              mobileExpanded
                ? 'max-h-[66vh] md:max-h-[calc(100vh-120px)]'
                : 'max-h-[34vh] sm:max-h-[40vh] md:max-h-[calc(100vh-120px)]'
            }`}
          />
          {is3D && (
            <div
              ref={sheenRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            />
          )}
        </div>
        {is3D && (
          <div className="mt-3 text-[10px] text-[#8C8C88] tracking-[0.06em]">
            3D Shadow-Box Mode · Move pointer or drag to inspect depth
          </div>
        )}
      </main>
    </div>
  );
}
