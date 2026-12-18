import {clamp} from './math';

export interface LivingDriftResult {
  sunAzimuth: number;
  sunElevation: number;
  power: number;
}

/**
 * Computes serene "Living Sculpture" time-lapse drift:
 * - Sun slowly sweeps across the sky (~4.2 deg/s) with a gentle golden-hour elevation tide
 * - Fractal exponent breathes subtly around its resting value (~26s cycle) without breaking composition
 */
export function computeLivingDrift(
  driftSeconds: number,
  baseSunAzimuth: number,
  baseSunElevation: number,
  basePower: number,
  powerMin: number,
  powerMax: number,
): LivingDriftResult {
  // Smooth continuous wrap in [-180, 180]
  const rawAz = baseSunAzimuth + driftSeconds * 4.2;
  const wrappedAz = ((((rawAz + 180) % 360) + 360) % 360) - 180;

  // Gentle 45-second elevation arc
  const sunElevation = clamp(
    baseSunElevation + Math.sin(driftSeconds * ((2 * Math.PI) / 45)) * 9.0,
    12,
    78,
  );

  // Subtle ~26-second breathing morph of the fractal exponent (~4.5% of span)
  const span = Math.max(0.2, powerMax - powerMin);
  const morphAmp = Math.min(span * 0.045, 0.28);
  const power = clamp(
    basePower + Math.sin(driftSeconds * ((2 * Math.PI) / 26)) * morphAmp,
    powerMin,
    powerMax,
  );

  return {
    sunAzimuth: wrappedAz,
    sunElevation,
    power,
  };
}
