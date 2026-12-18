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
 * Maps a Halton(5, 7) pair uniformly onto the unit lens aperture disc for smooth macro bokeh.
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
 * Computes subtle automatic macro Depth-of-Field parameters:
 * - Zero blur while flying or viewing wide architectural vistas
 * - Gentle photographic bokeh only when settled close to intricate fractal surfaces
 */
export function computeAutoDof(
  surfaceDistance: number,
  isMoving: boolean,
  sampleIndex: number,
): AutoDofParams {
  const focusDist = Math.max(0.18, Math.min(surfaceDistance * 1.05, 6.0));
  if (isMoving || sampleIndex <= 0) {
    return {focusDist, aperture: 0};
  }
  // Smoothly ramp macro bokeh only when hovering within ~1.35 units of surface detail
  const closeness = Math.max(0, Math.min(1, (1.35 - surfaceDistance) / 1.1));
  const smooth = closeness * closeness * (3 - 2 * closeness);
  const aperture = smooth * 0.0085;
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
