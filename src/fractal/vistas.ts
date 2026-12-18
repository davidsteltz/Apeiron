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
  },
  {
    id: 'mandelbulb-alcove',
    realmId: 'mandelbulb',
    name: 'Equatorial Alcove',
    pos: {x: 1.38, y: 0.34, z: 1.32},
    yaw: -0.78,
    pitch: -0.14,
    focusDist: 1.05,
  },
  {
    id: 'mandelbulb-zenith',
    realmId: 'mandelbulb',
    name: 'Zenith Crown',
    pos: {x: -0.45, y: 1.72, z: 1.48},
    yaw: 0.28,
    pitch: -0.72,
    focusDist: 1.45,
  },

  // Menger Cathedral
  {
    id: 'menger-portal',
    realmId: 'menger',
    name: 'Nave Portal',
    pos: {x: 0.0, y: 0.05, z: 2.55},
    yaw: 0.0,
    pitch: 0.0,
  },
  {
    id: 'menger-cloister',
    realmId: 'menger',
    name: 'Inner Cloister',
    pos: {x: 0.02, y: 0.02, z: 1.42},
    yaw: 0.14,
    pitch: 0.05,
    focusDist: 0.95,
  },
  {
    id: 'menger-mezzanine',
    realmId: 'menger',
    name: 'Brass Mezzanine',
    pos: {x: 1.52, y: 0.96, z: 1.62},
    yaw: -0.76,
    pitch: -0.38,
    focusDist: 1.55,
  },

  // Apollonian Spires
  {
    id: 'apollonian-grotto',
    realmId: 'apollonian',
    name: 'Jade Grotto',
    pos: {x: 0.72, y: 0.72, z: 2.72},
    yaw: -0.35,
    pitch: -0.14,
  },
  {
    id: 'apollonian-mirror',
    realmId: 'apollonian',
    name: 'Quartz Mirror',
    pos: {x: 0.56, y: 0.62, z: 1.58},
    yaw: -0.42,
    pitch: -0.08,
    focusDist: 0.85,
  },
  {
    id: 'apollonian-nave',
    realmId: 'apollonian',
    name: 'Infinite Rings',
    pos: {x: -0.82, y: 1.18, z: 2.25},
    yaw: 0.34,
    pitch: -0.26,
    focusDist: 1.65,
  },

  // Kleinian Canyon
  {
    id: 'kleinian-viaduct',
    realmId: 'kleinian',
    name: 'Obsidian Viaduct',
    pos: {x: 0.4, y: 1.5, z: 5.5},
    yaw: -0.07,
    pitch: -0.24,
  },
  {
    id: 'kleinian-seam',
    realmId: 'kleinian',
    name: 'Molten Seam',
    pos: {x: 0.18, y: 0.65, z: 3.35},
    yaw: -0.04,
    pitch: -0.16,
    focusDist: 1.25,
  },
  {
    id: 'kleinian-floor',
    realmId: 'kleinian',
    name: 'Basalt Overlook',
    pos: {x: -2.2, y: 2.15, z: 4.3},
    yaw: 0.48,
    pitch: -0.38,
    focusDist: 2.6,
  },
];

export function getVistasForRealm(realmId: RealmId): CuratedVista[] {
  return CURATED_VISTAS.filter((v) => v.realmId === realmId);
}
