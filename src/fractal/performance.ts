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
  resizeCooldownMs: 160,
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
  return Math.round(clamped * 20) / 20; // 0.05 increments prevent framebuffer churn
}

/**
 * Updates internal render scale smoothly based on frame time and camera motion:
 * - Drops resolution gently when frames run slow during fast flight to maintain fluid FPS
 * - Sharpens back to maxScale when frame budget has headroom or camera settles still
 */
export function stepDynamicScale(
  state: DynamicScaleState,
  frameMs: number,
  isMoving: boolean,
  dtSeconds: number,
  nowMs: number,
  config: DynamicScaleConfig = DEFAULT_SCALE_CONFIG,
): {state: DynamicScaleState; resized: boolean} {
  const clampedFrameMs = Math.max(2, Math.min(frameMs, 120));
  const emaFrameMs = state.emaFrameMs * 0.84 + clampedFrameMs * 0.16;
  const idleSeconds = isMoving ? 0 : state.idleSeconds + Math.max(0, dtSeconds);

  let desiredScale = state.scale;

  if (emaFrameMs > config.targetFrameMs * 1.22) {
    // Frame time above ~20.4ms -> trim scale slightly for smooth FPS
    desiredScale = state.scale - (isMoving ? 0.1 : 0.05);
  } else if (isMoving && emaFrameMs > config.targetFrameMs * 1.04) {
    desiredScale = state.scale - 0.05;
  } else if (!isMoving && idleSeconds > 0.16 && state.scale < config.maxScale) {
    // Camera settled -> sharpen cleanly to full crisp resolution
    desiredScale = Math.min(config.maxScale, state.scale + 0.1);
  } else if (emaFrameMs < config.targetFrameMs * 0.78 && state.scale < config.maxScale) {
    // Plenty of GPU headroom -> step back up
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
}

/**
 * Builds a deterministic fingerprint of everything visible in a rendered frame.
 * When unchanged across consecutive ticks, we can skip GPU raymarching completely.
 */
export function buildRenderSignature(input: RenderSignatureInput): string {
  return [
    input.realmId,
    input.width,
    input.height,
    input.camX.toFixed(4),
    input.camY.toFixed(4),
    input.camZ.toFixed(4),
    input.yaw.toFixed(4),
    input.pitch.toFixed(4),
    input.roll.toFixed(4),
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
    input.colorShadow,
    input.colorMid,
    input.colorHighlight,
    input.colorSky,
  ].join('|');
}
