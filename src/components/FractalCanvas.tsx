import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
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
  getCameraBasis,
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
} from '../fractal/progressive';
import {getRealmById, type FractalParams, type RealmId} from '../fractal/realms';
import {
  createDepthPrepassShaderSource,
  createFragmentShaderSource,
  PRESENT_FRAGMENT_SHADER_SOURCE,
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

export interface FractalCanvasHandle {
  resetCamera: (instant?: boolean) => void;
  setTouchFlightInput: (input: TouchFlightInput) => void;
  captureFrame: () => HTMLCanvasElement | null;
}

interface FractalCanvasProps {
  realmId: RealmId;
  params: FractalParams;
  environment: EnvironmentSettings;
  flightSettings: FlightSettings;
  mode: 'title' | 'playing' | 'paused';
  autoOrbit: boolean;
  onTelemetry?: (telemetry: CameraTelemetry) => void;
  onGamepadStatus?: (status: GamepadConnectionInfo) => void;
  onGamepadAction?: (actions: GamepadButtonActions) => void;
  onTouchDetected?: () => void;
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
  locSoftShadow: WebGLUniformLocation | null;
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
  locDepthInvRes: WebGLUniformLocation | null;
  locUseDepthPrepass: WebGLUniformLocation | null;
  locPrevAccum: WebGLUniformLocation | null;
  locBlendWeight: WebGLUniformLocation | null;
  locSampleIndex: WebGLUniformLocation | null;
  locJitter: WebGLUniformLocation | null;
  locApertureOffset: WebGLUniformLocation | null;
  locDofAperture: WebGLUniformLocation | null;
  locFocusDist: WebGLUniformLocation | null;
  locUseHdrFallback: WebGLUniformLocation | null;
}

interface CompiledPresentProgram {
  program: WebGLProgram;
  locAccumTex: WebGLUniformLocation | null;
  locResolution: WebGLUniformLocation | null;
  locExposure: WebGLUniformLocation | null;
  locUseHdrFallback: WebGLUniformLocation | null;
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
  };
}

function buildMainProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  realmIndex: number,
  materialIndex: number,
): CompiledMainProgram | null {
  const program = linkProgram(
    gl,
    vertexShader,
    createFragmentShaderSource(realmIndex, materialIndex),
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
    locSoftShadow: gl.getUniformLocation(program, 'uSoftShadow'),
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
    locDepthInvRes: gl.getUniformLocation(program, 'uDepthInvRes'),
    locUseDepthPrepass: gl.getUniformLocation(program, 'uUseDepthPrepass'),
    locPrevAccum: gl.getUniformLocation(program, 'uPrevAccum'),
    locBlendWeight: gl.getUniformLocation(program, 'uBlendWeight'),
    locSampleIndex: gl.getUniformLocation(program, 'uSampleIndex'),
    locJitter: gl.getUniformLocation(program, 'uJitter'),
    locApertureOffset: gl.getUniformLocation(program, 'uApertureOffset'),
    locDofAperture: gl.getUniformLocation(program, 'uDofAperture'),
    locFocusDist: gl.getUniformLocation(program, 'uFocusDist'),
    locUseHdrFallback: gl.getUniformLocation(program, 'uUseHdrFallback'),
  };
}

function buildPresentProgram(
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
): CompiledPresentProgram | null {
  const program = linkProgram(gl, vertexShader, PRESENT_FRAGMENT_SHADER_SOURCE);
  if (!program) return null;
  return {
    program,
    locAccumTex: gl.getUniformLocation(program, 'uAccumTex'),
    locResolution: gl.getUniformLocation(program, 'uResolution'),
    locExposure: gl.getUniformLocation(program, 'uExposure'),
    locUseHdrFallback: gl.getUniformLocation(program, 'uUseHdrFallback'),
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
      params,
      environment,
      flightSettings,
      mode,
      autoOrbit,
      onTelemetry,
      onGamepadStatus,
      onGamepadAction,
      onTouchDetected,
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
      flightSettings,
      mode,
      autoOrbit,
      onTelemetry,
      onGamepadStatus,
      onGamepadAction,
      onTouchDetected,
    });
    propsRef.current = {
      realmId,
      params,
      environment,
      flightSettings,
      mode,
      autoOrbit,
      onTelemetry,
      onGamepadStatus,
      onGamepadAction,
      onTouchDetected,
    };

    const initialRealm = getRealmById(realmId);
    const cameraRef = useRef<CameraState>(
      createCameraState(initialRealm.spawnPos, initialRealm.spawnYaw, initialRealm.spawnPitch),
    );
    const lastRealmRef = useRef<RealmId>(realmId);
    const keysRef = useRef<Set<string>>(new Set());
    const activePointersRef = useRef<Map<number, TouchPoint>>(new Map());
    // Pending pointer look, wheel/pinch dolly & two-finger pan accumulators drained smoothly each frame
    const pointerPendingRef = useRef<{yaw: number; pitch: number}>({yaw: 0, pitch: 0});
    const wheelPendingRef = useRef<number>(0);
    const touchPanPendingRef = useRef<{right: number; up: number}>({right: 0, up: 0});
    const touchFlightRef = useRef<TouchFlightInput>({...EMPTY_TOUCH_FLIGHT});
    // Smooth glide target when resetting camera in-flight (cancelled instantly by user input)
    const resetGlideRef = useRef<{active: boolean; remaining: number}>({
      active: false,
      remaining: 0,
    });
    const captureFnRef = useRef<(() => HTMLCanvasElement | null) | null>(null);

    // Reset camera cleanly when switching fractal realms
    useEffect(() => {
      if (lastRealmRef.current !== realmId) {
        lastRealmRef.current = realmId;
        const realm = getRealmById(realmId);
        cameraRef.current = createCameraState(realm.spawnPos, realm.spawnYaw, realm.spawnPitch);
        pointerPendingRef.current = {yaw: 0, pitch: 0};
        wheelPendingRef.current = 0;
        touchPanPendingRef.current = {right: 0, up: 0};
        resetGlideRef.current = {active: false, remaining: 0};
      }
    }, [realmId]);

    useImperativeHandle(
      ref,
      () => ({
        resetCamera: (instant = false) => {
          pointerPendingRef.current = {yaw: 0, pitch: 0};
          wheelPendingRef.current = 0;
          touchPanPendingRef.current = {right: 0, up: 0};
          if (instant) {
            const realm = getRealmById(propsRef.current.realmId);
            cameraRef.current = createCameraState(realm.spawnPos, realm.spawnYaw, realm.spawnPitch);
            resetGlideRef.current = {active: false, remaining: 0};
          } else {
            resetGlideRef.current = {active: true, remaining: 0.95};
          }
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

      // Lazily compile and cache specialized shaders per realm (depth) and per (realm, material) (main)
      const depthProgramCache = new Map<number, CompiledDepthProgram>();
      const mainProgramCache = new Map<number, CompiledMainProgram>();
      const presentProgram = buildPresentProgram(gl, sharedVs);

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
      ): CompiledMainProgram | null => {
        const key = realmIndex * 8 + materialIndex;
        const cached = mainProgramCache.get(key);
        if (cached) return cached;
        const compiled = buildMainProgram(gl, sharedVs, realmIndex, materialIndex);
        if (compiled) mainProgramCache.set(key, compiled);
        return compiled;
      };

      const initRealm = getRealmById(propsRef.current.realmId);
      const initMaterial = resolveMaterialShaderIndex(
        propsRef.current.environment.materialId,
        propsRef.current.realmId,
      );
      const initialCompiled = getMainProgram(initRealm.shaderIndex, initMaterial);
      const initialDepth = getDepthProgram(initRealm.shaderIndex);
      if (!initialCompiled || !initialDepth || !presentProgram) {
        gl.deleteShader(sharedVs);
        setWebglUnavailable(true);
        return;
      }

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      let contextLost = false;
      let lastSceneSignature = '';
      let completedSamples = 0;
      let accumReadIdx = 0;
      let useHdrFallback = 0;
      let depthTarget: RenderTarget | null = null;
      let accumTargets: [RenderTarget | null, RenderTarget | null] = [null, null];

      const disposeTargets = () => {
        destroyRenderTarget(gl, depthTarget);
        destroyRenderTarget(gl, accumTargets[0]);
        destroyRenderTarget(gl, accumTargets[1]);
        depthTarget = null;
        accumTargets = [null, null];
      };

      const allocateTargets = (w: number, h: number) => {
        disposeTargets();
        const depthW = Math.max(80, Math.floor(w / 4));
        const depthH = Math.max(45, Math.floor(h / 4));
        depthTarget = createRenderTarget(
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
          useHdrFallback = 0;
          accumTargets = [a0, a1];
        } else {
          destroyRenderTarget(gl, a0);
          destroyRenderTarget(gl, a1);
          a0 = createRenderTarget(gl, w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR);
          a1 = createRenderTarget(gl, w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR);
          useHdrFallback = 1;
          accumTargets = [a0, a1];
        }
        accumReadIdx = 0;
        completedSamples = 0;
        lastSceneSignature = '';
      };

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
      };
      const handleContextRestored = () => {
        contextLost = false;
        completedSamples = 0;
        lastSceneSignature = '';
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const getMaxHardwareScale = () => Math.min(window.devicePixelRatio || 1, 1.4);
      let scaleState = createDynamicScaleState(isSoftwareGl ? 0.48 : getMaxHardwareScale());

      const applyCanvasSize = (renderScale: number) => {
        const rect = canvas.getBoundingClientRect();
        const cssW = Math.max(1, Math.floor(rect.width));
        const cssH = Math.max(1, Math.floor(rect.height));
        const w = Math.max(320, Math.floor(cssW * renderScale));
        const h = Math.max(180, Math.floor(cssH * renderScale));
        if (canvas.width !== w || canvas.height !== h || !accumTargets[0]) {
          canvas.width = w;
          canvas.height = h;
          allocateTargets(w, h);
        }
      };

      applyCanvasSize(scaleState.scale);
      const resizeObserver = new ResizeObserver(() => {
        if (!isSoftwareGl) {
          scaleState.scale = Math.min(scaleState.scale, getMaxHardwareScale());
        }
        applyCanvasSize(scaleState.scale);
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

      const onPointerDown = (e: PointerEvent) => {
        if (propsRef.current.mode !== 'playing') return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.pointerType === 'touch') {
          propsRef.current.onTouchDetected?.();
        }
        activePointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});
        canvas.setPointerCapture?.(e.pointerId);
      };
      const onPointerMove = (e: PointerEvent) => {
        const pointers = activePointersRef.current;
        const prev = pointers.get(e.pointerId);
        if (!prev) return;

        const nextPoint: TouchPoint = {x: e.clientX, y: e.clientY};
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
          canvas.releasePointerCapture?.(e.pointerId);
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

      const maxProgressiveSamples = isSoftwareGl ? 3 : 8;

      const presentAccumToScreen = (exposure: number) => {
        const readTarget = accumTargets[accumReadIdx];
        if (!readTarget) return;
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(presentProgram.program);
        gl.bindVertexArray(vao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, readTarget.tex);
        gl.uniform1i(presentProgram.locAccumTex, 0);
        gl.uniform2f(presentProgram.locResolution, canvas.width, canvas.height);
        gl.uniform1f(presentProgram.locExposure, exposure);
        gl.uniform1i(presentProgram.locUseHdrFallback, useHdrFallback);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      const drawFrame = (
        isMoving: boolean,
        overrideSample?: {sampleIndex: number; blendWeight: number},
      ): boolean => {
        if (disposed || contextLost) return false;
        const writeIdx = 1 - accumReadIdx;
        const writeTarget = accumTargets[writeIdx];
        const prevTarget = accumTargets[accumReadIdx];
        if (!writeTarget || !prevTarget) return false;

        const {
          realmId: activeRealmId,
          params: activeParams,
          environment: activeEnv,
        } = propsRef.current;
        const realm = getRealmById(activeRealmId);
        const cam = cameraRef.current;
        const materialIndex = resolveMaterialShaderIndex(activeEnv.materialId, activeRealmId);

        const sig = buildRenderSignature({
          realmId: activeRealmId,
          width: canvas.width,
          height: canvas.height,
          camX: cam.pos.x,
          camY: cam.pos.y,
          camZ: cam.pos.z,
          yaw: cam.yaw,
          pitch: cam.pitch,
          roll: cam.roll,
          power: activeParams.power,
          scale: activeParams.scale,
          fog: activeParams.fog,
          sunAzimuth: activeEnv.sunAzimuth,
          sunElevation: activeEnv.sunElevation,
          keyIntensity: activeEnv.keyIntensity,
          ambientOcclusion: activeEnv.ambientOcclusion,
          specular: activeEnv.specular,
          exposure: activeEnv.exposure,
          materialIndex,
          textureStrength: activeEnv.textureStrength,
          colorShadow: activeEnv.colorShadow,
          colorMid: activeEnv.colorMid,
          colorHighlight: activeEnv.colorHighlight,
          colorSky: activeEnv.colorSky,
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

        const compiled = getMainProgram(realm.shaderIndex, materialIndex);
        if (!compiled) return false;

        const basis = getCameraBasis(cam.yaw, cam.pitch, cam.roll);
        const sunDir = sunAnglesToDirection(activeEnv.sunAzimuth, activeEnv.sunElevation);
        const cShadow = hexToRgb01(activeEnv.colorShadow);
        const cMid = hexToRgb01(activeEnv.colorMid);
        const cHigh = hexToRgb01(activeEnv.colorHighlight);
        const cSky = hexToRgb01(activeEnv.colorSky);

        // Pass 1: Conservative Quarter-Resolution Depth Pre-Pass (runs once per camera pose on sample 0)
        const depthProg = getDepthProgram(realm.shaderIndex);
        const canUseDepth = Boolean(depthTarget && depthProg);
        if (canUseDepth && depthTarget && depthProg && progStep.sampleIndex === 0) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, depthTarget.fbo);
          gl.viewport(0, 0, depthTarget.width, depthTarget.height);
          gl.useProgram(depthProg.program);
          gl.bindVertexArray(vao);
          gl.uniform2f(depthProg.locResolution, depthTarget.width, depthTarget.height);
          gl.uniform3f(depthProg.locCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
          gl.uniform3f(depthProg.locCamForward, basis.forward.x, basis.forward.y, basis.forward.z);
          gl.uniform3f(depthProg.locCamRight, basis.right.x, basis.right.y, basis.right.z);
          gl.uniform3f(depthProg.locCamUp, basis.up.x, basis.up.y, basis.up.z);
          gl.uniform1f(depthProg.locPower, activeParams.power);
          gl.uniform1f(depthProg.locScale, activeParams.scale);
          gl.uniform1i(depthProg.locMaxSteps, isSoftwareGl ? 36 : 56);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        // Pass 2: Main Specialized Linear PBR + Inter-Surface Reflections + Accumulation
        const [jx, jy] = getSubpixelJitter(progStep.sampleIndex);
        const [ax, ay] = getApertureOffset(progStep.sampleIndex);
        const dof = computeAutoDof(latestSurfaceDistance, isMoving, progStep.sampleIndex);

        gl.bindFramebuffer(gl.FRAMEBUFFER, writeTarget.fbo);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(compiled.program);
        gl.bindVertexArray(vao);

        if (canUseDepth && depthTarget) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, depthTarget.tex);
          gl.uniform1i(compiled.locDepthTex, 0);
          gl.uniform2f(compiled.locDepthInvRes, 1 / depthTarget.width, 1 / depthTarget.height);
          gl.uniform1i(compiled.locUseDepthPrepass, 1);
        } else {
          gl.uniform1i(compiled.locUseDepthPrepass, 0);
        }

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, prevTarget.tex);
        gl.uniform1i(compiled.locPrevAccum, 1);

        gl.uniform2f(compiled.locResolution, canvas.width, canvas.height);
        gl.uniform1f(compiled.locTime, elapsedSim);
        gl.uniform3f(compiled.locCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
        gl.uniform3f(compiled.locCamForward, basis.forward.x, basis.forward.y, basis.forward.z);
        gl.uniform3f(compiled.locCamRight, basis.right.x, basis.right.y, basis.right.z);
        gl.uniform3f(compiled.locCamUp, basis.up.x, basis.up.y, basis.up.z);
        gl.uniform1f(compiled.locPower, activeParams.power);
        gl.uniform1f(compiled.locScale, activeParams.scale);
        gl.uniform1f(compiled.locFog, activeParams.fog);
        gl.uniform1i(compiled.locMaxSteps, isSoftwareGl ? 54 : 96);
        gl.uniform1i(compiled.locSoftShadow, isSoftwareGl ? 0 : 1);
        gl.uniform3f(compiled.locSunDir, sunDir[0], sunDir[1], sunDir[2]);
        gl.uniform1f(compiled.locKeyIntensity, activeEnv.keyIntensity);
        gl.uniform1f(compiled.locAoStrength, activeEnv.ambientOcclusion);
        gl.uniform1f(compiled.locSpecular, activeEnv.specular);
        gl.uniform1f(compiled.locTextureStrength, activeEnv.textureStrength);
        gl.uniform3f(compiled.locColorShadow, cShadow[0], cShadow[1], cShadow[2]);
        gl.uniform3f(compiled.locColorMid, cMid[0], cMid[1], cMid[2]);
        gl.uniform3f(compiled.locColorHighlight, cHigh[0], cHigh[1], cHigh[2]);
        gl.uniform3f(compiled.locColorSky, cSky[0], cSky[1], cSky[2]);
        gl.uniform1f(compiled.locBlendWeight, progStep.blendWeight);
        gl.uniform1i(compiled.locSampleIndex, progStep.sampleIndex);
        gl.uniform2f(compiled.locJitter, jx, jy);
        gl.uniform2f(compiled.locApertureOffset, ax, ay);
        gl.uniform1f(compiled.locDofAperture, dof.aperture);
        gl.uniform1f(compiled.locFocusDist, dof.focusDist);
        gl.uniform1i(compiled.locUseHdrFallback, useHdrFallback);

        gl.drawArrays(gl.TRIANGLES, 0, 3);

        accumReadIdx = writeIdx;
        lastSceneSignature = sig;
        completedSamples = progStep.sampleIndex + 1;
        canvas.dataset.samples = String(completedSamples);

        // Pass 3: Present Converged Linear HDR Buffer with Micro-Bloom + ACES + IGN Dither
        presentAccumToScreen(activeEnv.exposure);
        return true;
      };

      captureFnRef.current = () => {
        if (disposed || contextLost) return null;
        let needsBurst = completedSamples < (isSoftwareGl ? 2 : 4);
        if (!isSoftwareGl) {
          const maxScale = getMaxHardwareScale();
          if (scaleState.scale < maxScale) {
            scaleState.scale = maxScale;
            applyCanvasSize(maxScale);
            needsBurst = true;
          }
        }

        if (needsBurst) {
          const burstCount = isSoftwareGl ? 2 : 4;
          for (let s = 0; s < burstCount; s++) {
            drawFrame(false, {sampleIndex: s, blendWeight: 1 / (s + 1)});
          }
        } else {
          // Already supersampled in accumTargets[accumReadIdx] — re-present instantly for pixel copy
          presentAccumToScreen(propsRef.current.environment.exposure);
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
        lastTime = now;
        smoothedDt = isSoftwareGl ? instantDt : smoothedDt + (instantDt - smoothedDt) * 0.28;
        const dt = smoothedDt;

        const {
          mode: curMode,
          realmId: curRealmId,
          params: curParams,
          flightSettings: curFlight,
          autoOrbit: isOrbit,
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

            if (hasManualMove) {
              resetGlideRef.current = {active: false, remaining: 0};
            }

            if (resetGlideRef.current.active) {
              isCameraMoving = true;
              resetGlideRef.current.remaining -= dt;
              cameraRef.current = blendCameraTowards(
                cameraRef.current,
                {
                  pos: realm.spawnPos,
                  yaw: realm.spawnYaw,
                  pitch: realm.spawnPitch,
                  roll: 0,
                },
                5.4,
                dt,
              );
              if (resetGlideRef.current.remaining <= 0) {
                resetGlideRef.current.active = false;
              }
            } else if (isOrbit && !hasManualMove) {
              isCameraMoving = true;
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

          // Adaptive dynamic resolution on hardware GPUs (skipped when paused or on SwiftShader)
          if (!isSoftwareGl && curMode !== 'paused') {
            const dyn = stepDynamicScale(
              scaleState,
              frameMs,
              isCameraMoving,
              dt,
              now,
              {
                ...DEFAULT_SCALE_CONFIG,
                maxScale: getMaxHardwareScale(),
              },
            );
            scaleState = dyn.state;
            if (dyn.resized) {
              applyCanvasSize(scaleState.scale);
            }
          }

          didDraw = drawFrame(isCameraMoving);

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
        gl.deleteProgram(presentProgram.program);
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
