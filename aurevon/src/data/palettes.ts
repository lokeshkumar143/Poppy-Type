import type {
  CompositionStyleId,
  FlowerSpeciesId,
  GardenConfig,
  MotionPresetId,
  Palette,
  PosterAmbientStyle,
  PosterBackdropStyle,
  PosterConfig,
  PosterFormatId,
  PosterFrameStyle,
  PosterStampStyle,
} from '../types/garden';

export const PALETTES: Palette[] = [
  { name: 'Ember',  bg: '#1C1C1B', flower: '#D9603A', stem: '#A8A08A', flowerLine: '#FFD0B8', type: '#F4EFE6', core: '#0E0B0A' },
  { name: 'Night',  bg: '#0A1520', flower: '#F2502E', stem: '#6F8E9E', flowerLine: '#FFC2AE', type: '#FFFFFF', core: '#05080C' },
  { name: 'Soft',   bg: '#181F2C', flower: '#EB6F70', stem: '#8AA6A3', flowerLine: '#FFD6D2', type: '#FFFFFF', core: '#0B0E15' },
  { name: 'Field',  bg: '#22301F', flower: '#E8643C', stem: '#B9C79A', flowerLine: '#FFD8C2', type: '#F6F1E6', core: '#0F160E' },
  { name: 'Dusk',   bg: '#2A1E2E', flower: '#F07A5A', stem: '#B49AB8', flowerLine: '#FFD9CC', type: '#FFF4EE', core: '#140D16' },
  { name: 'Clay',   bg: '#3A2A22', flower: '#F28C5B', stem: '#C9B79C', flowerLine: '#FFE0CC', type: '#FFF6EC', core: '#1C130E' },
  { name: 'Linen',  bg: '#F1EBE0', flower: '#D9472B', stem: '#5E6B4E', flowerLine: '#FFD3C2', type: '#1E1B18', core: '#1E1B18' },
  { name: 'Butter', bg: '#F6E7B8', flower: '#D8432C', stem: '#4F6B3A', flowerLine: '#FFCDB8', type: '#241D14', core: '#241D14' },
  { name: 'Blush',  bg: '#F4D6D0', flower: '#C83A30', stem: '#6E7F5C', flowerLine: '#FFE1DA', type: '#2A1A18', core: '#2A1A18' },
  { name: 'Mono',   bg: '#0B0B0C', flower: '#E9E4DA', stem: '#6B6B6B', flowerLine: '#0B0B0C', type: '#FFFFFF', core: '#0B0B0C' },
];

export const MOTION_PRESETS: Array<{
  id: MotionPresetId;
  label: string;
  sub: string;
  duration: number;
  description: string;
}> = [
  { id: 'breathe', label: 'Breathe', sub: 'Slow sway · 3s', duration: 3000, description: 'Gentle organic sway across stems and blooms' },
  { id: 'grow',    label: 'Grow & wither', sub: 'Bloom, then back · 6s', duration: 6000, description: 'Letters bloom sequentially, then softly wither' },
  { id: 'typed',   label: 'Typed', sub: 'Type, cut, repeat · 5s', duration: 5000, description: 'Live typing rhythm with blinking caret' },
  { id: 'gust',    label: 'Gust', sub: 'Wind sweeps through · 4s', duration: 4000, description: 'A breeze front sweeps across the meadow' },
  { id: 'reach',   label: 'Reach', sub: 'Stems follow a light · 6s', duration: 6000, description: 'Stems and poppies lean toward an orbiting light' },
  { id: 'scatter', label: 'Scatter', sub: 'Random bloom, fade · 6s', duration: 6000, description: 'Staggered blossoms appear in organic order' },
  { id: 'visitor', label: 'Visitor', sub: 'Butterfly drops by · 7s', duration: 7000, description: 'A white butterfly lands on poppies and rests' },
];

export const COMPOSITION_STYLES: Array<{
  id: CompositionStyleId;
  label: string;
  description: string;
  stemMul: number;
  poppyBoost: number;
  leafMul: number;
  branchChance: number;
  spreadAngle: number;
}> = [
  { id: 'wild',      label: 'Wild Garden',          description: 'Organic asymmetrical stems and bridges', stemMul: 1.0,  poppyBoost: 0,     leafMul: 1.0,  branchChance: 0.30, spreadAngle: 0.35 },
  { id: 'botanical', label: 'Botanical Field',      description: 'Tall structured stems with rich foliage', stemMul: 1.25, poppyBoost: 0.12,  leafMul: 1.35, branchChance: 0.42, spreadAngle: 0.22 },
  { id: 'minimal',   label: 'Minimal Bloom',        description: 'Clean single stems and delicate buds',    stemMul: 0.85, poppyBoost: -0.08, leafMul: 0.55, branchChance: 0.12, spreadAngle: 0.18 },
  { id: 'dense',     label: 'Dense Garden',         description: 'Abundant overlapping blooms and vines',   stemMul: 1.15, poppyBoost: 0.26,  leafMul: 1.45, branchChance: 0.55, spreadAngle: 0.45 },
  { id: 'floating',  label: 'Floating Garden',      description: 'Lighter, airy stems drifting upward',    stemMul: 1.1,  poppyBoost: 0.15,  leafMul: 0.75, branchChance: 0.25, spreadAngle: 0.50 },
  { id: 'editorial', label: 'Editorial Arrangement',description: 'Balanced curated silhouette around type', stemMul: 0.95, poppyBoost: 0.18,  leafMul: 0.9,  branchChance: 0.22, spreadAngle: 0.14 },
];

export const POSTER_FORMATS: Array<{
  id: PosterFormatId;
  label: string;
  sub: string;
  width: number;
  height: number;
}> = [
  { id: 'square',    label: 'Square Social',    sub: '1080 × 1080', width: 1080, height: 1080 },
  { id: 'portrait',  label: 'Portrait Poster',  sub: '1080 × 1350', width: 1080, height: 1350 },
  { id: 'landscape', label: 'Landscape Poster', sub: '1600 × 1066', width: 1600, height: 1066 },
  { id: 'story',     label: 'Instagram Story',  sub: '1080 × 1920', width: 1080, height: 1920 },
  { id: 'mobile',    label: 'Mobile Wallpaper', sub: '1170 × 2532', width: 1170, height: 2532 },
  { id: 'desktop',   label: 'Desktop Wallpaper',sub: '1920 × 1080', width: 1920, height: 1080 },
  { id: 'a4',        label: 'A4 Print Poster',  sub: '2480 × 3508', width: 2480, height: 3508 },
  { id: 'custom',    label: 'Custom Size',      sub: 'Any px',      width: 1200, height: 1500 },
];

export const FLOWER_SPECIES: Array<{
  id: FlowerSpeciesId;
  label: string;
  description: string;
}> = [
  { id: 'poppy',    label: 'Poppy',          description: 'Classic 4-petal crinkled poppy & dark core' },
  { id: 'daisy',    label: 'Wild Daisy',     description: 'Radiating slender petals around a golden disc' },
  { id: 'lavender', label: 'Lavender',       description: 'Clustered botanical floret spikes' },
  { id: 'rose',     label: 'Garden Rose',    description: 'Layered concentric spiral petals' },
  { id: 'sunburst', label: 'Sunburst',       description: 'Bold pointed rays & textured seed center' },
  { id: 'mixed',    label: 'Wildflower Mix', description: 'A diverse meadow of all five species' },
];

export interface DiscoverSample {
  id: string;
  title: string;
  subtitle: string;
  text: string;
  seed: number;
  paletteIdx: number;
  species: FlowerSpeciesId;
  style: CompositionStyleId;
  preset: MotionPresetId;
}

export const DISCOVER_SAMPLES: DiscoverSample[] = [
  {
    id: 'sample-ember-poppy',
    title: 'Red Poppy',
    subtitle: 'Ember · Poppy · Wild Garden · Breathe',
    text: 'red poppy',
    seed: 7,
    paletteIdx: 0,
    species: 'poppy',
    style: 'wild',
    preset: 'breathe',
  },
  {
    id: 'sample-linen-editorial',
    title: 'Solstice',
    subtitle: 'Linen · Poppy · Editorial · Gust',
    text: 'solstice',
    seed: 42,
    paletteIdx: 6,
    species: 'poppy',
    style: 'editorial',
    preset: 'gust',
  },
  {
    id: 'sample-night-nocturne',
    title: 'Night Bloom',
    subtitle: 'Night · Poppy · Botanical Field · Reach',
    text: 'night bloom',
    seed: 108,
    paletteIdx: 1,
    species: 'poppy',
    style: 'botanical',
    preset: 'reach',
  },
  {
    id: 'sample-butter-daisy',
    title: 'Daisy Meadow',
    subtitle: 'Butter · Wild Daisy · Dense · Visitor',
    text: 'sunlit',
    seed: 256,
    paletteIdx: 7,
    species: 'daisy',
    style: 'dense',
    preset: 'visitor',
  },
  {
    id: 'sample-dusk-lavender',
    title: 'Lavender Dusk',
    subtitle: 'Dusk · Lavender · Minimal · Scatter',
    text: 'lavender',
    seed: 314,
    paletteIdx: 4,
    species: 'lavender',
    style: 'minimal',
    preset: 'scatter',
  },
  {
    id: 'sample-soft-rose',
    title: 'Velvet Rose',
    subtitle: 'Soft · Garden Rose · Editorial · Breathe',
    text: 'beloved',
    seed: 412,
    paletteIdx: 2,
    species: 'rose',
    style: 'editorial',
    preset: 'breathe',
  },
  {
    id: 'sample-clay-sunburst',
    title: 'Golden Hour',
    subtitle: 'Clay · Sunburst · Botanical · Gust',
    text: 'golden',
    seed: 604,
    paletteIdx: 5,
    species: 'sunburst',
    style: 'botanical',
    preset: 'gust',
  },
  {
    id: 'sample-field-mixed',
    title: 'Wildflower Field',
    subtitle: 'Field · Wildflower Mix · Wild · Visitor',
    text: 'meadow',
    seed: 721,
    paletteIdx: 3,
    species: 'mixed',
    style: 'wild',
    preset: 'visitor',
  },
  {
    id: 'sample-blush-rose',
    title: 'Morning Dew',
    subtitle: 'Blush · Garden Rose · Floating · Breathe',
    text: 'bloom',
    seed: 808,
    paletteIdx: 8,
    species: 'rose',
    style: 'floating',
    preset: 'breathe',
  },
  {
    id: 'sample-mono-ink',
    title: 'Ink & Stem',
    subtitle: 'Mono · Poppy · Floating · Grow',
    text: 'ink & stem',
    seed: 888,
    paletteIdx: 9,
    species: 'poppy',
    style: 'floating',
    preset: 'grow',
  },
  {
    id: 'sample-dusk-daisy',
    title: 'Quiet Hours',
    subtitle: 'Dusk · Wild Daisy · Minimal · Scatter',
    text: 'quiet hours',
    seed: 512,
    paletteIdx: 4,
    species: 'daisy',
    style: 'minimal',
    preset: 'scatter',
  },
  {
    id: 'sample-field-botanica',
    title: 'Botanica',
    subtitle: 'Field · Wildflower Mix · Dense · Reach',
    text: 'botanica',
    seed: 945,
    paletteIdx: 3,
    species: 'mixed',
    style: 'dense',
    preset: 'reach',
  },
];

export const DEFAULT_GARDEN_CONFIG: GardenConfig = {
  paletteIdx: 0,
  customBg: null,
  customFlower: null,
  customType: null,
  bgStyle: 'solid',
  flowerSpecies: 'poppy',
  compositionStyle: 'wild',
  density: 1.0,
  flowerSize: 1.0,
  stemLength: 1.0,
  petalVariation: 0.5,
  windIntensity: 1.0,
  growthSpeed: 1.0,
  compositionWidth: 0.80,
  motionPreset: 'breathe',
  animationSpeed: 1.0,
  loopDurationMul: 1.0,
  textAlign: 'center',
  letterSpacing: 0,
  fontSizeScale: 1.0,
  reducedMotionOverride: false,
};

export interface PosterCreativePreset {
  id: string;
  label: string;
  description: string;
  backdropStyle: PosterBackdropStyle;
  frameStyle: PosterFrameStyle;
  ambientStyle: PosterAmbientStyle;
  stampStyle: PosterStampStyle;
  showCaption: boolean;
}

export const POSTER_CREATIVE_PRESETS: PosterCreativePreset[] = [
  {
    id: 'eclipse',
    label: 'Botanical Eclipse',
    description: 'Luminous halo, floral garlands, crest seal',
    backdropStyle: 'eclipse',
    frameStyle: 'hairline',
    ambientStyle: 'garland',
    stampStyle: 'crest',
    showCaption: true,
  },
  {
    id: 'meadow',
    label: 'Wild Meadow',
    description: 'Floral aura, rooted wildflowers, wax seal',
    backdropStyle: 'glow',
    frameStyle: 'none',
    ambientStyle: 'meadow',
    stampStyle: 'wax',
    showCaption: true,
  },
  {
    id: 'gallery',
    label: 'Gallery Mat',
    description: 'Arch mat, double rule, corner vines',
    backdropStyle: 'arch',
    frameStyle: 'editorial',
    ambientStyle: 'corners',
    stampStyle: 'crest',
    showCaption: true,
  },
  {
    id: 'herbarium',
    label: 'Herbarium',
    description: 'Archival paper, specimen grid, compass',
    backdropStyle: 'paper',
    frameStyle: 'ornate',
    ambientStyle: 'constellation',
    stampStyle: 'compass',
    showCaption: true,
  },
  {
    id: 'nocturne',
    label: 'Nocturne Glow',
    description: 'Duotone night, drifting petals, hairline',
    backdropStyle: 'duotone',
    frameStyle: 'hairline',
    ambientStyle: 'petals',
    stampStyle: 'none',
    showCaption: true,
  },
  {
    id: 'minimal',
    label: 'Minimal',
    description: 'Clean solid ground, borderless',
    backdropStyle: 'solid',
    frameStyle: 'none',
    ambientStyle: 'none',
    stampStyle: 'none',
    showCaption: false,
  },
];

export const DEFAULT_POSTER_CONFIG: PosterConfig = {
  words: 'red poppy',
  seed: 7,
  format: 'square',
  customWidth: 1200,
  customHeight: 1500,
  margins: 0.06,
  textPosition: 'center',
  bgColor: null,
  backdropStyle: 'eclipse',
  frameStyle: 'hairline',
  ambientStyle: 'garland',
  stampStyle: 'crest',
  pollinatorMode: 'auto',
  showCaption: true,
  captionText: '',
  layers: [
    {
      id: 'layer-botanical-main',
      name: 'Botanical Garden',
      kind: 'botanical',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      seedOffset: 0,
    },
  ],
};

export function isLightBg(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length < 6) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

export function ensureContrastPalette(
  pal: Palette,
  bgHex: string,
  hasCustomType = false
): Palette {
  const bgLight = isLightBg(bgHex);
  const typeLight = isLightBg(pal.type);
  const nextType =
    !hasCustomType && bgLight === typeLight ? (bgLight ? '#181816' : '#FAF7F2') : pal.type;
  const stemLight = isLightBg(pal.stem);
  const nextStem = bgLight && stemLight ? '#556B52' : !bgLight && !stemLight ? pal.stem : pal.stem;
  const flowerTooLight = bgLight && isLightBg(pal.flower) && pal.flower.toLowerCase() === '#ffffff';
  const nextFlower = flowerTooLight ? '#D9603A' : pal.flower;
  return {
    ...pal,
    bg: bgHex,
    type: nextType,
    stem: nextStem,
    flower: nextFlower,
  };
}

export function resolvePalette(config: GardenConfig): Palette {
  const base = PALETTES[config.paletteIdx] || PALETTES[0];
  const bg = config.customBg || base.bg;
  const raw: Palette = {
    ...base,
    bg,
    flower: config.customFlower || base.flower,
    type: config.customType || base.type,
  };
  return ensureContrastPalette(raw, bg, Boolean(config.customType));
}
