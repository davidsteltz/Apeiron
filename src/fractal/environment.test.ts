import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAtmospherePreset,
  applyEnvOverrides,
  applyPalettePreset,
  getDefaultEnvironmentForRealm,
  hexToRgb01,
  resolveAdaptiveAccentHex,
  resolveMaterialShaderIndex,
  sunAnglesToDirection,
} from './environment';

test('hexToRgb01 converts 6-digit and 3-digit hex strings accurately', () => {
  const [r, g, b] = hexToRgb01('#ff8000');
  assert.ok(Math.abs(r - 1.0) < 1e-4);
  assert.ok(Math.abs(g - 128 / 255) < 1e-4);
  assert.ok(Math.abs(b - 0.0) < 1e-4);

  const [r2, g2, b2] = hexToRgb01('#0f8');
  assert.equal(r2, 0);
  assert.equal(g2, 1);
  assert.ok(Math.abs(b2 - 0x88 / 255) < 1e-4);
});

test('sunAnglesToDirection returns a unit vector pointing above horizon', () => {
  const [x, y, z] = sunAnglesToDirection(45, 35);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1.0) < 1e-6);
  assert.ok(y > 0.5 && y < 0.65);
});

test('resolveMaterialShaderIndex maps native materials per realm and explicit overrides cleanly', () => {
  assert.equal(resolveMaterialShaderIndex('native', 'mandelbulb'), 0);
  assert.equal(resolveMaterialShaderIndex('native', 'menger'), 1);
  assert.equal(resolveMaterialShaderIndex('native', 'apollonian'), 2);
  assert.equal(resolveMaterialShaderIndex('native', 'kleinian'), 3);

  assert.equal(resolveMaterialShaderIndex('masonry', 'mandelbulb'), 1);
  assert.equal(resolveMaterialShaderIndex('crystal', 'menger'), 2);
  assert.equal(resolveMaterialShaderIndex('basalt', 'apollonian'), 3);
  assert.equal(resolveMaterialShaderIndex('coral', 'kleinian'), 0);
});

test('applyPalettePreset updates color channels while preserving lighting and texture settings', () => {
  const base = {
    ...getDefaultEnvironmentForRealm('mandelbulb'),
    exposure: 1.4,
    sunAzimuth: -30,
    materialId: 'crystal' as const,
    textureStrength: 0.9,
  };
  const next = applyPalettePreset(base, 'glacial-jade');
  assert.equal(next.paletteId, 'glacial-jade');
  assert.equal(next.exposure, 1.4);
  assert.equal(next.sunAzimuth, -30);
  assert.equal(next.materialId, 'crystal');
  assert.equal(next.textureStrength, 0.9);
  assert.equal(next.colorHighlight, '#4dc2b8');
});

test('applyEnvOverrides parses valid VITE_FRACTAL_* vars and safely ignores invalid ones', () => {
  const base = getDefaultEnvironmentForRealm('menger');
  const next = applyEnvOverrides(base, {
    VITE_FRACTAL_PALETTE: 'alpine-slate',
    VITE_FRACTAL_MATERIAL: 'basalt',
    VITE_FRACTAL_TEXTURE: '0.88',
    VITE_FRACTAL_SUN_AZIMUTH: '-90',
    VITE_FRACTAL_SUN_ELEVATION: '65',
    VITE_FRACTAL_KEY_INTENSITY: '2.0',
    VITE_FRACTAL_AO: '0.9',
    VITE_FRACTAL_SPECULAR: '0.85',
    VITE_FRACTAL_EXPOSURE: '1.35',
    VITE_FRACTAL_COLOR_HIGHLIGHT: '#f0b24a',
    VITE_FRACTAL_COLOR_SKY: 'not-a-hex',
  });
  assert.equal(next.paletteId, 'custom');
  assert.equal(next.materialId, 'basalt');
  assert.equal(next.textureStrength, 0.88);
  assert.equal(next.sunAzimuth, -90);
  assert.equal(next.sunElevation, 65);
  assert.equal(next.keyIntensity, 2.0);
  assert.equal(next.ambientOcclusion, 0.9);
  assert.equal(next.specular, 0.85);
  assert.equal(next.exposure, 1.35);
  assert.equal(next.colorHighlight, '#f0b24a');
  // Invalid sky color falls back to selected alpine-slate preset sky
  assert.equal(next.colorSky, '#1c2a3a');
});

test('resolveAdaptiveAccentHex harmonizes with palettes and lifts dark custom highlights', () => {
  const jadeEnv = getDefaultEnvironmentForRealm('apollonian');
  assert.equal(resolveAdaptiveAccentHex(jadeEnv, '#4fb8b2'), '#65cfc6');

  const brightCustom = {...jadeEnv, paletteId: 'custom' as const, colorHighlight: '#f2c17d'};
  assert.equal(resolveAdaptiveAccentHex(brightCustom, '#e2a854'), '#f2c17d');

  const darkCustom = {...jadeEnv, paletteId: 'custom' as const, colorHighlight: '#181a24'};
  const lifted = resolveAdaptiveAccentHex(darkCustom, '#e2a854');
  const [r, g, b] = hexToRgb01(lifted);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  assert.ok(luma >= 0.4, `expected lifted dark custom accent luma >= 0.4, got ${luma}`);
});

test('applyAtmospherePreset configures sun elevation, intensity, and exposure cleanly', () => {
  const base = getDefaultEnvironmentForRealm('mandelbulb');
  const golden = applyAtmospherePreset(base, 'golden-hour');
  assert.equal(golden.atmospherePresetId, 'golden-hour');
  assert.equal(golden.sunElevation, 13);
  assert.equal(golden.keyIntensity, 1.85);

  const mist = applyAtmospherePreset(base, 'abyssal-mist');
  assert.equal(mist.atmospherePresetId, 'abyssal-mist');
  assert.equal(mist.ambientOcclusion, 0.88);
  assert.equal(mist.keyIntensity, 0.85);
});

