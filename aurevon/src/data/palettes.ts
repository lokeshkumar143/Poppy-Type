import type {
  CompositionStyleId,
  GardenConfig,
  MotionPresetId,
  Palette,
  PosterConfig,
  PosterFormatId,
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

export interface DiscoverSample {
  id: string;
  title: string;
  subtitle: string;
  text: string;
  seed: number;
  paletteIdx: number;
  style: CompositionStyleId;
  preset: MotionPresetId;
}

export const DISCOVER_SAMPLES: DiscoverSample[] = [
  {
    id: 'sample-ember-poppy',
    title: 'Red Poppy',
    subtitle: 'Ember · Wild Garden · Breathe',
    text: 'red poppy',
    seed: 7,
    paletteIdx: 0,
    style: 'wild',
    preset: 'breathe',
  },
  {
    id: 'sample-linen-editorial',
    title: 'Solstice',
    subtitle: 'Linen · Editorial · Gust',
    text: 'solstice',
    seed: 42,
    paletteIdx: 6,
    style: 'editorial',
    preset: 'gust',
  },
  {
    id: 'sample-night-nocturne',
    title: 'Night Bloom',
    subtitle: 'Night · Botanical Field · Reach',
    text: 'night bloom',
    seed: 108,
    paletteIdx: 1,
    style: 'botanical',
    preset: 'reach',
  },
  {
    id: 'sample-butter-meadow',
    title: 'Wildflower',
    subtitle: 'Butter · Dense Garden · Visitor',
    text: 'wildflower',
    seed: 256,
    paletteIdx: 7,
    style: 'dense',
    preset: 'visitor',
  },
  {
    id: 'sample-dusk-poetry',
    title: 'Quiet Hours',
    subtitle: 'Dusk · Minimal Bloom · Scatter',
    text: 'quiet hours',
    seed: 512,
    paletteIdx: 4,
    style: 'minimal',
    preset: 'scatter',
  },
  {
    id: 'sample-mono-ink',
    title: 'Ink & Stem',
    subtitle: 'Mono · Floating Garden · Grow',
    text: 'ink & stem',
    seed: 888,
    paletteIdx: 9,
    style: 'floating',
    preset: 'grow',
  },
];

export const DEFAULT_GARDEN_CONFIG: GardenConfig = {
  paletteIdx: 0,
  customBg: null,
  customFlower: null,
  customType: null,
  bgStyle: 'solid',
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

export const DEFAULT_POSTER_CONFIG: PosterConfig = {
  words: 'red poppy',
  seed: 7,
  format: 'square',
  customWidth: 1200,
  customHeight: 1500,
  margins: 0.06,
  textPosition: 'center',
  bgColor: null,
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

export function resolvePalette(config: GardenConfig): Palette {
  const base = PALETTES[config.paletteIdx] || PALETTES[0];
  return {
    ...base,
    bg: config.customBg || base.bg,
    flower: config.customFlower || base.flower,
    type: config.customType || base.type,
  };
}

export function isLightBg(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length < 2) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  return r > 140;
}
