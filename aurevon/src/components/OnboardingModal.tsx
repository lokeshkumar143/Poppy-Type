import { Modal } from './ui/Modal';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Type in Letterbloom',
    desc: 'Type any word or quote. Press Space to cut stems with end blooms, Backspace to wither, and Enter to clear.',
  },
  {
    num: '02',
    title: 'Upload a Photograph',
    desc: 'Open Portrait Studio to drag, drop, or select a JPG, PNG, or WebP photo—processed 100% locally in your browser.',
  },
  {
    num: '03',
    title: 'Transform into Bloom Art',
    desc: 'Choose from 6 botanical styles with face/subject protection, tone controls, and interactive Before/After comparison.',
  },
  {
    num: '04',
    title: 'Customize Posters & Layers',
    desc: 'Switch to Poster Studio to arrange multiple text, botanical, and photo layers across 8 print & social formats.',
  },
  {
    num: '05',
    title: 'Save to My Garden',
    desc: 'Bookmark any garden, portrait, or poster to your private IndexedDB library to reopen, rename, or duplicate later.',
  },
  {
    num: '06',
    title: 'Export High-Res Artwork',
    desc: 'Download crisp PNG (1×/2×), JPEG, vector SVG, looping MP4/WebM video, or full PNG animation frame ZIPs.',
  },
];

const SHORTCUTS = [
  { key: 'A – Z / 0 – 9', action: 'Grow letters & blooms' },
  { key: 'Space', action: 'Cut word & add end blooms' },
  { key: 'Backspace', action: 'Wither last letter' },
  { key: 'Shift + Enter', action: 'Insert new line' },
  { key: 'Enter', action: 'Clear field' },
  { key: 'Ctrl / Cmd + Z', action: 'Undo / Shift+Z Redo' },
  { key: 'Ctrl / Cmd + S', action: 'Download PNG' },
  { key: 'Ctrl / Cmd + Shift + S', action: 'Download SVG' },
];

export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Where Every Word Finds Its Bloom"
      subtitle="Poppy Type · Field Guide"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        {STEPS.map((s) => (
          <div key={s.num} className="p-3.5 rounded-xl bg-[#111110] border border-[#262624]">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] text-[#D9603A]">{s.num}</span>
              <h3 className="text-xs font-medium text-white">{s.title}</h3>
            </div>
            <p className="text-[11px] leading-relaxed text-[#9A9A95]">{s.desc}</p>
          </div>
        ))}
      </div>

      <div className="border-t border-[#262624] pt-5 mb-6">
        <h3 className="text-[11px] uppercase tracking-[0.1em] text-[#8C8C88] mb-3">
          Keyboard Shortcuts &amp; Canvas Gestures
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SHORTCUTS.map((sc) => (
            <div
              key={sc.key}
              className="flex items-center justify-between text-xs py-1.5 px-3 rounded-lg bg-[#111110]"
            >
              <span className="text-[#9A9A95]">{sc.action}</span>
              <kbd className="text-[11px] px-2 py-0.5 rounded bg-[#222220] text-white border border-[#323230]">
                {sc.key}
              </kbd>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-[#8C8C88] mt-3">
          Tip: Click anywhere on the Type canvas to summon a white butterfly, double-click to plant a poppy, or use the accessible + Butterfly / + Poppy controls.
        </p>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-6 py-2.5 rounded-full bg-white text-black text-xs font-medium hover:bg-white/90 transition-colors"
        >
          Start creating
        </button>
      </div>
    </Modal>
  );
}
