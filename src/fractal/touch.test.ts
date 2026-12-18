import test from 'node:test';
import assert from 'node:assert/strict';
import {computeThumbStickAxes, computeTwoFingerGesture} from './touch';

test('computeThumbStickAxes suppresses center deadzone, clamps knob to radius, and maps forward/right', () => {
  const rest = computeThumbStickAxes(3, -3, 44);
  assert.equal(rest.forward, 0);
  assert.equal(rest.right, 0);
  assert.equal(rest.boost, 0);

  // Full push straight up (negative dy -> forward = +1, boost engaged at rim)
  const up = computeThumbStickAxes(0, -100, 44);
  assert.ok(Math.abs(up.forward - 1) < 1e-6);
  assert.ok(Math.abs(up.right) < 1e-6);
  assert.ok(Math.abs(up.knobY + 44) < 1e-6);
  assert.ok(Math.abs(up.boost - 1) < 1e-6);

  // Diagonal push clamps to circular boundary
  const diag = computeThumbStickAxes(60, -60, 44);
  assert.ok(Math.abs(Math.hypot(diag.knobX, diag.knobY) - 44) < 1e-5);
  assert.ok(diag.forward > 0.6 && diag.right > 0.6);
});

test('computeTwoFingerGesture decodes pinch spread/squeeze and two-finger pan cleanly', () => {
  // Spreading fingers apart -> positive dolly forward
  const spread = computeTwoFingerGesture(
    {x: 100, y: 200},
    {x: 200, y: 200},
    {x: 70, y: 200},
    {x: 230, y: 200},
    400,
  );
  assert.ok(spread.dolly > 0.5);
  assert.ok(Math.abs(spread.panRight) < 1e-6);
  assert.ok(Math.abs(spread.panUp) < 1e-6);

  // Pinching fingers together -> negative dolly backward
  const pinch = computeTwoFingerGesture(
    {x: 70, y: 200},
    {x: 230, y: 200},
    {x: 100, y: 200},
    {x: 200, y: 200},
    400,
  );
  assert.ok(pinch.dolly < -0.5);

  // Two-finger drag up -> pulls world up / moves camera down smoothly
  const pan = computeTwoFingerGesture(
    {x: 100, y: 200},
    {x: 200, y: 200},
    {x: 140, y: 230},
    {x: 240, y: 230},
    400,
  );
  assert.ok(Math.abs(pan.dolly) < 1e-6);
  assert.ok(pan.panRight < 0);
  assert.ok(pan.panUp > 0);
});
