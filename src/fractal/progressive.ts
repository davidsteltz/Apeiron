export interface ProgressiveStepResult {
  sampleIndex: number;
  blendWeight: number;
  shouldRender: boolean;
  converged: boolean;
}

export interface AutoDofParams {
  focusDist: number;
  aperture: number;
}

export interface CinemaFocusState {
  locked: boolean;
  focusDist: number;
  /** Photographic f-stop (1.4 = dreamy shallow cinema bokeh .. 16 = deep sharp focus) */
  fStop: number;
}

export const DEFAULT_CINEMA_FOCUS: CinemaFocusState = {
  locked: false,
  focusDist: 2.2,
  fStop: 2.2,
};

/**
 * Computes the deterministic radical-inverse Halton sequence value in [0, 1)
 * for low-discrepancy sub-pixel anti-aliasing and aperture sampling.
 */
export function halton(index: number, base: number): number {
  if (index <= 0 || base < 2) return 0;
  let result = 0;
  let f = 1 / base;
  let i = Math.floor(index);
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

/**
 * Returns sub-pixel jitter in [-0.5, 0.5] pixel units.
 * Sample 0 is always centered at (0, 0) for crisp single-frame flight.
 */
export function getSubpixelJitter(sampleIndex: number): [number, number] {
  if (sampleIndex <= 0) return [0, 0];
  return [halton(sampleIndex, 2) - 0.5, halton(sampleIndex, 3) - 0.5];
}

/**
 * Maps a Halton(5, 7) pair uniformly onto the unit lens aperture disc for smooth cinema bokeh.
 * Uses concentric disc mapping for crisp circular optical bokeh with minimal clumping.
 */
export function getApertureOffset(sampleIndex: number): [number, number] {
  if (sampleIndex <= 0) return [0, 0];
  const u1 = halton(sampleIndex, 5);
  const u2 = halton(sampleIndex, 7);
  const r = Math.sqrt(u1);
  const theta = 2 * Math.PI * u2;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

/**
 * Converts a photographic f-stop (1.4 .. 16) and focal distance into a physically calibrated
 * world-space thin-lens aperture radius so shallow DoF reads naturally at both macro and vista scales.
 */
export function fStopToWorldAperture(fStop: number, focusDist: number): number {
  const safeF = Math.max(1.2, Math.min(16, fStop));
  if (safeF >= 15.5) return 0;
  // Scale aperture gently with focal distance for radius-1 fractal architecture so bokeh stays lush and clean
  const distScale = Math.max(0.5, Math.min(1.65, focusDist * 0.52));
  const raw = (0.017 / safeF) * distScale;
  return Math.max(0, Math.min(0.022, raw));
}

/**
 * Computes Depth-of-Field parameters for both automatic exploration and locked Tap-to-Focus cinema mode:
 * - While moving in auto mode: zero blur for razor-sharp responsive flight
 * - When stationary in auto mode: gentle macro bokeh only when hovering close to intricate detail
 * - When Cinema Focus is locked (user tapped a surface): photographic thin-lens bokeh driven by f-stop
 *   around the exact locked focal distance, active immediately on sample 1+!
 */
export function computeAutoDof(
  surfaceDistance: number,
  isMoving: boolean,
  sampleIndex: number,
  manualFocus?: CinemaFocusState,
): AutoDofParams {
  if (manualFocus?.locked) {
    const focusDist = Math.max(0.16, Math.min(manualFocus.focusDist, 10.5));
    if (isMoving || sampleIndex <= 0) {
      return {focusDist, aperture: 0};
    }
    return {
      focusDist,
      aperture: fStopToWorldAperture(manualFocus.fStop, focusDist),
    };
  }

  const focusDist = Math.max(0.18, Math.min(surfaceDistance * 1.05, 6.0));
  if (isMoving || sampleIndex <= 0) {
    return {focusDist, aperture: 0};
  }
  // Smoothly ramp automatic macro bokeh only when hovering within ~1.2 units of surface detail
  const closeness = Math.max(0, Math.min(1, (1.2 - surfaceDistance) / 0.95));
  const smooth = closeness * closeness * (3 - 2 * closeness);
  const aperture = smooth * 0.0045;
  return {focusDist, aperture};
}

/**
 * Advances progressive still-frame accumulation:
 * - Resets to sample 0 whenever camera, parameters, or viewport change
 * - Accumulates samples 1..(maxSamples-1) when stationary, then idles at 0% GPU
 */
export function stepProgressiveSample(
  completedSamples: number,
  maxSamples: number,
  sceneChanged: boolean,
  isMoving: boolean,
): ProgressiveStepResult {
  const safeMax = Math.max(1, Math.floor(maxSamples));

  if (sceneChanged) {
    return {
      sampleIndex: 0,
      blendWeight: 1.0,
      shouldRender: true,
      converged: safeMax === 1,
    };
  }

  if (isMoving) {
    return {
      sampleIndex: 0,
      blendWeight: 1.0,
      shouldRender: false,
      converged: false,
    };
  }

  if (completedSamples >= safeMax) {
    return {
      sampleIndex: completedSamples - 1,
      blendWeight: 0,
      shouldRender: false,
      converged: true,
    };
  }

  const nextIndex = Math.max(0, completedSamples);
  return {
    sampleIndex: nextIndex,
    blendWeight: 1 / (nextIndex + 1),
    shouldRender: true,
    converged: nextIndex + 1 >= safeMax,
  };
}
