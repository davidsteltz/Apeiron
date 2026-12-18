import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {
  hexToRgb01,
  sunAnglesToDirection,
  type EnvironmentSettings,
} from '../fractal/environment';
import {
  computeOrbitCamera,
  getCameraBasis,
  stepFlightCamera,
  type CameraState,
} from '../fractal/math';
import {getRealmById, type FractalParams, type RealmId} from '../fractal/realms';
import {FRAGMENT_SHADER_SOURCE, VERTEX_SHADER_SOURCE} from '../fractal/shaders';

export interface CameraTelemetry {
  x: number;
  y: number;
  z: number;
  surfaceDistance: number;
  speed: number;
}

export interface FractalCanvasHandle {
  resetCamera: () => void;
}

interface FractalCanvasProps {
  realmId: RealmId;
  params: FractalParams;
  environment: EnvironmentSettings;
  mode: 'title' | 'playing' | 'paused';
  autoOrbit: boolean;
  onTelemetry?: (telemetry: CameraTelemetry) => void;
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

export const FractalCanvas = forwardRef<FractalCanvasHandle, FractalCanvasProps>(
  function FractalCanvas(
    {realmId, params, environment, mode, autoOrbit, onTelemetry},
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Keep live props in refs so WebGLRenderer lifecycle mounts once and never tears down
    const propsRef = useRef({
      realmId,
      params,
      environment,
      mode,
      autoOrbit,
      onTelemetry,
    });
    propsRef.current = {realmId, params, environment, mode, autoOrbit, onTelemetry};

    const initialRealm = getRealmById(realmId);
    const cameraRef = useRef<CameraState>({
      pos: {...initialRealm.spawnPos},
      yaw: initialRealm.spawnYaw,
      pitch: initialRealm.spawnPitch,
      vel: {x: 0, y: 0, z: 0},
    });
    const lastRealmRef = useRef<RealmId>(realmId);
    const keysRef = useRef<Set<string>>(new Set());
    const draggingRef = useRef<{active: boolean; lastX: number; lastY: number}>({
      active: false,
      lastX: 0,
      lastY: 0,
    });
    const lookDeltaRef = useRef<{yaw: number; pitch: number}>({yaw: 0, pitch: 0});

    // Smoothly reset camera when switching fractal realms
    useEffect(() => {
      if (lastRealmRef.current !== realmId) {
        lastRealmRef.current = realmId;
        const realm = getRealmById(realmId);
        cameraRef.current = {
          pos: {...realm.spawnPos},
          yaw: realm.spawnYaw,
          pitch: realm.spawnPitch,
          vel: {x: 0, y: 0, z: 0},
        };
      }
    }, [realmId]);

    useImperativeHandle(
      ref,
      () => ({
        resetCamera: () => {
          const realm = getRealmById(propsRef.current.realmId);
          cameraRef.current = {
            pos: {...realm.spawnPos},
            yaw: realm.spawnYaw,
            pitch: realm.spawnPitch,
            vel: {x: 0, y: 0, z: 0},
          };
        },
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

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
      if (!vs || !fs) {
        setWebglUnavailable(true);
        return;
      }

      const program = gl.createProgram();
      if (!program) {
        setWebglUnavailable(true);
        return;
      }
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Fractal program link error:', gl.getProgramInfoLog(program));
        setWebglUnavailable(true);
        return;
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.useProgram(program);

      const locResolution = gl.getUniformLocation(program, 'uResolution');
      const locTime = gl.getUniformLocation(program, 'uTime');
      const locRealm = gl.getUniformLocation(program, 'uRealm');
      const locCamPos = gl.getUniformLocation(program, 'uCamPos');
      const locCamForward = gl.getUniformLocation(program, 'uCamForward');
      const locCamRight = gl.getUniformLocation(program, 'uCamRight');
      const locCamUp = gl.getUniformLocation(program, 'uCamUp');
      const locPower = gl.getUniformLocation(program, 'uPower');
      const locScale = gl.getUniformLocation(program, 'uScale');
      const locFog = gl.getUniformLocation(program, 'uFog');
      const locMaxSteps = gl.getUniformLocation(program, 'uMaxSteps');
      const locSoftShadow = gl.getUniformLocation(program, 'uSoftShadow');
      const locSunDir = gl.getUniformLocation(program, 'uSunDir');
      const locKeyIntensity = gl.getUniformLocation(program, 'uKeyIntensity');
      const locAoStrength = gl.getUniformLocation(program, 'uAoStrength');
      const locSpecular = gl.getUniformLocation(program, 'uSpecular');
      const locExposure = gl.getUniformLocation(program, 'uExposure');
      const locColorShadow = gl.getUniformLocation(program, 'uColorShadow');
      const locColorMid = gl.getUniformLocation(program, 'uColorMid');
      const locColorHighlight = gl.getUniformLocation(program, 'uColorHighlight');
      const locColorSky = gl.getUniformLocation(program, 'uColorSky');

      let contextLost = false;
      const handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
      };
      const handleContextRestored = () => {
        contextLost = false;
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const resizeCanvas = () => {
        const rect = canvas.getBoundingClientRect();
        const cssW = Math.max(1, Math.floor(rect.width));
        const cssH = Math.max(1, Math.floor(rect.height));
        // On software WebGL, render at crisp 0.48x internal scale so SwiftShader frames finish rapidly
        const renderScale = isSoftwareGl ? 0.48 : Math.min(window.devicePixelRatio || 1, 1.35);
        const w = Math.max(320, Math.floor(cssW * renderScale));
        const h = Math.max(180, Math.floor(cssH * renderScale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
      };

      resizeCanvas();
      const resizeObserver = new ResizeObserver(resizeCanvas);
      resizeObserver.observe(canvas);

      // Keyboard and pointer controls (ignored when typing in inputs or when suspended/paused)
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
        draggingRef.current.active = false;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (propsRef.current.mode !== 'playing') return;
        if (e.button !== 0) return;
        draggingRef.current = {active: true, lastX: e.clientX, lastY: e.clientY};
        canvas.setPointerCapture?.(e.pointerId);
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!draggingRef.current.active) return;
        const dx = e.clientX - draggingRef.current.lastX;
        const dy = e.clientY - draggingRef.current.lastY;
        draggingRef.current.lastX = e.clientX;
        draggingRef.current.lastY = e.clientY;
        lookDeltaRef.current.yaw += dx * 0.0042;
        lookDeltaRef.current.pitch -= dy * 0.0042;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (draggingRef.current.active) {
          draggingRef.current.active = false;
          canvas.releasePointerCapture?.(e.pointerId);
        }
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', clearInputs);
      document.addEventListener('visibilitychange', clearInputs);
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      let disposed = false;
      let frameId = 0;
      let timerId = 0;
      let lastTime = performance.now();
      let elapsedSim = 0;
      let lastTelemetryAt = 0;
      let latestSurfaceDistance = 1.0;

      const drawFrame = () => {
        if (disposed || contextLost) return;
        const {
          realmId: activeRealmId,
          params: activeParams,
          environment: activeEnv,
        } = propsRef.current;
        const realm = getRealmById(activeRealmId);
        const cam = cameraRef.current;
        const basis = getCameraBasis(cam.yaw, cam.pitch);
        const sunDir = sunAnglesToDirection(activeEnv.sunAzimuth, activeEnv.sunElevation);
        const cShadow = hexToRgb01(activeEnv.colorShadow);
        const cMid = hexToRgb01(activeEnv.colorMid);
        const cHigh = hexToRgb01(activeEnv.colorHighlight);
        const cSky = hexToRgb01(activeEnv.colorSky);

        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform2f(locResolution, canvas.width, canvas.height);
        gl.uniform1f(locTime, elapsedSim);
        gl.uniform1i(locRealm, realm.shaderIndex);
        gl.uniform3f(locCamPos, cam.pos.x, cam.pos.y, cam.pos.z);
        gl.uniform3f(locCamForward, basis.forward.x, basis.forward.y, basis.forward.z);
        gl.uniform3f(locCamRight, basis.right.x, basis.right.y, basis.right.z);
        gl.uniform3f(locCamUp, basis.up.x, basis.up.y, basis.up.z);
        gl.uniform1f(locPower, activeParams.power);
        gl.uniform1f(locScale, activeParams.scale);
        gl.uniform1f(locFog, activeParams.fog);
        gl.uniform1i(locMaxSteps, isSoftwareGl ? 52 : 96);
        gl.uniform1i(locSoftShadow, isSoftwareGl ? 0 : 1);
        gl.uniform3f(locSunDir, sunDir[0], sunDir[1], sunDir[2]);
        gl.uniform1f(locKeyIntensity, activeEnv.keyIntensity);
        gl.uniform1f(locAoStrength, activeEnv.ambientOcclusion);
        gl.uniform1f(locSpecular, activeEnv.specular);
        gl.uniform1f(locExposure, activeEnv.exposure);
        gl.uniform3f(locColorShadow, cShadow[0], cShadow[1], cShadow[2]);
        gl.uniform3f(locColorMid, cMid[0], cMid[1], cMid[2]);
        gl.uniform3f(locColorHighlight, cHigh[0], cHigh[1], cHigh[2]);
        gl.uniform3f(locColorSky, cSky[0], cSky[1], cSky[2]);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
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
        const rawDt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        const {
          mode: curMode,
          realmId: curRealmId,
          params: curParams,
          autoOrbit: isOrbit,
          onTelemetry: telemetryCb,
        } = propsRef.current;

        if (!contextLost) {
          const realm = getRealmById(curRealmId);

          if (curMode === 'title') {
            elapsedSim += rawDt;
            const orbit = computeOrbitCamera(
              elapsedSim,
              realm.orbitRadius * 1.08,
              realm.orbitHeight,
              realm.orbitTarget,
            );
            cameraRef.current.pos = orbit.pos;
            // Offset yaw slightly left so the monumental 3D fractal frames on the right two-thirds
            // while leaving calm twilight negative space behind the left-aligned Title Lockup
            cameraRef.current.yaw = orbit.yaw - 0.28;
            cameraRef.current.pitch = orbit.pitch + 0.03;
            cameraRef.current.vel = {x: 0, y: 0, z: 0};
          } else if (curMode === 'playing') {
            elapsedSim += rawDt;
            const keys = keysRef.current;
            const hasManualMove =
              keys.has('KeyW') ||
              keys.has('KeyS') ||
              keys.has('KeyA') ||
              keys.has('KeyD') ||
              keys.has('Space') ||
              keys.has('KeyC') ||
              keys.has('ArrowLeft') ||
              keys.has('ArrowRight') ||
              keys.has('ArrowUp') ||
              keys.has('ArrowDown') ||
              draggingRef.current.active;

            if (isOrbit && !hasManualMove) {
              const orbit = computeOrbitCamera(
                elapsedSim,
                realm.orbitRadius,
                realm.orbitHeight,
                realm.orbitTarget,
              );
              cameraRef.current.pos = orbit.pos;
              cameraRef.current.yaw = orbit.yaw;
              cameraRef.current.pitch = orbit.pitch;
              cameraRef.current.vel = {x: 0, y: 0, z: 0};
            } else {
              const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
              const right = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
              const up = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0);
              const keyYaw = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
              const keyPitch = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);

              const pointerYaw = lookDeltaRef.current.yaw;
              const pointerPitch = lookDeltaRef.current.pitch;
              lookDeltaRef.current.yaw = 0;
              lookDeltaRef.current.pitch = 0;

              const safeDt = Math.max(rawDt, 1e-4);
              const step = stepFlightCamera(
                cameraRef.current,
                {
                  forward,
                  right,
                  up,
                  yawDelta: keyYaw * 1.45 + pointerYaw / safeDt,
                  pitchDelta: keyPitch * 1.15 + pointerPitch / safeDt,
                  boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
                },
                curRealmId,
                curParams,
                rawDt,
              );
              cameraRef.current = step.camera;
              latestSurfaceDistance = step.surfaceDistance;
            }
          }

          drawFrame();

          if (telemetryCb && now - lastTelemetryAt > 140) {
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
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      // Render immediately on first paint so there is never a black frame
      drawFrame();
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(timerId);
        resizeObserver.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', clearInputs);
        document.removeEventListener('visibilitychange', clearInputs);
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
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
          className={`block h-full w-full select-none ${
            mode === 'playing' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
        />
      </div>
    );
  },
);
