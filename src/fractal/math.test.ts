import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOrbitCamera,
  estimateFractalDistance,
  formatCoord,
  getCameraBasis,
  stepFlightCamera,
} from './math';
import {FRACTAL_REALMS, getRealmById} from './realms';

test('all fractal realms have valid clear spawn positions outside solid geometry', () => {
  for (const realm of FRACTAL_REALMS) {
    const dist = estimateFractalDistance(realm.spawnPos, realm.id, realm.defaults);
    assert.ok(
      Number.isFinite(dist) && dist > 0.1,
      `Expected clear spawn for ${realm.id}, got distance ${dist}`,
    );
  }
});

test('camera basis produces orthonormal vectors at yaw=0, pitch=0 looking down -Z', () => {
  const {forward, right, up} = getCameraBasis(0, 0);
  assert.ok(Math.abs(forward.x) < 1e-6);
  assert.ok(Math.abs(forward.y) < 1e-6);
  assert.ok(Math.abs(forward.z + 1) < 1e-6);
  assert.ok(Math.abs(right.x - 1) < 1e-6);
  assert.ok(Math.abs(up.y - 1) < 1e-6);
});

test('flight step advances camera forward and respects collision clearance', () => {
  const realm = getRealmById('mandelbulb');
  let cam = {
    pos: {...realm.spawnPos},
    yaw: realm.spawnYaw,
    pitch: realm.spawnPitch,
    vel: {x: 0, y: 0, z: 0},
  };
  let lastDist = 10;
  for (let i = 0; i < 40; i++) {
    const res = stepFlightCamera(
      cam,
      {forward: 1, right: 0, up: 0, yawDelta: 0, pitchDelta: 0, boost: false},
      realm.id,
      realm.defaults,
      0.04,
    );
    cam = res.camera;
    lastDist = res.surfaceDistance;
  }
  assert.ok(cam.pos.z < realm.spawnPos.z, 'Camera should move forward along -Z');
  assert.ok(lastDist >= 0.05, `Camera should maintain surface clearance, got ${lastDist}`);
});

test('orbit camera revolves smoothly around target at configured radius', () => {
  const o0 = computeOrbitCamera(0, 3.0, 0.5, {x: 0, y: 0, z: 0});
  const o1 = computeOrbitCamera(5, 3.0, 0.5, {x: 0, y: 0, z: 0});
  assert.ok(Math.abs(Math.hypot(o0.pos.x, o0.pos.z) - 3.0) < 1e-5);
  assert.ok(Math.abs(Math.hypot(o1.pos.x, o1.pos.z) - 3.0) < 1e-5);
  assert.notEqual(o0.pos.x.toFixed(3), o1.pos.x.toFixed(3));
});

test('formatCoord produces signed 2-decimal coordinates without -0.00', () => {
  assert.equal(formatCoord(0), '+0.00');
  assert.equal(formatCoord(-0.001), '+0.00');
  assert.equal(formatCoord(-2.346), '-2.35');
  assert.equal(formatCoord(1.2), '+1.20');
});
