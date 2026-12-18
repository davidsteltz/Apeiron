import type {FractalParams, RealmId, Vec3} from './realms';

export interface CameraState {
  pos: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  vel: Vec3;
  yawVel: number;
  pitchVel: number;
  boostLevel: number;
}

export interface FlightInput {
  forward: number;
  right: number;
  up: number;
  /** Target angular look rate (rad/s) from keys or analog right stick */
  yawRate: number;
  pitchRate: number;
  /** Direct angular impulse (rad) from pointer drag, smoothed over short damping window */
  pointerYaw: number;
  pointerPitch: number;
  /** Smooth zoom/dolly impulse along forward axis (e.g. mouse wheel / trackpad scroll) */
  dollyImpulse: number;
  /** Continuous boost intensity 0..1 */
  boost: number;
  /** Flight glide smoothness 0 (snappy) .. 1 (ultra-silky inertia) */
  smoothness?: number;
}

export function createCameraState(pos: Vec3, yaw: number, pitch: number): CameraState {
  return {
    pos: {...pos},
    yaw,
    pitch,
    roll: 0,
    vel: {x: 0, y: 0, z: 0},
    yawVel: 0,
    pitchVel: 0,
    boostLevel: 0,
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Shortest-path angular damping across the -PI..PI wrap seam.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export function vecLength(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function getCameraBasis(
  yaw: number,
  pitch: number,
  roll = 0,
): {
  forward: Vec3;
  right: Vec3;
  up: Vec3;
} {
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Looking down -Z when yaw = 0, pitch = 0
  const forward: Vec3 = {
    x: sinY * cosP,
    y: sinP,
    z: -cosY * cosP,
  };
  const baseRight: Vec3 = {
    x: cosY,
    y: 0,
    z: sinY,
  };
  const baseUp: Vec3 = {
    x: -sinY * sinP,
    y: cosP,
    z: cosY * sinP,
  };

  if (Math.abs(roll) < 1e-6) {
    return {forward, right: baseRight, up: baseUp};
  }

  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const right: Vec3 = {
    x: baseRight.x * cosR + baseUp.x * sinR,
    y: baseRight.y * cosR + baseUp.y * sinR,
    z: baseRight.z * cosR + baseUp.z * sinR,
  };
  const up: Vec3 = {
    x: baseUp.x * cosR - baseRight.x * sinR,
    y: baseUp.y * cosR - baseRight.y * sinR,
    z: baseUp.z * cosR - baseRight.z * sinR,
  };
  return {forward, right, up};
}

/**
 * Pure TypeScript signed distance estimator matching our GLSL raymarcher,
 * used for collision safety (preventing camera clipping inside solid fractals)
 * and accurate live proximity readouts.
 */
export function estimateFractalDistance(
  p: Vec3,
  realmId: RealmId,
  params: FractalParams,
): number {
  switch (realmId) {
    case 'mandelbulb': {
      let zx = p.x;
      let zy = p.y;
      let zz = p.z;
      let dr = 1.0;
      let r = 0.0;
      const power = clamp(params.power, 2.5, 14.0);
      for (let i = 0; i < 6; i++) {
        r = Math.hypot(zx, zy, zz);
        if (r > 2.0) break;
        const safeR = Math.max(r, 1e-6);
        const theta = Math.acos(clamp(zy / safeR, -1.0, 1.0));
        const phi = Math.atan2(zz, zx);
        dr = Math.pow(safeR, power - 1.0) * power * dr + 1.0;
        const zr = Math.pow(safeR, power);
        const nt = theta * power;
        const np = phi * power;
        zx = zr * Math.sin(nt) * Math.cos(np) + p.x;
        zy = zr * Math.cos(nt) + p.y;
        zz = zr * Math.sin(nt) * Math.sin(np) + p.z;
      }
      if (r < 1e-6) return 0;
      return (0.5 * Math.log(r) * r) / Math.max(dr, 1e-6);
    }
    case 'menger': {
      const boxDist = (x: number, y: number, z: number, b: number) => {
        const qx = Math.abs(x) - b;
        const qy = Math.abs(y) - b;
        const qz = Math.abs(z) - b;
        return (
          Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
          Math.min(Math.max(qx, Math.max(qy, qz)), 0)
        );
      };
      let d = boxDist(p.x, p.y, p.z, 1.05);
      let s = 1.0;
      const ratio = clamp(params.power, 2.2, 3.8);
      for (let m = 0; m < 4; m++) {
        const ax = ((((p.x * s) % 2) + 2) % 2) - 1;
        const ay = ((((p.y * s) % 2) + 2) % 2) - 1;
        const az = ((((p.z * s) % 2) + 2) % 2) - 1;
        s *= ratio;
        const rx = Math.abs(1 - 3 * Math.abs(ax));
        const ry = Math.abs(1 - 3 * Math.abs(ay));
        const rz = Math.abs(1 - 3 * Math.abs(az));
        const da = Math.max(rx, ry);
        const db = Math.max(ry, rz);
        const dc = Math.max(rz, rx);
        const c = (Math.min(da, Math.min(db, dc)) - 1.0) / s;
        if (c > d) d = c;
      }
      return d;
    }
    case 'apollonian': {
      let x = p.x;
      let y = p.y;
      let z = p.z;
      let scale = 1.0;
      const invScale = clamp(params.power, 1.05, 1.8);
      for (let i = 0; i < 6; i++) {
        x = -1.0 + 2.0 * (0.5 * x + 0.5 - Math.floor(0.5 * x + 0.5));
        y = -1.0 + 2.0 * (0.5 * y + 0.5 - Math.floor(0.5 * y + 0.5));
        z = -1.0 + 2.0 * (0.5 * z + 0.5 - Math.floor(0.5 * z + 0.5));
        const r2 = x * x + y * y + z * z;
        const k = invScale / Math.max(r2, 0.12);
        x *= k;
        y *= k;
        z *= k;
        scale *= k;
      }
      return (0.25 * Math.abs(y)) / Math.max(scale, 1e-5);
    }
    case 'kleinian': {
      let x = p.x;
      let y = p.y;
      let z = p.z;
      let dr = 1.0;
      const scale = -clamp(params.power, 1.8, 3.0);
      const fold = clamp(params.scale, 0.6, 1.5);
      for (let i = 0; i < 8; i++) {
        x = clamp(x, -fold, fold) * 2.0 - x;
        y = clamp(y, -fold, fold) * 2.0 - y;
        z = clamp(z, -fold, fold) * 2.0 - z;
        const r2 = x * x + y * y + z * z;
        if (r2 < 0.25) {
          x *= 4.0;
          y *= 4.0;
          z *= 4.0;
          dr *= 4.0;
        } else if (r2 < 1.0) {
          const inv = 1.0 / r2;
          x *= inv;
          y *= inv;
          z *= inv;
          dr *= inv;
        }
        x = x * scale + p.x;
        y = y * scale + p.y;
        z = z * scale + p.z;
        dr = dr * Math.abs(scale) + 1.0;
      }
      return Math.max(
        0,
        (Math.hypot(x, y, z) - Math.abs(scale - 1.0)) / Math.max(Math.abs(dr), 1e-5) -
          Math.pow(Math.abs(scale), -7),
      );
    }
  }
}

/**
 * Smoothly blends camera toward a target pose (used for Auto-Orbit handoff and smooth camera resets).
 */
export function blendCameraTowards(
  cam: CameraState,
  target: {pos: Vec3; yaw: number; pitch: number; roll?: number},
  lambda: number,
  rawDt: number,
): CameraState {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  return {
    pos: {
      x: damp(cam.pos.x, target.pos.x, lambda, dt),
      y: damp(cam.pos.y, target.pos.y, lambda, dt),
      z: damp(cam.pos.z, target.pos.z, lambda, dt),
    },
    yaw: dampAngle(cam.yaw, target.yaw, lambda, dt),
    pitch: damp(cam.pitch, target.pitch, lambda, dt),
    roll: damp(cam.roll, target.roll ?? 0, lambda, dt),
    vel: {
      x: damp(cam.vel.x, 0, lambda * 1.4, dt),
      y: damp(cam.vel.y, 0, lambda * 1.4, dt),
      z: damp(cam.vel.z, 0, lambda * 1.4, dt),
    },
    yawVel: damp(cam.yawVel, 0, lambda * 1.6, dt),
    pitchVel: damp(cam.pitchVel, 0, lambda * 1.6, dt),
    boostLevel: damp(cam.boostLevel, 0, lambda * 1.6, dt),
  };
}

export function stepFlightCamera(
  cam: CameraState,
  input: FlightInput,
  realmId: RealmId,
  params: FractalParams,
  rawDt: number,
): {camera: CameraState; surfaceDistance: number} {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const smoothness = clamp(input.smoothness ?? 0.65, 0, 1);

  // Higher smoothness lowers damping lambdas for a more weightless, cinematic cinema-drone glide
  const rotLambda = 16.5 - smoothness * 7.5; // 16.5 (snappy) .. 9.0 (buttery)
  const accelLambda = 9.5 - smoothness * 4.2; // 9.5 .. 5.3
  const decelLambda = 7.2 - smoothness * 3.6; // 7.2 .. 3.6

  // Damped angular velocity for buttery stick/arrow turning + silky pointer inertia
  const yawVel = damp(cam.yawVel, input.yawRate, rotLambda, dt);
  const pitchVel = damp(cam.pitchVel, input.pitchRate, rotLambda, dt);

  const yaw = cam.yaw + yawVel * dt + input.pointerYaw;
  const rawPitch = cam.pitch + pitchVel * dt + input.pointerPitch;
  const pitch = clamp(rawPitch, -1.35, 1.35);

  // Subtle camera roll banking into turns and lateral strafes
  const turnSignal = clamp(yawVel + (dt > 1e-4 ? input.pointerYaw / dt : 0) * 0.25, -2.5, 2.5);
  const targetRoll = clamp(-input.right * 0.065 - turnSignal * 0.042, -0.14, 0.14);
  const roll = damp(cam.roll, targetRoll, 6.2, dt);

  // Smooth boost envelope (0..1) so boost swells organically without jarring speed pops
  const targetBoost = clamp(input.boost, 0, 1);
  const boostLevel = damp(cam.boostLevel, targetBoost, 7.0, dt);

  const {forward, right} = getCameraBasis(yaw, pitch, 0);
  const currentDist = Math.max(0.05, estimateFractalDistance(cam.pos, realmId, params));
  // Speed automatically scales down near intricate fractal surfaces for surgical close-up exploration
  const proximityFactor = clamp(Math.pow(currentDist, 0.85) * 1.45, 0.15, 1.38);
  const moveSpeed = params.speed * proximityFactor * (1.0 + boostLevel * 1.25);

  // Normalize combined input vector when magnitude exceeds 1 so diagonals never fly faster than cardinals
  let inFwd = input.forward;
  let inRight = input.right;
  let inUp = input.up;
  const inMag = Math.hypot(inFwd, inRight, inUp);
  if (inMag > 1.0) {
    inFwd /= inMag;
    inRight /= inMag;
    inUp /= inMag;
  }

  const targetVx = (forward.x * inFwd + right.x * inRight) * moveSpeed;
  const targetVy = (forward.y * inFwd + inUp * 0.88) * moveSpeed;
  const targetVz = (forward.z * inFwd + right.z * inRight) * moveSpeed;

  const isAccelerating = inMag > 0.02;
  const velLambda = isAccelerating ? accelLambda : decelLambda;

  // Apply smooth dolly impulse (e.g., mouse wheel / trackpad scroll) along camera forward vector
  const dollySpeed = input.dollyImpulse * moveSpeed;
  const vel: Vec3 = {
    x: damp(cam.vel.x, targetVx, velLambda, dt) + forward.x * dollySpeed,
    y: damp(cam.vel.y, targetVy, velLambda, dt) + forward.y * dollySpeed,
    z: damp(cam.vel.z, targetVz, velLambda, dt) + forward.z * dollySpeed,
  };

  let nextPos: Vec3 = {
    x: cam.pos.x + vel.x * dt,
    y: cam.pos.y + vel.y * dt,
    z: cam.pos.z + vel.z * dt,
  };

  // Soft elastic bounding sphere keep-in so the camera stays within the scenic fractal zone
  const radius = vecLength(nextPos);
  if (radius > 7.5) {
    const k = 7.5 / radius;
    nextPos = {x: nextPos.x * k, y: nextPos.y * k, z: nextPos.z * k};
    const nx = nextPos.x / 7.5;
    const ny = nextPos.y / 7.5;
    const nz = nextPos.z / 7.5;
    const outward = vel.x * nx + vel.y * ny + vel.z * nz;
    if (outward > 0) {
      vel.x -= nx * outward;
      vel.y -= ny * outward;
      vel.z -= nz * outward;
    }
  }

  // Silky surface sliding: deflect inward velocity tangent to the fractal surface instead of chattering
  let nextDist = estimateFractalDistance(nextPos, realmId, params);
  const minClearance = 0.095;
  if (nextDist < minClearance) {
    const eps = 0.014;
    const gx =
      estimateFractalDistance({x: nextPos.x + eps, y: nextPos.y, z: nextPos.z}, realmId, params) -
      estimateFractalDistance({x: nextPos.x - eps, y: nextPos.y, z: nextPos.z}, realmId, params);
    const gy =
      estimateFractalDistance({x: nextPos.x, y: nextPos.y + eps, z: nextPos.z}, realmId, params) -
      estimateFractalDistance({x: nextPos.x, y: nextPos.y - eps, z: nextPos.z}, realmId, params);
    const gz =
      estimateFractalDistance({x: nextPos.x, y: nextPos.y, z: nextPos.z + eps}, realmId, params) -
      estimateFractalDistance({x: nextPos.x, y: nextPos.y, z: nextPos.z - eps}, realmId, params);
    const glen = Math.hypot(gx, gy, gz);
    if (glen > 1e-5) {
      const nx = gx / glen;
      const ny = gy / glen;
      const nz = gz / glen;
      const push = minClearance - nextDist + 0.008;
      nextPos = {
        x: nextPos.x + nx * push,
        y: nextPos.y + ny * push,
        z: nextPos.z + nz * push,
      };
      // Remove only the inward velocity component so flight slides smoothly along the fractal wall
      const vn = vel.x * nx + vel.y * ny + vel.z * nz;
      if (vn < 0) {
        vel.x -= nx * vn;
        vel.y -= ny * vn;
        vel.z -= nz * vn;
      }
      nextDist = estimateFractalDistance(nextPos, realmId, params);
    } else {
      nextPos = {...cam.pos};
      vel.x *= 0.5;
      vel.y *= 0.5;
      vel.z *= 0.5;
      nextDist = currentDist;
    }
  }

  return {
    camera: {
      pos: nextPos,
      yaw,
      pitch,
      roll,
      vel,
      yawVel,
      pitchVel,
      boostLevel,
    },
    surfaceDistance: Math.max(0, nextDist),
  };
}

export function computeOrbitCamera(
  timeSeconds: number,
  radius: number,
  height: number,
  target: Vec3,
): {pos: Vec3; yaw: number; pitch: number} {
  const angle = timeSeconds * 0.16;
  const bob = Math.sin(timeSeconds * 0.35) * 0.14;
  const pos: Vec3 = {
    x: target.x + Math.sin(angle) * radius,
    y: target.y + height + bob,
    z: target.z + Math.cos(angle) * radius,
  };
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const dz = target.z - pos.z;
  const horiz = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, -dz);
  const pitch = Math.atan2(dy, Math.max(horiz, 1e-5));
  return {pos, yaw, pitch};
}

export function formatCoord(value: number): string {
  const rounded = Math.abs(value) < 0.005 ? 0 : value;
  const sign = rounded < 0 ? '-' : '+';
  return `${sign}${Math.abs(rounded).toFixed(2)}`;
}

export interface SurfaceRaycastHit {
  hit: boolean;
  distance: number;
  point: Vec3;
}

/**
 * Casts a ray from normalized screen coordinates (normX, normY in [0, 1], origin top-left)
 * through the exact WebGL camera projection (fov = 1.25) and marches against the realm SDF.
 * Used for tap-to-focus cinema lens pulling.
 */
export function raycastFractalSurface(
  cam: {pos: Vec3; yaw: number; pitch: number; roll?: number},
  normX: number,
  normY: number,
  viewportWidth: number,
  viewportHeight: number,
  realmId: RealmId,
  params: FractalParams,
): SurfaceRaycastHit {
  const w = Math.max(1, viewportWidth);
  const h = Math.max(1, viewportHeight);
  const minRes = Math.min(w, h);
  const fragX = clamp(normX, 0, 1) * w;
  // Flip Y to match GLSL bottom-left gl_FragCoord convention
  const fragY = (1 - clamp(normY, 0, 1)) * h;
  const uvX = (fragX - 0.5 * w) / minRes;
  const uvY = (fragY - 0.5 * h) / minRes;

  const {forward, right, up} = getCameraBasis(cam.yaw, cam.pitch, cam.roll ?? 0);
  const fov = 1.25;
  let rdx = forward.x * fov + right.x * uvX + up.x * uvY;
  let rdy = forward.y * fov + right.y * uvX + up.y * uvY;
  let rdz = forward.z * fov + right.z * uvX + up.z * uvY;
  const rdLen = Math.hypot(rdx, rdy, rdz) || 1;
  rdx /= rdLen;
  rdy /= rdLen;
  rdz /= rdLen;

  const FAR_DIST = 11.5;
  let t = 0.02;
  let maxDist = FAR_DIST;

  // Match GLSL bounding sphere skip for bounded realms (Mandelbulb & Menger)
  if (realmId === 'mandelbulb' || realmId === 'menger') {
    const b = cam.pos.x * rdx + cam.pos.y * rdy + cam.pos.z * rdz;
    const c = cam.pos.x * cam.pos.x + cam.pos.y * cam.pos.y + cam.pos.z * cam.pos.z - 2.08 * 2.08;
    const disc = b * b - c;
    if (disc < 0) {
      return {
        hit: false,
        distance: FAR_DIST,
        point: {
          x: cam.pos.x + rdx * FAR_DIST,
          y: cam.pos.y + rdy * FAR_DIST,
          z: cam.pos.z + rdz * FAR_DIST,
        },
      };
    }
    const sqrtDisc = Math.sqrt(disc);
    t = Math.max(0.02, -b - sqrtDisc);
    maxDist = Math.min(FAR_DIST, -b + sqrtDisc);
  }

  for (let i = 0; i < 84; i++) {
    const px = cam.pos.x + rdx * t;
    const py = cam.pos.y + rdy * t;
    const pz = cam.pos.z + rdz * t;
    const d = estimateFractalDistance({x: px, y: py, z: pz}, realmId, params);
    const eps = Math.max(0.0025, t * 0.0022);
    if (d < eps) {
      return {
        hit: true,
        distance: t,
        point: {x: px, y: py, z: pz},
      };
    }
    t += Math.max(d * 0.9, 0.002);
    if (t > maxDist) break;
  }

  return {
    hit: false,
    distance: FAR_DIST,
    point: {
      x: cam.pos.x + rdx * FAR_DIST,
      y: cam.pos.y + rdy * FAR_DIST,
      z: cam.pos.z + rdz * FAR_DIST,
    },
  };
}

