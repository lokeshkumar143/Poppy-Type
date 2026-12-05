import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Columns,
  Cpu,
  Download,
  ImagePlus,
  Lock,
  RefreshCw,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { downloadBlob, shareArtwork, slugifyWords } from '../engine/export';
import {
  getPortraitDimensions,
  renderOriginalPhoto,
  renderPortraitArtwork,
  resolvePortraitColors,
} from '../engine/portraitEngine';
import { analyzePortraitSubject, type SubjectAnalysis } from '../engine/subjectMask';
import {
  DEFAULT_PORTRAIT_CONFIG,
  PORTRAIT_COLORS,
  PORTRAIT_LAYOUTS,
  PORTRAIT_STYLES,
  type FlowerPlacement,
  type LayerOrder,
  type PortraitColorMode,
  type PortraitConfig,
  type PortraitFontId,
  type PortraitLayoutId,
  type PortraitTextAlign,
  type PortraitTextPos,
} from '../types/portrait';
import { ColorWell, ErrorBanner, LoadingSpinner, SliderField } from './ui/Controls';

interface BloomPortraitStudioProps {
  imageDataUrl: string | null;
  config: PortraitConfig;
  onImageChange: (nextUrl: string | null) => void;
  onConfigChange: (nextConfig: PortraitConfig) => void;
  onSavePortrait: (
    blobs: { sourceBlob: Blob; thumbnailBlob: Blob; fullResBlob: Blob },
    config: PortraitConfig
  ) => Promise<void>;
}

type EditorTab = 'style' | 'photo' | 'flowers' | 'words' | 'export';
type CompareMode = 'result' | 'slider' | 'side-by-side';

const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export function BloomPortraitStudio({
  imageDataUrl,
  config,
  onImageChange,
  onConfigChange,
  onSavePortrait,
}: BloomPortraitStudioProps) {
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [subjectAnalysis, setSubjectAnalysis] = useState<SubjectAnalysis | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [editorTab, setEditorTab] = useState<EditorTab>('style');
  const [compareMode, setCompareMode] = useState<CompareMode>('result');
  const [previewZoom, setPreviewZoom] = useState<'fit' | '100' | '150'>('fit');
  const [sliderPct, setSliderPct] = useState<number>(50);
  const [exportScale, setExportScale] = useState<number>(1);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compareBoxRef = useRef<HTMLDivElement | null>(null);

  const dims = useMemo(() => getPortraitDimensions(config.layout), [config.layout]);
  const colors = useMemo(() => resolvePortraitColors(config), [config]);

  const updateConfig = (patch: Partial<PortraitConfig>) => {
    onConfigChange({ ...config, ...patch });
  };

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  // Load HTMLImageElement & run subject detection whenever imageDataUrl changes
  useEffect(() => {
    if (!imageDataUrl) {
      setLoadedImg(null);
      setSubjectAnalysis(null);
      return;
    }
    let cancelled = false;
    setIsProcessing(true);
    const img = new Image();
    img.onload = async () => {
      if (cancelled) return;
      setLoadedImg(img);
      setUploadError(null);
      try {
        const analysis = await analyzePortraitSubject(img);
        if (!cancelled) setSubjectAnalysis(analysis);
      } catch {
        // Non-fatal: continue without subject mask
      }
      if (!cancelled) setIsProcessing(false);
    };
    img.onerror = () => {
      if (cancelled) return;
      setLoadedImg(null);
      setSubjectAnalysis(null);
      setIsProcessing(false);
      setUploadError('This image file appears corrupted or unsupported.');
    };
    img.src = imageDataUrl;
    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [imageDataUrl]);

  // Render live After & Before canvases
  useEffect(() => {
    if (!loadedImg) return;
    const afterCanvas = afterCanvasRef.current;
    if (afterCanvas) {
      renderPortraitArtwork(afterCanvas, loadedImg, config, 1, subjectAnalysis);
    }
    const beforeCanvas = beforeCanvasRef.current;
    if (beforeCanvas) {
      renderOriginalPhoto(beforeCanvas, loadedImg, config);
    }
  }, [loadedImg, config, compareMode, subjectAnalysis]);

  const handleFile = useCallback((file: File) => {
    setUploadError(null);
    if (!ACCEPTED_TYPES.includes(file.type.toLowerCase())) {
      setUploadError('Please upload a JPG, JPEG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError('Photograph is larger than 25 MB. Please choose a smaller image.');
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const objUrl = URL.createObjectURL(file);
    objectUrlRef.current = objUrl;
    onImageChange(objUrl);
  }, [onImageChange]);

  const handleClearPhoto = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    onImageChange(null);
    setLoadedImg(null);
    setSubjectAnalysis(null);
    setUploadError(null);
    setStatusMsg('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleResetPhotoAdjustments = () => {
    onConfigChange({
      ...config,
      zoom: DEFAULT_PORTRAIT_CONFIG.zoom,
      rotate: DEFAULT_PORTRAIT_CONFIG.rotate,
      offsetX: DEFAULT_PORTRAIT_CONFIG.offsetX,
      offsetY: DEFAULT_PORTRAIT_CONFIG.offsetY,
      brightness: DEFAULT_PORTRAIT_CONFIG.brightness,
      contrast: DEFAULT_PORTRAIT_CONFIG.contrast,
      saturation: DEFAULT_PORTRAIT_CONFIG.saturation,
      warmth: DEFAULT_PORTRAIT_CONFIG.warmth,
      transformStrength: DEFAULT_PORTRAIT_CONFIG.transformStrength,
      protectSubject: DEFAULT_PORTRAIT_CONFIG.protectSubject,
      subjectScale: DEFAULT_PORTRAIT_CONFIG.subjectScale,
      subjectOffsetX: DEFAULT_PORTRAIT_CONFIG.subjectOffsetX,
      subjectOffsetY: DEFAULT_PORTRAIT_CONFIG.subjectOffsetY,
    });
  };

  const checkWebGpuAi = async () => {
    const nav = navigator as Navigator & { gpu?: { requestAdapter?: () => Promise<unknown> } };
    if (!nav.gpu?.requestAdapter) {
      setAiStatus(
        'WebGPU is not available in this browser/device. Mode A (Local Botanical Transformation) is active and runs 100% offline.'
      );
      return;
    }
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (!adapter) {
        setAiStatus(
          'No WebGPU adapter detected. Using Mode A (Local Botanical Transformation) for reliable offline rendering.'
        );
      } else {
        setAiStatus(
          'WebGPU hardware detected. Optional browser-side AI model (~1.2 GB) is not bundled by default to keep Poppy Type instant and offline-first — Mode A Local Botanical Transformation is active.'
        );
      }
    } catch {
      setAiStatus('WebGPU check failed. Mode A Local Botanical Transformation remains active.');
    }
  };

  const exportPortrait = async (format: 'png' | 'jpeg') => {
    if (!loadedImg) return;
    setErrorMsg('');
    setStatusMsg(`Rendering ${format.toUpperCase()}…`);
    const off = document.createElement('canvas');
    try {
      const w = Math.round(dims.width * exportScale);
      const h = Math.round(dims.height * exportScale);
      renderPortraitArtwork(off, loadedImg, config, exportScale, subjectAnalysis);

      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const blob = await new Promise<Blob | null>((r) =>
        off.toBlob(r, mime, format === 'jpeg' ? 0.92 : undefined)
      );
      if (!blob) throw new Error(`Failed to encode ${format.toUpperCase()}`);
      const slug = slugifyWords(config.words || 'portrait');
      downloadBlob(blob, `bloom-portrait-${slug}-${config.style}-${w}x${h}.${format}`);
      setStatusMsg(`Saved ${w}×${h} ${format.toUpperCase()}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
      setStatusMsg('');
    } finally {
      off.width = 0;
      off.height = 0;
    }
  };

  const handleSave = async () => {
    if (!loadedImg || !imageDataUrl || isSaving) return;
    setIsSaving(true);
    setErrorMsg('');
    setStatusMsg('Saving to My Garden…');
    const fullCanvas = document.createElement('canvas');
    const thumbCanvas = document.createElement('canvas');
    const srcCanvas = document.createElement('canvas');
    try {
      // Obtain source photo as a native Blob (zero unnecessary Base64 storage)
      let sourceBlob: Blob;
      if (imageDataUrl.startsWith('blob:')) {
        const resp = await fetch(imageDataUrl);
        sourceBlob = await resp.blob();
      } else {
        const iw = loadedImg.naturalWidth || loadedImg.width;
        const ih = loadedImg.naturalHeight || loadedImg.height;
        srcCanvas.width = iw;
        srcCanvas.height = ih;
        const sctx = srcCanvas.getContext('2d');
        if (sctx) sctx.drawImage(loadedImg, 0, 0, iw, ih);
        const sb = await new Promise<Blob | null>((r) => srcCanvas.toBlob(r, 'image/png'));
        if (!sb) throw new Error('Failed to encode source photograph.');
        sourceBlob = sb;
      }

      renderPortraitArtwork(fullCanvas, loadedImg, config, 1, subjectAnalysis);
      const fullResBlob = await new Promise<Blob | null>((r) => fullCanvas.toBlob(r, 'image/png'));
      if (!fullResBlob) throw new Error('Failed to encode full-resolution artwork.');

      const maxDim = 540;
      const scale = Math.min(1, maxDim / Math.max(fullCanvas.width, fullCanvas.height));
      thumbCanvas.width = Math.round(fullCanvas.width * scale);
      thumbCanvas.height = Math.round(fullCanvas.height * scale);
      const tctx = thumbCanvas.getContext('2d');
      if (tctx) {
        tctx.drawImage(fullCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      }
      const thumbnailBlob = await new Promise<Blob | null>((r) => thumbCanvas.toBlob(r, 'image/png'));
      if (!thumbnailBlob) throw new Error('Failed to encode thumbnail.');

      await onSavePortrait({ sourceBlob, thumbnailBlob, fullResBlob }, config);
      setStatusMsg('Saved portrait artwork to My Garden.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save portrait locally.');
      setStatusMsg('');
    } finally {
      fullCanvas.width = 0;
      fullCanvas.height = 0;
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
      srcCanvas.width = 0;
      srcCanvas.height = 0;
      setIsSaving(false);
    }
  };

  const handleShare = async () => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return;
    const slug = slugifyWords(config.words || 'portrait');
    try {
      const res = await shareArtwork(
        blob,
        `bloom-portrait-${slug}.png`,
        'Bloom Portrait Studio',
        `"${config.words || 'In Bloom'}" — created in Poppy Type Bloom Portrait Studio`
      );
      setStatusMsg(res === 'shared' ? 'Shared artwork.' : 'Downloaded PNG & copied description.');
    } catch {
      setStatusMsg('Share cancelled.');
    }
  };

  const handleSliderMove = (clientX: number) => {
    const box = compareBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSliderPct(Math.max(0, Math.min(100, pct)));
  };

  // =========================================================================
  // Empty / Upload State
  // =========================================================================
  if (!imageDataUrl) {
    return (
      <div className="h-full overflow-y-auto bg-[#111110] text-[#EDEDED] font-mono-ui px-6 md:px-10 pt-24 pb-16 flex items-center justify-center">
        <div className="w-full max-w-2xl">
          <header className="text-center mb-8">
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#D9603A] mb-2">
              Bloom Portrait Studio
            </p>
            <h1 className="font-playfair text-3xl md:text-5xl text-white mb-3">
              Your memories, reimagined in bloom.
            </h1>
            <p className="text-xs md:text-sm text-[#9A9A95] max-w-lg mx-auto leading-relaxed">
              Upload a portrait or photograph and transform it into a bespoke botanical artwork using the Letterbloom poppy engine.
            </p>
          </header>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            className={`rounded-2xl border-2 border-dashed p-10 md:p-14 text-center transition-colors ${
              isDragging
                ? 'border-white bg-[#1B1B19]'
                : 'border-[#2E2E2C] bg-[#161615] hover:border-[#555550]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
              className="hidden"
              id="portrait-upload-input"
            />

            <div className="w-12 h-12 rounded-full bg-[#222220] border border-[#343432] flex items-center justify-center mx-auto mb-4">
              <ImagePlus className="w-5 h-5 text-[#D9603A]" />
            </div>

            <h2 className="font-playfair text-xl text-white mb-2">
              Drop your photograph here
            </h2>
            <p className="text-xs text-[#8C8C88] mb-6">
              Supports JPG, JPEG, PNG, and WebP up to 25 MB
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-7 py-3 rounded-full bg-white text-black text-xs font-medium hover:bg-white/90 transition-colors inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" /> Choose photograph
              </button>
              <button
                type="button"
                onClick={() => {
                  const c = document.createElement('canvas');
                  c.width = 720;
                  c.height = 900;
                  const g = c.getContext('2d');
                  if (g) {
                    const bg = g.createRadialGradient(360, 320, 60, 360, 450, 560);
                    bg.addColorStop(0, '#3B4236');
                    bg.addColorStop(1, '#121512');
                    g.fillStyle = bg;
                    g.fillRect(0, 0, 720, 900);
                    // Stylized editorial portrait silhouette with warm studio lighting
                    const skin = g.createRadialGradient(340, 310, 20, 360, 340, 180);
                    skin.addColorStop(0, '#E8BFA8');
                    skin.addColorStop(1, '#9E6E58');
                    g.fillStyle = skin;
                    g.beginPath();
                    g.ellipse(360, 330, 112, 148, 0, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = '#241C1A';
                    g.beginPath();
                    g.ellipse(360, 260, 126, 105, 0, Math.PI, Math.PI * 2);
                    g.fill();
                    g.fillStyle = '#1E1D1C';
                    g.beginPath();
                    g.ellipse(360, 720, 230, 240, 0, Math.PI, Math.PI * 2);
                    g.fill();
                    g.fillStyle = '#C89B82';
                    g.fillRect(322, 462, 76, 80);
                    onImageChange(c.toDataURL('image/png'));
                  }
                }}
                className="px-5 py-3 rounded-full border border-[#2E2E2C] text-xs text-[#EDEDED] hover:border-white transition-colors"
              >
                Try sample portrait
              </button>
            </div>

            <ErrorBanner message={uploadError} onDismiss={() => setUploadError(null)} />
          </div>

          <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-[#8C8C88]">
            <Lock className="w-3.5 h-3.5 text-[#A8A08A]" />
            <span>
              Private by design: photos are processed locally in your browser and never uploaded.
            </span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Active Studio Editor
  // =========================================================================
  return (
    <div className="h-full bg-[#111110] text-[#EDEDED] font-mono-ui text-xs flex flex-col md:grid md:grid-cols-[minmax(320px,380px)_1fr] overflow-y-auto md:overflow-hidden">
      <input
        ref={fileInputRef}
        id="portrait-replace-input"
        name="portrait-replace-file"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
        }}
        className="hidden"
      />

      {/* Left Control Panel */}
      <aside className="order-2 md:order-1 bg-[#161615] border-t md:border-t-0 md:border-r border-[#262624] flex flex-col md:overflow-hidden md:pt-24 lg:pt-16">
        {/* Header & Processing Mode */}
        <div className="px-5 py-4 border-b border-[#262624] flex items-center justify-between gap-2">
          <div>
            <h1 className="font-playfair text-xl text-white leading-tight">
              Bloom Portrait Studio
            </h1>
            <p className="text-[10px] text-[#8C8C88]">
              Mode A · Local Botanical Engine (Offline)
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Replace photograph"
              aria-label="Replace photograph"
              className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white hover:border-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClearPhoto}
              title="Delete photograph"
              aria-label="Delete photograph"
              className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-[#E5989B] hover:border-[#E5989B]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="grid grid-cols-5 border-b border-[#262624] text-[11px]">
          {(
            [
              ['style', 'Style'],
              ['photo', 'Photo'],
              ['flowers', 'Flowers'],
              ['words', 'Words'],
              ['export', 'Export'],
            ] as Array<[EditorTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setEditorTab(id)}
              className={`py-2.5 text-center border-b-2 transition-colors ${
                editorTab === id
                  ? 'border-white text-white bg-[#1B1B19]'
                  : 'border-transparent text-[#8C8C88] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {editorTab === 'style' && (
            <>
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                  Transformation Style
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {PORTRAIT_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updateConfig({ style: st.id })}
                      aria-pressed={config.style === st.id}
                      className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        config.style === st.id
                          ? 'border-white bg-[#1E1E1C]'
                          : 'border-[#2E2E2C] hover:border-[#666662]'
                      }`}
                    >
                      <div className="text-xs text-white">{st.label}</div>
                      <div className="text-[10px] text-[#8C8C88]">{st.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>

              <SliderField
                label="Transformation strength"
                value={config.transformStrength}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(config.transformStrength * 100)}%`}
                onChange={(v) => updateConfig({ transformStrength: v })}
              />

              <div className="space-y-2 pt-2 border-t border-[#262624]">
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                  Color Palette
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PORTRAIT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateConfig({ colorMode: c.id as PortraitColorMode })}
                      aria-pressed={config.colorMode === c.id}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left ${
                        config.colorMode === c.id
                          ? 'border-white bg-[#1E1E1C] text-white'
                          : 'border-[#2E2E2C] text-[#BDBDBD]'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                        style={{ backgroundColor: c.flower }}
                      />
                      <span className="text-[11px] truncate">{c.label}</span>
                    </button>
                  ))}
                </div>

                {config.colorMode === 'custom' && (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <ColorWell label="Background" value={config.customBg} onChange={(v) => updateConfig({ customBg: v })} />
                    <ColorWell label="Flower" value={config.customFlower} onChange={(v) => updateConfig({ customFlower: v })} />
                    <ColorWell label="Text" value={config.customText} onChange={(v) => updateConfig({ customText: v })} />
                  </div>
                )}
              </div>

              {/* Mode B Optional AI Check */}
              <div className="p-3 rounded-xl bg-[#111110] border border-[#262624] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-white inline-flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[#A8A08A]" /> Mode B · Browser AI
                  </span>
                  <button
                    type="button"
                    onClick={checkWebGpuAi}
                    className="text-[10px] underline text-[#BDBDBD] hover:text-white"
                  >
                    Check WebGPU
                  </button>
                </div>
                {aiStatus && <p className="text-[10px] text-[#8C8C88] leading-relaxed">{aiStatus}</p>}
              </div>
            </>
          )}

          {editorTab === 'photo' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                  Crop, Position &amp; Tone
                </span>
                <button
                  type="button"
                  onClick={handleResetPhotoAdjustments}
                  className="text-[11px] text-[#BDBDBD] hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>
              <SliderField label="Zoom" value={config.zoom} min={0.5} max={2.5} step={0.05} display={`${config.zoom.toFixed(2)}×`} onChange={(v) => updateConfig({ zoom: v })} />
              <SliderField label="Rotate" value={config.rotate} min={-180} max={180} step={1} display={`${config.rotate}°`} onChange={(v) => updateConfig({ rotate: v })} />
              <SliderField label="Horizontal position" value={config.offsetX} min={-0.5} max={0.5} step={0.02} display={`${Math.round(config.offsetX * 100)}%`} onChange={(v) => updateConfig({ offsetX: v })} />
              <SliderField label="Vertical position" value={config.offsetY} min={-0.5} max={0.5} step={0.02} display={`${Math.round(config.offsetY * 100)}%`} onChange={(v) => updateConfig({ offsetY: v })} />
              <SliderField label="Brightness" value={config.brightness} min={0.5} max={1.5} step={0.05} display={`${Math.round(config.brightness * 100)}%`} onChange={(v) => updateConfig({ brightness: v })} />
              <SliderField label="Contrast" value={config.contrast} min={0.5} max={1.6} step={0.05} display={`${Math.round(config.contrast * 100)}%`} onChange={(v) => updateConfig({ contrast: v })} />
              <SliderField label="Saturation" value={config.saturation} min={0} max={1.8} step={0.05} display={`${Math.round(config.saturation * 100)}%`} onChange={(v) => updateConfig({ saturation: v })} />
              <SliderField label="Warmth" value={config.warmth} min={-1} max={1} step={0.05} display={config.warmth.toFixed(2)} onChange={(v) => updateConfig({ warmth: v })} />

              <div className="pt-3 border-t border-[#262624] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                    Subject Mask
                  </span>
                  {subjectAnalysis && (
                    <span className="text-[10px] text-[#A8A08A]">
                      {subjectAnalysis.method === 'face-detector'
                        ? 'Face detected'
                        : subjectAnalysis.method === 'alpha-cutout'
                          ? 'Alpha cutout'
                          : 'Saliency mask'}
                    </span>
                  )}
                </div>
                <label className="flex items-center justify-between text-[11px] text-[#CFCFC9] cursor-pointer">
                  <span>Protect face &amp; subject from blooms</span>
                  <input
                    type="checkbox"
                    checked={config.protectSubject}
                    onChange={(e) => updateConfig({ protectSubject: e.target.checked })}
                    className="accent-white w-4 h-4"
                  />
                </label>
                {config.protectSubject && (
                  <>
                    <SliderField label="Subject protection scale" value={config.subjectScale} min={0.6} max={1.5} step={0.05} display={`${Math.round(config.subjectScale * 100)}%`} onChange={(v) => updateConfig({ subjectScale: v })} />
                    <SliderField label="Subject focus X" value={config.subjectOffsetX} min={-0.35} max={0.35} step={0.02} display={`${Math.round(config.subjectOffsetX * 100)}%`} onChange={(v) => updateConfig({ subjectOffsetX: v })} />
                    <SliderField label="Subject focus Y" value={config.subjectOffsetY} min={-0.35} max={0.35} step={0.02} display={`${Math.round(config.subjectOffsetY * 100)}%`} onChange={(v) => updateConfig({ subjectOffsetY: v })} />
                  </>
                )}
              </div>
            </div>
          )}

          {editorTab === 'flowers' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                  Botanical Elements
                </span>
                <button
                  type="button"
                  onClick={() => updateConfig({ seed: (Math.random() * 0xffffffff) >>> 0 })}
                  className="text-[11px] text-white underline"
                >
                  Regrow arrangement
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['around', 'Around Subject'],
                    ['behind', 'Behind Subject'],
                    ['frame', 'Border Frame'],
                    ['crown', 'Floral Crown'],
                    ['overlay', 'Full Overlay'],
                  ] as Array<[FlowerPlacement, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateConfig({ flowerPlacement: id })}
                    aria-pressed={config.flowerPlacement === id}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] ${
                      config.flowerPlacement === id
                        ? 'border-white bg-[#1E1E1C] text-white'
                        : 'border-[#2E2E2C] text-[#8C8C88]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <SliderField label="Flower density" value={config.flowerDensity} min={0.3} max={1.8} step={0.1} display={`${config.flowerDensity.toFixed(1)}×`} onChange={(v) => updateConfig({ flowerDensity: v })} />
              <SliderField label="Flower size" value={config.flowerSize} min={0.6} max={1.6} step={0.05} display={`${Math.round(config.flowerSize * 100)}%`} onChange={(v) => updateConfig({ flowerSize: v })} />
              <SliderField label="Petal variation" value={config.petalVariation} min={0} max={1} step={0.1} display={`${Math.round(config.petalVariation * 100)}%`} onChange={(v) => updateConfig({ petalVariation: v })} />
              <SliderField label="Stem visibility" value={config.stemVisibility} min={0} max={1} step={0.05} display={`${Math.round(config.stemVisibility * 100)}%`} onChange={(v) => updateConfig({ stemVisibility: v })} />
              <SliderField label="Floating petals" value={config.floatingPetals} min={0} max={1} step={0.05} display={`${Math.round(config.floatingPetals * 100)}%`} onChange={(v) => updateConfig({ floatingPetals: v })} />
              <SliderField label="Botanical overlay intensity" value={config.botanicalIntensity} min={0} max={1} step={0.05} display={`${Math.round(config.botanicalIntensity * 100)}%`} onChange={(v) => updateConfig({ botanicalIntensity: v })} />
            </div>
          )}

          {editorTab === 'words' && (
            <div className="space-y-4">
              <div>
                <div className="text-[11px] uppercase tracking-[0.08em] text-[#D9603A] mb-1">
                  Photo + Words = Living Artwork
                </div>
                <textarea
                  rows={2}
                  maxLength={60}
                  value={config.words}
                  onChange={(e) => updateConfig({ words: e.target.value })}
                  placeholder="Add a name, quote, or memory…"
                  className="w-full bg-[#0E0E0D] border border-[#2E2E2C] focus:border-white rounded-xl px-3 py-2 text-white font-playfair text-lg outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">Font</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['playfair', 'Playfair'],
                      ['instrument', 'Instrument'],
                      ['mono', 'DM Mono'],
                    ] as Array<[PortraitFontId, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateConfig({ font: id })}
                      className={`py-2 rounded-lg border text-[11px] ${
                        config.font === id ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">Text Position</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['top', 'center', 'bottom'] as PortraitTextPos[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateConfig({ textPosition: pos })}
                      className={`py-1.5 rounded-lg border text-[11px] capitalize ${
                        config.textPosition === pos ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">Layer Order</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['flowers-over', 'Flowers Top'],
                      ['text-over', 'Text Top'],
                      ['blended', 'Blended'],
                    ] as Array<[LayerOrder, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateConfig({ layerOrder: id })}
                      className={`py-1.5 rounded-lg border text-[10px] ${
                        config.layerOrder === id ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <SliderField label="Text size" value={config.textSize} min={0.6} max={1.4} step={0.05} display={`${Math.round(config.textSize * 100)}%`} onChange={(v) => updateConfig({ textSize: v })} />

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">Alignment</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['left', 'center', 'right'] as PortraitTextAlign[]).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateConfig({ textAlign: al })}
                        className={`py-1 rounded border text-[10px] capitalize ${
                          config.textAlign === al ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                        }`}
                      >
                        {al[0].toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">Weight</div>
                  <div className="grid grid-cols-4 gap-1">
                    {([400, 500, 600, 700] as const).map((wt) => (
                      <button
                        key={wt}
                        type="button"
                        onClick={() => updateConfig({ textWeight: wt })}
                        className={`py-1 rounded border text-[10px] ${
                          config.textWeight === wt ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                        }`}
                      >
                        {wt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <ColorWell
                label="Text color override"
                value={config.textColor || colors.text}
                onChange={(v) => updateConfig({ textColor: v })}
              />

              <div className="space-y-2 pt-2 border-t border-[#262624]">
                <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">Poster Layout</div>
                <div className="grid grid-cols-2 gap-2">
                  {PORTRAIT_LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => updateConfig({ layout: l.id as PortraitLayoutId })}
                      className={`text-left px-2.5 py-2 rounded-xl border ${
                        config.layout === l.id ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                      }`}
                    >
                      <div className="text-[11px] text-white">{l.label}</div>
                      <div className="text-[10px] text-[#8C8C88]">{l.sub}</div>
                    </button>
                  ))}
                </div>
                <SliderField label="Margins" value={config.margins} min={0} max={0.14} step={0.01} display={`${Math.round(config.margins * 100)}%`} onChange={(v) => updateConfig({ margins: v })} />
              </div>
            </div>
          )}

          {editorTab === 'export' && (
            <div className="space-y-4">
              <div className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
                Export · {dims.width} × {dims.height}
              </div>

              <div className="flex items-center gap-2">
                {[1, 2].map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setExportScale(sc)}
                    className={`flex-1 py-2 rounded-lg border text-xs ${
                      exportScale === sc ? 'border-white bg-[#1E1E1C] text-white' : 'border-[#2E2E2C] text-[#8C8C88]'
                    }`}
                  >
                    {sc}× ({dims.width * sc}×{dims.height * sc})
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => exportPortrait('png')}
                className="w-full py-3 rounded-full bg-white text-black font-medium text-xs hover:bg-white/90 inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> Export High-Res PNG
              </button>

              <button
                type="button"
                onClick={() => exportPortrait('jpeg')}
                className="w-full py-2.5 rounded-full border border-[#2E2E2C] text-xs text-white hover:border-white"
              >
                Export JPEG (Print / Share)
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSave}
                  className="py-2.5 rounded-full border border-[#2E2E2C] text-xs text-white hover:border-white disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Bookmark className="w-3.5 h-3.5" /> {isSaving ? 'Saving…' : 'Save to Garden'}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="py-2.5 rounded-full border border-[#2E2E2C] text-xs text-white hover:border-white inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
              </div>

              <ErrorBanner message={errorMsg || null} onDismiss={() => setErrorMsg('')} />
              <div className="min-h-[16px] text-[11px] text-[#8C8C88]" aria-live="polite">
                {statusMsg}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Right Preview & Before/After Comparison Stage */}
      <main className="order-1 md:order-2 shrink-0 flex flex-col items-center justify-center px-4 pt-24 pb-4 md:p-8 md:pt-24 lg:pt-20 md:overflow-hidden gap-3">
        {/* Comparison & Preview Zoom Toolbar */}
        <div className="shrink-0 flex flex-wrap items-center justify-center gap-2">
          <div className="inline-flex items-center p-1 gap-1 rounded-full bg-[#161615] border border-[#262624]">
            {(
              [
                ['result', 'Artwork', Sparkles],
                ['slider', 'Before / After', SlidersHorizontal],
                ['side-by-side', 'Side by Side', Columns],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCompareMode(mode)}
                className={`px-3 py-1.5 rounded-full text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                  compareMode === mode ? 'bg-white text-black font-medium' : 'text-[#BDBDBD] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          {compareMode !== 'side-by-side' && (
            <div className="inline-flex items-center p-1 gap-1 rounded-full bg-[#161615] border border-[#262624]">
              {(['fit', '100', '150'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setPreviewZoom(z)}
                  className={`px-2.5 py-1 rounded-full text-[10px] transition-colors ${
                    previewZoom === z ? 'bg-white text-black font-medium' : 'text-[#BDBDBD] hover:text-white'
                  }`}
                >
                  {z === 'fit' ? 'Fit' : `${z}%`}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Canvas Preview Container */}
        <div className="relative flex items-center justify-center w-full flex-1 min-h-0">
          {isProcessing && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/50">
              <LoadingSpinner label="Preparing portrait…" />
            </div>
          )}

          {compareMode === 'side-by-side' ? (
            <div className="grid grid-cols-2 gap-3 max-w-full max-h-[60vh] md:max-h-[calc(100vh-160px)] items-center">
              <div className="flex flex-col items-center gap-1.5">
                <canvas
                  ref={beforeCanvasRef}
                  className="max-w-full max-h-[54vh] md:max-h-[calc(100vh-190px)] w-auto h-auto border border-[#262624]"
                />
                <span className="text-[10px] text-[#8C8C88]">Original</span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <canvas
                  ref={afterCanvasRef}
                  className="max-w-full max-h-[54vh] md:max-h-[calc(100vh-190px)] w-auto h-auto border border-[#262624]"
                />
                <span className="text-[10px] text-white">Bloom Portrait</span>
              </div>
            </div>
          ) : (
            <div
              ref={compareBoxRef}
              onPointerDown={(e) => {
                if (compareMode === 'slider') handleSliderMove(e.clientX);
              }}
              onPointerMove={(e) => {
                if (compareMode === 'slider' && e.buttons > 0) handleSliderMove(e.clientX);
              }}
              className="relative inline-block border border-[#262624] shadow-2xl overflow-auto touch-none max-w-full max-h-[60vh] md:max-h-[calc(100vh-160px)]"
              style={{ backgroundColor: colors.bg }}
            >
              <canvas
                ref={afterCanvasRef}
                className={
                  previewZoom === 'fit'
                    ? 'block max-w-full max-h-[58vh] md:max-h-[calc(100vh-160px)] w-auto h-auto'
                    : 'block'
                }
                style={
                  previewZoom === 'fit'
                    ? undefined
                    : {
                        width: previewZoom === '150' ? '150%' : '100%',
                        height: 'auto',
                      }
                }
              />
              {/* Before overlay clipped for slider mode */}
              <canvas
                ref={beforeCanvasRef}
                className={`absolute inset-0 w-full h-full pointer-events-none ${
                  compareMode === 'slider' ? 'block' : 'hidden'
                }`}
                style={{
                  clipPath: `inset(0 ${100 - sliderPct}% 0 0)`,
                }}
              />
              {compareMode === 'slider' && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)] pointer-events-none"
                  style={{ left: `${sliderPct}%` }}
                >
                  <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white text-black flex items-center justify-center shadow-lg text-[10px] font-bold">
                    ↔
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
