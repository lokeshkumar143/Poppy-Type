export type PortraitStyleId =
  | 'double-exposure'
  | 'poppy-dream'
  | 'pressed-memories'
  | 'watercolor-bloom'
  | 'midnight-garden'
  | 'editorial-bloom';

export type PortraitColorMode =
  | 'original'
  | 'poppy-red'
  | 'vintage-cream'
  | 'botanical-green'
  | 'midnight'
  | 'pastel'
  | 'custom';

export type PortraitLayoutId =
  | 'portrait'
  | 'square'
  | 'landscape'
  | 'poster'
  | 'mobile-wall'
  | 'desktop-wall';

export type FlowerPlacement = 'around' | 'behind' | 'frame' | 'crown' | 'overlay';
export type PortraitFontId = 'playfair' | 'instrument' | 'mono';
export type PortraitTextPos = 'top' | 'center' | 'bottom';
export type PortraitTextAlign = 'left' | 'center' | 'right';
export type LayerOrder = 'flowers-over' | 'text-over' | 'blended';

export interface PortraitConfig {
  style: PortraitStyleId;
  colorMode: PortraitColorMode;
  customBg: string;
  customFlower: string;
  customText: string;
  layout: PortraitLayoutId;
  margins: number; // 0 - 0.14

  // Photo adjustments
  zoom: number; // 0.5 - 2.5
  rotate: number; // -180 - 180
  offsetX: number; // -0.5 - 0.5
  offsetY: number; // -0.5 - 0.5
  brightness: number; // 0.5 - 1.5
  contrast: number; // 0.5 - 1.6
  saturation: number; // 0 - 1.8
  warmth: number; // -1 - 1
  transformStrength: number; // 0 - 1

  // Subject preservation & mask
  protectSubject: boolean;
  subjectScale: number; // 0.6 - 1.5
  subjectOffsetX: number; // -0.35 - 0.35
  subjectOffsetY: number; // -0.35 - 0.35

  // Botanical controls
  seed: number;
  flowerDensity: number; // 0.3 - 1.8
  flowerSize: number; // 0.6 - 1.6
  petalVariation: number; // 0 - 1
  stemVisibility: number; // 0 - 1
  floatingPetals: number; // 0 - 1
  flowerPlacement: FlowerPlacement;
  botanicalIntensity: number; // 0 - 1

  // Photo + Words = Living Artwork
  words: string;
  font: PortraitFontId;
  textWeight: 400 | 500 | 600 | 700;
  textSize: number; // 0.6 - 1.4
  textAlign: PortraitTextAlign;
  textColor: string | null;
  textPosition: PortraitTextPos;
  layerOrder: LayerOrder;
}

export const PORTRAIT_STYLES: Array<{
  id: PortraitStyleId;
  label: string;
  subtitle: string;
}> = [
  { id: 'double-exposure', label: 'Floral Double Exposure', subtitle: 'Luminance-masked portrait & poppy silhouette' },
  { id: 'poppy-dream', label: 'Poppy Dream', subtitle: 'Atmospheric depth & floating petals' },
  { id: 'pressed-memories', label: 'Pressed Memories', subtitle: 'Vintage paper collage & muted blooms' },
  { id: 'watercolor-bloom', label: 'Watercolor Bloom', subtitle: 'Soft pigment washes & paper grain' },
  { id: 'midnight-garden', label: 'Midnight Garden', subtitle: 'Cinematic shadow, rim light & particles' },
  { id: 'editorial-bloom', label: 'Editorial Bloom', subtitle: 'Magazine-cover whitespace & serif type' },
];

export const PORTRAIT_COLORS: Array<{
  id: PortraitColorMode;
  label: string;
  bg: string;
  flower: string;
  stem: string;
  line: string;
  text: string;
  core: string;
}> = [
  { id: 'original', label: 'Original', bg: '#1C1C1B', flower: '#D9603A', stem: '#A8A08A', line: '#FFD0B8', text: '#F4EFE6', core: '#0E0B0A' },
  { id: 'poppy-red', label: 'Poppy Red', bg: '#1A1110', flower: '#E0482E', stem: '#94A684', line: '#FFD4C2', text: '#FFF6F0', core: '#120807' },
  { id: 'vintage-cream', label: 'Vintage Cream', bg: '#EFE6D5', flower: '#C94A32', stem: '#5E6B4E', line: '#FFE0D0', text: '#231D18', core: '#1D1814' },
  { id: 'botanical-green', label: 'Botanical Green', bg: '#1D2B1B', flower: '#E86C42', stem: '#B6C798', line: '#FFE0CA', text: '#F6F1E6', core: '#0D140C' },
  { id: 'midnight', label: 'Midnight', bg: '#090D14', flower: '#D94336', stem: '#6E8596', line: '#FFC8BE', text: '#FFFFFF', core: '#05070A' },
  { id: 'pastel', label: 'Pastel', bg: '#F4DFDC', flower: '#E07A7A', stem: '#869D88', line: '#FFF0EE', text: '#2E2221', core: '#241817' },
  { id: 'custom', label: 'Custom', bg: '#1C1C1B', flower: '#D9603A', stem: '#A8A08A', line: '#FFD0B8', text: '#F4EFE6', core: '#0E0B0A' },
];

export const PORTRAIT_LAYOUTS: Array<{
  id: PortraitLayoutId;
  label: string;
  sub: string;
  width: number;
  height: number;
}> = [
  { id: 'portrait', label: 'Portrait', sub: '1080 × 1350', width: 1080, height: 1350 },
  { id: 'square', label: 'Square', sub: '1080 × 1080', width: 1080, height: 1080 },
  { id: 'landscape', label: 'Landscape', sub: '1600 × 1066', width: 1600, height: 1066 },
  { id: 'poster', label: 'Poster', sub: '1200 × 1600', width: 1200, height: 1600 },
  { id: 'mobile-wall', label: 'Mobile Wallpaper', sub: '1170 × 2532', width: 1170, height: 2532 },
  { id: 'desktop-wall', label: 'Desktop Wallpaper', sub: '1920 × 1080', width: 1920, height: 1080 },
];

export const DEFAULT_PORTRAIT_CONFIG: PortraitConfig = {
  style: 'double-exposure',
  colorMode: 'original',
  customBg: '#1C1C1B',
  customFlower: '#D9603A',
  customText: '#F4EFE6',
  layout: 'portrait',
  margins: 0.05,

  zoom: 1.0,
  rotate: 0,
  offsetX: 0,
  offsetY: 0,
  brightness: 1.0,
  contrast: 1.05,
  saturation: 1.0,
  warmth: 0.05,
  transformStrength: 0.85,

  protectSubject: true,
  subjectScale: 1.0,
  subjectOffsetX: 0,
  subjectOffsetY: 0,

  seed: 42,
  flowerDensity: 1.0,
  flowerSize: 1.0,
  petalVariation: 0.6,
  stemVisibility: 0.85,
  floatingPetals: 0.6,
  flowerPlacement: 'around',
  botanicalIntensity: 0.85,

  words: 'in bloom',
  font: 'playfair',
  textWeight: 600,
  textSize: 1.0,
  textAlign: 'center',
  textColor: null,
  textPosition: 'bottom',
  layerOrder: 'flowers-over',
};
