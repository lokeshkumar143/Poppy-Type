import { useEffect, useState } from 'react';
import { Flower2 } from 'lucide-react';

const ENTRANCE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const OVERLAY_EASE = 'cubic-bezier(0.76, 0, 0.24, 1)';

export type IntroDestination = 'garden' | 'portrait' | 'discover' | 'library' | 'tutorial';

interface NavbarProps {
  exiting?: boolean;
  onNavigate?: (dest: IntroDestination) => void;
}

const NAV_ITEMS: Array<{ label: string; dest: IntroDestination }> = [
  { label: 'Enter Letterbloom', dest: 'garden' },
  { label: 'Bloom Portrait', dest: 'portrait' },
  { label: 'Discover', dest: 'discover' },
  { label: 'My Garden', dest: 'library' },
  { label: 'How It Works', dest: 'tutorial' },
];

export function Navbar({ exiting = false, onNavigate }: NavbarProps) {
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 100);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <>
      <header
        className={`fixed top-0 left-0 w-full z-50 transition-all duration-500 ${
          scrolled ? 'bg-black/80 backdrop-blur-md' : 'bg-transparent'
        } ${exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      >
        <nav
          aria-label="Poppy Type Aurevon navigation"
          className="max-w-[1440px] mx-auto px-6 md:px-10 flex items-center justify-between h-16 md:h-20"
        >
          <a
            href="#intro"
            onClick={(e) => {
              e.preventDefault();
              setMenuOpen(false);
            }}
            className={`text-white text-xl md:text-2xl font-semibold tracking-tight z-50 transition-all duration-700 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
            }`}
            style={{ transitionTimingFunction: ENTRANCE_EASE }}
          >
            Aurevon
          </a>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="aurevon-overlay-menu"
            className={`hidden md:flex px-5 py-2 rounded-full border border-white/20 text-white/90 text-sm hover:bg-white/10 items-center gap-2 transition-all duration-700 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              transitionDelay: mounted ? '200ms' : '0ms',
            }}
          >
            {menuOpen ? 'Close' : 'Navigate'}
          </button>

          <div
            className={`hidden md:flex items-center gap-2 transition-all duration-700 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              transitionDelay: mounted ? '400ms' : '0ms',
            }}
          >
            <span className="text-[11px] font-mono-ui uppercase tracking-[0.16em] text-white/60">
              Poppy Type
            </span>
            <Flower2 className="w-6 h-6 text-white/90" aria-hidden="true" />
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            aria-controls="aurevon-overlay-menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`md:hidden w-8 h-8 flex flex-col items-center justify-center gap-1.5 z-50 transition-all duration-700 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
            }`}
            style={{
              transitionTimingFunction: ENTRANCE_EASE,
              transitionDelay: mounted ? '200ms' : '0ms',
            }}
          >
            <span
              className={`w-6 h-[2px] bg-white transition-transform duration-500 ${
                menuOpen ? 'rotate-45 translate-y-[4px]' : ''
              }`}
              style={{ transitionTimingFunction: OVERLAY_EASE }}
            />
            <span
              className={`w-6 h-[2px] bg-white transition-transform duration-500 ${
                menuOpen ? '-rotate-45 -translate-y-[4px]' : ''
              }`}
              style={{ transitionTimingFunction: OVERLAY_EASE }}
            />
          </button>
        </nav>
      </header>

      <div
        id="aurevon-overlay-menu"
        className={`fixed inset-0 z-40 bg-black flex flex-col items-center justify-center transition-all duration-700 ${
          menuOpen ? 'opacity-100 visible' : 'opacity-0 invisible'
        }`}
        style={{ transitionTimingFunction: OVERLAY_EASE }}
        aria-hidden={!menuOpen}
      >
        <div className="flex flex-col items-center gap-7 md:gap-8">
          {NAV_ITEMS.map((item, index) => (
            <button
              key={item.dest}
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onNavigate?.(item.dest);
              }}
              className={`text-white font-instrument text-4xl md:text-6xl hover:opacity-60 transition-all duration-[600ms] bg-transparent border-0 cursor-pointer ${
                menuOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
              }`}
              style={{
                transitionTimingFunction: OVERLAY_EASE,
                transitionDelay: menuOpen ? `${150 + index * 70}ms` : '0ms',
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
