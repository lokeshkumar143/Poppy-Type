export type MotionPresetId =
  | 'breathe'
  | 'grow'
  | 'typed'
  | 'gust'
  | 'reach'
  | 'scatter'
  | 'visitor';

export type CompositionStyleId =
  | 'wild'
  | 'botanical'
  | 'minimal'
  | 'dense'
  | 'floating'
  | 'editorial';

export type FlowerSpeciesId =
  | 'poppy'
  | 'daisy'
  | 'lavender'
  | 'rose'
  | 'sunburst'
  | 'mixed';

export type PosterFormatId =
  | 'square'
  | 'portrait'
  | 'landscape'
  | 'story'
  | 'desktop'
  | 'mobile'
  | 'a4'
  | 'custom';

export type TextAlign = 'left' | 'center' | 'right';
export type TextPosition = 'top' | 'center' | 'bottom';
export type GardenBgStyle = 'solid' | 'vignette' | 'radial';

export interface Palette {
  name: string;
  bg: string;
  flower: string;
  stem: string;
  flowerLine: string;
  type: string;
  core: string;
}

export interface GardenConfig {
  paletteIdx: number;
  customBg: string | null;
  customFlower: string | null;
  customType: string | null;
  bgStyle: GardenBgStyle;
  flowerSpecies: FlowerSpeciesId;
  compositionStyle: CompositionStyleId;
  density: number; // 0.4 - 1.8
  flowerSize: number; // 0.6 - 1.5
  stemLength: number; // 0.6 - 1.5
  petalVariation: number; // 0 - 1
  windIntensity: number; // 0 - 2
  growthSpeed: number; // 0.5 - 2
  compositionWidth: number; // 0.5 - 0.95
  motionPreset: MotionPresetId;
  animationSpeed: number; // 0.5 - 2
  loopDurationMul: number; // 0.5 - 2
  textAlign: TextAlign;
  letterSpacing: number; // 0 - 0.25 (in S units)
  fontSizeScale: number; // 0.6 - 1.3
  reducedMotionOverride: boolean;
}

export interface PosterLayerBase {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  x: number; // -0.5 to 0.5 normalized
  y: number; // -0.5 to 0.5 normalized
  scale: number; // 0.3 to 2.5
  rotation: number; // -180 to 180 deg
  opacity: number; // 0 to 1
}

export interface PosterBotanicalLayer extends PosterLayerBase {
  kind: 'botanical';
  seedOffset: number;
}

export interface PosterTextLayer extends PosterLayerBase {
  kind: 'text';
  text: string;
  fontFamily: 'playfair' | 'instrument' | 'mono';
  fontSize: number; // relative to 1080px base (e.g. 48)
  fontWeight: 400 | 500 | 600 | 700;
  align: TextAlign;
  lineHeight: number; // 0.9 to 2.2
  letterSpacing: number; // -0.05 to 0.3 em
  color: string | null;
}

export type PosterLayer = PosterBotanicalLayer | PosterTextLayer;

export type PosterBackdropStyle =
  | 'solid'
  | 'vignette'
  | 'arch'
  | 'glow'
  | 'paper'
  | 'eclipse'
  | 'duotone';
export type PosterFrameStyle = 'none' | 'hairline' | 'editorial' | 'ornate';
export type PosterAmbientStyle = 'none' | 'petals' | 'corners' | 'garland' | 'meadow' | 'constellation';
export type PosterStampStyle = 'none' | 'crest' | 'wax' | 'compass';
export type PollinatorKind = 'butterfly' | 'bee' | 'dragonfly' | 'ladybug';
export type PosterPollinatorMode = 'auto' | 'none' | 'butterfly' | 'bee' | 'ecosystem';

export interface PosterConfig {
  words: string;
  seed: number;
  format: PosterFormatId;
  customWidth: number;
  customHeight: number;
  margins: number; // 0.04 - 0.16
  textPosition: TextPosition;
  bgColor: string | null;
  backdropStyle?: PosterBackdropStyle;
  frameStyle?: PosterFrameStyle;
  ambientStyle?: PosterAmbientStyle;
  stampStyle?: PosterStampStyle;
  pollinatorMode?: PosterPollinatorMode;
  showCaption?: boolean;
  captionText?: string;
  layers: PosterLayer[];
}

export interface SavedCreation {
  id: string;
  title: string;
  kind: 'garden' | 'poster';
  text: string;
  seed: number;
  config: GardenConfig;
  posterConfig?: PosterConfig;
  thumbnailDataUrl: string;
  hasFullResBlob?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface StemSegment {
  u0: number;
  u1: number;
  layer: 0 | 1;
}

export interface StemHair {
  id: number;
  u: number;
  side: number;
  layer: 0 | 1;
}

export interface StemLeaf {
  id: number;
  u: number;
  side: number;
  angleOff: number;
  len: number;
  bend: number;
  layer: 0 | 1;
}

export interface PoppyTwin {
  id: number;
  x: number;
  y: number;
  R: number;
  rot: number;
  phase1: number;
  phase2: number;
  variant: number;
  layer: 0 | 1;
  delayOffset: number;
}

export interface StemTip {
  type: 'poppy' | 'pod' | 'leaf' | 'curl';
  species?: Exclude<FlowerSpeciesId, 'mixed'>;
  id: number;
  x: number;
  y: number;
  angle: number;
  R: number;
  rot: number;
  phase1: number;
  phase2: number;
  variant: number;
  len: number;
  bend: number;
  layer: 0 | 1;
  delay: number;
  twin: PoppyTwin | null;
  _worldX?: number;
  _worldY?: number;
  _worldR?: number;
  _openMs?: number;
}

export interface Stem {
  id: number;
  pts: Point[];
  segments: StemSegment[];
  hairs: StemHair[];
  leaves: StemLeaf[];
  tip: StemTip | null;
  branch: Stem | null;
  delay: number;
  drawDur: number;
  isBranch: boolean;
  len: number;
  cutBornAt?: number;
}

export interface LetterGarden {
  stems: Stem[];
  tendril: Stem | null;
  cutStems: Stem[];
}

export interface LetterNode {
  id: number;
  ch: string;
  wordSeed: number;
  indexInWord: number;
  isFirstInWord: boolean;
  bornAt: number;
  deadAt: number | null;
  cutAt: number | null;
  tx: number;
  ty: number;
  tw: number;
  cx: number;
  cy: number;
  cw: number;
  positioned: boolean;
  leanX: number;
  leanY: number;
  faceX: number;
  faceY: number;
  scatterDelay?: number;
  px?: number;
  py?: number;
  pw?: number;
  garden: LetterGarden;
}

export interface Butterfly {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  tilt: number;
  open: number;
  state: 'flying' | 'perched' | 'wander' | 'leaving';
  targetPoppy: StemTip | null;
  wanderX: number;
  wanderY: number;
  bornAt: number;
  seed: number;
  leaving?: boolean;
  kind?: PollinatorKind;
}

export interface PlantedPoppy {
  id: number;
  x: number;
  y: number;
  R: number;
  rot: number;
  phase1: number;
  phase2: number;
  variant: number;
  bornAt: number;
  species?: Exclude<FlowerSpeciesId, 'mixed'>;
}
