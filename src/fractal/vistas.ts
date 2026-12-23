import type {AtmospherePresetId, PalettePresetId} from './environment';
import type {RealmId, Vec3} from './realms';

export interface CuratedVista {
  id: string;
  realmId: RealmId;
  name: string;
  pos: Vec3;
  yaw: number;
  pitch: number;
  /** Optional suggested focal distance for cinema bokeh when gliding into this vista */
  focusDist?: number;
  /** Optional paired atmospheric lighting mood */
  atmospherePreset?: AtmospherePresetId;
  /** Optional paired color palette */
  paletteId?: PalettePresetId;
}

/**
 * Hand-scouted architectural vantage points per realm—every position is verified clear of solid
 * fractal geometry via estimateFractalDistance in unit tests.
 */
export const CURATED_VISTAS: readonly CuratedVista[] = [
  // Mandelbulb Abyss
  {
    id: 'mandelbulb-horizon',
    realmId: 'mandelbulb',
    name: 'Coral Horizon',
    pos: {x: 0.0, y: 0.25, z: 2.75},
    yaw: 0.0,
    pitch: -0.06,
    atmospherePreset: 'golden-hour',
    paletteId: 'obsidian-gold',
  },
  {
    id: 'mandelbulb-alcove',
    realmId: 'mandelbulb',
    name: 'Equatorial Alcove',
    pos: {x: 1.38, y: 0.34, z: 1.32},
    yaw: -0.78,
    pitch: -0.14,
    focusDist: 1.05,
    atmospherePreset: 'studio-gallery',
    paletteId: 'sandstone-brass',
  },
  {
    id: 'mandelbulb-zenith',
    realmId: 'mandelbulb',
    name: 'Zenith Crown',
    pos: {x: -0.45, y: 1.72, z: 1.48},
    yaw: 0.28,
    pitch: -0.72,
    focusDist: 1.45,
    atmospherePreset: 'zenith-stark',
    paletteId: 'solar-flare',
  },
  {
    id: 'mandelbulb-spire',
    realmId: 'mandelbulb',
    name: 'Spire Promontory',
    pos: {x: 0.85, y: 1.15, z: 1.85},
    yaw: -0.42,
    pitch: -0.32,
    focusDist: 1.25,
    atmospherePreset: 'twilight-dusk',
    paletteId: 'amethyst-void',
  },
  {
    id: 'mandelbulb-basin',
    realmId: 'mandelbulb',
    name: 'Abyssal Calyx',
    pos: {x: -1.25, y: -0.45, z: 1.95},
    yaw: 0.58,
    pitch: 0.22,
    focusDist: 1.35,
    atmospherePreset: 'abyssal-mist',
    paletteId: 'celestial-pearl',
  },

  // Menger Cathedral
  {
    id: 'menger-portal',
    realmId: 'menger',
    name: 'Nave Portal',
    pos: {x: 0.0, y: 0.05, z: 2.55},
    yaw: 0.0,
    pitch: 0.0,
    atmospherePreset: 'studio-gallery',
    paletteId: 'sandstone-brass',
  },
  {
    id: 'menger-cloister',
    realmId: 'menger',
    name: 'Inner Cloister',
    pos: {x: 0.02, y: 0.02, z: 1.42},
    yaw: 0.14,
    pitch: 0.05,
    focusDist: 0.95,
    atmospherePreset: 'abyssal-mist',
    paletteId: 'celestial-pearl',
  },
  {
    id: 'menger-mezzanine',
    realmId: 'menger',
    name: 'Brass Mezzanine',
    pos: {x: 1.52, y: 0.96, z: 1.62},
    yaw: -0.76,
    pitch: -0.38,
    focusDist: 1.55,
    atmospherePreset: 'golden-hour',
    paletteId: 'obsidian-gold',
  },
  {
    id: 'menger-atrium',
    realmId: 'menger',
    name: 'High Arch Vault',
    pos: {x: 0.0, y: 1.25, z: 1.35},
    yaw: 0.0,
    pitch: -0.45,
    focusDist: 1.15,
    atmospherePreset: 'zenith-stark',
    paletteId: 'volcanic-copper',
  },
  {
    id: 'menger-crypt',
    realmId: 'menger',
    name: 'Hypostyle Crypt',
    pos: {x: 0.72, y: -0.55, z: 1.55},
    yaw: -0.38,
    pitch: 0.28,
    focusDist: 1.25,
    atmospherePreset: 'twilight-dusk',
    paletteId: 'amethyst-void',
  },

  // Apollonian Spires
  {
    id: 'apollonian-grotto',
    realmId: 'apollonian',
    name: 'Jade Grotto',
    pos: {x: 0.72, y: 0.72, z: 2.72},
    yaw: -0.35,
    pitch: -0.14,
    atmospherePreset: 'studio-gallery',
    paletteId: 'glacial-jade',
  },
  {
    id: 'apollonian-mirror',
    realmId: 'apollonian',
    name: 'Quartz Mirror',
    pos: {x: 0.56, y: 0.62, z: 1.58},
    yaw: -0.42,
    pitch: -0.08,
    focusDist: 0.85,
    atmospherePreset: 'twilight-dusk',
    paletteId: 'amethyst-void',
  },
  {
    id: 'apollonian-nave',
    realmId: 'apollonian',
    name: 'Infinite Rings',
    pos: {x: -0.82, y: 1.18, z: 2.25},
    yaw: 0.34,
    pitch: -0.26,
    focusDist: 1.65,
    atmospherePreset: 'abyssal-mist',
    paletteId: 'celestial-pearl',
  },
  {
    id: 'apollonian-crystal',
    realmId: 'apollonian',
    name: 'Crystal Chamber',
    pos: {x: 0.9, y: 0.9, z: 2.25},
    yaw: -0.32,
    pitch: -0.16,
    focusDist: 1.1,
    atmospherePreset: 'golden-hour',
    paletteId: 'emerald-cavern',
  },
  {
    id: 'apollonian-summit',
    realmId: 'apollonian',
    name: 'Apex Labyrinth',
    pos: {x: 0.7, y: 1.1, z: 2.75},
    yaw: 0.28,
    pitch: -0.35,
    focusDist: 1.45,
    atmospherePreset: 'zenith-stark',
    paletteId: 'solar-flare',
  },

  // Kleinian Canyon
  {
    id: 'kleinian-viaduct',
    realmId: 'kleinian',
    name: 'Obsidian Viaduct',
    pos: {x: 0.4, y: 1.5, z: 5.5},
    yaw: -0.07,
    pitch: -0.24,
    atmospherePreset: 'golden-hour',
    paletteId: 'volcanic-copper',
  },
  {
    id: 'kleinian-seam',
    realmId: 'kleinian',
    name: 'Molten Seam',
    pos: {x: 0.18, y: 0.65, z: 3.35},
    yaw: -0.04,
    pitch: -0.16,
    focusDist: 1.25,
    atmospherePreset: 'twilight-dusk',
    paletteId: 'solar-flare',
  },
  {
    id: 'kleinian-floor',
    realmId: 'kleinian',
    name: 'Basalt Overlook',
    pos: {x: -2.2, y: 2.15, z: 4.3},
    yaw: 0.48,
    pitch: -0.38,
    focusDist: 2.6,
    atmospherePreset: 'studio-gallery',
    paletteId: 'alpine-slate',
  },
  {
    id: 'kleinian-rim',
    realmId: 'kleinian',
    name: 'Rim Terraces',
    pos: {x: 1.45, y: 1.65, z: 4.45},
    yaw: -0.28,
    pitch: -0.3,
    focusDist: 2.1,
    atmospherePreset: 'zenith-stark',
    paletteId: 'obsidian-gold',
  },
  {
    id: 'kleinian-gorge',
    realmId: 'kleinian',
    name: 'Obsidian Gorge',
    pos: {x: -1.15, y: 0.85, z: 3.85},
    yaw: 0.35,
    pitch: -0.22,
    focusDist: 1.65,
    atmospherePreset: 'abyssal-mist',
    paletteId: 'emerald-cavern',
  },
];

export function getVistasForRealm(realmId: RealmId): CuratedVista[] {
  return CURATED_VISTAS.filter((v) => v.realmId === realmId);
}
