export interface DynamicScaleState {
  scale: number;
  emaFrameMs: number;
  idleSeconds: number;
  lastResizeAtMs: number;
}

export interface DynamicScaleConfig {
  minScale: number;
  maxScale: number;
  targetFrameMs: number;
  resizeCooldownMs: number;
}

export const DEFAULT_SCALE_CONFIG: DynamicScaleConfig = {
  minScale: 0.65,
  maxScale: 1.35,
  targetFrameMs: 16.7,
  resizeCooldownMs: 360,
};

export function createDynamicScaleState(initialScale: number): DynamicScaleState {
  return {
    scale: initialScale,
    emaFrameMs: 16.0,
    idleSeconds: 0,
    lastResizeAtMs: 0,
  };
}

function quantizeScale(value: number, minScale: number, maxScale: number): number {
  const clamped = Math.max(minScale, Math.min(maxScale, value));
  return Math.round(clamped * 20) / 20; // 0.05 increments
}

/**
 * Updates internal render scale cleanly without VSync oscillation:
 * - While actively moving: lowers viewport scale gently only under sustained load (>1.45x target)
 *   with wide hysteresis and cooldown so single VSync hiccups never cause jitter
 * - When stationary: NEVER downscales (still-frame progressive refinement always runs at crisp
 *   full resolution), and snaps back to maxScale in one clean transition once settled
 */
export function stepDynamicScale(
  state: DynamicScaleState,
  frameMs: number,
  isMoving: boolean,
  dtSeconds: number,
  nowMs: number,
  config: DynamicScaleConfig = DEFAULT_SCALE_CONFIG,
  didDraw = true,
): {state: DynamicScaleState; resized: boolean} {
  const clampedFrameMs = Math.max(2, Math.min(frameMs, 120));
  const emaFrameMs = didDraw
    ? state.emaFrameMs * 0.82 + clampedFrameMs * 0.18
    : state.emaFrameMs;
  const idleSeconds = isMoving ? 0 : state.idleSeconds + Math.max(0, dtSeconds);

  // Stationary path: never downscale; snap back to full crisp resolution once settled
  if (!isMoving) {
    if (idleSeconds >= 0.2 && state.scale < config.maxScale - 0.001) {
      return {
        state: {
          scale: config.maxScale,
          emaFrameMs: config.targetFrameMs,
          idleSeconds,
          lastResizeAtMs: nowMs,
        },
        resized: true,
      };
    }
    return {
      state: {
        scale: state.scale,
        emaFrameMs,
        idleSeconds,
        lastResizeAtMs: state.lastResizeAtMs,
      },
      resized: false,
    };
  }

  // Active motion path: only evaluate adjustments after actual drawn frames
  if (!didDraw) {
    return {
      state: {
        scale: state.scale,
        emaFrameMs,
        idleSeconds,
        lastResizeAtMs: state.lastResizeAtMs,
      },
      resized: false,
    };
  }

  let desiredScale = state.scale;
  if (emaFrameMs > config.targetFrameMs * 1.45) {
    desiredScale = state.scale - 0.1;
  } else if (emaFrameMs < config.targetFrameMs * 0.72 && state.scale < config.maxScale) {
    desiredScale = state.scale + 0.05;
  }

  const quantized = quantizeScale(desiredScale, config.minScale, config.maxScale);
  const scaleDiff = Math.abs(quantized - state.scale);
  const canResize = nowMs - state.lastResizeAtMs >= config.resizeCooldownMs;

  if (scaleDiff >= 0.049 && canResize) {
    return {
      state: {
        scale: quantized,
        emaFrameMs,
        idleSeconds,
        lastResizeAtMs: nowMs,
      },
      resized: true,
    };
  }

  return {
    state: {
      scale: state.scale,
      emaFrameMs,
      idleSeconds,
      lastResizeAtMs: state.lastResizeAtMs,
    },
    resized: false,
  };
}

export interface RenderSignatureInput {
  realmId: string;
  width: number;
  height: number;
  camX: number;
  camY: number;
  camZ: number;
  yaw: number;
  pitch: number;
  roll: number;
  power: number;
  scale: number;
  fog: number;
  sunAzimuth: number;
  sunElevation: number;
  keyIntensity: number;
  ambientOcclusion: number;
  specular: number;
  exposure: number;
  materialIndex: number;
  textureStrength: number;
  colorShadow: string;
  colorMid: string;
  colorHighlight: string;
  colorSky: string;
  patina?: number;
  focusLocked?: boolean;
  focusDist?: number;
  fStop?: number;
  diveMix?: number;
  divePhase?: number;
  diveZoom?: number;
  diveOctaves?: number;
  diveCrossfade?: number;
}

/**
 * Builds a deterministic fingerprint of everything visible in a rendered frame.
 * When unchanged across consecutive ticks, we can skip GPU raymarching completely.
 */
export function buildRenderSignature(input: RenderSignatureInput): string {
  const diveActive = (input.diveMix ?? 0) > 0.001;
  return [
    input.realmId,
    input.width,
    input.height,
    input.camX.toFixed(5),
    input.camY.toFixed(5),
    input.camZ.toFixed(5),
    input.yaw.toFixed(5),
    input.pitch.toFixed(5),
    input.roll.toFixed(5),
    input.power.toFixed(3),
    input.scale.toFixed(3),
    input.fog.toFixed(3),
    input.sunAzimuth.toFixed(1),
    input.sunElevation.toFixed(1),
    input.keyIntensity.toFixed(3),
    input.ambientOcclusion.toFixed(3),
    input.specular.toFixed(3),
    input.exposure.toFixed(3),
    input.materialIndex,
    input.textureStrength.toFixed(3),
    input.patina !== undefined ? input.patina.toFixed(3) : '0',
    input.colorShadow,
    input.colorMid,
    input.colorHighlight,
    input.colorSky,
    input.focusLocked ? '1' : '0',
    (input.focusDist ?? 0).toFixed(3),
    (input.fStop ?? 0).toFixed(2),
    diveActive ? (input.diveMix ?? 0).toFixed(3) : '0',
    diveActive ? (input.divePhase ?? 0).toFixed(5) : '0',
    diveActive ? (input.diveZoom ?? 1).toFixed(5) : '1',
    diveActive ? (input.diveOctaves ?? 8).toFixed(3) : '8',
    diveActive ? (input.diveCrossfade ?? 0).toFixed(4) : '0',
  ].join('|');
}
