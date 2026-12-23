import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  createDepthPrepassShaderSource,
  createFragmentShaderSource,
  createPresentShaderSource,
  DEPTH_DILATE_FRAGMENT_SHADER_SOURCE,
} from './shaders';

function mandelbulbTrigPow8(px: number, py: number, pz: number) {
  let zx = px;
  let zy = py;
  let zz = pz;
  let dr = 1.0;
  let r = 0.0;
  let trap = 1e6;

  for (let i = 0; i < 8; i++) {
    r = Math.hypot(zx, zy, zz);
    if (r > 2.2) break;
    const safeR = Math.max(r, 1e-5);
    let theta = Math.acos(Math.max(-1, Math.min(1, zy / safeR)));
    let phi = Math.atan2(zz, zx);
    const zrMinus1 = Math.pow(safeR, 7.0);
    dr = zrMinus1 * 8.0 * dr + 1.0;
    const zr = zrMinus1 * safeR;
    theta *= 8.0;
    phi *= 8.0;
    const sinT = Math.sin(theta);
    zx = zr * sinT * Math.cos(phi) + px;
    zy = zr * Math.cos(theta) + py;
    zz = zr * sinT * Math.sin(phi) + pz;
    trap = Math.min(trap, zx * zx + zy * zy + zz * zz);
  }
  r = Math.hypot(zx, zy, zz);
  const dist = (0.5 * Math.log(Math.max(r, 1e-4)) * r) / Math.max(dr, 1e-4);
  const outTrap = Math.max(0, Math.min(1, 1.0 - Math.exp(-trap * 1.15)));
  return {dist, trap: outTrap};
}

function mandelbulbAlgebraicPow8(px: number, py: number, pz: number) {
  let zx = px;
  let zy = py;
  let zz = pz;
  let dr = 1.0;
  let r2 = zx * zx + zy * zy + zz * zz;
  let trap = 1e6;

  for (let i = 0; i < 8; i++) {
    if (r2 > 4.84) break;
    const r = Math.sqrt(Math.max(r2, 1e-10));
    const r4 = r2 * r2;
    dr = 8.0 * r4 * r2 * r * dr + 1.0;

    const y = zy;
    const y2 = y * y;
    const xz2 = zx * zx + zz * zz;

    if (xz2 > 1e-12) {
      const invS = 1.0 / Math.sqrt(xz2);
      const s = xz2 * invS;
      const b2 = y2 - xz2;
      const c4 = b2 * b2 - 4.0 * y2 * xz2;
      const s4Sq = 16.0 * y2 * xz2 * b2 * b2;
      const r8Cos8t = c4 * c4 - s4Sq;
      const r8Sin8t = s * 8.0 * y * b2 * c4;

      const cx = zx * invS;
      const cz = zz * invS;
      const c2x = cx * cx - cz * cz;
      const c2z = 2.0 * cx * cz;
      const c4x = c2x * c2x - c2z * c2z;
      const c4z = 2.0 * c2x * c2z;
      const c8x = c4x * c4x - c4z * c4z;
      const c8z = 2.0 * c4x * c4z;

      zx = r8Sin8t * c8x + px;
      zy = r8Cos8t + py;
      zz = r8Sin8t * c8z + pz;
    } else {
      const r8 = r4 * r4;
      zx = px;
      zy = r8 + py;
      zz = pz;
    }

    r2 = zx * zx + zy * zy + zz * zz;
    trap = Math.min(trap, r2);
  }
  const rEnd = Math.sqrt(Math.max(r2, 1e-8));
  const dist = (0.5 * Math.log(Math.max(rEnd, 1e-4)) * rEnd) / Math.max(dr, 1e-4);
  const outTrap = Math.max(0, Math.min(1, 1.0 - Math.exp(-trap * 1.15)));
  return {dist, trap: outTrap};
}

describe('shader optimizations & algebraic math', () => {
  it('matches trigonometric power-8 Mandelbulb distance and orbit trap', () => {
    const samples: [number, number, number][] = [
      [0.32, 0.41, -0.27],
      [-0.65, 0.22, 0.54],
      [0.85, -0.35, -0.42],
      [0.0, 0.55, 0.0],
      [0.0, -0.78, 0.0],
      [0.72, 0.0, -0.68],
      [1.15, 0.35, 0.22],
      [-0.18, -0.45, 0.91],
    ];

    for (const [x, y, z] of samples) {
      const ref = mandelbulbTrigPow8(x, y, z);
      const alg = mandelbulbAlgebraicPow8(x, y, z);
      assert.ok(
        Math.abs(ref.dist - alg.dist) < 1e-5,
        `dist mismatch at (${x},${y},${z}): ref=${ref.dist} alg=${alg.dist}`,
      );
      assert.ok(
        Math.abs(ref.trap - alg.trap) < 1e-5,
        `trap mismatch at (${x},${y},${z}): ref=${ref.trap} alg=${alg.trap}`,
      );
    }
  });

  it('emits compile-time capability defines and removes legacy runtime uniforms', () => {
    const hwHdr = createFragmentShaderSource(0, 2, {isSoftwareGl: false, useHdrFallback: false});
    const swFallback = createFragmentShaderSource(3, 1, {isSoftwareGl: true, useHdrFallback: true});

    assert.match(hwHdr, /#define REALM_ID 0/);
    assert.match(hwHdr, /#define MATERIAL_ID 2/);
    assert.match(hwHdr, /#define IS_SOFTWARE_GL 0/);
    assert.match(hwHdr, /#define USE_HDR_FALLBACK 0/);

    assert.match(swFallback, /#define REALM_ID 3/);
    assert.match(swFallback, /#define MATERIAL_ID 1/);
    assert.match(swFallback, /#define IS_SOFTWARE_GL 1/);
    assert.match(swFallback, /#define USE_HDR_FALLBACK 1/);

    for (const src of [hwHdr, swFallback]) {
      assert.doesNotMatch(src, /uniform\s+int\s+uSoftShadow/);
      assert.doesNotMatch(src, /uniform\s+int\s+uUseHdrFallback/);
      assert.doesNotMatch(src, /uniform\s+vec2\s+uDepthInvRes/);
      assert.match(src, /uniform\s+vec2\s+uDepthUvMax/);
      assert.match(src, /mapDistWithTrap\(/);
      assert.match(src, /getSkyColor\(rd,\s*sunDir,\s*pal,\s*false\)/);
      assert.match(src, /getSkyColor\(rd,\s*sunDir,\s*pal,\s*true\)/);
      assert.match(src, /grad = vec3\(hx - h0, hy - h0, hz - h0\) \/ max\(bumpEps, 1e-5\);/);
      assert.match(src, /uniform\s+float\s+uDiveMix;/);
      assert.match(src, /uniform\s+float\s+uDiveCrossfade;/);
      assert.match(src, /uniform\s+float\s+uPatina;/);
      assert.doesNotMatch(src, /bumpEps \* bumpEps/);
    }
  });

  it('specializes present and depth shaders cleanly', () => {
    const presentHdr = createPresentShaderSource(false);
    const presentFallback = createPresentShaderSource(true);
    assert.match(presentHdr, /#define USE_HDR_FALLBACK 0/);
    assert.match(presentFallback, /#define USE_HDR_FALLBACK 1/);
    assert.doesNotMatch(presentHdr, /uniform\s+int\s+uUseHdrFallback/);
    assert.doesNotMatch(presentFallback, /uniform\s+int\s+uUseHdrFallback/);

    const depth = createDepthPrepassShaderSource(1);
    assert.match(depth, /#define REALM_ID 1/);
    assert.match(DEPTH_DILATE_FRAGMENT_SHADER_SOURCE, /uniform sampler2D uRawDepthTex;/);
    assert.match(DEPTH_DILATE_FRAGMENT_SHADER_SOURCE, /uniform vec2 uRawUvMax;/);
  });
});
