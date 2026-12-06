import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Navbar, type IntroDestination } from './Navbar';

const ENTRANCE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const WALK_EASE = 'cubic-bezier(0.32, 0, 0.24, 1)';
const DOOR_SWING_EASE = 'cubic-bezier(0.25, 0.85, 0.35, 1)';
const VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260819_212700_3bb9329b-5c50-4257-a09b-ca85cf3654a3.mp4';

interface AurevonIntroProps {
  hasVisitedBefore: boolean;
  onEnterComplete: (dest: IntroDestination) => void;
}

interface DoorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
  offsetX: number;
  offsetY: number;
  renderedW: number;
  renderedH: number;
}

export function AurevonIntro({ hasVisitedBefore, onEnterComplete }: AurevonIntroProps) {
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'approach' | 'swing' | 'enter'>('idle');
  const [doorRect, setDoorRect] = useState<DoorRect | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);

  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const doorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 300);
    return () => {
      window.clearTimeout(t);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    if (videoReady) return;
    const fallbackTimer = window.setTimeout(() => {
      setVideoError(true);
    }, 6500);
    return () => window.clearTimeout(fallbackTimer);
  }, [videoReady]);

  const computeDoorRect = useCallback((): DoorRect => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const vid = bgVideoRef.current;
    const vidW = vid?.videoWidth || 1280;
    const vidH = vid?.videoHeight || 720;

    const scale = Math.max(vw / vidW, vh / vidH);
    const renderedW = vidW * scale;
    const renderedH = vidH * scale;
    const offsetX = (vw - renderedW) * 0.5;
    const offsetY = (vh - renderedH) * 0.5;

    const normW = 0.162;
    const normTop = 0.175;
    const normBottom = 0.815;

    const width = renderedW * normW;
    const left = offsetX + (renderedW - width) * 0.5;
    const top = offsetY + renderedH * normTop;
    const height = renderedH * (normBottom - normTop);

    return { left, top, width, height, vw, vh, offsetX, offsetY, renderedW, renderedH };
  }, []);

  useEffect(() => {
    if (phase === 'idle') return;
    const onResize = () => setDoorRect(computeDoorRect());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [phase, computeDoorRect]);

  // Paint the single live video frame onto the 3D door-leaf canvas (zero duplicate video decode!)
  useEffect(() => {
    if (phase === 'idle' || !doorRect || videoError) return;
    const canvas = doorCanvasRef.current;
    const vid = bgVideoRef.current;
    if (!canvas || !vid || vid.readyState < 2) return;

    canvas.width = Math.max(1, Math.round(doorRect.width));
    canvas.height = Math.max(1, Math.round(doorRect.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const drawFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        vid,
        doorRect.offsetX - doorRect.left,
        doorRect.offsetY - doorRect.top,
        doorRect.renderedW,
        doorRect.renderedH
      );
      if (phase === 'approach' || phase === 'swing') {
        rafId = requestAnimationFrame(drawFrame);
      }
    };
    drawFrame();
    return () => cancelAnimationFrame(rafId);
  }, [phase, doorRect, videoError]);

  const triggerDoorTransition = (dest: IntroDestination) => {
    if (phase !== 'idle') return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vid = bgVideoRef.current;
    if (
      reducedMotion ||
      videoError ||
      !videoReady ||
      !vid ||
      vid.readyState < 2 ||
      vid.videoWidth === 0
    ) {
      onEnterComplete(dest);
      return;
    }

    const rect = computeDoorRect();
    setDoorRect(rect);
    setPhase('approach');

    const t1 = window.setTimeout(() => setPhase('swing'), 260);
    const t2 = window.setTimeout(() => setPhase('enter'), 1050);
    const t3 = window.setTimeout(() => onEnterComplete(dest), 1650);
    timersRef.current.push(t1, t2, t3);
  };

  const handleEnterClick = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    triggerDoorTransition('garden');
  };

  const isEntering = phase !== 'idle';
  const isSwinging = phase === 'swing' || phase === 'enter';
  const isWalkingIn = phase === 'enter';

  const originX = doorRect
    ? `${((doorRect.left + doorRect.width * 0.5) / doorRect.vw) * 100}%`
    : '50%';
  const originY = doorRect
    ? `${((doorRect.top + doorRect.height * 0.5) / doorRect.vh) * 100}%`
    : '50%';

  const cameraTransform =
    phase === 'idle'
      ? undefined
      : phase === 'approach'
        ? 'scale(1.08)'
        : phase === 'swing'
          ? 'scale(1.18)'
          : 'scale(6.8)';

  const cameraDuration =
    phase === 'enter' ? '700ms' : phase === 'swing' ? '850ms' : '500ms';

  const wallClipPath =
    doorRect && isEntering
      ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${doorRect.left}px ${doorRect.top}px, ${doorRect.left}px ${doorRect.top + doorRect.height}px, ${doorRect.left + doorRect.width}px ${doorRect.top + doorRect.height}px, ${doorRect.left + doorRect.width}px ${doorRect.top}px, ${doorRect.left}px ${doorRect.top}px)`
      : undefined;

  return (
    <div className="bg-black min-h-screen relative overflow-hidden">
      <Navbar exiting={isEntering} onNavigate={triggerDoorTransition} />

      <section className="relative w-full h-screen overflow-hidden flex items-end justify-center bg-[#1C1C1B]">
        {/* World Stage */}
        <div
          className="absolute inset-0"
          style={{
            transformOrigin: `${originX} ${originY}`,
            transform: cameraTransform,
            transitionProperty: 'transform',
            transitionDuration: cameraDuration,
            transitionTimingFunction: isWalkingIn ? WALK_EASE : ENTRANCE_EASE,
          }}
        >
          {/* Interior Ember gallery revealed inside doorway */}
          {isEntering && doorRect && (
            <div
              className="absolute overflow-hidden bg-[#1C1C1B]"
              style={{
                left: doorRect.left - 2,
                top: doorRect.top - 2,
                width: doorRect.width + 4,
                height: doorRect.height + 4,
              }}
            >
              <div
                className="absolute inset-0 transition-opacity duration-700"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 0%, rgba(255, 224, 190, 0.14) 0%, rgba(28, 28, 27, 0.96) 45%, #121211 100%)',
                  opacity: isWalkingIn ? 0 : 1,
                }}
              />
              <div
                className="absolute inset-0 pointer-events-none transition-opacity duration-500"
                style={{
                  boxShadow:
                    'inset 0 14px 30px rgba(0,0,0,0.85), inset 10px 0 24px rgba(0,0,0,0.7), inset -10px 0 24px rgba(0,0,0,0.7)',
                  opacity: isWalkingIn ? 0 : 1,
                }}
              />
            </div>
          )}

          {/* Single Background Video or Botanical Fallback */}
          <div
            className={`absolute inset-0 transition-all ${
              mounted
                ? 'scale-100 opacity-100 duration-[1400ms]'
                : 'scale-105 opacity-0 duration-[1400ms]'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              clipPath: wallClipPath,
            }}
          >
            {!videoError ? (
              <video
                ref={bgVideoRef}
                src={VIDEO_URL}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                onCanPlay={() => setVideoReady(true)}
                onError={() => setVideoError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="w-full h-full flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at 50% 25%, #2a3324 0%, #141913 55%, #0b0c0a 100%)',
                }}
              >
                <div
                  className="w-[min(44vw,260px)] h-[min(62vh,480px)] border border-white/10"
                  style={{
                    background:
                      'repeating-linear-gradient(to bottom, #161412 0px, #161412 34px, #0a0908 35px, #1e1b18 38px)',
                    boxShadow: '0 0 80px rgba(217, 96, 58, 0.14)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Subtle loading indicator */}
          {!videoReady && !videoError && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-6 h-6 rounded-full border border-white/25 border-t-white/80 animate-spin" />
            </div>
          )}

          {/* Single-hinged 3D door leaf powered by canvas mirror of the single video */}
          {isEntering && doorRect && !videoError && (
            <div
              className="absolute pointer-events-none"
              style={{
                left: doorRect.left,
                top: doorRect.top,
                width: doorRect.width,
                height: doorRect.height,
                perspective: '1100px',
                transformStyle: 'preserve-3d',
              }}
            >
              <div
                className="relative w-full h-full overflow-hidden"
                style={{
                  transformOrigin: 'left center',
                  transform: isSwinging ? 'rotateY(-84deg)' : 'rotateY(0deg)',
                  transition: `transform 950ms ${DOOR_SWING_EASE}`,
                  boxShadow: isSwinging
                    ? '18px 0 40px rgba(0, 0, 0, 0.85)'
                    : '0 0 0 rgba(0, 0, 0, 0)',
                }}
              >
                <canvas
                  ref={doorCanvasRef}
                  className="w-full h-full block pointer-events-none"
                />
                <div
                  className="absolute inset-0 transition-opacity duration-700"
                  style={{
                    background:
                      'linear-gradient(to right, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.15) 88%, rgba(255,220,180,0.18) 98%, rgba(255,240,220,0.35) 100%)',
                    opacity: isSwinging ? 1 : 0,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Seamless Ember fade before entering Letterbloom */}
        {isWalkingIn && (
          <div
            className="fixed inset-0 z-40 bg-[#1C1C1B] pointer-events-none transition-opacity duration-500"
            style={{ opacity: 1 }}
          />
        )}

        {/* Bottom gradient scrim for crisp typography contrast over flowers */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[58vh] z-[5] bg-gradient-to-t from-black/80 via-black/45 to-transparent transition-opacity duration-500 ${
            isEntering ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Foreground copy & CTA */}
        <div
          className={`relative z-10 text-center px-6 pb-16 md:pb-24 max-w-4xl mx-auto transition-opacity duration-400 ${
            isEntering ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <h1
            className={`font-instrument text-white text-[2.5rem] leading-[0.95] sm:text-5xl md:text-6xl lg:text-7xl mb-5 md:mb-6 transition-all duration-[900ms] ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              transitionDelay: mounted ? '400ms' : '0ms',
            }}
          >
            Where Every Word
            <br className="hidden sm:block" /> Finds Its Bloom.
          </h1>

          <p
            className={`text-white/75 text-sm sm:text-base md:text-lg mb-8 md:mb-10 max-w-lg mx-auto leading-relaxed transition-all duration-[900ms] ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              transitionDelay: mounted ? '600ms' : '0ms',
            }}
          >
            An interactive botanical playground. Type living letters, compose editorial posters, and watch your words bloom.
          </p>

          <div
            className={`flex flex-col items-center gap-3 transition-all duration-[900ms] ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              transitionDelay: mounted ? '800ms' : '0ms',
            }}
          >
            <a
              href="#type"
              onClick={handleEnterClick}
              className="inline-block px-8 py-3.5 bg-white text-black text-sm md:text-base font-medium rounded-full hover:bg-white/90 transition-colors"
            >
              Enter the Garden
            </a>

            {hasVisitedBefore && (
              <button
                type="button"
                onClick={() => onEnterComplete('garden')}
                className="text-xs font-mono-ui tracking-wider text-white/65 hover:text-white transition-colors bg-transparent border-0 cursor-pointer py-1"
              >
                Skip entrance →
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
