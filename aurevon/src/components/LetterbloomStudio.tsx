import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Box, HelpCircle, Redo2, RotateCcw, Settings, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  DEFAULT_GARDEN_CONFIG,
  DEFAULT_POSTER_CONFIG,
  isLightBg,
  PALETTES,
  resolvePalette,
} from '../data/palettes';
import {
  addCutBloomsToLetter,
  allocId,
  clearGlyphWidthCache,
  computeLayout,
  generateLetterGarden,
  updateButterflies,
} from '../engine/botanical';
import { exportScenePng, exportSceneSvg } from '../engine/export';
import { clamp, easeOutCubic, getPollinatorsForSpecies, lerp, smoothstep } from '../engine/math';
import { createCanvasBackend, renderScene, type SceneRenderOpts } from '../engine/renderer';
import {
  createHistoryState,
  type HistoryState,
  pushSnapshot,
  stepRedo,
  stepUndo,
} from '../state/history';
import { useDocumentVisibility } from '../state/useDocumentVisibility';
import {
  clearAllCreations,
  deleteCreation,
  duplicateCreation,
  getStorageStatus,
  listCreations,
  loadPrefs,
  saveCreation,
  savePrefs,
  type StorageStatus,
} from '../storage/gardenDb';
import type {
  Butterfly,
  FlowerSpeciesId,
  GardenConfig,
  LetterNode,
  PlantedPoppy,
  PollinatorKind,
  PosterConfig,
  SavedCreation,
} from '../types/garden';
import { DiscoverView } from './DiscoverView';
import { MyGardenView } from './MyGardenView';
import { OnboardingModal } from './OnboardingModal';
import { PersonalizationDrawer } from './PersonalizationDrawer';
import { PosterStudio } from './PosterStudio';
import { SettingsModal } from './SettingsModal';
import { Toast } from './ui/Toast';

export type StudioTab = 'type' | 'poster' | 'discover' | 'library';

interface LetterbloomStudioProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  initialShowTutorial?: boolean;
  skipIntro: boolean;
  onToggleSkipIntro: (next: boolean) => void;
  onReplayIntro: () => void;
}

const SENTINEL = '\u200B';

export function LetterbloomStudio({
  activeTab: tab,
  onTabChange,
  initialShowTutorial = false,
  skipIntro,
  onToggleSkipIntro,
  onReplayIntro,
}: LetterbloomStudioProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(initialShowTutorial);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gardenConfig, setGardenConfig] = useState<GardenConfig>(DEFAULT_GARDEN_CONFIG);
  const [posterConfig, setPosterConfig] = useState<PosterConfig>(DEFAULT_POSTER_CONFIG);
  const [typedTextMirror, setTypedTextMirror] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');
  const [creations, setCreations] = useState<SavedCreation[]>([]);
  const [libraryLoading, setLibraryLoading] = useState<boolean>(true);
  const [storageStatus, setStorageStatus] = useState<StorageStatus>({
    available: true,
    usedBytes: null,
    quotaBytes: null,
  });
  const [storageError, setStorageError] = useState<string | null>(null);
  const [hasUnsavedWork, setHasUnsavedWork] = useState(false);
  const [is3D, setIs3D] = useState(false);
  const [spawnCreature, setSpawnCreature] = useState<'auto' | PollinatorKind>('auto');
  const [plantSpecies, setPlantSpecies] = useState<FlowerSpeciesId>('poppy');
  const isVisible = useDocumentVisibility();

  const is3DRef = useRef(false);
  is3DRef.current = is3D;
  const plantSpeciesRef = useRef<FlowerSpeciesId>('poppy');
  plantSpeciesRef.current = plantSpecies;
  const tilt3dRef = useRef({ yaw: 0, pitch: 0 });

  const appRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hiddenInputRef = useRef<HTMLInputElement | null>(null);

  // Mutable simulation state for 60fps Canvas loop
  const lettersRef = useRef<LetterNode[]>([]);
  const butterfliesRef = useRef<Butterfly[]>([]);
  const plantedPoppiesRef = useRef<PlantedPoppy[]>([]);
  const targetSRef = useRef<number>(window.innerHeight * 0.28);
  const curSRef = useRef<number>(window.innerHeight * 0.28);
  const wasWrappedRef = useRef<boolean>(false);
  const caretPosRef = useRef<{ x: number; y: number; tx: number; ty: number }>({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
    tx: window.innerWidth / 2,
    ty: window.innerHeight / 2,
  });
  const viewRef = useRef<{ w: number; h: number; dpr: number }>({
    w: window.innerWidth,
    h: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 3),
  });
  const lastKeystrokeAtRef = useRef<number>(performance.now());
  const loadTimeRef = useRef<number>(performance.now());
  const wordSeedRef = useRef<number>((Math.random() * 0xffffffff) >>> 0);
  const wordLenRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number; active: boolean; isTouch: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
    isTouch: false,
  });
  const lastPlantAtRef = useRef<number>(-9999);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const keyHandledTickRef = useRef<boolean>(false);
  const isComposingRef = useRef<boolean>(false);
  const prevInputValRef = useRef<string>(SENTINEL);
  const toastTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const keyTickTimerRef = useRef<number | null>(null);
  const historyRef = useRef<HistoryState>(createHistoryState());
  const [historyMeta, setHistoryMeta] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });
  const configRef = useRef<GardenConfig>(gardenConfig);
  configRef.current = gardenConfig;

  const pal = useMemo(() => resolvePalette(gardenConfig), [gardenConfig]);
  const lightBg = isLightBg(pal.bg);
  const barLine = lightBg ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.22)';

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
      if (keyTickTimerRef.current !== null) window.clearTimeout(keyTickTimerRef.current);
    };
  }, []);

  const refreshLibrary = useCallback(async () => {
    setLibraryLoading(true);
    try {
      const [items, status] = await Promise.all([listCreations(), getStorageStatus()]);
      setCreations(items);
      setStorageStatus(status);
      setStorageError(null);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Local storage unavailable.');
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  // Load saved creations & check first-time tutorial
  useEffect(() => {
    void refreshLibrary();

    const prefs = loadPrefs();
    if (!prefs.hasSeenTutorial && !initialShowTutorial) {
      setTutorialOpen(true);
      savePrefs({ hasSeenTutorial: true });
    }
  }, [initialShowTutorial, refreshLibrary]);

  // Prevent accidental loss of unsaved work on browser close/refresh
  useEffect(() => {
    if (!hasUnsavedWork) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedWork]);

  // Sync theme-color meta
  useEffect(() => {
    const meta = document.getElementById('theme-color-meta');
    if (meta) {
      meta.setAttribute('content', tab === 'type' ? pal.bg : '#111110');
    }
  }, [pal.bg, tab]);

  const relayoutType = useCallback((snap = false) => {
    const { w, h } = viewRef.current;
    const cfg = configRef.current;
    const res = computeLayout(lettersRef.current, w, h, wasWrappedRef.current, {
      textAlign: cfg.textAlign,
      letterSpacing: cfg.letterSpacing,
      fontSizeScale: cfg.fontSizeScale,
      compositionWidth: cfg.compositionWidth,
    });
    targetSRef.current = res.S;
    wasWrappedRef.current = res.wrapped;
    caretPosRef.current.tx = res.caretX;
    caretPosRef.current.ty = res.caretY;

    if (snap) {
      curSRef.current = res.S;
      caretPosRef.current.x = res.caretX;
      caretPosRef.current.y = res.caretY;
    }

    lettersRef.current.forEach((l) => {
      const pos = res.positions.get(l.id);
      if (pos) {
        l.tx = pos.tx;
        l.ty = pos.ty;
        l.tw = pos.tw;
        if (snap || !l.positioned) {
          l.cx = pos.tx;
          l.cy = pos.ty;
          l.cw = pos.tw;
          l.positioned = true;
        }
      }
    });
  }, []);

  const rebuildAllStemsFromCurrentText = useCallback(
    (newText?: string, forcedSeed?: number) => {
      const txt =
        newText !== undefined
          ? newText
          : lettersRef.current
              .filter((l) => !l.deadAt)
              .map((l) => l.ch)
              .join('');

      lettersRef.current = [];
      let wSeed = forcedSeed ?? ((Math.random() * 0xffffffff) >>> 0);
      let idxInWord = 0;
      const now = performance.now();

      for (const ch of txt) {
        const isSpace = ch === ' ' || ch === '\n';
        const prev = lettersRef.current[lettersRef.current.length - 1] || null;
        const node: LetterNode = {
          id: allocId(),
          ch,
          wordSeed: wSeed,
          indexInWord: idxInWord,
          isFirstInWord: !isSpace && (!prev || prev.ch === ' ' || prev.ch === '\n'),
          bornAt: now - 10000,
          deadAt: null,
          cutAt: null,
          tx: 0,
          ty: 0,
          tw: 0,
          cx: 0,
          cy: 0,
          cw: 0,
          positioned: false,
          leanX: 0,
          leanY: 0,
          faceX: 0,
          faceY: 0,
          garden: { stems: [], tendril: null, cutStems: [] },
        };
        lettersRef.current.push(node);
        if (isSpace) {
          wSeed = ((wSeed + 2654435761) >>> 0);
          idxInWord = 0;
        } else {
          idxInWord++;
        }
      }

      wordSeedRef.current = wSeed;
      wordLenRef.current = idxInWord;
      relayoutType(true);

      lettersRef.current.forEach((l, i) => {
        if (l.ch === ' ' || l.ch === '\n') return;
        const prev = i > 0 ? lettersRef.current[i - 1] : null;
        const wS = l.tw / Math.max(1, targetSRef.current);
        const prevOff = prev ? (prev.tx - l.tx) / Math.max(1, targetSRef.current) : 0;
        l.garden = generateLetterGarden(l, prev, wS, prevOff, configRef.current);
        if (i + 1 < lettersRef.current.length && (lettersRef.current[i + 1].ch === ' ' || lettersRef.current[i + 1].ch === '\n')) {
          addCutBloomsToLetter(l, now - 10000, targetSRef.current, configRef.current);
        }
      });

      setTypedTextMirror(txt);
    },
    [relayoutType]
  );

  // Re-layout & regenerate stems when botanical / typography config changes
  useEffect(() => {
    rebuildAllStemsFromCurrentText();
  }, [
    gardenConfig.compositionStyle,
    gardenConfig.flowerSpecies,
    gardenConfig.density,
    gardenConfig.flowerSize,
    gardenConfig.stemLength,
    gardenConfig.petalVariation,
    gardenConfig.textAlign,
    gardenConfig.letterSpacing,
    gardenConfig.fontSizeScale,
    gardenConfig.compositionWidth,
    rebuildAllStemsFromCurrentText,
  ]);

  const getLiveText = () =>
    lettersRef.current
      .filter((l) => !l.deadAt)
      .map((l) => l.ch)
      .join('');

  const syncHistoryMeta = (h: HistoryState) => {
    setHistoryMeta({ canUndo: h.past.length > 0, canRedo: h.future.length > 0 });
  };

  const recordHistorySnapshot = useCallback(() => {
    historyRef.current = pushSnapshot(historyRef.current, {
      text: getLiveText(),
      seed: wordSeedRef.current,
    });
    syncHistoryMeta(historyRef.current);
  }, []);

  const handleUndo = useCallback(() => {
    const cur = { text: getLiveText(), seed: wordSeedRef.current };
    const { nextState, target } = stepUndo(historyRef.current, cur);
    if (!target) return;
    historyRef.current = nextState;
    syncHistoryMeta(nextState);
    rebuildAllStemsFromCurrentText(target.text, target.seed);
  }, [rebuildAllStemsFromCurrentText]);

  const handleRedo = useCallback(() => {
    const cur = { text: getLiveText(), seed: wordSeedRef.current };
    const { nextState, target } = stepRedo(historyRef.current, cur);
    if (!target) return;
    historyRef.current = nextState;
    syncHistoryMeta(nextState);
    rebuildAllStemsFromCurrentText(target.text, target.seed);
  }, [rebuildAllStemsFromCurrentText]);

  const syncMirrorText = () => {
    const txt = lettersRef.current
      .filter((l) => !l.deadAt)
      .map((l) => l.ch)
      .join('');
    setTypedTextMirror(txt);
  };

  const addCharacter = useCallback(
    (ch: string) => {
      recordHistorySnapshot();
      const now = performance.now();
      lastKeystrokeAtRef.current = now;

      if (ch === ' ' || ch === '\n') {
        const live = lettersRef.current.filter((l) => !l.deadAt);
        const last = live[live.length - 1];
        if (last && last.ch !== ' ' && last.ch !== '\n') {
          addCutBloomsToLetter(last, now, targetSRef.current, configRef.current);
        }
        lettersRef.current.push({
          id: allocId(),
          ch,
          wordSeed: wordSeedRef.current,
          indexInWord: wordLenRef.current,
          isFirstInWord: false,
          bornAt: now,
          deadAt: null,
          cutAt: null,
          tx: 0,
          ty: 0,
          tw: 0,
          cx: 0,
          cy: 0,
          cw: 0,
          positioned: false,
          leanX: 0,
          leanY: 0,
          faceX: 0,
          faceY: 0,
          garden: { stems: [], tendril: null, cutStems: [] },
        });
        wordSeedRef.current = (Math.random() * 0xffffffff) >>> 0;
        wordLenRef.current = 0;
        relayoutType(false);
        syncMirrorText();
        return;
      }

      const live = lettersRef.current.filter((l) => !l.deadAt);
      const prev = live[live.length - 1] || null;
      const isFirst = !prev || prev.ch === ' ' || prev.ch === '\n';

      const letter: LetterNode = {
        id: allocId(),
        ch,
        wordSeed: wordSeedRef.current,
        indexInWord: wordLenRef.current,
        isFirstInWord: isFirst,
        bornAt: now,
        deadAt: null,
        cutAt: null,
        tx: 0,
        ty: 0,
        tw: 0,
        cx: 0,
        cy: 0,
        cw: 0,
        positioned: false,
        leanX: 0,
        leanY: 0,
        faceX: 0,
        faceY: 0,
        garden: { stems: [], tendril: null, cutStems: [] },
      };
      lettersRef.current.push(letter);
      wordLenRef.current++;
      relayoutType(false);

      const wS = letter.tw / Math.max(1, targetSRef.current);
      const prevOffsetS = prev ? (prev.tx - letter.tx) / Math.max(1, targetSRef.current) : 0;
      letter.garden = generateLetterGarden(letter, prev, wS, prevOffsetS, configRef.current);
      setHasUnsavedWork(true);
      syncMirrorText();
    },
    [relayoutType]
  );

  const witherLastLetter = useCallback(() => {
    const now = performance.now();
    lastKeystrokeAtRef.current = now;
    const live = lettersRef.current.filter((l) => !l.deadAt);
    if (live.length === 0) return;
    const last = live[live.length - 1];
    last.deadAt = now;

    if (last.ch === ' ' || last.ch === '\n') {
      const prev = live[live.length - 2];
      if (prev && prev.ch !== ' ' && prev.ch !== '\n') {
        wordSeedRef.current = prev.wordSeed;
        wordLenRef.current = prev.indexInWord + 1;
        prev.cutAt = null;
        prev.garden.cutStems = [];
      }
    } else {
      wordLenRef.current = Math.max(0, wordLenRef.current - 1);
      const prev = live[live.length - 2];
      if (prev && prev.ch !== ' ' && prev.ch !== '\n' && prev.wordSeed === last.wordSeed) {
        prev.cutAt = null;
        prev.garden.cutStems = [];
      }
    }
    relayoutType(false);
    syncMirrorText();
  }, [relayoutType]);

  const clearAllLetters = useCallback(() => {
    if (getLiveText().length > 0) {
      recordHistorySnapshot();
    }
    lastKeystrokeAtRef.current = performance.now();
    lettersRef.current = [];
    wordSeedRef.current = (Math.random() * 0xffffffff) >>> 0;
    wordLenRef.current = 0;
    wasWrappedRef.current = false;
    relayoutType(false);
    syncMirrorText();
  }, [relayoutType, recordHistorySnapshot]);

  const focusInputIfDesktop = useCallback(() => {
    if (tab !== 'type' || drawerOpen || tutorialOpen) return;
    if (window.matchMedia('(pointer: fine)').matches) {
      hiddenInputRef.current?.focus({ preventScroll: true });
    }
  }, [tab, drawerOpen, tutorialOpen]);

  const resetHiddenInput = () => {
    const el = hiddenInputRef.current;
    if (!el) return;
    el.value = SENTINEL;
    prevInputValRef.current = SENTINEL;
    try {
      el.setSelectionRange(1, 1);
    } catch {
      // ignore
    }
  };

  const buildCurrentSceneOpts = useCallback(
    (now: number, withCaret: boolean): SceneRenderOpts => {
      const cfg = configRef.current;
      const currentPal = resolvePalette(cfg);
      const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const reduced = systemReduced || cfg.reducedMotionOverride;
      const boilFrame = Math.floor(now / 120);
      const live = lettersRef.current.filter((l) => !l.deadAt);
      const S = curSRef.current;

      const letterStates = lettersRef.current.map((l) => {
        let witherScale = 1;
        if (l.deadAt) {
          witherScale = reduced ? 0 : 1 - easeOutCubic((now - l.deadAt) / 260);
        }
        const liveIdx = live.indexOf(l);
        const isLastInWord =
          !l.deadAt &&
          l.ch !== ' ' &&
          l.ch !== '\n' &&
          (liveIdx === live.length - 1 || live[liveIdx + 1].ch === ' ' || live[liveIdx + 1].ch === '\n');
        const cutElapsedMs = l.cutAt ? now - l.cutAt : -1;
        let tendrilMaxFrac = 1;
        if (l.cutAt) {
          const recoil = Math.min(0.85, 20 / Math.max(1, 0.6 * S));
          const p = reduced ? 1 : clamp((now - l.cutAt) / 150, 0, 1);
          tendrilMaxFrac = 1 - recoil * p;
        }
        return {
          letter: l,
          cx: l.cx,
          cy: l.cy,
          S,
          elapsedMs: now - l.bornAt,
          witherScale,
          birthT: (now - l.bornAt) / 1000,
          leanX: l.leanX,
          leanY: l.leanY,
          faceX: l.faceX,
          faceY: l.faceY,
          isLastInWord,
          cutElapsedMs,
          tendrilMaxFrac,
          showLetter: true,
        };
      });

      const loadProg = reduced ? 1 : easeOutCubic((now - loadTimeRef.current) / 600);
      const sinceKey = now - lastKeystrokeAtRef.current;
      const blinkOn = reduced || sinceKey < 500 || Math.floor(now / 530) % 2 === 0;

      return {
        W: viewRef.current.w,
        H: viewRef.current.h,
        pal: currentPal,
        bgStyle: cfg.bgStyle,
        windIntensity: cfg.windIntensity,
        growthSpeed: cfg.growthSpeed,
        S,
        now,
        boilFrame,
        noBoil: reduced,
        isReducedMotion: reduced,
        letterStates,
        extraPoppies: plantedPoppiesRef.current,
        extraButterflies: butterfliesRef.current.map((bf, idx) => {
          if (bf.kind) return bf;
          const kinds = getPollinatorsForSpecies(cfg.flowerSpecies, 'auto');
          return { ...bf, kind: kinds[idx % kinds.length] };
        }),
        lightDisc: null,
        showCaret: withCaret && blinkOn,
        caretPos: { x: caretPosRef.current.x, y: caretPosRef.current.y },
        caretH: 0.8 * S * loadProg,
        caretW: Math.max(2, 0.03 * S),
        view3d: is3DRef.current
          ? (() => {
              const ptr = pointerRef.current;
              const vw = Math.max(1, viewRef.current.w);
              const vh = Math.max(1, viewRef.current.h);
              const tYaw = ptr.active ? ((ptr.x / vw) * 2 - 1) * 0.85 : 0.22;
              const tPitch = ptr.active ? ((ptr.y / vh) * 2 - 1) * 0.85 : -0.14;
              tilt3dRef.current.yaw += (tYaw - tilt3dRef.current.yaw) * 0.12;
              tilt3dRef.current.pitch += (tPitch - tilt3dRef.current.pitch) * 0.12;
              return { yaw: tilt3dRef.current.yaw, pitch: tilt3dRef.current.pitch };
            })()
          : undefined,
      };
    },
    []
  );

  // Keyboard listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (tab === 'type') {
          const opts = buildCurrentSceneOpts(performance.now(), false);
          if (e.shiftKey) exportSceneSvg(opts);
          else void exportScenePng(opts, viewRef.current.dpr);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (tab === 'type' && !drawerOpen && !tutorialOpen && !settingsOpen) {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (tab === 'type' && !drawerOpen && !tutorialOpen && !settingsOpen) {
          e.preventDefault();
          handleRedo();
        }
        return;
      }

      if (tab !== 'type' || drawerOpen || tutorialOpen || settingsOpen) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const tag = document.activeElement?.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tag === 'INPUT' && document.activeElement !== hiddenInputRef.current) return;
      if ((e.key === 'Enter' || e.key === ' ') && tag === 'BUTTON') return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        keyHandledTickRef.current = true;
        if (keyTickTimerRef.current !== null) window.clearTimeout(keyTickTimerRef.current);
        keyTickTimerRef.current = window.setTimeout(() => {
          keyHandledTickRef.current = false;
        }, 0);
        witherLastLetter();
        resetHiddenInput();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        keyHandledTickRef.current = true;
        if (keyTickTimerRef.current !== null) window.clearTimeout(keyTickTimerRef.current);
        keyTickTimerRef.current = window.setTimeout(() => {
          keyHandledTickRef.current = false;
        }, 0);
        if (e.shiftKey) addCharacter('\n');
        else clearAllLetters();
        resetHiddenInput();
      } else if (e.key === ' ') {
        e.preventDefault();
        keyHandledTickRef.current = true;
        if (keyTickTimerRef.current !== null) window.clearTimeout(keyTickTimerRef.current);
        keyTickTimerRef.current = window.setTimeout(() => {
          keyHandledTickRef.current = false;
        }, 0);
        addCharacter(' ');
        resetHiddenInput();
      } else if (Array.from(e.key).length === 1 && !isComposingRef.current) {
        e.preventDefault();
        keyHandledTickRef.current = true;
        if (keyTickTimerRef.current !== null) window.clearTimeout(keyTickTimerRef.current);
        keyTickTimerRef.current = window.setTimeout(() => {
          keyHandledTickRef.current = false;
        }, 0);
        addCharacter(e.key);
        resetHiddenInput();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, drawerOpen, tutorialOpen, settingsOpen, addCharacter, witherLastLetter, clearAllLetters, handleUndo, handleRedo, buildCurrentSceneOpts]);

  // Resize & VisualViewport
  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const maxDpr = w < 768 ? 2 : 3;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      viewRef.current = { w, h, dpr };
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      relayoutType(true);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const vv = window.visualViewport;
    let prevVVH = vv?.height ?? window.innerHeight;
    const syncVV = () => {
      if (!vv) return;
      document.documentElement.style.setProperty('--vv-top', `${vv.offsetTop}px`);
      document.documentElement.style.setProperty('--vv-height', `${vv.height}px`);
      if (vv.height > prevVVH + 100 && document.activeElement === hiddenInputRef.current) {
        hiddenInputRef.current?.blur();
      }
      prevVVH = vv.height;
      handleResize();
    };
    vv?.addEventListener('resize', syncVV);
    vv?.addEventListener('scroll', syncVV);

    return () => {
      window.removeEventListener('resize', handleResize);
      vv?.removeEventListener('resize', syncVV);
      vv?.removeEventListener('scroll', syncVV);
    };
  }, [relayoutType]);

  // Font load invalidation
  useEffect(() => {
    document.fonts?.load('600 100px "Playfair Display"').then(() => {
      clearGlyphWidthCache();
      relayoutType(true);
    });
  }, [relayoutType]);

  // Main Type Canvas animation loop (pauses when tab is hidden)
  useEffect(() => {
    if (tab !== 'type' || !isVisible) return;
    const mountCanvas = canvasRef.current;
    if (mountCanvas) {
      const { w, h, dpr } = viewRef.current;
      mountCanvas.width = Math.round(w * dpr);
      mountCanvas.height = Math.round(h * dpr);
      relayoutType(true);
    }

    let rafId = 0;
    let lastAt = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - lastAt, 64);
      lastAt = now;

      const cfg = configRef.current;
      const systemReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const reduced = systemReduced || cfg.reducedMotionOverride;

      for (let i = lettersRef.current.length - 1; i >= 0; i--) {
        const l = lettersRef.current[i];
        if (l.deadAt && (now - l.deadAt >= 300 || reduced)) {
          lettersRef.current.splice(i, 1);
        }
      }

      for (let i = plantedPoppiesRef.current.length - 1; i >= 0; i--) {
        if (now - plantedPoppiesRef.current[i].bornAt > 60000) {
          plantedPoppiesRef.current.splice(i, 1);
        }
      }

      const k = reduced ? 1 : 1 - Math.exp(-dt / 80);
      curSRef.current = lerp(curSRef.current, targetSRef.current, k);
      caretPosRef.current.x = lerp(caretPosRef.current.x, caretPosRef.current.tx, k);
      caretPosRef.current.y = lerp(caretPosRef.current.y, caretPosRef.current.ty, k);

      const reach = Math.max(260, 3.2 * curSRef.current);
      const ptr = pointerRef.current;
      lettersRef.current.forEach((l) => {
        l.cx = lerp(l.cx, l.tx, k);
        l.cy = lerp(l.cy, l.ty, k);
        l.cw = lerp(l.cw, l.tw, k);

        let targetLeanX = 0,
          targetLeanY = 0,
          targetFaceX = 0,
          targetFaceY = 0;
        if (ptr.active && !reduced) {
          const dx = ptr.x - l.cx;
          const dy = ptr.y - (l.cy - 0.6 * curSRef.current);
          const d = Math.hypot(dx, dy);
          if (d < reach && d > 0.001) {
            const s = smoothstep(1 - d / reach);
            targetLeanX = (dx / d) * s;
            targetLeanY = (dy / d) * s;
          }
          if (d < 300 && d > 0.001) {
            const s = smoothstep(1 - d / 300) * Math.min(1, d / 40);
            targetFaceX = (dx / d) * s;
            targetFaceY = (dy / d) * s;
          }
        }
        l.leanX = lerp(l.leanX, targetLeanX, 0.07);
        l.leanY = lerp(l.leanY, targetLeanY, 0.07);
        l.faceX = lerp(l.faceX, targetFaceX, 0.09);
        l.faceY = lerp(l.faceY, targetFaceY, 0.09);
      });

      updateButterflies(
        butterfliesRef.current,
        lettersRef.current,
        curSRef.current,
        viewRef.current.w,
        dt,
        now
      );

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        ctx.setTransform(viewRef.current.dpr, 0, 0, viewRef.current.dpr, 0, 0);
        renderScene(createCanvasBackend(ctx), buildCurrentSceneOpts(now, true));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(focusInputIfDesktop, 50);
    return () => {
      cancelAnimationFrame(rafId);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, [tab, isVisible, buildCurrentSceneOpts, focusInputIfDesktop]);

  // Canvas pointer interactions
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tab !== 'type') return;
    pointerRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      isTouch: e.pointerType === 'touch',
    };
    hiddenInputRef.current?.focus({ preventScroll: true });
    resetHiddenInput();

    const now = performance.now();
    const dt = now - lastTapRef.current.time;
    const dist = Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y);
    if (dt < 340 && dist < 40) {
      if (now - lastPlantAtRef.current >= 1800) {
        lastPlantAtRef.current = now;
        if (plantedPoppiesRef.current.length >= 14) plantedPoppiesRef.current.shift();
        const pool: Array<Exclude<FlowerSpeciesId, 'mixed'>> = [
          'poppy',
          'daisy',
          'lavender',
          'rose',
          'sunburst',
        ];
        const chosen =
          plantSpeciesRef.current === 'mixed'
            ? pool[Math.floor(Math.random() * pool.length)]
            : plantSpeciesRef.current;
        plantedPoppiesRef.current.push({
          id: allocId(),
          x: e.clientX,
          y: e.clientY,
          R: 0.24 * curSRef.current,
          rot: -0.5 + Math.random(),
          phase1: Math.random() * Math.PI * 2,
          phase2: Math.random() * Math.PI * 2,
          variant: Math.floor(Math.random() * 3),
          bornAt: now,
          species: chosen,
        });
      }
      lastTapRef.current.time = 0;
    } else {
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      if (butterfliesRef.current.length >= 6) butterfliesRef.current[0].leaving = true;
      const fromLeft = e.clientX < viewRef.current.w * 0.5;
      butterfliesRef.current.push({
        id: allocId(),
        x: fromLeft ? -30 : viewRef.current.w + 30,
        y: viewRef.current.h * (0.15 + Math.random() * 0.65),
        vx: fromLeft ? 0.15 : -0.15,
        vy: 0,
        s: Math.max(14, 0.15 * curSRef.current),
        tilt: 0,
        open: 0.5,
        state: 'flying',
        targetPoppy: null,
        wanderX: e.clientX,
        wanderY: e.clientY,
        bornAt: now,
        seed: Math.random() * 100,
      });
    }
  };

  const handleSaveCurrentGarden = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const text = typedTextMirror.trim() || 'untitled garden';
    const thumbCanvas = document.createElement('canvas');
    try {
      const fullResBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      const maxDim = 540;
      const sc = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
      thumbCanvas.width = Math.round(canvas.width * sc);
      thumbCanvas.height = Math.round(canvas.height * sc);
      const tctx = thumbCanvas.getContext('2d');
      if (tctx) tctx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const thumbnailBlob = await new Promise<Blob | null>((r) => thumbCanvas.toBlob(r, 'image/png'));

      const creation: SavedCreation = {
        id: `garden-${Date.now()}`,
        title: text.slice(0, 32),
        kind: 'garden',
        text,
        seed: wordSeedRef.current,
        config: { ...gardenConfig },
        thumbnailDataUrl: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveCreation(creation, {
        thumbnailBlob: thumbnailBlob ?? undefined,
        fullResBlob: fullResBlob ?? undefined,
      });
      await refreshLibrary();
      setHasUnsavedWork(false);
      showToast('Saved garden to My Garden');
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to save garden.');
      showToast('Could not save locally');
    } finally {
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
    }
  };

  const handleSavePoster = async (blobs: { thumbnailBlob: Blob; fullResBlob: Blob }) => {
    const title = (posterConfig.words || 'poster').trim().slice(0, 32);
    const creation: SavedCreation = {
      id: `poster-${Date.now()}`,
      title,
      kind: 'poster',
      text: posterConfig.words,
      seed: posterConfig.seed,
      config: { ...gardenConfig },
      posterConfig: { ...posterConfig },
      thumbnailDataUrl: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    try {
      await saveCreation(creation, blobs);
      await refreshLibrary();
      setHasUnsavedWork(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save poster.';
      setStorageError(message);
      throw err instanceof Error ? err : new Error(message);
    }
  };

  const switchTab = (next: StudioTab) => {
    if (next === 'poster') {
      const typed = typedTextMirror.trim();
      if (typed) setPosterConfig((prev) => ({ ...prev, words: typed.slice(0, 60) }));
    }
    onTabChange(next);
  };

  const isTypeTab = tab === 'type';

  return (
    <div
      ref={appRef}
      className="fixed left-0 right-0 overflow-hidden font-mono-ui select-none"
      style={{
        top: 'var(--vv-top, 0px)',
        height: 'var(--vv-height, 100dvh)',
        backgroundColor: isTypeTab ? pal.bg : '#111110',
        color: isTypeTab ? pal.type : '#EDEDED',
      }}
    >
      {/* Hidden mobile-mirrored input */}
      <input
        ref={hiddenInputRef}
        id="garden-hidden-input"
        name="garden-input"
        type="text"
        defaultValue={SENTINEL}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Type to grow a garden"
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={() => {
          isComposingRef.current = false;
          const el = hiddenInputRef.current;
          if (!el) return;
          const val = el.value.replace(/\u200B/g, '');
          const prev = prevInputValRef.current.replace(/\u200B/g, '');
          if (val.length > prev.length) {
            for (const ch of val.slice(prev.length)) addCharacter(ch);
          }
          resetHiddenInput();
        }}
        onInput={() => {
          if (keyHandledTickRef.current || isComposingRef.current) return;
          const el = hiddenInputRef.current;
          if (!el) return;
          const val = el.value.replace(/\u200B/g, '');
          const prev = prevInputValRef.current.replace(/\u200B/g, '');
          if (val.includes('\n')) {
            clearAllLetters();
          } else if (val.length < prev.length) {
            for (let i = 0; i < prev.length - val.length; i++) witherLastLetter();
          } else if (val.length > prev.length) {
            for (const ch of val.slice(prev.length)) addCharacter(ch);
          } else if (el.value.length === 0) {
            witherLastLetter();
          }
          resetHiddenInput();
        }}
        className="fixed top-0 left-0 w-px h-px opacity-0 text-[16px] pointer-events-none border-0 p-0 m-0 bg-transparent text-transparent outline-none"
      />

      {/* Screen-reader live summary */}
      <div className="sr-only" aria-live="polite">
        {typedTextMirror ? `Current garden text: ${typedTextMirror}` : 'Empty garden canvas. Type to grow poppies.'}
      </div>

      {/* Top Navigation Chrome */}
      <header className="fixed top-0 left-0 right-0 z-30 flex flex-wrap items-center justify-between gap-y-2 gap-x-2 px-3 sm:px-6 pt-3 sm:pt-4 pointer-events-none">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <span
            className="text-[13px] sm:text-[15px] tracking-[0.04em]"
            style={{ color: isTypeTab ? pal.type : '#FFFFFF' }}
          >
            letterbloom
          </span>
          <button
            type="button"
            onClick={onReplayIntro}
            title="Replay Aurevon entrance"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border transition-colors opacity-75 hover:opacity-100"
            style={{
              borderColor: isTypeTab ? barLine : '#3A3A38',
              color: isTypeTab ? pal.type : '#BDBDBD',
            }}
          >
            <Sparkles className="w-3 h-3" /> Intro
          </button>
        </div>

        <nav
          aria-label="Studio mode"
          className="order-last sm:order-none w-full sm:w-auto flex justify-center pointer-events-auto"
        >
          <div
            className="inline-flex items-center p-0.5 sm:p-1 gap-0.5 sm:gap-1 rounded-full border max-w-full"
            style={{
              backgroundColor: isTypeTab ? pal.bg : '#111110',
              borderColor: isTypeTab ? barLine : '#3A3A38',
            }}
          >
            {(
              [
                ['type', 'Type'],
                ['poster', 'Poster'],
                ['discover', 'Discover'],
                ['library', 'My Garden'],
              ] as Array<[StudioTab, string]>
            ).map(([id, label]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchTab(id)}
                  aria-pressed={active}
                  aria-current={active ? 'page' : undefined}
                  className="px-2.5 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-[13px] tracking-[0.03em] leading-none transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active
                      ? isTypeTab
                        ? pal.type
                        : '#FFFFFF'
                      : 'transparent',
                    color: active
                      ? isTypeTab
                        ? pal.bg
                        : '#000000'
                      : isTypeTab
                        ? pal.type
                        : '#BDBDBD',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">

          {isTypeTab && (
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              aria-label="Customize garden"
              aria-expanded={drawerOpen}
              className="p-2 rounded-full border transition-colors"
              style={{
                backgroundColor: pal.bg,
                borderColor: barLine,
                color: pal.type,
              }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setTutorialOpen(true)}
            aria-label="Open field guide and shortcuts"
            className="p-2 rounded-full border transition-colors"
            style={{
              backgroundColor: isTypeTab ? pal.bg : '#111110',
              borderColor: isTypeTab ? barLine : '#3A3A38',
              color: isTypeTab ? pal.type : '#BDBDBD',
            }}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            className="p-2 rounded-full border transition-colors"
            style={{
              backgroundColor: isTypeTab ? pal.bg : '#111110',
              borderColor: isTypeTab ? barLine : '#3A3A38',
              color: isTypeTab ? pal.type : '#BDBDBD',
            }}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      {tab === 'type' && (
        <>
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={(e) => {
              pointerRef.current = {
                x: e.clientX,
                y: e.clientY,
                active: true,
                isTouch: e.pointerType === 'touch',
              };
            }}
            onPointerUp={(e) => {
              if (e.pointerType === 'touch') pointerRef.current.active = false;
            }}
            onPointerLeave={() => {
              pointerRef.current.active = false;
            }}
            className="absolute inset-0 w-full h-full block cursor-text"
          />

          {/* Mobile empty-state tap-to-type prompt */}
          {typedTextMirror.length === 0 && (
            <button
              type="button"
              onClick={() => {
                hiddenInputRef.current?.focus({ preventScroll: true });
                resetHiddenInput();
              }}
              className="sm:hidden fixed bottom-24 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full border text-xs tracking-wider opacity-80"
              style={{ borderColor: barLine, color: pal.type, backgroundColor: pal.bg }}
            >
              Tap to type…
            </button>
          )}

          {/* Bottom Bar */}
          <div
            className="fixed left-3 right-3 md:left-[26px] md:right-[20px] bottom-3 md:bottom-[34px] pb-[env(safe-area-inset-bottom)] z-20 flex flex-wrap items-center justify-between gap-2 md:gap-4 text-[11px] md:text-[13px] tracking-[0.06em] pointer-events-none"
            style={{ color: pal.type }}
          >
            <div className="hidden sm:flex items-center flex-wrap gap-5 md:gap-[24px] opacity-85">
              <span>type to grow</span>
              <span>space cuts</span>
              <span>backspace withers</span>
              <span>enter clears</span>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-end w-full sm:w-auto gap-2 pointer-events-auto">
              <div
                className="inline-flex flex-wrap items-center justify-center border rounded-full px-1.5 py-1 gap-1 sm:gap-1.5 max-w-full"
                style={{ borderColor: barLine, backgroundColor: pal.bg }}
                role="group"
                aria-label="Color palette"
              >
                {PALETTES.map((p, i) => {
                  const active = gardenConfig.paletteIdx === i && !gardenConfig.customBg;
                  const sameBg = p.bg === pal.bg;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() =>
                        setGardenConfig((prev) => ({
                          ...prev,
                          paletteIdx: i,
                          customBg: null,
                          customFlower: null,
                          customType: null,
                        }))
                      }
                      aria-label={`${p.name} palette`}
                      aria-pressed={active}
                      className="relative w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 rounded-full grid place-items-center transition-transform hover:scale-110"
                      style={{
                        backgroundColor: p.bg,
                        border: `1.5px solid ${active ? pal.type : sameBg ? barLine : 'transparent'}`,
                        transform: active ? 'scale(1.1)' : undefined,
                      }}
                    >
                      <span
                        className="w-[46%] h-[46%] rounded-full block"
                        style={{ backgroundColor: p.flower }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1.5 max-w-full">
                {(typedTextMirror.length > 0 || historyMeta.canUndo) && (
                  <button
                    type="button"
                    onClick={typedTextMirror.length > 0 ? witherLastLetter : handleUndo}
                    title="Undo"
                    aria-label="Undo"
                    className="px-2.5 py-2 rounded-full border text-xs hover:opacity-80"
                    style={{ borderColor: barLine, color: pal.type }}
                  >
                    Undo
                  </button>
                )}
                {historyMeta.canRedo && (
                  <button
                    type="button"
                    onClick={handleRedo}
                    title="Redo"
                    aria-label="Redo"
                    className="p-2 rounded-full border hover:opacity-80"
                    style={{ borderColor: barLine, color: pal.type }}
                  >
                    <Redo2 className="w-3.5 h-3.5" />
                  </button>
                )}
                {typedTextMirror.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllLetters}
                    title="Clear field"
                    aria-label="Clear field"
                    className="p-2 rounded-full border hover:opacity-80"
                    style={{ borderColor: barLine, color: pal.type }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                <div
                  className="inline-flex items-center rounded-full border overflow-hidden"
                  style={{ borderColor: barLine, color: pal.type }}
                >
                  <select
                    aria-label="Select insect to fly"
                    value={spawnCreature}
                    onChange={(e) => setSpawnCreature(e.target.value as 'auto' | PollinatorKind)}
                    className="bg-transparent pl-2.5 pr-1 py-1.5 text-[11px] outline-none cursor-pointer"
                    style={{ color: pal.type }}
                  >
                    <option value="auto" className="bg-[#161615] text-white">Auto Insect</option>
                    <option value="butterfly" className="bg-[#161615] text-white">Butterfly</option>
                    <option value="bee" className="bg-[#161615] text-white">Honey Bee</option>
                    <option value="dragonfly" className="bg-[#161615] text-white">Dragonfly</option>
                    <option value="ladybug" className="bg-[#161615] text-white">Ladybug</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const now = performance.now();
                      if (butterfliesRef.current.length >= 6) butterfliesRef.current[0].leaving = true;
                      const autoKinds = getPollinatorsForSpecies(gardenConfig.flowerSpecies, 'auto');
                      const chosenKind: PollinatorKind =
                        spawnCreature === 'auto'
                          ? autoKinds[butterfliesRef.current.length % autoKinds.length]
                          : spawnCreature;
                      butterfliesRef.current.push({
                        id: allocId(),
                        x: -30,
                        y: viewRef.current.h * (0.28 + Math.random() * 0.25),
                        vx: 0.15,
                        vy: 0,
                        s: Math.max(14, 0.15 * curSRef.current),
                        tilt: 0,
                        open: 0.5,
                        state: 'flying',
                        targetPoppy: null,
                        wanderX: viewRef.current.w * 0.5,
                        wanderY: viewRef.current.h * 0.4,
                        bornAt: now,
                        seed: Math.random() * 100,
                        kind: chosenKind,
                      });
                    }}
                    title="Release selected insect"
                    aria-label="Release selected insect"
                    className="px-2.5 py-1.5 border-l text-[11px] hover:opacity-80"
                    style={{ borderColor: barLine, color: pal.type }}
                  >
                    + Fly
                  </button>
                </div>

                <div
                  className="inline-flex items-center rounded-full border overflow-hidden"
                  style={{ borderColor: barLine, color: pal.type }}
                >
                  <select
                    aria-label="Select flower to plant"
                    value={plantSpecies}
                    onChange={(e) => setPlantSpecies(e.target.value as FlowerSpeciesId)}
                    className="bg-transparent pl-2.5 pr-1 py-1.5 text-[11px] outline-none cursor-pointer"
                    style={{ color: pal.type }}
                  >
                    <option value="poppy" className="bg-[#161615] text-white">Poppy</option>
                    <option value="daisy" className="bg-[#161615] text-white">Daisy</option>
                    <option value="lavender" className="bg-[#161615] text-white">Lavender</option>
                    <option value="rose" className="bg-[#161615] text-white">Rose</option>
                    <option value="sunburst" className="bg-[#161615] text-white">Sunburst</option>
                    <option value="mixed" className="bg-[#161615] text-white">Mix</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const now = performance.now();
                      if (plantedPoppiesRef.current.length >= 14) plantedPoppiesRef.current.shift();
                      const pool: Array<Exclude<FlowerSpeciesId, 'mixed'>> = [
                        'poppy',
                        'daisy',
                        'lavender',
                        'rose',
                        'sunburst',
                      ];
                      const chosen =
                        plantSpecies === 'mixed'
                          ? pool[Math.floor(Math.random() * pool.length)]
                          : plantSpecies;
                      plantedPoppiesRef.current.push({
                        id: allocId(),
                        x: viewRef.current.w * (0.2 + Math.random() * 0.6),
                        y: viewRef.current.h * (0.25 + Math.random() * 0.45),
                        R: 0.24 * curSRef.current,
                        rot: -0.5 + Math.random(),
                        phase1: Math.random() * Math.PI * 2,
                        phase2: Math.random() * Math.PI * 2,
                        variant: Math.floor(Math.random() * 4),
                        bornAt: now,
                        species: chosen,
                      });
                    }}
                    title="Plant selected flower"
                    aria-label="Plant selected flower"
                    className="px-2.5 py-1.5 border-l text-[11px] hover:opacity-80"
                    style={{ borderColor: barLine, color: pal.type }}
                  >
                    + Plant
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setIs3D((v) => !v)}
                  aria-pressed={is3D}
                  title="Toggle 3D depth parallax"
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-full border text-[11px] leading-none transition-colors"
                  style={{
                    borderColor: is3D ? pal.type : barLine,
                    backgroundColor: is3D ? pal.type : 'transparent',
                    color: is3D ? pal.bg : pal.type,
                  }}
                >
                  <Box className="w-3 h-3" /> 3D
                </button>
                <button
                  type="button"
                  onClick={handleSaveCurrentGarden}
                  title="Save to My Garden"
                  aria-label="Save garden"
                  className="p-2 rounded-full border hover:opacity-80"
                  style={{ borderColor: barLine, color: pal.type }}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => void exportScenePng(buildCurrentSceneOpts(performance.now(), false), viewRef.current.dpr)}
                  className="px-3 md:px-3.5 py-2 rounded-full border text-[11px] md:text-[13px] leading-none hover:opacity-80"
                  style={{ borderColor: barLine, color: pal.type }}
                >
                  PNG
                </button>
                <button
                  type="button"
                  onClick={() => exportSceneSvg(buildCurrentSceneOpts(performance.now(), false))}
                  className="px-3 md:px-3.5 py-2 rounded-full border text-[11px] md:text-[13px] leading-none hover:opacity-80"
                  style={{ borderColor: barLine, color: pal.type }}
                >
                  SVG
                </button>
              </div>
            </div>
          </div>

          <PersonalizationDrawer
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            text={typedTextMirror}
            onTextChange={(txt) => rebuildAllStemsFromCurrentText(txt)}
            config={gardenConfig}
            onConfigChange={(patch) => setGardenConfig((prev) => ({ ...prev, ...patch }))}
            onRegrow={() => rebuildAllStemsFromCurrentText(undefined, (Math.random() * 0xffffffff) >>> 0)}
          />
        </>
      )}

      {tab === 'poster' && (
        <PosterStudio
          posterConfig={posterConfig}
          onPosterConfigChange={(patch) => setPosterConfig((prev) => ({ ...prev, ...patch }))}
          gardenConfig={gardenConfig}
          onGardenConfigChange={(patch) => setGardenConfig((prev) => ({ ...prev, ...patch }))}
          onSavePoster={handleSavePoster}
        />
      )}

      {tab === 'discover' && (
        <DiscoverView
          onSelectSample={(text, seed, cfg, targetTab = 'type') => {
            configRef.current = cfg;
            setGardenConfig(cfg);
            setPosterConfig((prev) => ({ ...prev, words: text, seed }));
            rebuildAllStemsFromCurrentText(text, seed);
            onTabChange(targetTab);
          }}
        />
      )}

      {tab === 'library' && (
        <MyGardenView
          creations={creations}
          loading={libraryLoading}
          storageStatus={storageStatus}
          storageError={storageError}
          onGoType={() => onTabChange('type')}
          onOpen={(c) => {
            configRef.current = c.config;
            setGardenConfig(c.config);
            if (c.kind === 'poster' && c.posterConfig) {
              setPosterConfig(c.posterConfig);
              onTabChange('poster');
            } else {
              rebuildAllStemsFromCurrentText(c.text, c.seed);
              onTabChange('type');
            }
          }}
          onRename={async (id, title) => {
            const target = creations.find((x) => x.id === id);
            if (!target) return;
            await saveCreation({ ...target, title, updatedAt: Date.now() });
            await refreshLibrary();
          }}
          onDuplicate={async (id) => {
            await duplicateCreation(id);
            await refreshLibrary();
            showToast('Duplicated creation');
          }}
          onDelete={async (id) => {
            await deleteCreation(id);
            await refreshLibrary();
          }}
          onClearAll={async () => {
            await clearAllCreations();
            await refreshLibrary();
          }}
        />
      )}

      <Toast message={toastMsg} />

      <OnboardingModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        skipIntro={skipIntro}
        onToggleSkipIntro={onToggleSkipIntro}
        gardenConfig={gardenConfig}
        onConfigChange={(patch) => setGardenConfig((prev) => ({ ...prev, ...patch }))}
        onReplayTutorial={() => setTutorialOpen(true)}
        onReplayIntro={onReplayIntro}
        onClearLibrary={async () => {
          await clearAllCreations();
          setCreations([]);
          showToast('Local library cleared');
        }}
        savedCount={creations.length}
      />
    </div>
  );
}
