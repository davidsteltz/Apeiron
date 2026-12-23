import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {
  computeInfiniteDiveState,
  INACTIVE_DIVE_STATE,
  resolveDiveExitPose,
  type DiveFrameState,
  type MotionMode,
} from '../fractal/dive';
import {computeLivingDrift} from '../fractal/drift';
import {
  hexToRgb01,
  resolveMaterialShaderIndex,
  sunAnglesToDirection,
  type EnvironmentSettings,
} from '../fractal/environment';
import {
  DEFAULT_GAMEPAD_SETTINGS,
  formatGamepadName,
  sampleGamepadState,
  selectActiveGamepad,
  type GamepadButtonActions,
  type GamepadLike,
} from '../fractal/gamepad';
import {
  blendCameraTowards,
  clamp,
  computeOrbitCamera,
  createCameraState,
  damp,
  getCameraBasis,
  raycastFractalSurface,
  stepFlightCamera,
  type CameraState,
} from '../fractal/math';
import {
  buildRenderSignature,
  createDynamicScaleState,
  DEFAULT_SCALE_CONFIG,
  stepDynamicScale,
} from '../fractal/performance';
import {
  computeAutoDof,
  getApertureOffset,
  getSubpixelJitter,
  stepProgressiveSample,
  type CinemaFocusState,
} from '../fractal/progressive';
import {getRealmById, type FractalParams, type RealmId, type Vec3} from '../fractal/realms';
import {
  createDepthPrepassShaderSource,
  createFragmentShaderSource,
  createPresentShaderSource,
  DEPTH_DILATE_FRAGMENT_SHADER_SOURCE,
  VERTEX_SHADER_SOURCE,
} from '../fractal/shaders';
import {
  computeTwoFingerGesture,
  EMPTY_TOUCH_FLIGHT,
  type TouchFlightInput,
  type TouchPoint,
} from '../fractal/touch';

export interface CameraTelemetry {
  x: number;
  y: number;
  z: number;
  surfaceDistance: number;
  speed: number;
}

export interface FlightSettings {
  lookSensitivity: number;
  smoothness: number;
  invertY: boolean;
}

export const DEFAULT_FLIGHT_SETTINGS: FlightSettings = {
  lookSensitivity: 1.0,
  smoothness: 0.72,
  invertY: false,
};

export interface GamepadConnectionInfo {
  connected: boolean;
  name: string;
}

export interface CameraPose {
  pos: Vec3;
  yaw: number;
  pitch: number;
}

export interface FocusPullEvent {
  hit: boolean;
  focusDist: number;
  screenX: number;
  screenY: number;
}

export interface FractalCanvasHandle {
  resetCamera: (instant?: boolean) => void;
  glideToPose: (target: CameraPose, instant?: boolean) => void;
  getCameraPose: () => CameraPose;
  setTouchFlightInput: (input: TouchFlightInput) => void;
  captureFrame: () => HTMLCanvasElement | null;
}

interface FractalCanvasProps {
  realmId: RealmId;
  initialPose?: CameraPose;
  params: FractalParams;
  environment: EnvironmentSettings;
  cinemaFocus: CinemaFocusState;
  flightSettings: FlightSettings;
  mode: 'title' | 'playing' | 'paused';
  motionMode: MotionMode;
  livingDrift: boolean;
  onCancelMotion?: () => void;
  onTelemetry?: (telemetry: CameraTelemetry) => void;
  onFocusPull?: (event: FocusPullEvent) => void;
  onFocusAutoRelease?: () => void;
  onPoseSettled?: (pose: CameraPose) => void;
  onGamepadStatus?: (status: GamepadConnectionInfo) => void;
  onGamepadAction?: (actions: GamepadButtonActions) => void;
  onTouchDetected?: () => void;
  onFlightActivityChange?: (active: boolean) => void;
}

interface CompiledDepthProgram {
  program: WebGLProgram;
  locResolution: WebGLUniformLocation | null;
  locCamPos: WebGLUniformLocation | null;
  locCamForward: WebGLUniformLocation | null;
  locCamRight: WebGLUniformLocation | null;
  locCamUp: WebGLUniformLocation | null;
  locPower: WebGLUniformLocation | null;
  locScale: WebGLUniformLocation | null;
  locMaxSteps: WebGLUniformLocation | null;
  locDiveMix: WebGLUniformLocation | null;
  locDivePhase: WebGLUniformLocation | null;
  locDiveZoom: WebGLUniformLocation | null;
  locDiveOctaves: WebGLUniformLocation | null;
  locDiveAnchor: WebGLUniformLocation | null;
}

interface CompiledDepthDilateProgram {
  program: WebGLProgram;
  locRawDepthTex: WebGLUniformLocation | null;
  locRawInvRes: WebGLUniformLocation | null;
  locRawUvScale: WebGLUniformLocation | null;
  locRawUvMax: WebGLUniformLocation | null;
}

interface CompiledMainProgram {
  program: WebGLProgram;
  locResolution: WebGLUniformLocation | null;
  locTime: WebGLUniformLocation | null;
  locCamPos: WebGLUniformLocation | null;
  locCamForward: WebGLUniformLocation | null;
  locCamRight: WebGLUniformLocation | null;
  locCamUp: WebGLUniformLocation | null;
  locPower: WebGLUniformLocation | null;
  locScale: WebGLUniformLocation | null;
  locFog: WebGLUniformLocation | null;
  locMaxSteps: WebGLUniformLocation | null;
  locSunDir: WebGLUniformLocation | null;
  locKeyIntensity: WebGLUniformLocation | null;
  locAoStrength: WebGLUniformLocation | null;
  locSpecular: WebGLUniformLocation | null;
  locTextureStrength: WebGLUniformLocation | null;
  locColorShadow: WebGLUniformLocation | null;
  locColorMid: WebGLUniformLocation | null;
  locColorHighlight: WebGLUniformLocation | null;
  locColorSky: WebGLUniformLocation | null;
  locDepthTex: WebGLUniformLocation | null;
  locDepthUvScale: WebGLUniformLocation | null;
  locDepthUvMax: WebGLUniformLocation | null;
  locUseDepthPrepass: WebGLUniformLocation | null;
  locPrevAccum: WebGLUniformLocation | null;
  locAccumUvScale: WebGLUniformLocation | null;
  locAccumUvMax: WebGLUniformLocation | null;
  locBlendWeight: WebGLUniformLocation | null;
  locSampleIndex: WebGLUniformLocation | null;
  locJitter: WebGLUniformLocation | null;
  locApertureOffset: WebGLUniformLocation | null;
  locDofAperture: WebGLUniformLocation | null;
  locFocusDist: WebGLUniformLocation | null;
  locDiveMix: WebGLUniformLocation | null;
  locDivePhase: WebGLUniformLocation | null;
  locDiveZoom: WebGLUniformLocation | null;
  locDiveOctaves: WebGLUniformLocation | null;
  locDiveAnchor: WebGLUniformLocation | null;
  locDiveCrossfade: WebGLUniformLocation | null;
  locDiveNextZoom: WebGLUniformLocation | null;
  locDiveNextOctaves: WebGLUniformLocation | null;
  locPatina: WebGLUniformLocation | null;
  lastStaticSig: string;
  samplersBound: boolean;
}

interface CompiledPresentProgram {
  program: WebGLProgram;
  locAccumTex: WebGLUniformLocation | null;
  locResolution: WebGLUniformLocation | null;
  locAccumUvScale: WebGLUniformLocation | null;
  locAccumUvMax: WebGLUniformLocation | null;
  locExposure: WebGLUniformLocation | null;
}

interface RenderTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  width: number;
  height: number;
}

function detectSoftwareGl(gl: WebGL2RenderingContext): boolean {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) ?? '');
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Fractal shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  fragmentSource: string,
): WebGLProgram | null {
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!fs) return null;
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Fractal program link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function buildDepthProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  realmIndex: number,
): CompiledDepthProgram | null {
  const program = linkProgram(gl, vertexShader, createDepthPrepassShaderSource(realmIndex));
  if (!program) return null;
  return {
    program,
    locResolution: gl.getUniformLocation(program, 'uResolution'),
    locCamPos: gl.getUniformLocation(program, 'uCamPos'),
    locCamForward: gl.getUniformLocation(program, 'uCamForward'),
    locCamRight: gl.getUniformLocation(program, 'uCamRight'),
    locCamUp: gl.getUniformLocation(program, 'uCamUp'),
    locPower: gl.getUniformLocation(program, 'uPower'),
    locScale: gl.getUniformLocation(program, 'uScale'),
    locMaxSteps: gl.getUniformLocation(program, 'uMaxSteps'),
    locDiveMix: gl.getUniformLocation(program, 'uDiveMix'),
    locDivePhase: gl.getUniformLocation(program, 'uDivePhase'),
    locDiveZoom: gl.getUniformLocation(program, 'uDiveZoom'),
    locDiveOctaves: gl.getUniformLocation(program, 'uDiveOctaves'),
    locDiveAnchor: gl.getUniformLocation(program, 'uDiveAnchor'),
  };
}

function buildDepthDilateProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
): CompiledDepthDilateProgram | null {
  const program = linkProgram(gl, vertexShader, DEPTH_DILATE_FRAGMENT_SHADER_SOURCE);
  if (!program) return null;
  return {
    program,
    locRawDepthTex: gl.getUniformLocation(program, 'uRawDepthTex'),
    locRawInvRes: gl.getUniformLocation(program, 'uRawInvRes'),
    locRawUvScale: gl.getUniformLocation(program, 'uRawUvScale'),
    locRawUvMax: gl.getUniformLocation(program, 'uRawUvMax'),
  };
}

function buildMainProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  realmIndex: number,
  materialIndex: number,
  isSoftwareGl: boolean,
  useHdrFallback: boolean,
): CompiledMainProgram | null {
  const program = linkProgram(
    gl,
    vertexShader,
    createFragmentShaderSource(realmIndex, materialIndex, {isSoftwareGl, useHdrFallback}),
  );
  if (!program) return null;
  return {
    program,
    locResolution: gl.getUniformLocation(program, 'uResolution'),
    locTime: gl.getUniformLocation(program, 'uTime'),
    locCamPos: gl.getUniformLocation(program, 'uCamPos'),
    locCamForward: gl.getUniformLocation(program, 'uCamForward'),
    locCamRight: gl.getUniformLocation(program, 'uCamRight'),
    locCamUp: gl.getUniformLocation(program, 'uCamUp'),
    locPower: gl.getUniformLocation(program, 'uPower'),
    locScale: gl.getUniformLocation(program, 'uScale'),
    locFog: gl.getUniformLocation(program, 'uFog'),
    locMaxSteps: gl.getUniformLocation(program, 'uMaxSteps'),
    locSunDir: gl.getUniformLocation(program, 'uSunDir'),
    locKeyIntensity: gl.getUniformLocation(program, 'uKeyIntensity'),
    locAoStrength: gl.getUniformLocation(program, 'uAoStrength'),
    locSpecular: gl.getUniformLocation(program, 'uSpecular'),
    locTextureStrength: gl.getUniformLocation(program, 'uTextureStrength'),
    locColorShadow: gl.getUniformLocation(program, 'uColorShadow'),
    locColorMid: gl.getUniformLocation(program, 'uColorMid'),
    locColorHighlight: gl.getUniformLocation(program, 'uColorHighlight'),
    locColorSky: gl.getUniformLocation(program, 'uColorSky'),
    locDepthTex: gl.getUniformLocation(program, 'uDepthTex'),
    locDepthUvScale: gl.getUniformLocation(program, 'uDepthUvScale'),
    locDepthUvMax: gl.getUniformLocation(program, 'uDepthUvMax'),
    locUseDepthPrepass: gl.getUniformLocation(program, 'uUseDepthPrepass'),
    locPrevAccum: gl.getUniformLocation(program, 'uPrevAccum'),
    locAccumUvScale: gl.getUniformLocation(program, 'uAccumUvScale'),
    locAccumUvMax: gl.getUniformLocation(program, 'uAccumUvMax'),
    locBlendWeight: gl.getUniformLocation(program, 'uBlendWeight'),
    locSampleIndex: gl.getUniformLocation(program, 'uSampleIndex'),
    locJitter: gl.getUniformLocation(program, 'uJitter'),
    locApertureOffset: gl.getUniformLocation(program, 'uApertureOffset'),
    locDofAperture: gl.getUniformLocation(program, 'uDofAperture'),
    locFocusDist: gl.getUniformLocation(program, 'uFocusDist'),
    locDiveMix: gl.getUniformLocation(program, 'uDiveMix'),
    locDivePhase: gl.getUniformLocation(program, 'uDivePhase'),
    locDiveZoom: gl.getUniformLocation(program, 'uDiveZoom'),
    locDiveOctaves: gl.getUniformLocation(program, 'uDiveOctaves'),
    locDiveAnchor: gl.getUniformLocation(program, 'uDiveAnchor'),
    locDiveCrossfade: gl.getUniformLocation(program, 'uDiveCrossfade'),
    locDiveNextZoom: gl.getUniformLocation(program, 'uDiveNextZoom'),
    locDiveNextOctaves: gl.getUniformLocation(program, 'uDiveNextOctaves'),
    locPatina: gl.getUniformLocation(program, 'uPatina'),
    lastStaticSig: '',
    samplersBound: false,
  };
}

function buildPresentProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  useHdrFallback: boolean,
): CompiledPresentProgram | null {
  const program = linkProgram(gl, vertexShader, createPresentShaderSource(useHdrFallback));
  if (!program) return null;
  return {
    program,
    locAccumTex: gl.getUniformLocation(program, 'uAccumTex'),
    locResolution: gl.getUniformLocation(program, 'uResolution'),
    locAccumUvScale: gl.getUniformLocation(program, 'uAccumUvScale'),
    locAccumUvMax: gl.getUniformLocation(program, 'uAccumUvMax'),
    locExposure: gl.getUniformLocation(program, 'uExposure'),
  };
}

function createRenderTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  internalFormat: number,
  type: number,
  filter: number,
): RenderTarget | null {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);

  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    return null;
  }
  return {fbo, tex, width, height};
}

function destroyRenderTarget(gl: WebGL2RenderingContext, target: RenderTarget | null) {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteTexture(target.tex);
}

function readBrowserGamepads(): readonly (GamepadLike | null)[] {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      return navigator.getGamepads() as readonly (GamepadLike | null)[];
    }
  } catch {
    // Ignore Permissions-Policy restrictions in sandboxed embeds
  }
  return [];
}

export const FractalCanvas = forwardRef<FractalCanvasHandle, FractalCanvasProps>(
  function FractalCanvas(
    {
      realmId,
      initialPose,
      params,
      environment,
      cinemaFocus,
      flightSettings,
      mode,
      motionMode,
      livingDrift,
      onCancelMotion,
      onTelemetry,
      onFocusPull,
      onFocusAutoRelease,
      onPoseSettled,
      onGamepadStatus,
      onGamepadAction,
      onTouchDetected,
      onFlightActivityChange,
    },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Keep live props in refs so WebGLRenderer lifecycle mounts once and never tears down
    const propsRef = useRef({
      realmId,
      params,
      environment,
      cinemaFocus,
      flightSettings,
      mode,
      motionMode,
      livingDrift,
      onCancelMotion,
      onTelemetry,
      onFocusPull,
      onFocusAutoRelease,
      onPoseSettled,
      onGamepadStatus,
      onGamepadAction,
      onTouchDetected,
      onFlightActivityChange,
    });
    propsRef.current = {
      realmId,
      params,
      environment,
      cinemaFocus,
      flightSettings,
      mode,
      motionMode,
      livingDrift,
      onCancelMotion,
      onTelemetry,
      onFocusPull,
      onFocusAutoRelease,
      onPoseSettled,
      onGamepadStatus,
      onGamepadAction,
      onTouchDetected,
      onFlightActivityChange,
    };

    const initialRealm = getRealmById(realmId);
    const cameraRef = useRef<CameraState>(
      createCameraState(
        initialPose?.pos ?? initialRealm.spawnPos,
        initialPose?.yaw ?? initialRealm.spawnYaw,
        initialPose?.pitch ?? initialRealm.spawnPitch,
      ),
    );
    const lastRealmRef = useRef<RealmId>(realmId);
    const keysRef = useRef<Set<string>>(new Set());
    const activePointersRef = useRef<Map<number, TouchPoint>>(new Map());
    // Pending pointer look, wheel/pinch dolly & two-finger pan accumulators drained smoothly each frame
    const pointerPendingRef = useRef<{yaw: number; pitch: number}>({yaw: 0, pitch: 0});
    const wheelPendingRef = useRef<number>(0);
    const touchPanPendingRef = useRef<{right: number; up: number}>({right: 0, up: 0});
    const touchFlightRef = useRef<TouchFlightInput>({...EMPTY_TOUCH_FLIGHT});
    // Smooth glide target for camera resets and curated vistas (cancelled instantly by user input)
    const glideTargetRef = useRef<{active: boolean; remaining: number; target: CameraPose | null}>({
      active: false,
      remaining: 0,
      target: null,
    });
    // Live cinema focus rack state for smooth focal plane transitions & flight auto-release anchor
    const rackedFocusDistRef = useRef<number>(cinemaFocus.focusDist);
    const wasFocusLockedRef = useRef<boolean>(cinemaFocus.locked);
    const focusAnchorPosRef = useRef<Vec3 | null>(
      cinemaFocus.locked ? {...cameraRef.current.pos} : null,
    );
    // Live drifted parameters (updated at 60fps when Living Drift is active without React state churn)
    const driftTimeRef = useRef<number>(0);
    const effectivePowerRef = useRef<number>(params.power);
    // Infinite Dive state (phase, exponential zoom, and smooth entry/exit blend)
    const diveTimeRef = useRef<number>(0);
    const diveMixRef = useRef<number>(0);
    const diveStateRef = useRef<DiveFrameState>(INACTIVE_DIVE_STATE);
    const prevMotionModeRef = useRef<MotionMode>(motionMode);
    const captureFnRef = useRef<(() => HTMLCanvasElement | null) | null>(null);

    // Reset camera cleanly when switching fractal realms
    useEffect(() => {
      if (lastRealmRef.current !== realmId) {
        lastRealmRef.current = realmId;
        const realm = getRealmById(realmId);
        pointerPendingRef.current = {yaw: 0, pitch: 0};
        wheelPendingRef.current = 0;
        touchPanPendingRef.current = {right: 0, up: 0};
        glideTargetRef.current = {active: false, remaining: 0, target: null};
        if (propsRef.current.motionMode === 'dive') {
          diveTimeRef.current = 0;
          diveMixRef.current = 1;
          const initialDive = computeInfiniteDiveState(realmId, 0, propsRef.current.params, 1);
          diveStateRef.current = initialDive;
          const nextCam = createCameraState(
            initialDive.pose.pos,
            initialDive.pose.yaw,
            initialDive.pose.pitch,
          );
          nextCam.roll = initialDive.pose.roll;
          cameraRef.current = nextCam;
        } else {
          diveTimeRef.current = 0;
          diveMixRef.current = 0;
          diveStateRef.current = INACTIVE_DIVE_STATE;
          cameraRef.current = createCameraState(realm.spawnPos, realm.spawnYaw, realm.spawnPitch);
        }
      }
    }, [realmId]);

    useImperativeHandle(
      ref,
      () => ({
        resetCamera: (instant = false) => {
          pointerPendingRef.current = {yaw: 0, pitch: 0};
          wheelPendingRef.current = 0;
          touchPanPendingRef.current = {right: 0, up: 0};
          const realm = getRealmById(propsRef.current.realmId);
          const pose: CameraPose = {
            pos: realm.spawnPos,
            yaw: realm.spawnYaw,
            pitch: realm.spawnPitch,
          };
          if (instant) {
            cameraRef.current = createCameraState(pose.pos, pose.yaw, pose.pitch);
            glideTargetRef.current = {active: false, remaining: 0, target: null};
          } else {
            glideTargetRef.current = {active: true, remaining: 1.05, target: pose};
          }
        },
        glideToPose: (target: CameraPose, instant = false) => {
          pointerPendingRef.current = {yaw: 0, pitch: 0};
          wheelPendingRef.current = 0;
          touchPanPendingRef.current = {right: 0, up: 0};
          if (instant) {
            cameraRef.current = createCameraState(target.pos, target.yaw, target.pitch);
            glideTargetRef.current = {active: false, remaining: 0, target: null};
          } else {
            glideTargetRef.current = {active: true, remaining: 1.25, target};
          }
        },
        getCameraPose: () => {
          const c = cameraRef.current;
          return {
            pos: {x: c.pos.x, y: c.pos.y, z: c.pos.z},
            yaw: c.yaw,
            pitch: c.pitch,
          };
        },
        setTouchFlightInput: (input: TouchFlightInput) => {
          touchFlightRef.current = input;
        },
        captureFrame: () => captureFnRef.current?.() ?? null,
      }),
      [],
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });

      if (!gl) {
        setWebglUnavailable(true);
        return;
      }

      const isSoftwareGl = detectSoftwareGl(gl);
      const sharedVs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
      if (!sharedVs) {
        setWebglUnavailable(true);
        return;
      }

      // Enable half-float/float FBO rendering when available for true linear HDR accumulation
      gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('EXT_color_buffer_half_float');

      // Lazily compile and cache specialized shaders per realm (depth) and per (realm, material, hdrMode) (main)
      const depthProgramCache = new Map<number, CompiledDepthProgram>();
      const mainProgramCache = new Map<number, CompiledMainProgram>();
      const depthDilateProgram = buildDepthDilateProgram(gl, sharedVs);
      let presentProgram: CompiledPresentProgram | null = null;
      let presentProgramHdrFallback = false;

      const getDepthProgram = (realmIndex: number): CompiledDepthProgram | null => {
        const cached = depthProgramCache.get(realmIndex);
        if (cached) return cached;
        const compiled = buildDepthProgram(gl, sharedVs, realmIndex);
        if (compiled) depthProgramCache.set(realmIndex, compiled);
        return compiled;
      };

      const getMainProgram = (
        realmIndex: number,
        materialIndex: number,
        hdrFallback: boolean,
      ): CompiledMainProgram | null => {
        const key = (realmIndex * 8 + materialIndex) * 2 + (hdrFallback ? 1 : 0);
        const cached = mainProgramCache.get(key);
        if (cached) return cached;
        const compiled = buildMainProgram(
          gl,
          sharedVs,
          realmIndex,
          materialIndex,
          isSoftwareGl,
          hdrFallback,
        );
        if (compiled) mainProgramCache.set(key, compiled);
        return compiled;
      };

      const getPresentProgram = (hdrFallback: boolean): CompiledPresentProgram | null => {
        if (presentProgram && presentProgramHdrFallback === hdrFallback) {
          return presentProgram;
        }
        if (presentProgram) {
          gl.deleteProgram(presentProgram.program);
        }
        presentProgram = buildPresentProgram(gl, sharedVs, hdrFallback);
        presentProgramHdrFallback = hdrFallback;
        return presentProgram;
      };

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      let contextLost = false;
      let lastSceneSignature = '';
      let completedSamples = 0;
      let accumReadIdx = 0;
      let useHdrFallback = false;
      let rawDepthTarget: RenderTarget | null = null;
      let dilatedDepthTarget: RenderTarget | null = null;
      let accumTargets: [RenderTarget | null, RenderTarget | null] = [null, null];

      const invalidateProgramUniformCache = () => {
        for (const cached of mainProgramCache.values()) {
          cached.lastStaticSig = '';
        }
      };

      const disposeTargets = () => {
        destroyRenderTarget(gl, rawDepthTarget);
        destroyRenderTarget(gl, dilatedDepthTarget);
        destroyRenderTarget(gl, accumTargets[0]);
        destroyRenderTarget(gl, accumTargets[1]);
        rawDepthTarget = null;
        dilatedDepthTarget = null;
        accumTargets = [null, null];
      };

      const allocateTargets = (w: number, h: number) => {
        disposeTargets();
        const depthW = Math.max(80, Math.floor(w / 4));
        const depthH = Math.max(45, Math.floor(h / 4));
        rawDepthTarget = createRenderTarget(
          gl,
          depthW,
          depthH,
          gl.RGBA8,
          gl.UNSIGNED_BYTE,
          gl.NEAREST,
        );
        dilatedDepthTarget = createRenderTarget(
          gl,
          depthW,
          depthH,
          gl.RGBA8,
          gl.UNSIGNED_BYTE,
          gl.NEAREST,
        );

        // Prefer 16-bit floating-point linear HDR accumulation; gracefully fall back to reversible RGBA8
        let a0 = createRenderTarget(gl, w, h, gl.RGBA16F, gl.HALF_FLOAT, gl.LINEAR);
        let a1 = a0 ? createRenderTarget(gl, w, h, gl.RGBA16F, gl.HALF_FLOAT, gl.LINEAR) : null;
        if (a0 && a1) {
          useHdrFallback = false;
          accumTargets = [a0, a1];
        } else {
          destroyRenderTarget(gl, a0);
          destroyRenderTarget(gl, a1);
          a0 = createRenderTarget(gl, w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR);
          a1 = createRenderTarget(gl, w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR);
          useHdrFallback = true;
          accumTargets = [a0, a1];
        }
        accumReadIdx = 0;
        completedSamples = 0;
        lastSceneSignature = '';
        invalidateProgramUniformCache();
      };

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
      };
      const handleContextRestored = () => {
        contextLost = false;
        completedSamples = 0;
        lastSceneSignature = '';
        for (const cached of mainProgramCache.values()) {
          cached.lastStaticSig = '';
          cached.samplersBound = false;
        }
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const getFullDisplayScale = () =>
        isSoftwareGl ? 0.48 : Math.min(window.devicePixelRatio || 1, 1.35);

      // Dynamic viewport ratio in [0.62, 1.0]: scales active render sub-rect inside pre-allocated FBOs
      // with zero canvas resizes, zero GPU texture reallocations, and zero pipeline stalls
      let scaleState = createDynamicScaleState(1.0);
      let activeRenderW = 320;
      let activeRenderH = 180;

      let rendererReady = false;
      const syncFullCanvasSize = () => {
        const rect = canvas.getBoundingClientRect();
        const cssW = Math.max(1, Math.floor(rect.width));
        const cssH = Math.max(1, Math.floor(rect.height));
        const displayScale = getFullDisplayScale();
        const w = Math.max(320, Math.floor(cssW * displayScale));
        const h = Math.max(180, Math.floor(cssH * displayScale));
        if (canvas.width !== w || canvas.height !== h || !accumTargets[0]) {
          canvas.width = w;
          canvas.height = h;
          allocateTargets(w, h);
          if (rendererReady) {
            drawFrame(false, undefined, true);
          }
        }
      };

      // Allocate targets first so HDR capability is known before compiling specialized shaders
      syncFullCanvasSize();

      const initRealm = getRealmById(propsRef.current.realmId);
      const initMaterial = resolveMaterialShaderIndex(
        propsRef.current.environment.materialId,
        propsRef.current.realmId,
      );
      const initialCompiled = getMainProgram(initRealm.shaderIndex, initMaterial, useHdrFallback);
      const initialDepth = getDepthProgram(initRealm.shaderIndex);
      const initialPresent = getPresentProgram(useHdrFallback);
      if (!initialCompiled || !initialDepth || !depthDilateProgram || !initialPresent) {
        disposeTargets();
        gl.deleteVertexArray(vao);
        for (const cached of depthProgramCache.values()) gl.deleteProgram(cached.program);
        for (const cached of mainProgramCache.values()) gl.deleteProgram(cached.program);
        if (depthDilateProgram) gl.deleteProgram(depthDilateProgram.program);
        if (initialPresent) gl.deleteProgram(initialPresent.program);
        gl.deleteShader(sharedVs);
        setWebglUnavailable(true);
        return;
      }

      const resizeObserver = new ResizeObserver(() => {
        syncFullCanvasSize();
      });
      resizeObserver.observe(canvas);

      // Keyboard, pointer, wheel, and gamepad listeners
      const isEditableTarget = (target: EventTarget | null) => {
        if (!(target instanceof HTMLElement)) return false;
        const tag = target.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (isEditableTarget(e.target)) return;
        if (propsRef.current.mode !== 'playing') return;
        keysRef.current.add(e.code);
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keysRef.current.delete(e.code);
      };
      const clearInputs = () => {
        keysRef.current.clear();
        activePointersRef.current.clear();
        pointerPendingRef.current = {yaw: 0, pitch: 0};
        wheelPendingRef.current = 0;
        touchPanPendingRef.current = {right: 0, up: 0};
        touchFlightRef.current = {...EMPTY_TOUCH_FLIGHT};
      };

      // Tap-to-Focus gesture tracker (distinguishes crisp click/tap from camera look drag)
      let tapCandidate: {
        pointerId: number;
        startX: number;
        startY: number;
        startTime: number;
        maxMove: number;
      } | null = null;

      const onPointerDown = (e: PointerEvent) => {
        if (propsRef.current.mode !== 'playing') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.pointerType === 'touch') {
          propsRef.current.onTouchDetected?.();
        }
        activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
        try {
          canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore NotFoundError on synthetic or already-ended pointers
        }
        if (activePointersRef.current.size === 1) {
          tapCandidate = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startTime: performance.now(),
            maxMove: 0,
          };
        } else {
          tapCandidate = null;
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        const pointers = activePointersRef.current;
        const prev = pointers.get(e.pointerId);
        if (!prev) return;

        const nextPoint: TouchPoint = {x: e.clientX, y: e.clientY};
        if (tapCandidate && tapCandidate.pointerId === e.pointerId) {
          const dist = Math.hypot(
            nextPoint.x - tapCandidate.startX,
            nextPoint.y - tapCandidate.startY,
          );
          if (dist > tapCandidate.maxMove) tapCandidate.maxMove = dist;
        }

        if (pointers.size === 1) {
          const dx = nextPoint.x - prev.x;
          const dy = nextPoint.y - prev.y;
          pointers.set(e.pointerId, nextPoint);
          const sens = propsRef.current.flightSettings.lookSensitivity;
          const pitchSign = propsRef.current.flightSettings.invertY ? 1 : -1;
          const gain = e.pointerType === 'touch' ? 0.0046 : 0.0038;
          pointerPendingRef.current.yaw += dx * gain * sens;
          pointerPendingRef.current.pitch += dy * gain * sens * pitchSign;
        } else {
          const entries = Array.from(pointers.entries());
          const [idA, prevA] = entries[0];
          const [idB, prevB] = entries[1];
          pointers.set(e.pointerId, nextPoint);
          if (e.pointerId === idA || e.pointerId === idB) {
            const nextA = e.pointerId === idA ? nextPoint : prevA;
            const nextB = e.pointerId === idB ? nextPoint : prevB;
            const gesture = computeTwoFingerGesture(
              prevA,
              prevB,
              nextA,
              nextB,
              Math.min(window.innerWidth, window.innerHeight),
            );
            wheelPendingRef.current = clamp(wheelPendingRef.current + gesture.dolly, -2.6, 2.6);
            touchPanPendingRef.current.right = clamp(
              touchPanPendingRef.current.right + gesture.panRight,
              -1.6,
              1.6,
            );
            touchPanPendingRef.current.up = clamp(
              touchPanPendingRef.current.up + gesture.panUp,
              -1.6,
              1.6,
            );
          }
        }
      };
      const onPointerUp = (e: PointerEvent) => {
        if (activePointersRef.current.has(e.pointerId)) {
          activePointersRef.current.delete(e.pointerId);
          try {
            canvas.releasePointerCapture?.(e.pointerId);
          } catch {
            // Ignore NotFoundError if pointer capture was already released
          }
        }

        if (
          tapCandidate &&
          tapCandidate.pointerId === e.pointerId &&
          activePointersRef.current.size === 0 &&
          propsRef.current.mode === 'playing'
        ) {
          const elapsed = performance.now() - tapCandidate.startTime;
          const moved = tapCandidate.maxMove;
          if (moved < 6 && elapsed < 550) {
            const rect = canvas.getBoundingClientRect();
            const normX = (e.clientX - rect.left) / Math.max(1, rect.width);
            const normY = (e.clientY - rect.top) / Math.max(1, rect.height);
            const activeDive = diveStateRef.current;
            if (
              activeDive.active &&
              (propsRef.current.realmId === 'mandelbulb' || propsRef.current.realmId === 'kleinian')
            ) {
              const distToAnchor = Math.hypot(
                cameraRef.current.pos.x - activeDive.anchor.x,
                cameraRef.current.pos.y - activeDive.anchor.y,
                cameraRef.current.pos.z - activeDive.anchor.z,
              );
              propsRef.current.onFocusPull?.({
                hit: true,
                focusDist: clamp(distToAnchor * 0.92, 0.35, 6.0),
                screenX: e.clientX,
                screenY: e.clientY,
              });
            } else {
              const activeParams = {
                ...propsRef.current.params,
                power: effectivePowerRef.current,
              };
              const hit = raycastFractalSurface(
                cameraRef.current,
                normX,
                normY,
                rect.width,
                rect.height,
                propsRef.current.realmId,
                activeParams,
              );
              propsRef.current.onFocusPull?.({
                hit: hit.hit,
                focusDist: hit.distance,
                screenX: e.clientX,
                screenY: e.clientY,
              });
            }
          }
        }
        if (tapCandidate?.pointerId === e.pointerId) {
          tapCandidate = null;
        }
      };
      const onWheel = (e: WheelEvent) => {
        if (propsRef.current.mode !== 'playing') return;
        e.preventDefault();
        const normDelta = clamp(-e.deltaY / 180, -1.6, 1.6);
        wheelPendingRef.current = clamp(wheelPendingRef.current + normDelta * 0.55, -2.4, 2.4);
      };

      let lastGamepadConnected = false;
      let lastGamepadName = '';
      let prevGamepadMask = 0;

      const emitGamepadStatus = (connected: boolean, name: string) => {
        if (connected !== lastGamepadConnected || name !== lastGamepadName) {
          lastGamepadConnected = connected;
          lastGamepadName = name;
          propsRef.current.onGamepadStatus?.({connected, name});
        }
      };

      const onGamepadConnected = (e: GamepadEvent) => {
        emitGamepadStatus(true, formatGamepadName(e.gamepad.id));
      };
      const onGamepadDisconnected = () => {
        const remaining = selectActiveGamepad(readBrowserGamepads());
        if (remaining) {
          emitGamepadStatus(true, formatGamepadName(remaining.id));
        } else {
          prevGamepadMask = 0;
          emitGamepadStatus(false, '');
        }
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', clearInputs);
      document.addEventListener('visibilitychange', clearInputs);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('wheel', onWheel, {passive: false});
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('gamepadconnected', onGamepadConnected);
      window.addEventListener('gamepaddisconnected', onGamepadDisconnected);

      const initialPad = selectActiveGamepad(readBrowserGamepads());
      if (initialPad) {
        emitGamepadStatus(true, formatGamepadName(initialPad.id));
      }

      let disposed = false;
      let frameId = 0;
      let timerId = 0;
      let lastTime = performance.now();
      let smoothedDt = 1 / 60;
      let elapsedSim = 0;
      let lastTelemetryAt = 0;
      let latestSurfaceDistance = 1.0;
      let stillElapsed = 0;
      let poseNotifiedForStill = false;
      let lastFrameDrew = false;
      let lastReportedFlight = false;

      const presentAccumToScreen = (exposure: number, renderW: number, renderH: number) => {
        const readTarget = accumTargets[accumReadIdx];
        const activePresent = getPresentProgram(useHdrFallback);
        if (!readTarget || !activePresent) return;
        const uvScaleX = renderW / readTarget.width;
        const uvScaleY = renderH / readTarget.height;
        const uvMaxX = Math.max(0, (renderW - 0.5) / readTarget.width);
        const uvMaxY = Math.max(0, (renderH - 0.5) / readTarget.height);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(activePresent.program);
        gl.bindVertexArray(vao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, readTarget.tex);
        gl.uniform1i(activePresent.locAccumTex, 0);
        gl.uniform2f(activePresent.locResolution, readTarget.width, readTarget.height);
        gl.uniform2f(activePresent.locAccumUvScale, uvScaleX, uvScaleY);
        gl.uniform2f(activePresent.locAccumUvMax, uvMaxX, uvMaxY);
        gl.uniform1f(activePresent.locExposure, exposure);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, null);
      };

      const drawFrame = (
        isMoving: boolean,
        overrideSample?: {sampleIndex: number; blendWeight: number},
        forceFullRes = false,
      ): boolean => {
        if (disposed || contextLost) return false;
        const writeIdx = 1 - accumReadIdx;
        const writeTarget = accumTargets[writeIdx];
        const prevTarget = accumTargets[accumReadIdx];
        if (!writeTarget || !prevTarget) return false;

        const viewportRatio = isSoftwareGl || forceFullRes ? 1.0 : clamp(scaleState.scale, 0.62, 1.0);
        const renderW = Math.min(
          writeTarget.width,
          Math.max(320, Math.floor(writeTarget.width * viewportRatio)),
        );
        const renderH = Math.min(
          writeTarget.height,
          Math.max(180, Math.floor(writeTarget.height * viewportRatio)),
        );

        const {
          realmId: activeRealmId,
          params: activeParams,
          environment: activeEnv,
          cinemaFocus: activeFocus,
          livingDrift: isDrift,
          mode: activeMode,
        } = propsRef.current;
        const realm = getRealmById(activeRealmId);
        const cam = cameraRef.current;
        const materialIndex = resolveMaterialShaderIndex(activeEnv.materialId, activeRealmId);
        const activeDive = activeMode === 'title' ? INACTIVE_DIVE_STATE : diveStateRef.current;

        // Apply serene Living Drift offsets directly at render time (zero React state churn)
        let renderPower = activeParams.power;
        let renderSunAzimuth = activeEnv.sunAzimuth;
        let renderSunElevation = activeEnv.sunElevation;
        if (isDrift && activeMode === 'playing') {
          const drifted = computeLivingDrift(
            driftTimeRef.current,
            activeEnv.sunAzimuth,
            activeEnv.sunElevation,
            activeParams.power,
            realm.paramLabels.powerMin,
            realm.paramLabels.powerMax,
          );
          renderPower = drifted.power;
          renderSunAzimuth = drifted.sunAzimuth;
          renderSunElevation = drifted.sunElevation;
        }
        effectivePowerRef.current = renderPower;

        const effectiveFocus: CinemaFocusState = {
          locked: activeFocus.locked,
          focusDist: activeFocus.locked ? rackedFocusDistRef.current : activeFocus.focusDist,
          fStop: activeFocus.fStop,
        };

        // Accumulate extra Halton disc samples when Cinema Focus shallow bokeh is active
        const maxProgressiveSamples = activeFocus.locked
          ? isSoftwareGl
            ? 10
            : 28
          : isSoftwareGl
            ? 3
            : 8;

        const sig = buildRenderSignature({
          realmId: activeRealmId,
          width: renderW,
          height: renderH,
          camX: cam.pos.x,
          camY: cam.pos.y,
          camZ: cam.pos.z,
          yaw: cam.yaw,
          pitch: cam.pitch,
          roll: cam.roll,
          power: renderPower,
          scale: activeParams.scale,
          fog: activeParams.fog,
          sunAzimuth: renderSunAzimuth,
          sunElevation: renderSunElevation,
          keyIntensity: activeEnv.keyIntensity,
          ambientOcclusion: activeEnv.ambientOcclusion,
          specular: activeEnv.specular,
          exposure: activeEnv.exposure,
          materialIndex,
          textureStrength: activeEnv.textureStrength,
          patina: activeEnv.patina ?? 0,
          colorShadow: activeEnv.colorShadow,
          colorMid: activeEnv.colorMid,
          colorHighlight: activeEnv.colorHighlight,
          colorSky: activeEnv.colorSky,
          focusLocked: effectiveFocus.locked,
          focusDist: effectiveFocus.focusDist,
          fStop: effectiveFocus.fStop,
          diveMix: activeDive.mix,
          divePhase: activeDive.phase,
          diveZoom: activeDive.zoomScale,
          diveOctaves: activeDive.genOctaves,
          diveCrossfade: activeDive.crossfade,
        });

        const sceneChanged = sig !== lastSceneSignature;
        const progStep = overrideSample
          ? {
              sampleIndex: overrideSample.sampleIndex,
              blendWeight: overrideSample.blendWeight,
              shouldRender: true,
              converged: false,
            }
          : stepProgressiveSample(
              completedSamples,
              maxProgressiveSamples,
              sceneChanged,
              isMoving,
            );

        if (!progStep.shouldRender) {
          return false;
        }

        const compiled = getMainProgram(realm.shaderIndex, materialIndex, useHdrFallback);
        if (!compiled) return false;

        // Pass 1a & 1b: Conservative Quarter-Resolution Depth Pre-Pass + 3x3 Minimum Dilation (sample 0 only)
        const depthProg = getDepthProgram(realm.shaderIndex);
        const canUseDepth = Boolean(
          rawDepthTarget && dilatedDepthTarget && depthProg && depthDilateProgram,
        );
        const renderDepthW = rawDepthTarget
          ? Math.min(rawDepthTarget.width, Math.max(80, Math.floor(renderW / 4)))
          : 0;
        const renderDepthH = rawDepthTarget
          ? Math.min(rawDepthTarget.height, Math.max(45, Math.floor(renderH / 4)))
          : 0;

        const basis = getCameraBasis(cam.yaw, cam.pitch, cam.roll);

        if (
          canUseDepth &&
          rawDepthTarget &&
          dilatedDepthTarget &&
          depthProg &&
          depthDilateProgram &&
          progStep.sampleIndex === 0
        ) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, rawDepthTarget.fbo);
          gl.viewport(0, 0, renderDepthW, renderDepthH);
          gl.useProgram(depthProg.program);
          gl.bindVertexArray(vao);
          gl.uniform2f(depthProg.locResolution, renderDepthW, renderDepthH);
          gl.uniform3f(depthProg.locCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
          gl.uniform3f(depthProg.locCamForward, basis.forward.x, basis.forward.y, basis.forward.z);
          gl.uniform3f(depthProg.locCamRight, basis.right.x, basis.right.y, basis.right.z);
          gl.uniform3f(depthProg.locCamUp, basis.up.x, basis.up.y, basis.up.z);
          gl.uniform1f(depthProg.locPower, renderPower);
          gl.uniform1f(depthProg.locScale, activeParams.scale);
          gl.uniform1i(depthProg.locMaxSteps, isSoftwareGl ? 36 : 56);
          gl.uniform1f(depthProg.locDiveMix, activeDive.mix);
          gl.uniform1f(depthProg.locDivePhase, activeDive.phase);
          gl.uniform1f(depthProg.locDiveZoom, activeDive.zoomScale);
          gl.uniform1f(depthProg.locDiveOctaves, activeDive.genOctaves);
          gl.uniform3f(
            depthProg.locDiveAnchor,
            activeDive.anchor.x,
            activeDive.anchor.y,
            activeDive.anchor.z,
          );
          gl.drawArrays(gl.TRIANGLES, 0, 3);

          // Pass 1b: Pre-dilate 3x3 minimum depth once per pose so Pass 2 does 1 fetch instead of 9
          const rawUvScaleX = renderDepthW / rawDepthTarget.width;
          const rawUvScaleY = renderDepthH / rawDepthTarget.height;
          const rawUvMaxX = Math.max(0, (renderDepthW - 0.5) / rawDepthTarget.width);
          const rawUvMaxY = Math.max(0, (renderDepthH - 0.5) / rawDepthTarget.height);

          gl.bindFramebuffer(gl.FRAMEBUFFER, dilatedDepthTarget.fbo);
          gl.viewport(0, 0, renderDepthW, renderDepthH);
          gl.useProgram(depthDilateProgram.program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, rawDepthTarget.tex);
          gl.uniform1i(depthDilateProgram.locRawDepthTex, 0);
          gl.uniform2f(
            depthDilateProgram.locRawInvRes,
            1 / rawDepthTarget.width,
            1 / rawDepthTarget.height,
          );
          gl.uniform2f(depthDilateProgram.locRawUvScale, rawUvScaleX, rawUvScaleY);
          gl.uniform2f(depthDilateProgram.locRawUvMax, rawUvMaxX, rawUvMaxY);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // Pass 2: Main Specialized Linear PBR + Inter-Surface Reflections + Accumulation
        const [jx, jy] = getSubpixelJitter(progStep.sampleIndex);
        const [ax, ay] = getApertureOffset(progStep.sampleIndex);
        const dof = computeAutoDof(
          latestSurfaceDistance,
          isMoving,
          progStep.sampleIndex,
          effectiveFocus,
        );

        gl.bindFramebuffer(gl.FRAMEBUFFER, writeTarget.fbo);
        gl.viewport(0, 0, renderW, renderH);
        gl.useProgram(compiled.program);
        gl.bindVertexArray(vao);

        if (canUseDepth && dilatedDepthTarget) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, dilatedDepthTarget.tex);
        }
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, prevTarget.tex);

        if (!compiled.samplersBound) {
          gl.uniform1i(compiled.locDepthTex, 0);
          gl.uniform1i(compiled.locPrevAccum, 1);
          compiled.samplersBound = true;
        }

        // Cache unchanged scene uniforms per compiled program so progressive samples only update 6 values
        const staticKey = `${sig}|${canUseDepth ? 1 : 0}|${renderDepthW}x${renderDepthH}`;
        if (compiled.lastStaticSig !== staticKey || progStep.sampleIndex === 0) {
          const sunDir = sunAnglesToDirection(renderSunAzimuth, renderSunElevation);
          const cShadow = hexToRgb01(activeEnv.colorShadow);
          const cMid = hexToRgb01(activeEnv.colorMid);
          const cHigh = hexToRgb01(activeEnv.colorHighlight);
          const cSky = hexToRgb01(activeEnv.colorSky);
          const accumUvScaleX = renderW / writeTarget.width;
          const accumUvScaleY = renderH / writeTarget.height;
          const accumUvMaxX = Math.max(0, (renderW - 0.5) / writeTarget.width);
          const accumUvMaxY = Math.max(0, (renderH - 0.5) / writeTarget.height);

          if (canUseDepth && dilatedDepthTarget) {
            gl.uniform2f(
              compiled.locDepthUvScale,
              renderDepthW / dilatedDepthTarget.width,
              renderDepthH / dilatedDepthTarget.height,
            );
            gl.uniform2f(
              compiled.locDepthUvMax,
              Math.max(0, (renderDepthW - 0.5) / dilatedDepthTarget.width),
              Math.max(0, (renderDepthH - 0.5) / dilatedDepthTarget.height),
            );
            gl.uniform1i(compiled.locUseDepthPrepass, 1);
          } else {
            gl.uniform1i(compiled.locUseDepthPrepass, 0);
          }

          gl.uniform2f(compiled.locAccumUvScale, accumUvScaleX, accumUvScaleY);
          gl.uniform2f(compiled.locAccumUvMax, accumUvMaxX, accumUvMaxY);
          gl.uniform2f(compiled.locResolution, renderW, renderH);
          gl.uniform1f(compiled.locTime, elapsedSim);
          gl.uniform3f(compiled.locCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
          gl.uniform3f(compiled.locCamForward, basis.forward.x, basis.forward.y, basis.forward.z);
          gl.uniform3f(compiled.locCamRight, basis.right.x, basis.right.y, basis.right.z);
          gl.uniform3f(compiled.locCamUp, basis.up.x, basis.up.y, basis.up.z);
          gl.uniform1f(compiled.locPower, renderPower);
          gl.uniform1f(compiled.locScale, activeParams.scale);
          gl.uniform1f(compiled.locFog, activeParams.fog);
          gl.uniform1i(compiled.locMaxSteps, isSoftwareGl ? 54 : 96);
          gl.uniform3f(compiled.locSunDir, sunDir[0], sunDir[1], sunDir[2]);
          gl.uniform1f(compiled.locKeyIntensity, activeEnv.keyIntensity);
          gl.uniform1f(compiled.locAoStrength, activeEnv.ambientOcclusion);
          gl.uniform1f(compiled.locSpecular, activeEnv.specular);
          gl.uniform1f(compiled.locTextureStrength, activeEnv.textureStrength);
          gl.uniform1f(compiled.locPatina, activeEnv.patina ?? 0);
          gl.uniform3f(compiled.locColorShadow, cShadow[0], cShadow[1], cShadow[2]);
          gl.uniform3f(compiled.locColorMid, cMid[0], cMid[1], cMid[2]);
          gl.uniform3f(compiled.locColorHighlight, cHigh[0], cHigh[1], cHigh[2]);
          gl.uniform3f(compiled.locColorSky, cSky[0], cSky[1], cSky[2]);
          gl.uniform1f(compiled.locDiveMix, activeDive.mix);
          gl.uniform1f(compiled.locDivePhase, activeDive.phase);
          gl.uniform1f(compiled.locDiveZoom, activeDive.zoomScale);
          gl.uniform1f(compiled.locDiveOctaves, activeDive.genOctaves);
          gl.uniform3f(
            compiled.locDiveAnchor,
            activeDive.anchor.x,
            activeDive.anchor.y,
            activeDive.anchor.z,
          );
          gl.uniform1f(compiled.locDiveCrossfade, activeDive.crossfade);
          gl.uniform1f(compiled.locDiveNextZoom, activeDive.nextZoomScale);
          gl.uniform1f(compiled.locDiveNextOctaves, activeDive.nextOctaves);
          compiled.lastStaticSig = staticKey;
        }

        // Per-sample refinement uniforms
        gl.uniform1f(compiled.locBlendWeight, progStep.blendWeight);
        gl.uniform1i(compiled.locSampleIndex, progStep.sampleIndex);
        gl.uniform2f(compiled.locJitter, jx, jy);
        gl.uniform2f(compiled.locApertureOffset, ax, ay);
        gl.uniform1f(compiled.locDofAperture, dof.aperture);
        gl.uniform1f(compiled.locFocusDist, dof.focusDist);

        gl.drawArrays(gl.TRIANGLES, 0, 3);

        accumReadIdx = writeIdx;
        lastSceneSignature = sig;
        completedSamples = progStep.sampleIndex + 1;
        activeRenderW = renderW;
        activeRenderH = renderH;
        canvas.dataset.samples = String(completedSamples);

        // Pass 3: Present Converged Linear HDR Buffer with Micro-Bloom + ACES + IGN Dither
        presentAccumToScreen(activeEnv.exposure, renderW, renderH);
        return true;
      };

      captureFnRef.current = () => {
        if (disposed || contextLost) return null;
        const focusLocked = propsRef.current.cinemaFocus.locked;
        const minSamples = focusLocked ? (isSoftwareGl ? 8 : 20) : isSoftwareGl ? 2 : 4;
        const isFullRes =
          activeRenderW === canvas.width && activeRenderH === canvas.height;
        const needsBurst = !isFullRes || completedSamples < minSamples;

        if (needsBurst) {
          scaleState.scale = 1.0;
          for (let s = 0; s < minSamples; s++) {
            drawFrame(false, {sampleIndex: s, blendWeight: 1 / (s + 1)}, true);
          }
        } else {
          // Already supersampled at full resolution — re-present instantly for pixel copy
          presentAccumToScreen(
            propsRef.current.environment.exposure,
            activeRenderW,
            activeRenderH,
          );
        }
        gl.finish();

        const snap = document.createElement('canvas');
        snap.width = canvas.width;
        snap.height = canvas.height;
        const ctx = snap.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(canvas, 0, 0);
        return snap;
      };

      const afterDraw = (cb: () => void) => {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 85);
          }
        };
        timerId = window.setTimeout(poll, 8);
      };

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const frameMs = now - lastTime;
        const instantDt = clamp(frameMs / 1000, 0.001, 0.05);
        const realDt = clamp(frameMs / 1000, 0.001, 0.6);
        lastTime = now;
        smoothedDt = isSoftwareGl ? instantDt : smoothedDt + (instantDt - smoothedDt) * 0.28;
        const dt = smoothedDt;

        const {
          mode: curMode,
          realmId: curRealmId,
          params: curParams,
          flightSettings: curFlight,
          motionMode: curMotionMode,
          onTelemetry: telemetryCb,
          onGamepadAction: actionCb,
        } = propsRef.current;

        const activePad = selectActiveGamepad(readBrowserGamepads());
        const padSample = sampleGamepadState(activePad, prevGamepadMask, {
          ...DEFAULT_GAMEPAD_SETTINGS,
          lookSensitivity: curFlight.lookSensitivity,
          invertY: curFlight.invertY,
        });
        prevGamepadMask = padSample.nextButtonMask;
        emitGamepadStatus(padSample.connected, padSample.id);

        if (actionCb && padSample.connected) {
          const a = padSample.actions;
          if (
            a.startOrPause ||
            a.confirm ||
            a.back ||
            a.nextRealm ||
            a.prevRealm ||
            a.toggleOrbit ||
            a.toggleDock ||
            a.resetCamera ||
            a.speedUp ||
            a.speedDown ||
            a.nextPalette ||
            a.prevPalette
          ) {
            actionCb(a);
          }
        }

        let didDraw = false;
        let isCameraMoving = false;

        if (!contextLost) {
          const realm = getRealmById(curRealmId);

          if (curMode === 'title') {
            elapsedSim += dt;
            isCameraMoving = true;
            diveMixRef.current = 0;
            diveStateRef.current = INACTIVE_DIVE_STATE;
            prevMotionModeRef.current = 'orbit';
            const orbit = computeOrbitCamera(
              elapsedSim,
              realm.orbitRadius * 1.08,
              realm.orbitHeight,
              realm.orbitTarget,
            );
            cameraRef.current = blendCameraTowards(
              cameraRef.current,
              {
                pos: orbit.pos,
                yaw: orbit.yaw - 0.28,
                pitch: orbit.pitch + 0.03,
                roll: 0,
              },
              6.5,
              dt,
            );
          } else if (curMode === 'playing') {
            elapsedSim += dt;
            const keys = keysRef.current;
            const hasKeyMove =
              keys.has('KeyW') ||
              keys.has('KeyS') ||
              keys.has('KeyA') ||
              keys.has('KeyD') ||
              keys.has('Space') ||
              keys.has('KeyC') ||
              keys.has('KeyE') ||
              keys.has('KeyQ') ||
              keys.has('ArrowLeft') ||
              keys.has('ArrowRight') ||
              keys.has('ArrowUp') ||
              keys.has('ArrowDown');

            const tf = touchFlightRef.current;
            const hasTouchFlight =
              Math.abs(tf.forward) > 1e-4 ||
              Math.abs(tf.right) > 1e-4 ||
              Math.abs(tf.up) > 1e-4;

            const hasPointerMove =
              activePointersRef.current.size > 0 ||
              Math.abs(pointerPendingRef.current.yaw) > 1e-4 ||
              Math.abs(pointerPendingRef.current.pitch) > 1e-4 ||
              Math.abs(wheelPendingRef.current) > 1e-3 ||
              Math.abs(touchPanPendingRef.current.right) > 1e-3 ||
              Math.abs(touchPanPendingRef.current.up) > 1e-3;

            const hasManualMove =
              hasKeyMove || hasPointerMove || hasTouchFlight || padSample.hasFlightInput;
            const hasSubstantialManualControl =
              hasKeyMove ||
              hasTouchFlight ||
              padSample.hasFlightInput ||
              Math.abs(wheelPendingRef.current) > 0.04 ||
              Math.abs(pointerPendingRef.current.yaw) + Math.abs(pointerPendingRef.current.pitch) >
                0.014;

            const {cinemaFocus: curFocus, livingDrift: isDrift} = propsRef.current;

            if (isDrift) {
              driftTimeRef.current += dt;
            }

            if (propsRef.current.environment.patinaTimelapseSpeed > 0) {
              const speedRates: Record<number, number> = {1: 0.015, 5: 0.065, 20: 0.22};
              const rate = speedRates[propsRef.current.environment.patinaTimelapseSpeed] ?? 0.05;
              const nextP = ((propsRef.current.environment.patina ?? 0) + rate * realDt) % 1.0;
              propsRef.current.environment.patina = nextP;
            }

            // Smooth follow-focus lens rack when shifting between two locked focal planes;
            // snap immediately on fresh lock so creamy cinema bokeh blooms on the very next frame
            if (curFocus.locked) {
              if (!wasFocusLockedRef.current) {
                rackedFocusDistRef.current = curFocus.focusDist;
                focusAnchorPosRef.current = {...cameraRef.current.pos};
              } else {
                const focusDiff = Math.abs(rackedFocusDistRef.current - curFocus.focusDist);
                if (focusDiff > 0.018) {
                  rackedFocusDistRef.current = damp(
                    rackedFocusDistRef.current,
                    curFocus.focusDist,
                    14.0,
                    realDt,
                  );
                } else {
                  rackedFocusDistRef.current = curFocus.focusDist;
                }
                // Auto-release stale focus lock if the user flies significantly away from where they tapped
                const anchor = focusAnchorPosRef.current;
                if (anchor) {
                  const movedFromAnchor = Math.hypot(
                    cameraRef.current.pos.x - anchor.x,
                    cameraRef.current.pos.y - anchor.y,
                    cameraRef.current.pos.z - anchor.z,
                  );
                  if (movedFromAnchor > 0.38 && !diveStateRef.current.active) {
                    focusAnchorPosRef.current = null;
                    propsRef.current.onFocusAutoRelease?.();
                  }
                }
              }
            } else {
              rackedFocusDistRef.current = curFocus.focusDist;
              focusAnchorPosRef.current = null;
            }
            wasFocusLockedRef.current = curFocus.locked;

            if (hasManualMove) {
              glideTargetRef.current = {active: false, remaining: 0, target: null};
            }

            // Entering or leaving Infinite Dive cleanly (seamless world handoff on exit)
            const prevMotion = prevMotionModeRef.current;
            if (curMotionMode === 'dive' && prevMotion !== 'dive') {
              diveTimeRef.current = 0;
              diveMixRef.current = 0.02;
              glideTargetRef.current = {active: false, remaining: 0, target: null};
            } else if (curMotionMode !== 'dive' && prevMotion === 'dive') {
              if (diveStateRef.current.active) {
                const exitPose = resolveDiveExitPose(curRealmId, diveStateRef.current);
                cameraRef.current = createCameraState(exitPose.pos, exitPose.yaw, exitPose.pitch);
              }
              diveMixRef.current = 0;
              diveStateRef.current = INACTIVE_DIVE_STATE;
            }
            prevMotionModeRef.current = curMotionMode;

            // Cancel auto-motion gracefully when the user actively takes flight or drags view
            let effectiveMotionMode = curMotionMode;
            if ((curMotionMode === 'dive' || curMotionMode === 'orbit') && hasSubstantialManualControl) {
              if (curMotionMode === 'dive' && diveStateRef.current.active) {
                const exitPose = resolveDiveExitPose(curRealmId, diveStateRef.current);
                cameraRef.current = createCameraState(exitPose.pos, exitPose.yaw, exitPose.pitch);
                diveMixRef.current = 0;
                diveStateRef.current = INACTIVE_DIVE_STATE;
              }
              effectiveMotionMode = 'off';
              prevMotionModeRef.current = 'off';
              propsRef.current.onCancelMotion?.();
            }

            if (glideTargetRef.current.active && glideTargetRef.current.target) {
              isCameraMoving = true;
              diveMixRef.current = 0;
              diveStateRef.current = INACTIVE_DIVE_STATE;
              glideTargetRef.current.remaining -= realDt;
              const target = glideTargetRef.current.target;
              cameraRef.current = blendCameraTowards(
                cameraRef.current,
                {
                  pos: target.pos,
                  yaw: target.yaw,
                  pitch: target.pitch,
                  roll: 0,
                },
                5.4,
                realDt,
              );
              if (glideTargetRef.current.remaining <= 0) {
                cameraRef.current = createCameraState(target.pos, target.yaw, target.pitch);
                glideTargetRef.current.active = false;
              }
            } else if (effectiveMotionMode === 'dive') {
              isCameraMoving = true;
              diveTimeRef.current += realDt;
              const nextMix = damp(diveMixRef.current, 1, 5.2, realDt);
              diveMixRef.current = nextMix > 0.995 ? 1 : nextMix;
              const dive = computeInfiniteDiveState(
                curRealmId,
                diveTimeRef.current,
                curParams,
                diveMixRef.current,
              );
              diveStateRef.current = dive;
              cameraRef.current = blendCameraTowards(
                cameraRef.current,
                dive.pose,
                diveMixRef.current > 0.96 ? 12.0 : 5.2,
                realDt,
              );
            } else if (effectiveMotionMode === 'orbit' && !hasManualMove) {
              isCameraMoving = true;
              diveMixRef.current = 0;
              diveStateRef.current = INACTIVE_DIVE_STATE;
              const orbit = computeOrbitCamera(
                elapsedSim,
                realm.orbitRadius,
                realm.orbitHeight,
                realm.orbitTarget,
              );
              cameraRef.current = blendCameraTowards(
                cameraRef.current,
                {
                  pos: orbit.pos,
                  yaw: orbit.yaw,
                  pitch: orbit.pitch,
                  roll: 0,
                },
                3.2,
                dt,
              );
            } else {
              const keyFwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
              const keyRight = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
              const keyUp =
                (keys.has('Space') || keys.has('KeyE') ? 1 : 0) -
                (keys.has('KeyC') || keys.has('KeyQ') ? 1 : 0);

              const pitchSign = curFlight.invertY ? -1 : 1;
              const keyYaw = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
              const keyPitch =
                ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * pitchSign;

              const pointerAlpha = 1 - Math.exp(-(24 - curFlight.smoothness * 10) * dt);
              const stepPointerYaw = pointerPendingRef.current.yaw * pointerAlpha;
              const stepPointerPitch = pointerPendingRef.current.pitch * pointerAlpha;
              pointerPendingRef.current.yaw -= stepPointerYaw;
              pointerPendingRef.current.pitch -= stepPointerPitch;
              if (Math.abs(pointerPendingRef.current.yaw) < 1e-5) {
                pointerPendingRef.current.yaw = 0;
              }
              if (Math.abs(pointerPendingRef.current.pitch) < 1e-5) {
                pointerPendingRef.current.pitch = 0;
              }

              const wheelAlpha = 1 - Math.exp(-10 * dt);
              const stepDolly = wheelPendingRef.current * wheelAlpha;
              wheelPendingRef.current -= stepDolly;
              if (Math.abs(wheelPendingRef.current) < 1e-4) {
                wheelPendingRef.current = 0;
              }

              const panAlpha = 1 - Math.exp(-11 * dt);
              const stepPanRight = touchPanPendingRef.current.right * panAlpha;
              const stepPanUp = touchPanPendingRef.current.up * panAlpha;
              touchPanPendingRef.current.right -= stepPanRight;
              touchPanPendingRef.current.up -= stepPanUp;
              if (Math.abs(touchPanPendingRef.current.right) < 1e-4) {
                touchPanPendingRef.current.right = 0;
              }
              if (Math.abs(touchPanPendingRef.current.up) < 1e-4) {
                touchPanPendingRef.current.up = 0;
              }

              const forward = clamp(keyFwd + padSample.forward + tf.forward, -1, 1);
              const right = clamp(keyRight + padSample.right + tf.right + stepPanRight * 3.0, -1, 1);
              const up = clamp(keyUp + padSample.up + tf.up + stepPanUp * 3.0, -1, 1);
              const yawRate =
                keyYaw * 1.55 * curFlight.lookSensitivity + padSample.lookYaw * 1.95;
              const pitchRate =
                keyPitch * 1.2 * curFlight.lookSensitivity + padSample.lookPitch * 1.45;
              const boost = Math.max(
                keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0,
                padSample.boost,
                tf.boost,
              );

              const curCam = cameraRef.current;
              const hasResidualMotion =
                Math.hypot(curCam.vel.x, curCam.vel.y, curCam.vel.z) > 0.0015 ||
                Math.abs(curCam.yawVel) > 0.0015 ||
                Math.abs(curCam.pitchVel) > 0.0015 ||
                Math.abs(curCam.roll) > 0.001 ||
                curCam.boostLevel > 0.005;

              if (hasManualMove || hasResidualMotion) {
                isCameraMoving = true;
                const step = stepFlightCamera(
                  curCam,
                  {
                    forward,
                    right,
                    up,
                    yawRate,
                    pitchRate,
                    pointerYaw: stepPointerYaw,
                    pointerPitch: stepPointerPitch,
                    dollyImpulse: stepDolly,
                    boost,
                    smoothness: curFlight.smoothness,
                  },
                  curRealmId,
                  curParams,
                  dt,
                );
                cameraRef.current = step.camera;
                latestSurfaceDistance = step.surfaceDistance;
              }
            }
          }

          // Zero-allocation viewport dynamic scaling on hardware GPUs (never reallocates FBOs or oscillates)
          if (!isSoftwareGl && curMode !== 'paused') {
            const dyn = stepDynamicScale(
              scaleState,
              frameMs,
              isCameraMoving,
              realDt,
              now,
              {
                ...DEFAULT_SCALE_CONFIG,
                minScale: 0.62,
                maxScale: 1.0,
              },
              lastFrameDrew,
            );
            scaleState = dyn.state;
          }

          didDraw = drawFrame(isCameraMoving);
          lastFrameDrew = didDraw;

          if (curMode === 'playing') {
            if (isCameraMoving !== lastReportedFlight) {
              lastReportedFlight = isCameraMoving;
              propsRef.current.onFlightActivityChange?.(isCameraMoving);
            }
            if (isCameraMoving) {
              stillElapsed = 0;
              poseNotifiedForStill = false;
            } else {
              stillElapsed += realDt;
              if (stillElapsed > 0.48 && !poseNotifiedForStill) {
                poseNotifiedForStill = true;
                const c = cameraRef.current;
                propsRef.current.onPoseSettled?.({
                  pos: {x: c.pos.x, y: c.pos.y, z: c.pos.z},
                  yaw: c.yaw,
                  pitch: c.pitch,
                });
              }
            }
          } else if (lastReportedFlight) {
            lastReportedFlight = false;
            propsRef.current.onFlightActivityChange?.(false);
          }

          if (telemetryCb && now - lastTelemetryAt > 140 && (isCameraMoving || didDraw)) {
            lastTelemetryAt = now;
            const c = cameraRef.current;
            telemetryCb({
              x: c.pos.x,
              y: c.pos.y,
              z: c.pos.z,
              surfaceDistance: latestSurfaceDistance,
              speed: Math.hypot(c.vel.x, c.vel.y, c.vel.z),
            });
          }
        }

        if (isSoftwareGl) {
          if (didDraw) {
            afterDraw(tick);
          } else {
            timerId = window.setTimeout(tick, 90);
          }
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      // Render immediately on first paint so there is never a black frame
      rendererReady = true;
      drawFrame(false);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        captureFnRef.current = null;
        cancelAnimationFrame(frameId);
        clearTimeout(timerId);
        resizeObserver.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', clearInputs);
        document.removeEventListener('visibilitychange', clearInputs);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('wheel', onWheel);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('gamepadconnected', onGamepadConnected);
        window.removeEventListener('gamepaddisconnected', onGamepadDisconnected);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        disposeTargets();
        gl.deleteVertexArray(vao);
        for (const cached of depthProgramCache.values()) {
          gl.deleteProgram(cached.program);
        }
        depthProgramCache.clear();
        for (const cached of mainProgramCache.values()) {
          gl.deleteProgram(cached.program);
        }
        mainProgramCache.clear();
        gl.deleteProgram(depthDilateProgram.program);
        if (presentProgram) gl.deleteProgram(presentProgram.program);
        gl.deleteShader(sharedVs);
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div
          data-testid="fractal-fallback"
          className="fixed inset-0 flex items-center justify-center bg-[#090b10]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 68% 42%, rgba(226, 168, 84, 0.24), transparent 52%), radial-gradient(circle at 30% 70%, rgba(79, 184, 178, 0.14), transparent 56%)',
          }}
        >
          <p className="text-sm text-[#a6b0c3]">
            WebGL2 is unavailable in this browser.
          </p>
        </div>
      );
    }

    return (
      <div className="fixed inset-0 z-0 overflow-hidden bg-[#090b10]">
        <canvas
          ref={canvasRef}
          data-testid="fractal-canvas"
          aria-label="Interactive 3D fractal world viewport"
          className={`block h-full w-full select-none touch-none ${
            mode === 'playing' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
        />
      </div>
    );
  },
);
