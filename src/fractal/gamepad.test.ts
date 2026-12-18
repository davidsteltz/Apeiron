import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GAMEPAD_SETTINGS,
  formatGamepadName,
  sampleGamepadState,
  shapeAnalogStick,
  shapeAnalogTrigger,
  type GamepadLike,
} from './gamepad';

function makePad(overrides?: {
  id?: string;
  axes?: number[];
  pressed?: Record<number, number>;
}): GamepadLike {
  const buttons = Array.from({length: 16}, (_, idx) => {
    const val = overrides?.pressed?.[idx] ?? 0;
    return {pressed: val > 0.5, value: val};
  });
  return {
    id: overrides?.id ?? 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    connected: true,
    mapping: 'standard',
    axes: overrides?.axes ?? [0, 0, 0, 0],
    buttons,
  };
}

test('shapeAnalogStick suppresses drift within radial deadzone and preserves diagonal symmetry', () => {
  assert.deepEqual(shapeAnalogStick(0.08, -0.09, 0.13), {x: 0, y: 0});
  const right = shapeAnalogStick(1, 0, 0.13);
  assert.ok(Math.abs(right.x - 1) < 1e-6);
  assert.ok(Math.abs(right.y) < 1e-6);

  const diag = shapeAnalogStick(Math.SQRT1_2, Math.SQRT1_2, 0.13);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-5);
  assert.ok(Math.abs(diag.x - diag.y) < 1e-6);

  const subtle = shapeAnalogStick(0.35, 0, 0.13);
  assert.ok(subtle.x > 0 && subtle.x < 0.35, 'Response curve should soften small stick deflections');
});

test('shapeAnalogTrigger ignores light rest and ramps smoothly to 1', () => {
  assert.equal(shapeAnalogTrigger(0.02), 0);
  const mid = shapeAnalogTrigger(0.5);
  assert.ok(mid > 0.15 && mid < 0.5);
  assert.ok(Math.abs(shapeAnalogTrigger(1.0) - 1.0) < 1e-6);
});

test('sampleGamepadState maps flight sticks, triggers, invertY, and edge-triggered buttons', () => {
  const pad1 = makePad({
    axes: [0.5, -1.0, 0.8, -0.6],
    pressed: {7: 1.0, 5: 1.0, 0: 1.0}, // RT rise, RB nextRealm, A boost/confirm
  });

  const s1 = sampleGamepadState(pad1, 0, DEFAULT_GAMEPAD_SETTINGS);
  assert.equal(s1.connected, true);
  assert.equal(s1.id, 'Xbox Wireless Controller');
  assert.ok(s1.forward > 0.7, 'Pushing left stick up should fly forward');
  assert.ok(s1.right > 0.1, 'Pushing left stick right should strafe right');
  assert.ok(s1.up > 0.9, 'Holding RT should ascend');
  assert.ok(s1.lookYaw > 0.3, 'Pushing right stick right should turn right');
  assert.ok(s1.lookPitch > 0.2, 'Pushing right stick up should pitch up when invertY=false');
  assert.equal(s1.boost, 1);
  assert.equal(s1.actions.nextRealm, true);
  assert.equal(s1.actions.confirm, true);
  assert.equal(s1.hasFlightInput, true);

  // Second frame with same buttons held must NOT re-trigger edge actions
  const s2 = sampleGamepadState(pad1, s1.nextButtonMask, {
    ...DEFAULT_GAMEPAD_SETTINGS,
    invertY: true,
  });
  assert.equal(s2.actions.nextRealm, false);
  assert.equal(s2.actions.confirm, false);
  assert.ok(s2.lookPitch < -0.2, 'invertY=true should invert right stick pitch');
});

test('formatGamepadName strips noisy vendor metadata', () => {
  assert.equal(
    formatGamepadName('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'),
    'DualSense Wireless Controller',
  );
  assert.equal(formatGamepadName(''), 'Game Controller');
});
