import { X, RotateCcw } from 'lucide-react';
import {
  COMPOSITION_STYLES,
  DEFAULT_GARDEN_CONFIG,
  FLOWER_SPECIES,
  MOTION_PRESETS,
  PALETTES,
} from '../data/palettes';
import type { GardenBgStyle, GardenConfig, TextAlign } from '../types/garden';
import { ColorWell, SliderField } from './ui/Controls';

interface PersonalizationDrawerProps {
  open: boolean;
  onClose: () => void;
  text: string;
  onTextChange: (nextText: string) => void;
  config: GardenConfig;
  onConfigChange: (patch: Partial<GardenConfig>) => void;
  onRegrow: () => void;
}

export function PersonalizationDrawer({
  open,
  onClose,
  text,
  onTextChange,
  config,
  onConfigChange,
  onRegrow,
}: PersonalizationDrawerProps) {
  if (!open) return null;

  return (
    <aside
      aria-label="Personalization Studio"
      className="fixed top-0 right-0 bottom-0 w-full max-w-[360px] z-40 bg-[#161615] border-l border-[#262624] text-[#EDEDED] font-mono-ui flex flex-col shadow-2xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#262624]">
        <div>
          <h2 className="font-playfair text-xl text-white">Customize Garden</h2>
          <p className="text-[11px] text-[#8C8C88]">Live typography &amp; botanical controls</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onConfigChange(DEFAULT_GARDEN_CONFIG);
              onRegrow();
            }}
            title="Reset to defaults"
            aria-label="Reset customization to defaults"
            className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white hover:border-white transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization panel"
            className="p-2 rounded-full border border-[#2E2E2C] text-[#BDBDBD] hover:text-white hover:border-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {/* A. Text */}
        <section className="space-y-3">
          <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">A. Text</h3>
          <div>
            <label htmlFor="custom-text-area" className="sr-only">
              Garden text
            </label>
            <textarea
              id="custom-text-area"
              rows={2}
              maxLength={80}
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              placeholder="Type words, quotes, or names…"
              className="w-full bg-[#0E0E0D] border border-[#2E2E2C] focus:border-white rounded-xl px-3 py-2.5 text-white font-playfair text-lg outline-none resize-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {(['left', 'center', 'right'] as TextAlign[]).map((align) => (
              <button
                key={align}
                type="button"
                onClick={() => onConfigChange({ textAlign: align })}
                aria-pressed={config.textAlign === align}
                className={`flex-1 py-1.5 rounded-lg border text-xs capitalize transition-colors ${
                  config.textAlign === align
                    ? 'border-white bg-[#1E1E1C] text-white'
                    : 'border-[#2E2E2C] text-[#8C8C88] hover:text-white'
                }`}
              >
                {align}
              </button>
            ))}
          </div>

          <SliderField
            label="Type size"
            value={config.fontSizeScale}
            min={0.6}
            max={1.3}
            step={0.05}
            display={`${Math.round(config.fontSizeScale * 100)}%`}
            onChange={(v) => onConfigChange({ fontSizeScale: v })}
          />
          <SliderField
            label="Letter spacing"
            value={config.letterSpacing}
            min={0}
            max={0.22}
            step={0.01}
            display={config.letterSpacing.toFixed(2)}
            onChange={(v) => onConfigChange({ letterSpacing: v })}
          />
          <SliderField
            label="Composition width"
            value={config.compositionWidth}
            min={0.5}
            max={0.95}
            step={0.05}
            display={`${Math.round(config.compositionWidth * 100)}%`}
            onChange={(v) => onConfigChange({ compositionWidth: v })}
          />
        </section>

        {/* B. Flowers */}
        <section className="space-y-3 border-t border-[#262624] pt-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">B. Flowers</h3>
            <button
              type="button"
              onClick={onRegrow}
              className="text-[11px] text-white/80 hover:text-white underline underline-offset-2"
            >
              Regrow stems
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] uppercase tracking-[0.06em] text-[#8C8C88]">Botanical species</span>
            <div className="grid grid-cols-2 gap-2">
              {FLOWER_SPECIES.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onConfigChange({ flowerSpecies: sp.id })}
                  aria-pressed={config.flowerSpecies === sp.id}
                  className={`text-left p-2.5 rounded-xl border transition-colors ${
                    config.flowerSpecies === sp.id
                      ? 'border-white bg-[#1E1E1C]'
                      : 'border-[#2E2E2C] hover:border-[#666662]'
                  }`}
                >
                  <div className="text-xs text-white">{sp.label}</div>
                  <div className="text-[10px] text-[#8C8C88] leading-tight mt-0.5">{sp.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-[10px] uppercase tracking-[0.06em] text-[#8C8C88]">Composition style</span>
            <div className="grid grid-cols-2 gap-2">
              {COMPOSITION_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onConfigChange({ compositionStyle: st.id })}
                  aria-pressed={config.compositionStyle === st.id}
                  className={`text-left p-2.5 rounded-xl border transition-colors ${
                    config.compositionStyle === st.id
                      ? 'border-white bg-[#1E1E1C]'
                      : 'border-[#2E2E2C] hover:border-[#666662]'
                  }`}
                >
                  <div className="text-xs text-white">{st.label}</div>
                  <div className="text-[10px] text-[#8C8C88] leading-tight mt-0.5">{st.description}</div>
                </button>
              ))}
            </div>
          </div>

          <SliderField
            label="Flower density"
            value={config.density}
            min={0.4}
            max={1.8}
            step={0.1}
            display={`${config.density.toFixed(1)}×`}
            onChange={(v) => onConfigChange({ density: v })}
          />
          <SliderField
            label="Flower size"
            value={config.flowerSize}
            min={0.6}
            max={1.5}
            step={0.05}
            display={`${Math.round(config.flowerSize * 100)}%`}
            onChange={(v) => onConfigChange({ flowerSize: v })}
          />
          <SliderField
            label="Stem length"
            value={config.stemLength}
            min={0.6}
            max={1.5}
            step={0.05}
            display={`${Math.round(config.stemLength * 100)}%`}
            onChange={(v) => onConfigChange({ stemLength: v })}
          />
          <SliderField
            label="Petal variation"
            value={config.petalVariation}
            min={0}
            max={1}
            step={0.1}
            display={`${Math.round(config.petalVariation * 100)}%`}
            onChange={(v) => onConfigChange({ petalVariation: v })}
          />
        </section>

        {/* C. Appearance */}
        <section className="space-y-3 border-t border-[#262624] pt-5">
          <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">C. Appearance</h3>
          <div className="grid grid-cols-5 gap-2">
            {PALETTES.map((p, idx) => (
              <button
                key={p.name}
                type="button"
                onClick={() =>
                  onConfigChange({
                    paletteIdx: idx,
                    customBg: null,
                    customFlower: null,
                    customType: null,
                  })
                }
                aria-label={`${p.name} palette`}
                aria-pressed={config.paletteIdx === idx && !config.customBg}
                className={`h-9 rounded-lg border flex items-center justify-center ${
                  config.paletteIdx === idx ? 'border-white' : 'border-[#2E2E2C]'
                }`}
                style={{ backgroundColor: p.bg }}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full"
                  style={{ backgroundColor: p.flower }}
                />
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <ColorWell
              label="Background"
              value={config.customBg || PALETTES[config.paletteIdx].bg}
              onChange={(v) => onConfigChange({ customBg: v })}
            />
            <ColorWell
              label="Flower"
              value={config.customFlower || PALETTES[config.paletteIdx].flower}
              onChange={(v) => onConfigChange({ customFlower: v })}
            />
            <ColorWell
              label="Text"
              value={config.customType || PALETTES[config.paletteIdx].type}
              onChange={(v) => onConfigChange({ customType: v })}
            />
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="text-[10px] uppercase tracking-wider text-[#8C8C88]">
              Background Option
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['solid', 'vignette', 'radial'] as GardenBgStyle[]).map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => onConfigChange({ bgStyle: bg })}
                  aria-pressed={config.bgStyle === bg}
                  className={`py-1.5 rounded-lg border text-[11px] capitalize ${
                    config.bgStyle === bg
                      ? 'border-white bg-[#1E1E1C] text-white'
                      : 'border-[#2E2E2C] text-[#8C8C88]'
                  }`}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* D. Animation */}
        <section className="space-y-3 border-t border-[#262624] pt-5 pb-4">
          <h3 className="text-[11px] uppercase tracking-[0.08em] text-[#8C8C88]">D. Animation</h3>
          <div className="grid grid-cols-2 gap-2">
            {MOTION_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => onConfigChange({ motionPreset: pr.id })}
                aria-pressed={config.motionPreset === pr.id}
                className={`text-left p-2.5 rounded-xl border transition-colors ${
                  config.motionPreset === pr.id
                    ? 'border-white bg-[#1E1E1C]'
                    : 'border-[#2E2E2C] hover:border-[#666662]'
                }`}
              >
                <div className="text-xs text-white">{pr.label}</div>
                <div className="text-[10px] text-[#8C8C88]">{pr.sub}</div>
              </button>
            ))}
          </div>

          <SliderField
            label="Growth speed"
            value={config.growthSpeed}
            min={0.5}
            max={2}
            step={0.1}
            display={`${config.growthSpeed.toFixed(1)}×`}
            onChange={(v) => onConfigChange({ growthSpeed: v })}
          />
          <SliderField
            label="Animation speed"
            value={config.animationSpeed}
            min={0.5}
            max={2}
            step={0.1}
            display={`${config.animationSpeed.toFixed(1)}×`}
            onChange={(v) => onConfigChange({ animationSpeed: v })}
          />
          <SliderField
            label="Wind intensity"
            value={config.windIntensity}
            min={0}
            max={2}
            step={0.1}
            display={`${config.windIntensity.toFixed(1)}×`}
            onChange={(v) => onConfigChange({ windIntensity: v })}
          />

          <label className="flex items-center justify-between text-xs text-[#CFCFC9] pt-1 cursor-pointer">
            <span>Reduced motion mode</span>
            <input
              type="checkbox"
              checked={config.reducedMotionOverride}
              onChange={(e) => onConfigChange({ reducedMotionOverride: e.target.checked })}
              className="accent-white w-4 h-4"
            />
          </label>
        </section>
      </div>
    </aside>
  );
}
