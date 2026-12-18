import {
  applyPalettePreset,
  COLOR_PALETTES,
  getDefaultEnvironmentForRealm,
  SURFACE_MATERIALS,
  type EnvironmentSettings,
  type PalettePresetId,
  type SurfaceMaterialId,
} from './environment';
import {clamp} from './math';
import type {CinemaFocusState} from './progressive';
import {FRACTAL_REALMS, getRealmById, type FractalParams, type RealmId, type Vec3} from './realms';

export interface ShareableSceneState {
  realmId: RealmId;
  pos: Vec3;
  yaw: number;
  pitch: number;
  params: FractalParams;
  environment: EnvironmentSettings;
  cinemaFocus?: CinemaFocusState;
}

const VALID_REALM_IDS = new Set<string>(FRACTAL_REALMS.map((r) => r.id));
const VALID_PALETTE_IDS = new Set<string>([...COLOR_PALETTES.map((p) => p.id), 'custom']);
const VALID_MATERIAL_IDS = new Set<string>(SURFACE_MATERIALS.map((m) => m.id));
const HEX_RE = /^[0-9a-fA-F]{6}$/;

function parseNum(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, min, max);
}

function stripHash(hex: string): string {
  return hex.replace(/^#/, '').toLowerCase();
}

/**
 * Encodes the current realm, camera pose, shape parameters, lighting/material settings,
 * and optional cinema lens lock into a compact, human-readable URL hash.
 */
export function encodeShareHash(state: ShareableSceneState): string {
  const params = new URLSearchParams();
  params.set('v', state.realmId);
  params.set(
    'p',
    `${state.pos.x.toFixed(3)},${state.pos.y.toFixed(3)},${state.pos.z.toFixed(3)}`,
  );
  params.set('a', `${state.yaw.toFixed(3)},${state.pitch.toFixed(3)}`);
  params.set(
    'f',
    `${state.params.power.toFixed(2)},${state.params.scale.toFixed(2)},${state.params.fog.toFixed(2)}`,
  );
  params.set(
    'e',
    [
      Math.round(state.environment.sunAzimuth),
      Math.round(state.environment.sunElevation),
      state.environment.keyIntensity.toFixed(2),
      state.environment.ambientOcclusion.toFixed(2),
      state.environment.specular.toFixed(2),
      state.environment.exposure.toFixed(2),
      state.environment.textureStrength.toFixed(2),
      state.environment.materialId,
      state.environment.paletteId,
    ].join(','),
  );

  if (state.environment.paletteId === 'custom') {
    params.set(
      'c',
      [
        stripHash(state.environment.colorShadow),
        stripHash(state.environment.colorMid),
        stripHash(state.environment.colorHighlight),
        stripHash(state.environment.colorSky),
      ].join(','),
    );
  }

  if (state.cinemaFocus?.locked) {
    params.set(
      'd',
      `${state.cinemaFocus.focusDist.toFixed(2)},${state.cinemaFocus.fStop.toFixed(1)}`,
    );
  }

  return `#${params.toString()}`;
}

/**
 * Decodes a shareable URL hash back into a validated scene state.
 * Returns null if no valid coordinate hash is present.
 */
export function decodeShareHash(rawHash: string): ShareableSceneState | null {
  const trimmed = rawHash.replace(/^#/, '').trim();
  if (!trimmed || !trimmed.includes('v=')) return null;

  const sp = new URLSearchParams(trimmed);
  const realmRaw = sp.get('v') ?? '';
  if (!VALID_REALM_IDS.has(realmRaw)) return null;

  const realmId = realmRaw as RealmId;
  const realm = getRealmById(realmId);

  // Camera position & angles
  const posParts = (sp.get('p') ?? '').split(',');
  const pos: Vec3 = {
    x: parseNum(posParts[0], realm.spawnPos.x, -7.2, 7.2),
    y: parseNum(posParts[1], realm.spawnPos.y, -7.2, 7.2),
    z: parseNum(posParts[2], realm.spawnPos.z, -7.2, 7.2),
  };

  const angParts = (sp.get('a') ?? '').split(',');
  const yaw = parseNum(angParts[0], realm.spawnYaw, -Math.PI * 2, Math.PI * 2);
  const pitch = parseNum(angParts[1], realm.spawnPitch, -1.35, 1.35);

  // Fractal shape parameters
  const fParts = (sp.get('f') ?? '').split(',');
  const params: FractalParams = {
    power: parseNum(
      fParts[0],
      realm.defaults.power,
      realm.paramLabels.powerMin,
      realm.paramLabels.powerMax,
    ),
    scale: parseNum(
      fParts[1],
      realm.defaults.scale,
      realm.paramLabels.scaleMin,
      realm.paramLabels.scaleMax,
    ),
    fog: parseNum(fParts[2], realm.defaults.fog, 0.04, 0.55),
    speed: realm.defaults.speed,
  };

  // Environment settings
  let environment = getDefaultEnvironmentForRealm(realmId);
  const eParts = (sp.get('e') ?? '').split(',');
  if (eParts.length >= 7) {
    environment = {
      ...environment,
      sunAzimuth: parseNum(eParts[0], environment.sunAzimuth, -180, 180),
      sunElevation: parseNum(eParts[1], environment.sunElevation, 5, 85),
      keyIntensity: parseNum(eParts[2], environment.keyIntensity, 0.3, 2.4),
      ambientOcclusion: parseNum(eParts[3], environment.ambientOcclusion, 0, 1),
      specular: parseNum(eParts[4], environment.specular, 0, 1.2),
      exposure: parseNum(eParts[5], environment.exposure, 0.6, 1.8),
      textureStrength: parseNum(eParts[6], environment.textureStrength, 0, 1),
    };

    const matRaw = eParts[7];
    if (matRaw && VALID_MATERIAL_IDS.has(matRaw)) {
      environment.materialId = matRaw as SurfaceMaterialId;
    }

    const palRaw = eParts[8];
    if (palRaw && VALID_PALETTE_IDS.has(palRaw)) {
      if (palRaw !== 'custom') {
        environment = applyPalettePreset(environment, palRaw as PalettePresetId);
      } else {
        environment.paletteId = 'custom';
      }
    }
  }

  const cParts = (sp.get('c') ?? '').split(',');
  if (environment.paletteId === 'custom' && cParts.length === 4) {
    const [c0, c1, c2, c3] = cParts;
    if (HEX_RE.test(c0) && HEX_RE.test(c1) && HEX_RE.test(c2) && HEX_RE.test(c3)) {
      environment = {
        ...environment,
        colorShadow: `#${c0}`,
        colorMid: `#${c1}`,
        colorHighlight: `#${c2}`,
        colorSky: `#${c3}`,
      };
    }
  }

  // Optional locked cinema focus
  let cinemaFocus: CinemaFocusState | undefined;
  const dParts = (sp.get('d') ?? '').split(',');
  if (dParts.length === 2) {
    const focusDist = parseNum(dParts[0], 2.0, 0.16, 10.5);
    const fStop = parseNum(dParts[1], 2.2, 1.4, 16);
    cinemaFocus = {locked: true, focusDist, fStop};
  }

  return {
    realmId,
    pos,
    yaw,
    pitch,
    params,
    environment,
    cinemaFocus,
  };
}
