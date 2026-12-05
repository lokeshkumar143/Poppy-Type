import { useState } from 'react';
import { PALETTES } from '../data/palettes';
import type { GardenConfig } from '../types/garden';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Modal } from './ui/Modal';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  skipIntro: boolean;
  onToggleSkipIntro: (next: boolean) => void;
  gardenConfig: GardenConfig;
  onConfigChange: (patch: Partial<GardenConfig>) => void;
  onReplayTutorial: () => void;
  onReplayIntro: () => void;
  onClearLibrary: () => Promise<void>;
  savedCount: number;
}

export function SettingsModal({
  open,
  onClose,
  skipIntro,
  onToggleSkipIntro,
  gardenConfig,
  onConfigChange,
  onReplayTutorial,
  onReplayIntro,
  onClearLibrary,
  savedCount,
}: SettingsModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Settings"
        subtitle="Poppy Type · Preferences"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-6 text-xs">
          {/* Experience */}
          <section className="space-y-3">
            <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
              Experience &amp; Motion
            </h3>

            <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#111110] border border-[#262624] cursor-pointer">
              <div>
                <div className="text-white font-medium">Skip Aurevon entrance on load</div>
                <div className="text-[11px] text-[#8C8C88]">
                  Open directly into Letterbloom when revisiting Poppy Type
                </div>
              </div>
              <input
                type="checkbox"
                checked={skipIntro}
                onChange={(e) => onToggleSkipIntro(e.target.checked)}
                className="accent-white w-4 h-4 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#111110] border border-[#262624] cursor-pointer">
              <div>
                <div className="text-white font-medium">Reduced motion mode</div>
                <div className="text-[11px] text-[#8C8C88]">
                  Disable hand-drawn boil, sway, and spring animations
                </div>
              </div>
              <input
                type="checkbox"
                checked={gardenConfig.reducedMotionOverride}
                onChange={(e) => onConfigChange({ reducedMotionOverride: e.target.checked })}
                className="accent-white w-4 h-4 shrink-0"
              />
            </label>
          </section>

          {/* Default Palette */}
          <section className="space-y-2.5 border-t border-[#262624] pt-5">
            <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
              Active Palette
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {PALETTES.map((p, i) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() =>
                    onConfigChange({
                      paletteIdx: i,
                      customBg: null,
                      customFlower: null,
                      customType: null,
                    })
                  }
                  aria-label={`${p.name} palette`}
                  aria-pressed={gardenConfig.paletteIdx === i}
                  className={`h-9 rounded-lg border flex items-center justify-center ${
                    gardenConfig.paletteIdx === i ? 'border-white' : 'border-[#2E2E2C]'
                  }`}
                  style={{ backgroundColor: p.bg }}
                >
                  <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: p.flower }} />
                </button>
              ))}
            </div>
          </section>

          {/* Navigation & Guide */}
          <section className="space-y-2.5 border-t border-[#262624] pt-5">
            <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
              Help &amp; Entrance
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReplayTutorial();
                }}
                className="px-4 py-2 rounded-full border border-[#2E2E2C] text-[#EDEDED] hover:border-white transition-colors"
              >
                Replay Field Guide
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReplayIntro();
                }}
                className="px-4 py-2 rounded-full border border-[#2E2E2C] text-[#EDEDED] hover:border-white transition-colors"
              >
                Replay Aurevon Entrance
              </button>
            </div>
          </section>

          {/* Local Data */}
          <section className="space-y-2.5 border-t border-[#262624] pt-5">
            <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">
              Local Storage ({savedCount} saved)
            </h3>
            <p className="text-[11px] text-[#8C8C88] leading-relaxed">
              All gardens, posters, and portraits are stored privately in your browser&apos;s IndexedDB. Nothing is sent to any server.
            </p>
            <button
              type="button"
              disabled={savedCount === 0}
              onClick={() => setConfirmClear(true)}
              className="px-4 py-2 rounded-full border border-[#3A2828] text-[#E5989B] hover:border-[#E5989B] disabled:opacity-40 transition-colors"
            >
              Clear local library
            </button>
          </section>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmClear}
        title="Clear local library?"
        message={`This will permanently delete all ${savedCount} saved creations from your browser's IndexedDB storage.`}
        confirmLabel="Clear all"
        destructive
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={async () => {
          setClearing(true);
          try {
            await onClearLibrary();
            setConfirmClear(false);
          } finally {
            setClearing(false);
          }
        }}
      />
    </>
  );
}
