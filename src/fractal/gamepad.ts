export interface GamepadFlightSettings {
  deadzone: number;
  lookSensitivity: number;
  invertY: boolean;
}

export interface GamepadButtonActions {
  startOrPause: boolean;
  confirm: boolean;
  back: boolean;
  nextRealm: boolean;
  prevRealm: boolean;
  toggleOrbit: boolean;
  toggleDock: boolean;
  resetCamera: boolean;
  speedUp: boolean;
  speedDown: boolean;
  nextPalette: boolean;
  prevPalette: boolean;
}

export interface GamepadSample {
  connected: boolean;
  id: string;
  forward: number;
  right: number;
  up: number;
  lookYaw: number;
  lookPitch: number;
  boost: number; // 0..1 smooth boost level
  hasFlightInput: boolean;
  actions: GamepadButtonActions;
  nextButtonMask: number;
}

export interface GamepadLike {
  id: string;
  connected: boolean;
  mapping?: string;
  axes: readonly number[];
  buttons: readonly {pressed: boolean; value: number}[];
}

export const DEFAULT_GAMEPAD_SETTINGS: GamepadFlightSettings = {
  deadzone: 0.13,
  lookSensitivity: 1.0,
  invertY: false,
};

export const EMPTY_GAMEPAD_ACTIONS: GamepadButtonActions = {
  startOrPause: false,
  confirm: false,
  back: false,
  nextRealm: false,
  prevRealm: false,
  toggleOrbit: false,
  toggleDock: false,
  resetCamera: false,
  speedUp: false,
  speedDown: false,
  nextPalette: false,
  prevPalette: false,
};

/**
 * Applies a circular (scaled radial) deadzone and precision response curve to a 2D analog stick.
 * Circular deadzones preserve smooth diagonal sweeping without cardinal-axis snapping.
 */
export function shapeAnalogStick(
  rawX: number,
  rawY: number,
  deadzone = 0.13,
  exponent = 1.65,
): {x: number; y: number} {
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) {
    return {x: 0, y: 0};
  }
  const clampedMag = Math.min(mag, 1);
  const normalized = (clampedMag - deadzone) / Math.max(1 - deadzone, 1e-4);
  // Blended linear + power curve keeps micro-movements delicate while reaching full speed cleanly
  const curved = normalized * (0.28 + 0.72 * Math.pow(normalized, exponent - 1));
  const scale = curved / mag;
  return {
    x: x * scale,
    y: y * scale,
  };
}

/**
 * Shapes an analog trigger (0..1) with a gentle threshold so resting fingers never drift altitude.
 */
export function shapeAnalogTrigger(rawValue: number, deadzone = 0.05): number {
  const v = Number.isFinite(rawValue) ? Math.max(0, Math.min(1, rawValue)) : 0;
  if (v <= deadzone) return 0;
  const norm = (v - deadzone) / (1 - deadzone);
  return norm * (0.35 + 0.65 * norm);
}

/**
 * Produces a concise human-friendly label from browser Gamepad.id strings.
 */
export function formatGamepadName(rawId: string): string {
  const cleaned = rawId
    .replace(/\s*\((?:STANDARD GAMEPAD )?Vendor:[^)]*\)/gi, '')
    .replace(/\s*\(STANDARD GAMEPAD\)/gi, '')
    .trim();
  if (!cleaned) return 'Game Controller';
  return cleaned.length > 34 ? `${cleaned.slice(0, 33).trimEnd()}…` : cleaned;
}

function readButtonValue(pad: GamepadLike, index: number): number {
  const btn = pad.buttons[index];
  if (!btn) return 0;
  if (typeof btn.value === 'number' && Number.isFinite(btn.value)) {
    return btn.value;
  }
  return btn.pressed ? 1 : 0;
}

function isButtonPressed(pad: GamepadLike, index: number): boolean {
  const btn = pad.buttons[index];
  if (!btn) return false;
  return Boolean(btn.pressed || (typeof btn.value === 'number' && btn.value > 0.5));
}

export function selectActiveGamepad(
  pads: readonly (GamepadLike | null | undefined)[],
): GamepadLike | null {
  for (const pad of pads) {
    if (pad && pad.connected) {
      return pad;
    }
  }
  return null;
}

/**
 * Samples standard W3C Gamepad input into smooth analog flight axes and edge-triggered actions.
 * Standard mapping:
 * - Left Stick (axes 0, 1): Strafe & Forward/Back
 * - Right Stick (axes 2, 3): Smooth Yaw & Pitch
 * - RT / LT (buttons 7, 6): Proportional Rise / Dive
 * - A (0) or L3 (10): Boost (A also confirms on title/pause)
 * - B (1): Back / Close pause
 * - X (2): Toggle Controls Dock
 * - Y (3): Toggle Auto-Orbit
 * - LB (4) / RB (5): Previous / Next Fractal Realm
 * - View/Select (8): Reset Camera
 * - Menu/Start (9): Pause / Resume / Start
 * - D-Pad Up (12) / Down (13): Flight Speed +/-
 * - D-Pad Left (14) / Right (15): Previous / Next Color Palette
 */
export function sampleGamepadState(
  pad: GamepadLike | null,
  prevButtonMask: number,
  settings: GamepadFlightSettings = DEFAULT_GAMEPAD_SETTINGS,
): GamepadSample {
  if (!pad || !pad.connected) {
    return {
      connected: false,
      id: '',
      forward: 0,
      right: 0,
      up: 0,
      lookYaw: 0,
      lookPitch: 0,
      boost: 0,
      hasFlightInput: false,
      actions: {...EMPTY_GAMEPAD_ACTIONS},
      nextButtonMask: 0,
    };
  }

  const left = shapeAnalogStick(pad.axes[0] ?? 0, pad.axes[1] ?? 0, settings.deadzone, 1.65);
  const rightStick = shapeAnalogStick(pad.axes[2] ?? 0, pad.axes[3] ?? 0, settings.deadzone, 1.85);

  const rise = shapeAnalogTrigger(readButtonValue(pad, 7));
  const dive = shapeAnalogTrigger(readButtonValue(pad, 6));
  const up = rise - dive;

  const forward = -left.y;
  const right = left.x;
  const lookYaw = rightStick.x * settings.lookSensitivity;
  const pitchSign = settings.invertY ? 1 : -1;
  const lookPitch = rightStick.y * pitchSign * settings.lookSensitivity;

  const boostPressed = isButtonPressed(pad, 0) || isButtonPressed(pad, 10);
  const boost = boostPressed ? 1 : 0;

  let mask = 0;
  const trackedIndices = [0, 1, 2, 3, 4, 5, 8, 9, 12, 13, 14, 15];
  for (const idx of trackedIndices) {
    if (isButtonPressed(pad, idx)) {
      mask |= 1 << idx;
    }
  }
  const justPressed = (idx: number) => Boolean((mask & (1 << idx)) && !(prevButtonMask & (1 << idx)));

  const actions: GamepadButtonActions = {
    confirm: justPressed(0),
    back: justPressed(1),
    toggleDock: justPressed(2),
    toggleOrbit: justPressed(3),
    prevRealm: justPressed(4),
    nextRealm: justPressed(5),
    resetCamera: justPressed(8),
    startOrPause: justPressed(9),
    speedUp: justPressed(12),
    speedDown: justPressed(13),
    prevPalette: justPressed(14),
    nextPalette: justPressed(15),
  };

  const hasFlightInput =
    Math.abs(forward) > 1e-4 ||
    Math.abs(right) > 1e-4 ||
    Math.abs(up) > 1e-4 ||
    Math.abs(lookYaw) > 1e-4 ||
    Math.abs(lookPitch) > 1e-4;

  return {
    connected: true,
    id: formatGamepadName(pad.id),
    forward,
    right,
    up,
    lookYaw,
    lookPitch,
    boost,
    hasFlightInput,
    actions,
    nextButtonMask: mask,
  };
}
