import {clamp, getCameraBasis} from './math';
import type {FractalParams, RealmId, Vec3} from './realms';

export type MotionMode = 'off' | 'orbit' | 'dive';

export interface DiveCameraPose {
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface DiveFrameState {
  active: boolean;
  mix: number;
  phase: number;
  zoomScale: number;
  genOctaves: number;
  crossfade: number;
  nextPhase: number;
  nextZoomScale: number;
  nextOctaves: number;
  anchor: Vec3;
  pose: DiveCameraPose;
}

const TWO_PI = Math.PI * 2;

export function cycleMotionMode(current: MotionMode): MotionMode {
  if (current === 'off') return 'orbit';
  if (current === 'orbit') return 'dive';
  return 'off';
}

export function getDiveDurationSeconds(realmId: RealmId): number {
  switch (realmId) {
    case 'menger':
      return 7.5;
    case 'apollonian':
      return 6.0;
    case 'mandelbulb':
      return 12.5;
    case 'kleinian':
      return 12.5;
  }
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(edge1 - edge0, 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalizeVec(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return {x: v.x / len, y: v.y / len, z: v.z / len};
}

function lookAtAngles(from: Vec3, target: Vec3): {yaw: number; pitch: number} {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const dz = target.z - from.z;
  const horiz = Math.hypot(dx, dz);
  return {
    yaw: Math.atan2(dx, -dz),
    pitch: Math.atan2(dy, Math.max(horiz, 1e-5)),
  };
}

export const INACTIVE_DIVE_STATE: DiveFrameState = {
  active: false,
  mix: 0,
  phase: 0,
  zoomScale: 1,
  genOctaves: 8,
  crossfade: 0,
  nextPhase: 0,
  nextZoomScale: 1,
  nextOctaves: 8,
  anchor: {x: 0, y: 0, z: 0},
  pose: {pos: {x: 0, y: 0, z: 2.5}, yaw: 0, pitch: 0, roll: 0},
};

/**
 * Computes deterministic, C0/C1 loop-continuous Infinite Dive choreography and
 * scale/generation shader parameters for every fractal realm.
 *
 * - Menger Cathedral: Exact Droste scale-wrapping (sBase = ratio^-phase) inside the central nave
 *   so arches perpetually rush past and sprout new sub-columns with zero float decay.
 * - Apollonian Spires: Exact Period-2.0 Z-translation down an open crystal canyon paired with
 *   proximity-driven fractional octave crystallization.
 * - Mandelbulb Abyss & Kleinian Canyon: Anchor-relative logarithmic zoom (zoomSpan = 16x = 2^4)
 *   with live fractional iteration budding (embryonic forms unfolding into filigree) and a
 *   seamless portal crossfade during the final quarter of each cycle.
 */
export function computeInfiniteDiveState(
  realmId: RealmId,
  diveSeconds: number,
  params: FractalParams,
  mix = 1,
): DiveFrameState {
  const clampedMix = clamp(mix, 0, 1);
  const speedMul = clamp(params.speed, 0.35, 2.5);
  const duration = getDiveDurationSeconds(realmId);
  const rawCycles = (Math.max(0, diveSeconds) * speedMul) / duration;
  const phase = rawCycles - Math.floor(rawCycles);
  const theta = phase * TWO_PI;

  switch (realmId) {
    case 'menger': {
      const pos: Vec3 = {
        x: 0.048 + 0.036 * Math.sin(theta),
        y: 0.032 + 0.028 * Math.cos(theta),
        z: 1.38,
      };
      const yaw = 0.075 * Math.sin(theta);
      const pitch = -0.035 + 0.028 * Math.cos(theta);
      const roll = 0.068 * Math.sin(theta);
      return {
        active: clampedMix > 0.001,
        mix: clampedMix,
        phase,
        zoomScale: 1,
        genOctaves: 5 + phase,
        crossfade: 0,
        nextPhase: phase - 1,
        nextZoomScale: 1,
        nextOctaves: 5,
        anchor: {x: 0, y: 0, z: 0},
        pose: {pos, yaw, pitch, roll},
      };
    }

    case 'apollonian': {
      const pos: Vec3 = {
        x: 0.72 + 0.05 * Math.sin(theta),
        y: 0.72 + 0.042 * Math.cos(theta),
        z: 2.0,
      };
      const yaw = 0.1 * Math.sin(theta);
      const pitch = -0.045 + 0.036 * Math.cos(theta);
      const roll = 0.075 * Math.sin(theta);
      return {
        active: clampedMix > 0.001,
        mix: clampedMix,
        phase,
        zoomScale: 1,
        genOctaves: 7,
        crossfade: 0,
        nextPhase: phase - 1,
        nextZoomScale: 1,
        nextOctaves: 7,
        anchor: {x: 0, y: 0, z: 0},
        pose: {pos, yaw, pitch, roll},
      };
    }

    case 'mandelbulb': {
      const anchor: Vec3 = {x: -0.1786, y: 0.2162, z: 1.0495};
      const outDir = normalizeVec({x: 0.1412, y: 0.0504, z: 0.9887});
      const standOff = 1.65;
      const basePos: Vec3 = {
        x: anchor.x + outDir.x * standOff,
        y: anchor.y + outDir.y * standOff,
        z: anchor.z + outDir.z * standOff,
      };
      const baseAngles = lookAtAngles(basePos, anchor);
      const basis = getCameraBasis(baseAngles.yaw, baseAngles.pitch, 0);

      // Periodic figure-8 micro-drift strictly returning to zero at phase = 0 & 1
      const swayR = 0.08 * Math.sin(theta);
      const swayU = 0.05 * Math.sin(theta * 2);
      const pos: Vec3 = {
        x: basePos.x + basis.right.x * swayR + basis.up.x * swayU,
        y: basePos.y + basis.right.y * swayR + basis.up.y * swayU,
        z: basePos.z + basis.right.z * swayR + basis.up.z * swayU,
      };
      const angles = lookAtAngles(pos, anchor);
      const roll = 0.085 * Math.sin(theta);

      const startScale = 0.86;
      const zoomSpan = 16.0; // Exact 2^4 for seamless multi-octave mineral texture wrap
      const zoomScale = startScale * Math.pow(zoomSpan, -phase);
      const nextZoomScale = startScale * Math.pow(zoomSpan, -(phase - 1));
      const genOctaves = 5.2 + (8.0 - 5.2) * smoothstep01(0.0, 0.56, phase);
      const crossfade = smoothstep01(0.74, 1.0, phase);
      const nextOctaves = 4.95 + (5.2 - 4.95) * smoothstep01(0.74, 1.0, phase);

      return {
        active: clampedMix > 0.001,
        mix: clampedMix,
        phase,
        zoomScale,
        genOctaves,
        crossfade,
        nextPhase: phase - 1,
        nextZoomScale,
        nextOctaves,
        anchor,
        pose: {
          pos,
          yaw: angles.yaw,
          pitch: angles.pitch,
          roll,
        },
      };
    }

    case 'kleinian': {
      const anchor: Vec3 = {x: -0.7, y: 0.94, z: 1.76};
      const outDir = normalizeVec({x: -0.36, y: 0.38, z: 0.85});
      const standOff = 2.9;
      const basePos: Vec3 = {
        x: anchor.x + outDir.x * standOff,
        y: anchor.y + outDir.y * standOff,
        z: anchor.z + outDir.z * standOff,
      };
      const baseAngles = lookAtAngles(basePos, anchor);
      const basis = getCameraBasis(baseAngles.yaw, baseAngles.pitch, 0);

      const swayR = 0.11 * Math.sin(theta);
      const swayU = 0.06 * Math.cos(theta) - 0.06;
      const pos: Vec3 = {
        x: basePos.x + basis.right.x * swayR + basis.up.x * swayU,
        y: basePos.y + basis.right.y * swayR + basis.up.y * swayU,
        z: basePos.z + basis.right.z * swayR + basis.up.z * swayU,
      };
      const angles = lookAtAngles(pos, anchor);
      const roll = 0.072 * Math.sin(theta);

      const startScale = 1.0;
      const zoomSpan = 16.0;
      const zoomScale = startScale * Math.pow(zoomSpan, -phase);
      const nextZoomScale = startScale * Math.pow(zoomSpan, -(phase - 1));
      const genOctaves = 5.8 + (8.0 - 5.8) * smoothstep01(0.0, 0.52, phase);
      const crossfade = smoothstep01(0.74, 1.0, phase);
      const nextOctaves = 5.8;

      return {
        active: clampedMix > 0.001,
        mix: clampedMix,
        phase,
        zoomScale,
        genOctaves,
        crossfade,
        nextPhase: phase - 1,
        nextZoomScale,
        nextOctaves,
        anchor,
        pose: {
          pos,
          yaw: angles.yaw,
          pitch: angles.pitch,
          roll,
        },
      };
    }
  }
}

/**
 * Computes the true unscaled world pose when exiting Infinite Dive back to manual flight,
 * ensuring zero abrupt position snap when transitioning from scaled space back to 1:1 space.
 */
export function resolveDiveExitPose(
  realmId: RealmId,
  dive: DiveFrameState,
): DiveCameraPose {
  if (realmId === 'mandelbulb' || realmId === 'kleinian') {
    const safeScale = Math.max(dive.zoomScale, realmId === 'kleinian' ? 0.28 : 0.22);
    return {
      pos: {
        x: dive.anchor.x + (dive.pose.pos.x - dive.anchor.x) * safeScale,
        y: dive.anchor.y + (dive.pose.pos.y - dive.anchor.y) * safeScale,
        z: dive.anchor.z + (dive.pose.pos.z - dive.anchor.z) * safeScale,
      },
      yaw: dive.pose.yaw,
      pitch: dive.pose.pitch,
      roll: 0,
    };
  }
  return {
    pos: {...dive.pose.pos},
    yaw: dive.pose.yaw,
    pitch: dive.pose.pitch,
    roll: 0,
  };
}
