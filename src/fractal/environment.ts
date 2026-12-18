import type {RealmId} from './realms';

export type PalettePresetId =
  | 'obsidian-gold'
  | 'sandstone-brass'
  | 'glacial-jade'
  | 'volcanic-copper'
  | 'alpine-slate';

export interface ColorPalettePreset {
  id: PalettePresetId;
  name: string;
  colorShadow: string;
  colorMid: string;
  colorHighlight: string;
  colorSky: string;
}

export interface EnvironmentSettings {
  paletteId: PalettePresetId | 'custom';
  sunAzimuth: number;       // degrees: -180..180
  sunElevation: number;     // degrees: 5..85
  keyIntensity: number;     // 0.3..2.4
  ambientOcclusion: number; // 0.0..1.0
  specular: number;         // 0.0..1.2
  exposure: number;         // 0.6..1.8
  colorShadow: string;
  colorMid: string;
  colorHighlight: string;
  colorSky: string;
}

export const COLOR_PALETTES: readonly ColorPalettePreset[] = [
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    colorShadow: '#1a1c29',
    colorMid: '#a36e38',
    colorHighlight: '#dbc49e',
    colorSky: '#1c181d',
  },
  {
    id: 'sandstone-brass',
    name: 'Sandstone Brass',
    colorShadow: '#332e2b',
    colorMid: '#b89c7d',
    colorHighlight: '#dba857',
    colorSky: '#3d2e22',
  },
  {
    id: 'glacial-jade',
    name: 'Glacial Jade',
    colorShadow: '#173d47',
    colorMid: '#b3bfc2',
    colorHighlight: '#4dc2b8',
    colorSky: '#1a363d',
  },
  {
    id: 'volcanic-copper',
    name: 'Volcanic Copper',
    colorShadow: '#212129',
    colorMid: '#524f57',
    colorHighlight: '#d67547',
    colorSky: '#301d18',
  },
  {
    id: 'alpine-slate',
    name: 'Alpine Slate',
    colorShadow: '#1b2433',
    colorMid: '#5c728a',
    colorHighlight: '#d6e3f0',
    colorSky: '#1c2a3a',
  },
];

const REALM_DEFAULT_PALETTE: Record<RealmId, PalettePresetId> = {
  mandelbulb: 'obsidian-gold',
  menger: 'sandstone-brass',
  apollonian: 'glacial-jade',
  kleinian: 'volcanic-copper',
};

function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isValidHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

export function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!isValidHexColor(trimmed)) return fallback;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return trimmed.toLowerCase();
}

export function hexToRgb01(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, '#808080').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

export function sunAnglesToDirection(
  azimuthDeg: number,
  elevationDeg: number,
): [number, number, number] {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (clampNum(elevationDeg, 2, 89) * Math.PI) / 180;
  const cosEl = Math.cos(el);
  const x = Math.sin(az) * cosEl;
  const y = Math.sin(el);
  const z = Math.cos(az) * cosEl;
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function getPaletteById(id: PalettePresetId): ColorPalettePreset {
  return COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0];
}

export function getDefaultEnvironmentForRealm(realmId: RealmId): EnvironmentSettings {
  const preset = getPaletteById(REALM_DEFAULT_PALETTE[realmId]);
  return {
    paletteId: preset.id,
    sunAzimuth: 48,
    sunElevation: 38,
    keyIntensity: 1.45,
    ambientOcclusion: 0.72,
    specular: 0.42,
    exposure: 1.08,
    colorShadow: preset.colorShadow,
    colorMid: preset.colorMid,
    colorHighlight: preset.colorHighlight,
    colorSky: preset.colorSky,
  };
}

export function applyPalettePreset(
  current: EnvironmentSettings,
  presetId: PalettePresetId,
): EnvironmentSettings {
  const preset = getPaletteById(presetId);
  return {
    ...current,
    paletteId: preset.id,
    colorShadow: preset.colorShadow,
    colorMid: preset.colorMid,
    colorHighlight: preset.colorHighlight,
    colorSky: preset.colorSky,
  };
}

function parseEnvNumber(
  raw: string | undefined,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed)) return fallback;
  return clampNum(parsed, min, max);
}

/**
 * Applies optional VITE_FRACTAL_* environment variable overrides on top of a realm's default environment.
 */
export function applyEnvOverrides(
  base: EnvironmentSettings,
  env: Record<string, string | undefined>,
): EnvironmentSettings {
  let next: EnvironmentSettings = {...base};

  const envPalette = env.VITE_FRACTAL_PALETTE?.trim() as PalettePresetId | undefined;
  if (envPalette && COLOR_PALETTES.some((p) => p.id === envPalette)) {
    next = applyPalettePreset(next, envPalette);
  }

  next.sunAzimuth = parseEnvNumber(env.VITE_FRACTAL_SUN_AZIMUTH, -180, 180, next.sunAzimuth);
  next.sunElevation = parseEnvNumber(env.VITE_FRACTAL_SUN_ELEVATION, 5, 85, next.sunElevation);
  next.keyIntensity = parseEnvNumber(env.VITE_FRACTAL_KEY_INTENSITY, 0.3, 2.4, next.keyIntensity);
  next.ambientOcclusion = parseEnvNumber(env.VITE_FRACTAL_AO, 0.0, 1.0, next.ambientOcclusion);
  next.specular = parseEnvNumber(env.VITE_FRACTAL_SPECULAR, 0.0, 1.2, next.specular);
  next.exposure = parseEnvNumber(env.VITE_FRACTAL_EXPOSURE, 0.6, 1.8, next.exposure);

  let hasCustomColor = false;
  if (env.VITE_FRACTAL_COLOR_SHADOW && isValidHexColor(env.VITE_FRACTAL_COLOR_SHADOW)) {
    next.colorShadow = normalizeHexColor(env.VITE_FRACTAL_COLOR_SHADOW, next.colorShadow);
    hasCustomColor = true;
  }
  if (env.VITE_FRACTAL_COLOR_MID && isValidHexColor(env.VITE_FRACTAL_COLOR_MID)) {
    next.colorMid = normalizeHexColor(env.VITE_FRACTAL_COLOR_MID, next.colorMid);
    hasCustomColor = true;
  }
  if (env.VITE_FRACTAL_COLOR_HIGHLIGHT && isValidHexColor(env.VITE_FRACTAL_COLOR_HIGHLIGHT)) {
    next.colorHighlight = normalizeHexColor(env.VITE_FRACTAL_COLOR_HIGHLIGHT, next.colorHighlight);
    hasCustomColor = true;
  }
  if (env.VITE_FRACTAL_COLOR_SKY && isValidHexColor(env.VITE_FRACTAL_COLOR_SKY)) {
    next.colorSky = normalizeHexColor(env.VITE_FRACTAL_COLOR_SKY, next.colorSky);
    hasCustomColor = true;
  }
  if (hasCustomColor) {
    next.paletteId = 'custom';
  }

  return next;
}
