import type {FractalParams, RealmId, Vec3} from './realms';

export interface CameraState {
  pos: Vec3;
  yaw: number;
  pitch: number;
  vel: Vec3;
}

export interface FlightInput {
  forward: number;
  right: number;
  up: number;
  yawDelta: number;
  pitchDelta: number;
  boost: boolean;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function vecLength(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function getCameraBasis(yaw: number, pitch: number): {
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
  const right: Vec3 = {
    x: cosY,
    y: 0,
    z: sinY,
  };
  const up: Vec3 = {
    x: -sinY * sinP,
    y: cosP,
    z: cosY * sinP,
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

export function stepFlightCamera(
  cam: CameraState,
  input: FlightInput,
  realmId: RealmId,
  params: FractalParams,
  rawDt: number,
): {camera: CameraState; surfaceDistance: number} {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const yaw = cam.yaw + input.yawDelta * dt;
  const pitch = clamp(cam.pitch + input.pitchDelta * dt, -1.35, 1.35);

  const {forward, right} = getCameraBasis(yaw, pitch);
  const currentDist = Math.max(0.05, estimateFractalDistance(cam.pos, realmId, params));
  // Speed automatically adapts near intricate fractal surfaces for graceful precision flight
  const proximityFactor = clamp(currentDist * 1.4, 0.16, 1.35);
  const moveSpeed = params.speed * proximityFactor * (input.boost ? 2.15 : 1.0);

  const targetVx = (forward.x * input.forward + right.x * input.right) * moveSpeed;
  const targetVy = (forward.y * input.forward + input.up * 0.85) * moveSpeed;
  const targetVz = (forward.z * input.forward + right.z * input.right) * moveSpeed;

  const vel: Vec3 = {
    x: damp(cam.vel.x, targetVx, 7.5, dt),
    y: damp(cam.vel.y, targetVy, 7.5, dt),
    z: damp(cam.vel.z, targetVz, 7.5, dt),
  };

  let nextPos: Vec3 = {
    x: cam.pos.x + vel.x * dt,
    y: cam.pos.y + vel.y * dt,
    z: cam.pos.z + vel.z * dt,
  };

  // Soft bounding sphere keep-in so the user stays within the scenic fractal zone
  const radius = vecLength(nextPos);
  if (radius > 7.5) {
    const k = 7.5 / radius;
    nextPos = {x: nextPos.x * k, y: nextPos.y * k, z: nextPos.z * k};
  }

  // Prevent clipping inside solid fractal geometry via gradient repulsion
  let nextDist = estimateFractalDistance(nextPos, realmId, params);
  const minClearance = 0.09;
  if (nextDist < minClearance) {
    const eps = 0.015;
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
      const push = minClearance - nextDist + 0.01;
      nextPos = {
        x: nextPos.x + (gx / glen) * push,
        y: nextPos.y + (gy / glen) * push,
        z: nextPos.z + (gz / glen) * push,
      };
      nextDist = estimateFractalDistance(nextPos, realmId, params);
    } else {
      nextPos = {...cam.pos};
      nextDist = currentDist;
    }
  }

  return {
    camera: {pos: nextPos, yaw, pitch, vel},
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
