import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_GARDEN_CONFIG,
  DEFAULT_POSTER_CONFIG,
  DISCOVER_SAMPLES,
  FLOWER_SPECIES,
  type DiscoverSample,
} from '../data/palettes';
import { clearGlyphWidthCache } from '../engine/botanical';
import { rebuildPosterGarden, renderPosterFrame } from '../engine/poster';
import { createCanvasBackend } from '../engine/renderer';
import type { FlowerSpeciesId, GardenConfig, PosterConfig } from '../types/garden';

interface DiscoverViewProps {
  onSelectSample: (
    text: string,
    seed: number,
    config: GardenConfig,
    targetTab?: 'type' | 'poster'
  ) => void;
}

function SampleCard({
  sample,
  onOpen,
  onOpenPoster,
}: {
  sample: DiscoverSample;
  onOpen: () => void;
  onOpenPoster: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const draw = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cfg: GardenConfig = {
        ...DEFAULT_GARDEN_CONFIG,
        paletteIdx: sample.paletteIdx,
        compositionStyle: sample.style,
        motionPreset: sample.preset,
        flowerSpecies: sample.species,
      };
      const pCfg: PosterConfig = {
        ...DEFAULT_POSTER_CONFIG,
        words: sample.text,
        seed: sample.seed,
        format: 'square',
        backdropStyle: 'solid',
        frameStyle: 'none',
        ambientStyle: 'none',
        stampStyle: 'none',
        pollinatorMode: 'none',
        showCaption: false,
      };
      const garden = rebuildPosterGarden(pCfg, cfg);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, 540, 540);
      ctx.scale(0.5, 0.5);
      renderPosterFrame(createCanvasBackend(ctx), garden, cfg, 1200, {
        isReducedMotion: true,
      });
      ctx.restore();
    };

    draw();
    document.fonts?.load('600 100px "Playfair Display"').then(() => {
      clearGlyphWidthCache();
      draw();
    });

    return () => {
      cancelled = true;
    };
  }, [sample]);

  return (
    <article className="group rounded-2xl bg-[#161615] border border-[#262624] overflow-hidden flex flex-col">
      <div className="aspect-square w-full overflow-hidden bg-[#111110]">
        <canvas
          ref={canvasRef}
          width={540}
          height={540}
          className="w-full h-full object-cover block"
          aria-label={`Generated botanical composition for ${sample.title}`}
        />
      </div>
      <div className="p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-playfair text-lg text-white leading-snug truncate">{sample.title}</h3>
          <p className="text-[11px] font-mono-ui text-[#8C8C88] truncate">{sample.subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpen}
            className="px-3.5 py-2 rounded-full border border-[#2E2E2C] text-xs font-mono-ui text-white hover:border-white hover:bg-white hover:text-black transition-colors"
          >
            Remix
          </button>
          <button
            type="button"
            onClick={onOpenPoster}
            className="px-3 py-2 rounded-full border border-[#2E2E2C] text-xs font-mono-ui text-[#CFCFC9] hover:border-white hover:text-white transition-colors"
            title="Open in Poster Studio"
          >
            Poster
          </button>
        </div>
      </div>
    </article>
  );
}

export function DiscoverView({ onSelectSample }: DiscoverViewProps) {
  const [speciesFilter, setSpeciesFilter] = useState<'all' | FlowerSpeciesId>('all');
  const filteredSamples =
    speciesFilter === 'all'
      ? DISCOVER_SAMPLES
      : DISCOVER_SAMPLES.filter((s) => s.species === speciesFilter);

  const buildSampleConfig = (sample: DiscoverSample): GardenConfig => ({
    ...DEFAULT_GARDEN_CONFIG,
    paletteIdx: sample.paletteIdx,
    compositionStyle: sample.style,
    motionPreset: sample.preset,
    flowerSpecies: sample.species,
  });

  return (
    <div className="h-full overflow-y-auto bg-[#111110] text-[#EDEDED] px-4 sm:px-6 md:px-10 pt-28 sm:pt-24 pb-16">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8 max-w-2xl">
          <p className="text-[11px] font-mono-ui uppercase tracking-[0.12em] text-[#8C8C88] mb-2">
            Discover · Botanical Gallery
          </p>
          <h1 className="font-playfair text-3xl md:text-5xl text-white mb-3">
            Editorial flower compositions
          </h1>
          <p className="text-xs md:text-sm font-mono-ui text-[#9A9A95] leading-relaxed">
            Explore curated combinations of flower species, typography, palettes, composition styles, and motion presets. Open any study in Type or Poster Studio.
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-2 mb-8" role="group" aria-label="Filter templates by flower species">
          <button
            type="button"
            onClick={() => setSpeciesFilter('all')}
            aria-pressed={speciesFilter === 'all'}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-mono-ui transition-colors ${
              speciesFilter === 'all'
                ? 'border-white bg-white text-black'
                : 'border-[#2E2E2C] text-[#9A9A95] hover:border-[#666662] hover:text-white'
            }`}
          >
            All ({DISCOVER_SAMPLES.length})
          </button>
          {FLOWER_SPECIES.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => setSpeciesFilter(sp.id)}
              aria-pressed={speciesFilter === sp.id}
              className={`px-3.5 py-1.5 rounded-full border text-xs font-mono-ui transition-colors ${
                speciesFilter === sp.id
                  ? 'border-white bg-white text-black'
                  : 'border-[#2E2E2C] text-[#9A9A95] hover:border-[#666662] hover:text-white'
              }`}
            >
              {sp.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredSamples.map((sample) => (
            <SampleCard
              key={sample.id}
              sample={sample}
              onOpen={() => onSelectSample(sample.text, sample.seed, buildSampleConfig(sample), 'type')}
              onOpenPoster={() =>
                onSelectSample(sample.text, sample.seed, buildSampleConfig(sample), 'poster')
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
