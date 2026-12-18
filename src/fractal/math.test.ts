import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blendCameraTowards,
  computeOrbitCamera,
  createCameraState,
  dampAngle,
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

test('camera basis produces orthonormal vectors including roll banking', () => {
  const {forward, right, up} = getCameraBasis(0, 0, 0);
  assert.ok(Math.abs(forward.x) < 1e-6);
  assert.ok(Math.abs(forward.y) < 1e-6);
  assert.ok(Math.abs(forward.z + 1) < 1e-6);
  assert.ok(Math.abs(right.x - 1) < 1e-6);
  assert.ok(Math.abs(up.y - 1) < 1e-6);

  const banked = getCameraBasis(0.4, 0.2, 0.12);
  const dotFR =
    banked.forward.x * banked.right.x +
    banked.forward.y * banked.right.y +
    banked.forward.z * banked.right.z;
  const dotRU =
    banked.right.x * banked.up.x + banked.right.y * banked.up.y + banked.right.z * banked.up.z;
  const lenR = Math.hypot(banked.right.x, banked.right.y, banked.right.z);
  const lenU = Math.hypot(banked.up.x, banked.up.y, banked.up.z);
  assert.ok(Math.abs(dotFR) < 1e-6);
  assert.ok(Math.abs(dotRU) < 1e-6);
  assert.ok(Math.abs(lenR - 1) < 1e-6);
  assert.ok(Math.abs(lenU - 1) < 1e-6);
});

test('flight step glides smoothly with damped angular velocity, banking roll, and surface clearance', () => {
  const realm = getRealmById('mandelbulb');
  let cam = createCameraState(realm.spawnPos, realm.spawnYaw, realm.spawnPitch);
  let lastDist = 10;

  // Accelerate forward while turning right
  for (let i = 0; i < 35; i++) {
    const res = stepFlightCamera(
      cam,
      {
        forward: 1,
        right: 0.5,
        up: 0,
        yawRate: 1.2,
        pitchRate: 0,
        pointerYaw: 0,
        pointerPitch: 0,
        dollyImpulse: 0,
        boost: 0,
        smoothness: 0.7,
      },
      realm.id,
      realm.defaults,
      0.03,
    );
    cam = res.camera;
    lastDist = res.surfaceDistance;
  }

  assert.ok(cam.pos.z < realm.spawnPos.z, 'Camera should move forward along -Z');
  assert.ok(cam.yawVel > 0.5, 'Angular yaw velocity should smoothly ramp up');
  assert.ok(cam.roll < -0.02, 'Right turn and strafe should induce subtle negative banking roll');
  assert.ok(lastDist >= 0.05, `Camera should maintain surface clearance, got ${lastDist}`);

  // Release input: velocity and angular velocity should glide smoothly to rest, not snap to zero
  const coast = stepFlightCamera(
    cam,
    {
      forward: 0,
      right: 0,
      up: 0,
      yawRate: 0,
      pitchRate: 0,
      pointerYaw: 0,
      pointerPitch: 0,
      dollyImpulse: 0,
      boost: 0,
      smoothness: 0.7,
    },
    realm.id,
    realm.defaults,
    0.03,
  );
  assert.ok(coast.camera.yawVel > 0 && coast.camera.yawVel < cam.yawVel);
});

test('dampAngle wraps cleanly across -PI/PI seam and blendCameraTowards glides smoothly', () => {
  const next = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.05);
  assert.ok(next > Math.PI - 0.1, 'Should rotate shortest path across +PI instead of backwards');

  const realm = getRealmById('menger');
  const start = createCameraState({x: 0, y: 0, z: 5}, 0, 0);
  const blended = blendCameraTowards(
    start,
    {pos: realm.spawnPos, yaw: realm.spawnYaw, pitch: realm.spawnPitch},
    6,
    0.05,
  );
  assert.ok(blended.pos.z < 5 && blended.pos.z > realm.spawnPos.z);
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
