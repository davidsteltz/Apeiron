import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRenderSignature,
  createDynamicScaleState,
  DEFAULT_SCALE_CONFIG,
  stepDynamicScale,
} from './performance';

test('stepDynamicScale reduces render scale during slow moving frames and respects cooldown', () => {
  let state = createDynamicScaleState(1.2);
  let now = 200;

  // Feed slow 32ms frames while flying
  for (let i = 0; i < 12; i++) {
    now += 32;
    const res = stepDynamicScale(state, 32, true, 0.032, now, DEFAULT_SCALE_CONFIG);
    state = res.state;
  }

  assert.ok(state.scale < 1.2, `Expected scale to drop under load, got ${state.scale}`);
  assert.ok(state.scale >= DEFAULT_SCALE_CONFIG.minScale);
});

test('stepDynamicScale sharpens back up to maxScale once camera settles still', () => {
  let state = createDynamicScaleState(0.75);
  state.emaFrameMs = 15;
  let now = 300;

  for (let i = 0; i < 20; i++) {
    now += 200;
    const res = stepDynamicScale(state, 14, false, 0.2, now, DEFAULT_SCALE_CONFIG);
    state = res.state;
  }

  assert.equal(state.scale, DEFAULT_SCALE_CONFIG.maxScale);
});

test('buildRenderSignature stays identical when stationary and changes on any visual delta', () => {
  const base = {
    realmId: 'mandelbulb',
    width: 1280,
    height: 720,
    camX: 0,
    camY: 0.25,
    camZ: 2.75,
    yaw: 0,
    pitch: -0.08,
    roll: 0,
    power: 8,
    scale: 1,
    fog: 0.22,
    sunAzimuth: 38,
    sunElevation: 44,
    keyIntensity: 1.25,
    ambientOcclusion: 0.72,
    specular: 0.45,
    exposure: 1.12,
    materialIndex: 0,
    textureStrength: 0.72,
    colorShadow: '#232833',
    colorMid: '#8a857e',
    colorHighlight: '#e8d7b9',
    colorSky: '#2e384b',
  };

  assert.equal(buildRenderSignature(base), buildRenderSignature({...base}));
  assert.notEqual(
    buildRenderSignature(base),
    buildRenderSignature({...base, camZ: 2.74}),
  );
  assert.notEqual(
    buildRenderSignature(base),
    buildRenderSignature({...base, sunAzimuth: 40}),
  );
  assert.notEqual(
    buildRenderSignature(base),
    buildRenderSignature({...base, materialIndex: 2}),
  );
  assert.notEqual(
    buildRenderSignature(base),
    buildRenderSignature({...base, textureStrength: 0.25}),
  );
  assert.notEqual(
    buildRenderSignature(base),
    buildRenderSignature({...base, width: 1024}),
  );
});
