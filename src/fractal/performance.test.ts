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

  // Feed slow 34ms frames while flying
  for (let i = 0; i < 20; i++) {
    now += 34;
    const res = stepDynamicScale(state, 34, true, 0.034, now, DEFAULT_SCALE_CONFIG, true);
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
    const res = stepDynamicScale(state, 14, false, 0.2, now, DEFAULT_SCALE_CONFIG, true);
    state = res.state;
  }

  assert.equal(state.scale, DEFAULT_SCALE_CONFIG.maxScale);
});

test('stepDynamicScale never oscillates when stationary even when full-res frames exceed targetFrameMs', () => {
  const cfg = {...DEFAULT_SCALE_CONFIG, minScale: 0.65, maxScale: 1.0};
  let state = createDynamicScaleState(1.0);
  let now = 0;
  let stillResizes = 0;

  // 40 frames moving, then 180 frames stationary on a GPU where scale >= 0.85 takes 33.3ms (VSync)
  for (let i = 0; i < 220; i++) {
    const isMoving = i < 40;
    const frameMs = state.scale >= 0.85 ? 33.3 : 16.7;
    now += frameMs;
    const res = stepDynamicScale(state, frameMs, isMoving, frameMs / 1000, now, cfg, true);
    state = res.state;
    if (!isMoving && res.resized) {
      stillResizes++;
    }
  }

  assert.ok(
    stillResizes <= 1,
    `Expected at most 1 snap back to full resolution when still, got ${stillResizes}`,
  );
  assert.equal(state.scale, cfg.maxScale);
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
  assert.notEqual(
    buildRenderSignature({...base, diveMix: 1, divePhase: 0.1}),
    buildRenderSignature({...base, diveMix: 1, divePhase: 0.12}),
  );
  assert.notEqual(
    buildRenderSignature(base),
    buildRenderSignature({...base, patina: 0.45}),
  );
});
