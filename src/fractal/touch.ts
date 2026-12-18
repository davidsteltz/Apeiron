import {shapeAnalogStick} from './gamepad';

export interface TouchPoint {
  x: number;
  y: number;
}

export interface TwoFingerDelta {
  /** Positive when spreading fingers apart (glide forward), negative when pinching */
  dolly: number;
  /** Normalized horizontal pan (strafe right/left) */
  panRight: number;
  /** Normalized vertical pan (ascend/dive) */
  panUp: number;
}

export interface TouchFlightInput {
  forward: number;
  right: number;
  up: number;
  boost: number;
}

export const EMPTY_TOUCH_FLIGHT: TouchFlightInput = {
  forward: 0,
  right: 0,
  up: 0,
  boost: 0,
};

/**
 * Computes normalized thumbstick flight axes from pixel displacement relative to stick center,
 * applying a circular clamp and smooth radial deadzone + precision response curve.
 */
export function computeThumbStickAxes(
  dx: number,
  dy: number,
  maxRadius: number,
): {forward: number; right: number; knobX: number; knobY: number; boost: number} {
  const safeRadius = Math.max(maxRadius, 1);
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, safeRadius);
  const scale = dist > 1e-5 ? clampedDist / dist : 0;
  const knobX = dx * scale;
  const knobY = dy * scale;

  const normX = knobX / safeRadius;
  const normY = knobY / safeRadius;
  const shaped = shapeAnalogStick(normX, normY, 0.12, 1.55);

  // Pushing stick past 92% of the outer rim gently engages smooth boost
  const ratio = clampedDist / safeRadius;
  const boost = ratio > 0.92 ? Math.min(1, (ratio - 0.92) / 0.08) : 0;

  return {
    forward: shaped.y === 0 ? 0 : -shaped.y,
    right: shaped.x,
    knobX,
    knobY,
    boost,
  };
}

/**
 * Computes two-finger pinch (forward/back dolly) and two-finger pan (strafe & altitude)
 * deltas from consecutive touch frames.
 */
export function computeTwoFingerGesture(
  prevA: TouchPoint,
  prevB: TouchPoint,
  nextA: TouchPoint,
  nextB: TouchPoint,
  viewportMinDim: number,
): TwoFingerDelta {
  const normScale = Math.max(viewportMinDim, 240);
  const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
  const nextDist = Math.hypot(nextB.x - nextA.x, nextB.y - nextA.y);

  const prevMidX = (prevA.x + prevB.x) * 0.5;
  const prevMidY = (prevA.y + prevB.y) * 0.5;
  const nextMidX = (nextA.x + nextB.x) * 0.5;
  const nextMidY = (nextA.y + nextB.y) * 0.5;

  const pinchDelta = (nextDist - prevDist) / normScale;
  const panDx = (nextMidX - prevMidX) / normScale;
  const panDy = (nextMidY - prevMidY) / normScale;

  return {
    dolly: pinchDelta * 7.5,
    panRight: -panDx * 5.2,
    panUp: panDy * 4.8,
  };
}

export function detectCoarseTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse || (hasTouchPoints && window.innerWidth <= 1024);
}
