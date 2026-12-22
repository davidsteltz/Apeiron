export type RealmId = 'mandelbulb' | 'menger' | 'apollonian' | 'kleinian';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface FractalParams {
  power: number;
  scale: number;
  fog: number;
  speed: number;
}

export interface FractalRealm {
  id: RealmId;
  plate: 'I' | 'II' | 'III' | 'IV';
  shaderIndex: number;
  name: string;
  subtitle: string;
  formula: string;
  accentHex: string;
  spawnPos: Vec3;
  spawnYaw: number;
  spawnPitch: number;
  orbitRadius: number;
  orbitHeight: number;
  orbitTarget: Vec3;
  defaults: FractalParams;
  paramLabels: {
    power: string;
    powerMin: number;
    powerMax: number;
    scale: string;
    scaleMin: number;
    scaleMax: number;
  };
}

export const FRACTAL_REALMS: readonly FractalRealm[] = [
  {
    id: 'mandelbulb',
    plate: 'I',
    shaderIndex: 0,
    name: 'Mandelbulb Abyss',
    subtitle: 'Eighth-power spherical coral monument in warm twilight haze',
    formula: 'z → zⁿ + c',
    accentHex: '#e2a854',
    spawnPos: {x: 0.0, y: 0.25, z: 2.75},
    spawnYaw: 0.0,
    spawnPitch: -0.06,
    orbitRadius: 2.75,
    orbitHeight: 0.42,
    orbitTarget: {x: 0, y: 0, z: 0},
    defaults: {
      power: 8.0,
      scale: 1.0,
      fog: 0.24,
      speed: 1.0,
    },
    paramLabels: {
      power: 'Exponent Power',
      powerMin: 3.0,
      powerMax: 12.0,
      scale: 'Surface Twist',
      scaleMin: 0.5,
      scaleMax: 1.8,
    },
  },
  {
    id: 'menger',
    plate: 'II',
    shaderIndex: 1,
    name: 'Menger Cathedral',
    subtitle: 'Infinite recursive sandstone colonnades and brass vaults',
    formula: 'M(k) = cube ∖ cross',
    accentHex: '#d4945a',
    spawnPos: {x: 0.0, y: 0.05, z: 2.55},
    spawnYaw: 0.0,
    spawnPitch: 0.0,
    orbitRadius: 2.55,
    orbitHeight: 0.22,
    orbitTarget: {x: 0, y: 0, z: 0},
    defaults: {
      power: 3.0,
      scale: 1.0,
      fog: 0.2,
      speed: 1.15,
    },
    paramLabels: {
      power: 'Fold Ratio',
      powerMin: 2.4,
      powerMax: 3.6,
      scale: 'Vault Twist',
      scaleMin: 0.5,
      scaleMax: 1.8,
    },
  },
  {
    id: 'apollonian',
    plate: 'III',
    shaderIndex: 2,
    name: 'Apollonian Spires',
    subtitle: 'Sphere-inverted crystalline grotto with teal mineral strata',
    formula: 'p → k·p / |p|²',
    accentHex: '#4fb8b2',
    spawnPos: {x: 0.72, y: 0.72, z: 2.72},
    spawnYaw: -0.35,
    spawnPitch: -0.14,
    orbitRadius: 2.65,
    orbitHeight: 0.72,
    orbitTarget: {x: 0, y: 0, z: 0},
    defaults: {
      power: 1.32,
      scale: 1.0,
      fog: 0.22,
      speed: 1.0,
    },
    paramLabels: {
      power: 'Inversion Scale',
      powerMin: 1.1,
      powerMax: 1.65,
      scale: 'Lattice Fold',
      scaleMin: 0.6,
      scaleMax: 1.6,
    },
  },
  {
    id: 'kleinian',
    plate: 'IV',
    shaderIndex: 3,
    name: 'Kleinian Canyon',
    subtitle: 'Folded Mandelbox basalt terraces and gilded viaducts',
    formula: 'boxFold + sphereFold',
    accentHex: '#d97b54',
    spawnPos: {x: 0.4, y: 1.5, z: 5.5},
    spawnYaw: -0.07,
    spawnPitch: -0.24,
    orbitRadius: 5.4,
    orbitHeight: 1.4,
    orbitTarget: {x: 0, y: 0, z: 0},
    defaults: {
      power: 2.35,
      scale: 1.0,
      fog: 0.14,
      speed: 1.35,
    },
    paramLabels: {
      power: 'Box Scale',
      powerMin: 1.9,
      powerMax: 2.9,
      scale: 'Terrace Fold',
      scaleMin: 0.65,
      scaleMax: 1.45,
    },
  },
];

export function getRealmById(id: RealmId): FractalRealm {
  return FRACTAL_REALMS.find((r) => r.id === id) ?? FRACTAL_REALMS[0];
}
