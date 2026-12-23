export const VERTEX_SHADER_SOURCE = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2(3.0, -1.0),
  vec2(-1.0, 3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Shared analytical SDF geometry & single-pass orbit traps compiled cleanly per realm
const SHARED_SDF_GLSL = `
uniform float uDiveMix;
uniform float uDivePhase;
uniform float uDiveZoom;
uniform float uDiveOctaves;
uniform vec3 uDiveAnchor;

float gDivePhase = 0.0;
float gDiveZoom = 1.0;
float gDiveOctaves = 8.0;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Ray-sphere intersection centered at origin; returns (tNear, tFar), with tFar < 0.0 on miss.
vec2 intersectBoundingSphere(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

#if REALM_ID == 0
// --- Mandelbulb Abyss ---
// Algebraic power-8 expansion (Y-up spherical convention): replaces acos/atan/pow/sin/cos
// with pure multiplies/adds + 1 inversesqrt per iteration for identical geometry at 3-5x speed.
float mandelbulbDistPow8(vec3 p, out float outTrap, bool wantTrap) {
  vec3 z = p;
  float dr = 1.0;
  float r2 = dot(z, z);
  float trap = 1e6;

  for (int i = 0; i < 8; i++) {
    if (r2 > 4.84) break;
    float r = sqrt(max(r2, 1e-10));
    float r4 = r2 * r2;
    dr = 8.0 * r4 * r2 * r * dr + 1.0;

    float y = z.y;
    float y2 = y * y;
    float xz2 = z.x * z.x + z.z * z.z;

    if (xz2 > 1e-12) {
      float invS = inversesqrt(xz2);
      float s = xz2 * invS;
      float b2 = y2 - xz2;
      float c4 = b2 * b2 - 4.0 * y2 * xz2;
      float s4Sq = 16.0 * y2 * xz2 * b2 * b2;
      float r8Cos8t = c4 * c4 - s4Sq;
      float r8Sin8t = s * 8.0 * y * b2 * c4;

      float cx = z.x * invS;
      float cz = z.z * invS;
      float c2x = cx * cx - cz * cz;
      float c2z = 2.0 * cx * cz;
      float c4x = c2x * c2x - c2z * c2z;
      float c4z = 2.0 * c2x * c2z;
      float c8x = c4x * c4x - c4z * c4z;
      float c8z = 2.0 * c4x * c4z;

      z = vec3(r8Sin8t * c8x, r8Cos8t, r8Sin8t * c8z) + p;
    } else {
      float r8 = r4 * r4;
      z = vec3(0.0, r8, 0.0) + p;
    }

    r2 = dot(z, z);
    if (wantTrap) {
      trap = min(trap, r2);
    }
  }
  outTrap = wantTrap ? clamp(1.0 - exp(-trap * 1.15), 0.0, 1.0) : 0.0;
  float rEnd = sqrt(max(r2, 1e-8));
  return 0.5 * log(max(rEnd, 1e-4)) * rEnd / max(dr, 1e-4);
}

float mandelbulbDistGeneral(vec3 p, out float outTrap, bool wantTrap) {
  vec3 z = p;
  float dr = 1.0;
  float r = 0.0;
  float trap = 1e6;
  float power = clamp(uPower, 2.5, 14.0);
  float twist = (uScale - 1.0) * 0.45;

  float maxOct = uDiveMix > 0.001 ? clamp(gDiveOctaves, 2.5, 8.0) : 8.0;
  int fullOct = int(floor(maxOct));
  float fracOct = fract(maxOct);
  int loopEnd = min(8, fullOct + (fracOct > 0.002 ? 1 : 0));
  float dPrev = 0.0;
  float trapPrev = 0.0;
  bool hasPrev = false;

  for (int i = 0; i < 8; i++) {
    if (i >= loopEnd) break;
    r = length(z);
    if (r > 2.2) break;
    if (i == fullOct && fracOct > 0.002) {
      dPrev = 0.5 * log(max(r, 1e-4)) * r / max(dr, 1e-4);
      trapPrev = wantTrap ? clamp(1.0 - exp(-trap * 1.15), 0.0, 1.0) : 0.0;
      hasPrev = true;
    }
    float safeR = max(r, 1e-5);
    float theta = acos(clamp(z.y / safeR, -1.0, 1.0));
    float phi = atan(z.z, z.x) + twist * float(i) * 0.12;
    float zrMinus1 = pow(safeR, power - 1.0);
    dr = zrMinus1 * power * dr + 1.0;
    float zr = zrMinus1 * safeR;
    theta *= power;
    phi *= power;

    float sinT = sin(theta);
    z = zr * vec3(sinT * cos(phi), cos(theta), sinT * sin(phi)) + p;
    if (wantTrap) {
      trap = min(trap, dot(z, z));
    }
  }
  float rEnd = length(z);
  float dCurr = 0.5 * log(max(rEnd, 1e-4)) * rEnd / max(dr, 1e-4);
  float trapCurr = wantTrap ? clamp(1.0 - exp(-trap * 1.15), 0.0, 1.0) : 0.0;
  if (hasPrev) {
    outTrap = mix(trapPrev, trapCurr, fracOct);
    return mix(dPrev, dCurr, fracOct);
  }
  outTrap = trapCurr;
  return dCurr;
}

float mapDist(vec3 p) {
  float unusedTrap;
  if (uDiveMix > 0.001) {
    float zoom = mix(1.0, max(gDiveZoom, 1e-4), uDiveMix);
    vec3 evalP = mix(p, uDiveAnchor + (p - uDiveAnchor) * gDiveZoom, uDiveMix);
    if (gDiveOctaves >= 7.99 && abs(uPower - 8.0) < 0.002 && abs(uScale - 1.0) < 0.002) {
      return mandelbulbDistPow8(evalP, unusedTrap, false) / zoom;
    }
    return mandelbulbDistGeneral(evalP, unusedTrap, false) / zoom;
  }
  if (abs(uPower - 8.0) < 0.002 && abs(uScale - 1.0) < 0.002) {
    return mandelbulbDistPow8(p, unusedTrap, false);
  }
  return mandelbulbDistGeneral(p, unusedTrap, false);
}

float mapDistWithTrap(vec3 p, out float trap) {
  if (uDiveMix > 0.001) {
    float zoom = mix(1.0, max(gDiveZoom, 1e-4), uDiveMix);
    vec3 evalP = mix(p, uDiveAnchor + (p - uDiveAnchor) * gDiveZoom, uDiveMix);
    if (gDiveOctaves >= 7.99 && abs(uPower - 8.0) < 0.002 && abs(uScale - 1.0) < 0.002) {
      return mandelbulbDistPow8(evalP, trap, true) / zoom;
    }
    return mandelbulbDistGeneral(evalP, trap, true) / zoom;
  }
  if (abs(uPower - 8.0) < 0.002 && abs(uScale - 1.0) < 0.002) {
    return mandelbulbDistPow8(p, trap, true);
  }
  return mandelbulbDistGeneral(p, trap, true);
}

#elif REALM_ID == 1
// --- Menger Cathedral ---
float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float mengerEval(vec3 p, out float outTrap, bool wantTrap) {
  vec3 q = p;
  float twist = (uScale - 1.0) * 0.55;
  if (abs(twist) > 0.0005) {
    q.xz *= rot2(twist * q.y * 0.45);
  }
  float ratio = clamp(uPower, 2.2, 3.8);

  if (uDiveMix < 0.001) {
    float d = sdBox(q, vec3(1.12));
    float s = 1.0;
    float trap = 1.0;

    for (int m = 0; m < 5; m++) {
      vec3 a = mod(q * s, 2.0) - 1.0;
      s *= ratio;
      vec3 r = abs(1.0 - 3.0 * abs(a));
      float da = max(r.x, r.y);
      float db = max(r.y, r.z);
      float dc = max(r.z, r.x);
      float c = (min(da, min(db, dc)) - 1.0) / s;
      if (c > d) {
        d = c;
        if (wantTrap) {
          trap = min(trap, float(m) * 0.22 + length(a) * 0.25);
        }
      }
    }
    outTrap = wantTrap ? clamp(trap, 0.0, 1.0) : 0.0;
    return d;
  }

  float ph = fract(gDivePhase);
  float s = mix(1.0, pow(ratio, -ph), uDiveMix);
  float dCore = -1e4;
  float c0 = 0.0;
  float c5 = 0.0;
  float trap = 1.0;
  float trap0 = 1.0;
  float trap5 = 1.0;

  for (int m = 0; m < 6; m++) {
    vec3 a = mod(q * s, 2.0) - 1.0;
    s *= ratio;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;
    float mTrap = max(0.0, float(m) - ph * uDiveMix) * 0.22 + length(a) * 0.25;
    if (m == 0) {
      c0 = c;
      trap0 = mTrap;
    } else if (m == 5) {
      c5 = c;
      trap5 = mTrap;
    } else if (c > dCore) {
      dCore = c;
      if (wantTrap) {
        trap = min(trap, mTrap);
      }
    }
  }

  float dRoot = mix(sdBox(q, vec3(1.12)), -1e4, uDiveMix);
  float dBase = max(dRoot, dCore);
  float w0 = mix(1.0, 1.0 - ph, uDiveMix);
  float w5 = uDiveMix * ph;
  float dWith0 = max(dBase, c0);
  float d1 = mix(dBase, dWith0, w0);
  float dWith5 = max(d1, c5);
  float d = mix(d1, dWith5, w5);

  if (wantTrap) {
    float t0 = c0 > dBase ? min(trap, trap0) : trap;
    float t1 = mix(trap, t0, w0);
    float t5 = c5 > d1 ? min(t1, trap5) : t1;
    outTrap = clamp(mix(t1, t5, w5), 0.0, 1.0);
  } else {
    outTrap = 0.0;
  }
  return d;
}

float mapDist(vec3 p) {
  float unusedTrap;
  return mengerEval(p, unusedTrap, false);
}

float mapDistWithTrap(vec3 p, out float trap) {
  return mengerEval(p, trap, true);
}

#elif REALM_ID == 2
// --- Apollonian Spires ---
float apollonianEval(vec3 p, out float outTrap, bool wantTrap) {
  vec3 q = p;
  if (uDiveMix > 0.001) {
    q.z -= 2.0 * fract(gDivePhase) * uDiveMix;
  }
  float scale = 1.0;
  float trap = 1e6;
  float invScale = clamp(uPower, 1.05, 1.75);
  float foldBias = clamp(uScale, 0.55, 1.65);

  float dCam = length(p - uCamPos);
  float targetOct = uDiveMix > 0.001
    ? mix(7.0, mix(5.35, 7.0, smoothstep(5.4, 1.4, dCam)), uDiveMix)
    : 7.0;
  int fullOct = int(floor(targetOct));
  float fracOct = fract(targetOct);
  int loopEnd = min(7, fullOct + (fracOct > 0.002 ? 1 : 0));
  float dPrev = 0.0;
  float trapPrev = 0.0;
  bool hasPrev = false;

  for (int i = 0; i < 7; i++) {
    if (i >= loopEnd) break;
    if (i == fullOct && fracOct > 0.002) {
      dPrev = 0.24 * abs(q.y) / max(scale, 1e-4);
      trapPrev = wantTrap ? clamp(trap * 0.8, 0.0, 1.0) : 0.0;
      hasPrev = true;
    }
    q = -1.0 + 2.0 * fract(0.5 * q + 0.5);
    q *= foldBias;
    float r2 = dot(q, q);
    if (wantTrap) {
      trap = min(trap, r2);
    }
    float k = invScale / max(r2, 0.14);
    q *= k;
    scale *= k * foldBias;
  }
  float dCurr = 0.24 * abs(q.y) / max(scale, 1e-4);
  float trapCurr = wantTrap ? clamp(trap * 0.8, 0.0, 1.0) : 0.0;
  if (hasPrev) {
    outTrap = mix(trapPrev, trapCurr, fracOct);
    return mix(dPrev, dCurr, fracOct);
  }
  outTrap = trapCurr;
  return dCurr;
}

float mapDist(vec3 p) {
  float unusedTrap;
  return apollonianEval(p, unusedTrap, false);
}

float mapDistWithTrap(vec3 p, out float trap) {
  return apollonianEval(p, trap, true);
}

#else
// --- Kleinian Canyon ---
float kleinianEval(vec3 p, out float outTrap, bool wantTrap) {
  float zoom = uDiveMix > 0.001 ? mix(1.0, max(gDiveZoom, 1e-4), uDiveMix) : 1.0;
  vec3 evalP = uDiveMix > 0.001 ? mix(p, uDiveAnchor + (p - uDiveAnchor) * gDiveZoom, uDiveMix) : p;
  vec3 z = evalP;
  float dr = 1.0;
  float trap = 1e6;
  float boxScale = -clamp(uPower, 1.8, 3.0);
  float absBoxScale = abs(boxScale);
  float foldLimit = clamp(uScale, 0.6, 1.5);

  float maxOct = uDiveMix > 0.001 ? clamp(gDiveOctaves, 3.5, 8.0) : 8.0;
  int fullOct = int(floor(maxOct));
  float fracOct = fract(maxOct);
  int loopEnd = min(8, fullOct + (fracOct > 0.002 ? 1 : 0));
  float dPrev = 0.0;
  float trapPrev = 0.0;
  bool hasPrev = false;

  for (int i = 0; i < 8; i++) {
    if (i >= loopEnd) break;
    if (i == fullOct && fracOct > 0.002) {
      dPrev = max(
        (length(z) - abs(boxScale - 1.0)) / max(abs(dr), 1e-4) - pow(absBoxScale, -float(max(i - 1, 0))),
        0.0
      );
      trapPrev = wantTrap ? clamp(sqrt(trap) * 0.45, 0.0, 1.0) : 0.0;
      hasPrev = true;
    }
    z = clamp(z, -foldLimit, foldLimit) * 2.0 - z;
    float r2 = dot(z, z);
    if (wantTrap) {
      trap = min(trap, r2);
    }
    if (r2 < 0.25) {
      z *= 4.0;
      dr *= 4.0;
    } else if (r2 < 1.0) {
      float inv = 1.0 / r2;
      z *= inv;
      dr *= inv;
    }
    z = z * boxScale + evalP;
    dr = dr * absBoxScale + 1.0;
  }
  float dCurr = max(
    (length(z) - abs(boxScale - 1.0)) / max(abs(dr), 1e-4) - pow(absBoxScale, -float(max(loopEnd - 1, 0))),
    0.0
  );
  float trapCurr = wantTrap ? clamp(sqrt(trap) * 0.45, 0.0, 1.0) : 0.0;
  float rawDist = hasPrev ? mix(dPrev, dCurr, fracOct) : dCurr;
  outTrap = hasPrev ? mix(trapPrev, trapCurr, fracOct) : trapCurr;
  return rawDist / zoom;
}

float mapDist(vec3 p) {
  float unusedTrap;
  return kleinianEval(p, unusedTrap, false);
}

float mapDistWithTrap(vec3 p, out float trap) {
  return kleinianEval(p, trap, true);
}
#endif
`;

// Pass 1a: Conservative Quarter-Resolution Cone-Marching Depth Pre-Pass (16-bit RG depth encoding)
const DEPTH_PREPASS_BODY = `precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uPower;
uniform float uScale;
uniform int uMaxSteps;

${SHARED_SDF_GLSL}

void main() {
  gDivePhase = uDivePhase;
  gDiveZoom = uDiveZoom;
  gDiveOctaves = uDiveOctaves;

  vec2 fragCoord = vUv * uResolution;
  float minRes = min(uResolution.x, uResolution.y);
  vec2 uv = (fragCoord - 0.5 * uResolution) / minRes;

  float fov = 1.25;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamForward * fov + uCamRight * uv.x + uCamUp * uv.y);

  const float FAR_DIST = 11.5;
  float t = 0.0;
  float maxDist = FAR_DIST;
  bool shouldMarch = true;

  #if REALM_ID == 0 || REALM_ID == 1
  if (uDiveMix < 0.001) {
    vec2 bHit = intersectBoundingSphere(ro, rd, 2.05);
    if (bHit.y < 0.0) {
      shouldMarch = false;
      t = FAR_DIST;
    } else {
      t = max(0.0, bHit.x);
      maxDist = min(maxDist, bHit.y);
    }
  }
  #endif

  // Widened cone radius + strictly conservative stepping guarantees beam-front termination before thin spires
  float coneRadius = 1.75 / max(minRes, 1.0);
  if (shouldMarch) {
    bool hit = false;
    for (int i = 0; i < 64; i++) {
      if (i >= uMaxSteps) break;
      float d = mapDist(ro + rd * t);
      float eps = max(0.01, t * coneRadius);
      if (d < eps) {
        hit = true;
        break;
      }
      t += d * 0.95;
      if (t >= maxDist) break;
    }
    if (!hit && t >= maxDist) {
      t = FAR_DIST;
    }
  }

  // Encode normalized ray distance into 16 bits across RG channels (universally supported RGBA8)
  float normT = clamp(t / FAR_DIST, 0.0, 1.0);
  float hi = floor(normT * 255.0) / 255.0;
  float lo = fract(normT * 255.0);
  outColor = vec4(hi, lo, 0.0, 1.0);
}
`;

// Pass 1b: Tiny Quarter-Resolution 3x3 Minimum Depth Dilation (replaces 9x fetches per full-res pixel with 1)
export const DEPTH_DILATE_FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uRawDepthTex;
uniform vec2 uRawInvRes;
uniform vec2 uRawUvScale;
uniform vec2 uRawUvMax;

float decodeRG(vec2 rg) {
  return rg.r + rg.g / 255.0;
}

void main() {
  vec2 base = vUv * uRawUvScale;
  vec2 stepUv = uRawInvRes * 1.15;
  float minD = 1.0;
  vec2 bestRG = vec2(1.0, 1.0);

  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 suv = clamp(base + vec2(float(x), float(y)) * stepUv, vec2(0.0), uRawUvMax);
      vec2 rg = texture(uRawDepthTex, suv).rg;
      float d = decodeRG(rg);
      if (d < minD) {
        minD = d;
        bestRG = rg;
      }
    }
  }
  outColor = vec4(bestRG, 0.0, 1.0);
}
`;

// Pass 2: Compile-Time Specialized Linear PBR + Single-Pass Trap + Reused Noise + Sky Fast Path
const MAIN_FRAGMENT_BODY = `precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uPower;
uniform float uScale;
uniform float uFog;
uniform int uMaxSteps;
uniform vec3 uSunDir;
uniform float uKeyIntensity;
uniform float uAoStrength;
uniform float uSpecular;
uniform float uTextureStrength;
uniform float uPatina;
uniform vec3 uColorShadow;
uniform vec3 uColorMid;
uniform vec3 uColorHighlight;
uniform vec3 uColorSky;

// Multi-pass Pre-Dilated Depth Pre-Pass, Progressive Supersampling & Macro DoF uniforms
uniform sampler2D uDepthTex;
uniform vec2 uDepthUvScale;
uniform vec2 uDepthUvMax;
uniform int uUseDepthPrepass;
uniform sampler2D uPrevAccum;
uniform vec2 uAccumUvScale;
uniform vec2 uAccumUvMax;
uniform float uBlendWeight;
uniform int uSampleIndex;
uniform vec2 uJitter;
uniform vec2 uApertureOffset;
uniform float uDofAperture;
uniform float uFocusDist;
uniform float uDiveCrossfade;
uniform float uDiveNextZoom;
uniform float uDiveNextOctaves;

${SHARED_SDF_GLSL}

const float PI = 3.14159265359;
const float FAR_DIST = 11.5;

struct PaletteLinear {
  vec3 shadow;
  vec3 mid;
  vec3 highlight;
  vec3 sky;
};

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

// Compile-time HDR encoding specialization (zero runtime branching)
vec3 encodeAccum(vec3 lin) {
  #if USE_HDR_FALLBACK == 0
  return lin;
  #else
  vec3 safe = max(lin, vec3(0.0));
  return safe / (vec3(1.0) + safe);
  #endif
}

vec3 decodeAccum(vec3 enc) {
  #if USE_HDR_FALLBACK == 0
  return enc;
  #else
  vec3 clamped = clamp(enc, vec3(0.0), vec3(0.996));
  return clamped / max(vec3(1.0) - clamped, vec3(0.004));
  #endif
}

float decodeDepthRG(vec2 rg) {
  return (rg.r + rg.g / 255.0) * FAR_DIST;
}

// Interleaved Gradient Noise with progressive per-sample golden-ratio rotation
float ign(vec2 fragCoord, int sampleIdx) {
  vec2 p = fragCoord + float(sampleIdx) * vec2(5.588238, 11.176476);
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2D(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * valueNoise2D(p);
    p = rot * p * 2.04 + vec2(11.3, 7.1);
    a *= 0.48;
  }
  return v;
}

float valueNoise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float fbm3D(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    v += a * valueNoise3D(p);
    p = p * 2.07 + vec3(17.3, 31.7, 11.1);
    a *= 0.48;
  }
  return v;
}

float gyroid3D(vec3 p) {
  return dot(sin(p), cos(p.yzx));
}

// Returns xyz = unit surface normal, w = discrete SDF mean curvature (+ convex ridge, - concave crevice)
vec4 calcNormalAndCurvature(vec3 p, float eps) {
  vec2 e = vec2(eps, -eps);
  float d1 = mapDist(p + e.xyy);
  float d2 = mapDist(p + e.yyx);
  float d3 = mapDist(p + e.yxy);
  float d4 = mapDist(p + e.xxx);
  vec3 n = normalize(e.xyy * d1 + e.yyx * d2 + e.yxy * d3 + e.xxx * d4);
  float curvature = clamp((d1 + d2 + d3 + d4) / max(4.0 * eps, 1e-5), -1.5, 1.5);
  return vec4(n, curvature);
}

vec3 calcFastNormal(vec3 p, float eps) {
  vec2 e = vec2(eps, -eps);
  return normalize(
    e.xyy * mapDist(p + e.xyy) +
    e.yyx * mapDist(p + e.yyx) +
    e.yxy * mapDist(p + e.yxy) +
    e.xxx * mapDist(p + e.xxx)
  );
}

float calcAO(vec3 p, vec3 n) {
  if (uAoStrength < 0.01) return 1.0;
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.024 + 0.082 * float(i);
    float d = mapDist(p + n * h);
    occ += (h - d) * sca;
    sca *= 0.66;
  }
  float rawAo = clamp(1.0 - 2.65 * occ, 0.06, 1.0);
  return mix(1.0, rawAo, clamp(uAoStrength, 0.0, 1.0));
}

float calcSoftShadow(vec3 ro, vec3 rd) {
  #if IS_SOFTWARE_GL == 1
  return 1.0;
  #else
  float res = 1.0;
  float t = 0.035;
  float ph = 1e10;
  for (int i = 0; i < 18; i++) {
    float h = mapDist(ro + rd * t);
    float y = h * h / max(2.0 * ph, 1e-5);
    float d = sqrt(max(0.0, h * h - y * y));
    res = min(res, 8.0 * d / max(0.001, t - y));
    ph = h;
    t += clamp(h, 0.022, 0.24);
    if (res < 0.03 || t > 3.8) break;
  }
  return clamp(res, 0.08, 1.0);
  #endif
}

// Physically inspired Rayleigh + Mie sky dome with lazy drifting high-altitude cirrus mist
vec3 getSkyColor(vec3 rd, vec3 sunDir, PaletteLinear pal, bool withClouds) {
  float sunAmt = max(dot(rd, sunDir), 0.0);
  float up = clamp(rd.y, 0.0, 1.0);
  float down = clamp(-rd.y, 0.0, 1.0);
  float horizonBand = exp(-abs(rd.y) * 5.2);

  vec3 baseAtmos = pal.sky * 2.15 + vec3(0.010, 0.013, 0.020);
  vec3 zenith = baseAtmos * vec3(0.32, 0.44, 0.68) + vec3(0.004, 0.008, 0.018);
  vec3 nadir = baseAtmos * 0.42 + pal.shadow * 0.24;
  vec3 sunTint = mix(vec3(1.0, 0.72, 0.42), pal.highlight * 1.35 + vec3(0.18), 0.42);
  vec3 horizonGlow = mix(baseAtmos * 1.95, sunTint * 0.55, 0.28 + 0.42 * pow(sunAmt, 2.2));

  vec3 sky = mix(baseAtmos, zenith, pow(up, 0.58));
  sky = mix(sky, nadir, pow(down, 0.65));
  sky = mix(sky, horizonGlow, horizonBand * 0.72);

  float sunStrength = clamp(uKeyIntensity * 0.62, 0.25, 1.5);
  sky += sunTint * pow(sunAmt, 7.0) * 0.22 * sunStrength;
  sky += sunTint * pow(sunAmt, 42.0) * 0.48 * sunStrength;
  sky += sunTint * pow(sunAmt, 360.0) * 1.45 * sunStrength;

  if (withClouds && rd.y > -0.05) {
    vec2 cloudUv = rd.xz / (max(rd.y, 0.0) + 0.28);
    float drift = uTime * 0.006;
    float c1 = fbm2D(cloudUv * 1.15 + vec2(drift, -drift * 0.45));
    float c2 = fbm2D(cloudUv * 2.6 - vec2(drift * 1.3, c1 * 0.85));
    float cloudMask = smoothstep(0.46, 0.86, c1 * 0.65 + c2 * 0.35);
    float fade = smoothstep(-0.02, 0.24, rd.y) * (1.0 - smoothstep(0.62, 0.98, rd.y));
    vec3 cloudLight = mix(
      baseAtmos * 1.7 + vec3(0.025, 0.03, 0.04),
      sunTint * 0.92,
      pow(sunAmt, 3.0) * 0.78 + 0.14
    );
    sky = mix(sky, cloudLight, cloudMask * fade * 0.34);
  }

  return max(sky, vec3(0.0));
}

// Roughness-prefiltered procedural sky IBL for physically based reflections
vec3 sampleEnvIBL(vec3 reflDir, vec3 sunDir, PaletteLinear pal, float roughness) {
  vec3 sharpSky = getSkyColor(reflDir, sunDir, pal, false);
  vec3 hemiUp = pal.sky * 2.0 + vec3(0.022, 0.032, 0.052);
  vec3 hemiDown = pal.shadow * 0.75 + vec3(0.015, 0.011, 0.009);
  vec3 blurryEnv = mix(hemiDown, hemiUp, clamp(reflDir.y * 0.5 + 0.5, 0.0, 1.0));
  float sunBlur = pow(max(dot(reflDir, sunDir), 0.0), mix(18.0, 2.5, roughness));
  blurryEnv += mix(vec3(1.0, 0.76, 0.46), pal.highlight, 0.4) * sunBlur * 0.38 * (1.0 - roughness * 0.65);
  return mix(sharpSky, blurryEnv, smoothstep(0.06, 0.78, roughness));
}

vec3 getMaterialAlbedo(float trap, PaletteLinear pal) {
  vec3 col = mix(pal.shadow, pal.mid, smoothstep(0.08, 0.56, trap));
  return mix(col, pal.highlight, smoothstep(0.54, 0.94, trap));
}

// Cook-Torrance GGX PBR functions
float distributionGGX(float NdotH, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 1e-5);
}

float geometrySchlickGGX(float NdotX, float roughness) {
  float r = roughness + 1.0;
  float k = (r * r) * 0.125;
  return NdotX / max(NdotX * (1.0 - k) + k, 1e-5);
}

float geometrySmith(float NdotV, float NdotL, float roughness) {
  return geometrySchlickGGX(NdotV, roughness) * geometrySchlickGGX(NdotL, roughness);
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 fresnelSchlickRoughness(float cosTheta, vec3 F0, float roughness) {
  return F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 multiBounceAO(float ao, vec3 albedo) {
  vec3 a = 2.0404 * albedo - 0.3324;
  vec3 b = -4.7951 * albedo + 0.6417;
  vec3 c = 2.7552 * albedo + 0.6903;
  return max(vec3(ao), ((ao * a + b) * ao + c) * ao);
}

float computeSpecularAO(float NdotV, float ao, float roughness) {
  return clamp(pow(NdotV + ao, exp2(-16.0 * roughness - 1.0)) - 1.0 + ao, 0.0, 1.0);
}

// Compile-time specialized heightfield that also emits center material channels so forward-difference
// bump mapping reuses the center evaluation with zero duplicate noise or gyroid calls.
float sampleSurfaceHeight(vec3 p, vec3 n, out vec4 outAux, bool wantAux) {
  outAux = vec4(0.0);
  #if MATERIAL_ID == 0
  // Coral Bronze: organic calcareous pores + rippling travertine micro-ridges
  float g1 = gyroid3D(p * 13.0);
  float g2 = gyroid3D(p * 31.0 + vec3(g1 * 1.15));
  float g3 = gyroid3D(p * 64.0 - vec3(g2 * 0.7));
  if (wantAux) {
    outAux = vec4(g1, g2, 0.0, 0.0);
  }
  return 0.48 * g1 + 0.36 * smoothstep(-0.75, 0.75, g2) + 0.16 * g3;
  #elif MATERIAL_ID == 1
  // Carved Stone: tri-planar running-bond ashlar blocks + chiseled mortar seams + sedimentary grain
  vec3 bp = p * 6.8;
  float course = floor(bp.y);
  float stagger = mod(course, 2.0) * 0.5;
  bp.xz += stagger;
  vec3 f = abs(fract(bp) - 0.5);
  vec3 faceMask = 1.0 - smoothstep(0.68, 0.92, abs(n));
  float seamX = smoothstep(0.43, 0.485, f.x) * faceMask.x;
  float seamY = smoothstep(0.42, 0.485, f.y) * faceMask.y;
  float seamZ = smoothstep(0.43, 0.485, f.z) * faceMask.z;
  float mortar = clamp(max(seamY, max(seamX, seamZ)), 0.0, 1.0);
  float sed = fbm3D(vec3(p.x * 8.5, p.y * 26.0, p.z * 8.5));
  float pit = gyroid3D(p * 48.0) * 0.12;
  if (wantAux) {
    float blockTone = mix(0.84, 1.16, hash31(floor(bp)));
    float brassBand =
      smoothstep(0.382, 0.412, f.y) *
      (1.0 - smoothstep(0.432, 0.462, f.y)) *
      faceMask.y *
      step(0.5, mod(course, 2.0));
    outAux = vec4(mortar, sed, blockTone, brassBand);
  }
  return (sed * 0.55 + pit) * (1.0 - mortar * 0.75) - mortar * 0.95;
  #elif MATERIAL_ID == 2
  // Quartz Strata: domain-warped geological bands + sharp crystalline cleavage facets
  float warp = fbm3D(p * 4.2) * 1.25;
  float strata = sin(p.y * 12.0 + (p.x + p.z) * 4.5 + warp * 5.0);
  float facetA = abs(gyroid3D(p * 19.0 + vec3(warp)));
  float facetB = abs(gyroid3D(p * 42.0 - vec3(warp * 0.5)));
  if (wantAux) {
    outAux = vec4(strata, facetA, 0.0, 0.0);
  }
  return 0.42 * strata + 0.40 * (1.0 - facetA) + 0.18 * (1.0 - facetB);
  #else
  // Basalt Ore: stratified canyon ledges + fractured volcanic rock + recessed metallic veins
  float stratN = fbm3D(vec3(p.x * 3.4, p.y * 12.5, p.z * 3.4));
  float ledges = sin(p.y * 13.0 + stratN * 4.8);
  float cracks = abs(gyroid3D(p * 7.2 + vec3(stratN * 1.6)));
  float rockGrain = fbm3D(p * 24.0);
  float microPit = gyroid3D(p * 50.0) * 0.18;
  float veinGroove = smoothstep(0.14, 0.015, cracks);
  if (wantAux) {
    outAux = vec4(ledges, cracks, rockGrain, 0.0);
  }
  return 0.36 * ledges + 0.46 * (rockGrain * 0.65 + microPit) - 0.38 * veinGroove;
  #endif
}

struct SurfaceMaterialSample {
  vec3 albedo;
  vec3 normal;
  float roughness;
  float metallic;
  float sssStrength;
  vec3 sssTint;
};

SurfaceMaterialSample evaluateSurfaceMaterial(
  vec3 p,
  vec3 n,
  float curvature,
  vec3 baseAlbedo,
  PaletteLinear pal,
  float t,
  float pixelCone
) {
  SurfaceMaterialSample mat;
  mat.albedo = baseAlbedo;
  mat.normal = n;
  mat.roughness = 0.48;
  mat.metallic = 0.05;
  mat.sssStrength = 0.0;
  mat.sssTint = pal.highlight;

  float convexWear = smoothstep(0.10, 0.62, curvature);
  float concaveDust = smoothstep(-0.06, -0.48, curvature);

  float rawStrength = clamp(uTextureStrength, 0.0, 1.0);
  if (rawStrength < 0.005) {
    mat.albedo = mix(mat.albedo, mat.albedo * 1.15 + pal.highlight * 0.08, convexWear * 0.25);
    return mat;
  }

  #if REALM_ID == 3
  float realmTexScale = 0.52;
  #else
  float realmTexScale = 1.0;
  #endif
  vec3 tp = p * realmTexScale;

  float distFade = clamp(1.0 / (1.0 + t * t * 0.042), 0.14, 1.0);
  float texAmt = rawStrength * distFade;

  // Forward-difference gradient reuses center evaluation h0 -> 4 calls total (zero duplicate noise work)
  float bumpEps = max(0.0038, t * pixelCone * 1.85) * realmTexScale;
  vec4 aux;
  vec4 unusedAux;
  float h0;
  vec3 grad;

  if (uDiveMix > 0.001) {
    float ph = fract(gDivePhase);
    #if REALM_ID == 1
    float ratio = clamp(uPower, 2.2, 3.8);
    float s0 = pow(ratio, -ph);
    float s1 = s0 * ratio;
    vec4 aux0;
    vec4 aux1;
    float hA = sampleSurfaceHeight(tp * s0, n, aux0, true);
    float hB = sampleSurfaceHeight(tp * s1, n, aux1, true);
    aux = mix(aux0, aux1, ph);
    h0 = mix(hA, hB, ph);
    vec3 tpGrad = tp * s0;
    float hx = sampleSurfaceHeight(tpGrad + vec3(bumpEps, 0.0, 0.0), n, unusedAux, false);
    float hy = sampleSurfaceHeight(tpGrad + vec3(0.0, bumpEps, 0.0), n, unusedAux, false);
    float hz = sampleSurfaceHeight(tpGrad + vec3(0.0, 0.0, bumpEps), n, unusedAux, false);
    grad = vec3(hx - hA, hy - hA, hz - hA) / max(bumpEps, 1e-5);
    #elif REALM_ID == 2
    vec3 tpA = tp - vec3(0.0, 0.0, 2.0 * ph * realmTexScale);
    vec3 tpB = tp - vec3(0.0, 0.0, 2.0 * (ph - 1.0) * realmTexScale);
    vec4 aux0;
    vec4 aux1;
    float hA = sampleSurfaceHeight(tpA, n, aux0, true);
    float hB = sampleSurfaceHeight(tpB, n, aux1, true);
    aux = mix(aux0, aux1, ph);
    h0 = mix(hA, hB, ph);
    float hx = mix(
      sampleSurfaceHeight(tpA + vec3(bumpEps, 0.0, 0.0), n, unusedAux, false),
      sampleSurfaceHeight(tpB + vec3(bumpEps, 0.0, 0.0), n, unusedAux, false),
      ph
    );
    float hy = mix(
      sampleSurfaceHeight(tpA + vec3(0.0, bumpEps, 0.0), n, unusedAux, false),
      sampleSurfaceHeight(tpB + vec3(0.0, bumpEps, 0.0), n, unusedAux, false),
      ph
    );
    float hz = mix(
      sampleSurfaceHeight(tpA + vec3(0.0, 0.0, bumpEps), n, unusedAux, false),
      sampleSurfaceHeight(tpB + vec3(0.0, 0.0, bumpEps), n, unusedAux, false),
      ph
    );
    grad = vec3(hx - h0, hy - h0, hz - h0) / max(bumpEps, 1e-5);
    #else
    float logOct = max(-log2(max(gDiveZoom, 1e-4)), 0.0);
    float fOct = fract(logOct);
    float s0 = pow(2.0, floor(logOct));
    vec3 tp0 = (uDiveAnchor + (p - uDiveAnchor) * gDiveZoom) * realmTexScale * s0;
    vec3 tp1 = tp0 * 2.0;
    vec4 aux0;
    vec4 aux1;
    float hA = sampleSurfaceHeight(tp0, n, aux0, true);
    float hB = sampleSurfaceHeight(tp1, n, aux1, true);
    aux = mix(aux0, aux1, fOct);
    h0 = mix(hA, hB, fOct);
    float hx = sampleSurfaceHeight(tp0 + vec3(bumpEps, 0.0, 0.0), n, unusedAux, false);
    float hy = sampleSurfaceHeight(tp0 + vec3(0.0, bumpEps, 0.0), n, unusedAux, false);
    float hz = sampleSurfaceHeight(tp0 + vec3(0.0, 0.0, bumpEps), n, unusedAux, false);
    grad = vec3(hx - hA, hy - hA, hz - hA) / max(bumpEps, 1e-5);
    #endif
  } else {
    h0 = sampleSurfaceHeight(tp, n, aux, true);
    float hx = sampleSurfaceHeight(tp + vec3(bumpEps, 0.0, 0.0), n, unusedAux, false);
    float hy = sampleSurfaceHeight(tp + vec3(0.0, bumpEps, 0.0), n, unusedAux, false);
    float hz = sampleSurfaceHeight(tp + vec3(0.0, 0.0, bumpEps), n, unusedAux, false);
    grad = vec3(hx - h0, hy - h0, hz - h0) / max(bumpEps, 1e-5);
  }
  float gradLen = length(grad);
  if (gradLen > 38.0) {
    grad *= 38.0 / gradLen;
  }
  vec3 tangentGrad = grad - n * dot(grad, n);

  #if MATERIAL_ID == 0
  // --- Coral Bronze ---
  float g1 = aux.x;
  float g2 = aux.y;
  float pore = smoothstep(0.18, -0.85, g2);
  float crest = smoothstep(-0.12, 0.90, g1 * 0.65 + g2 * 0.35);

  vec3 patinaCol = mix(pal.shadow * 0.65, vec3(0.015, 0.055, 0.052), 0.42);
  vec3 gildedCrest = mix(baseAlbedo * 1.18, pal.highlight * 1.14, 0.34);
  vec3 texturedCol = mix(baseAlbedo, patinaCol, pore * 0.48);
  texturedCol = mix(texturedCol, gildedCrest, crest * 0.42);
  texturedCol = mix(texturedCol, pal.highlight * 1.12 + vec3(0.05, 0.03, 0.01), convexWear * 0.30);
  texturedCol = mix(texturedCol, patinaCol, concaveDust * 0.25);

  mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
  mat.normal = normalize(n - tangentGrad * (0.012 * texAmt));
  mat.roughness = mix(0.48, clamp(mix(0.84, 0.28, crest) + pore * 0.14 - convexWear * 0.06, 0.16, 0.94), texAmt);
  mat.metallic = mix(0.05, mix(0.02, 0.48, crest) * (1.0 - pore * 0.7), texAmt);
  mat.sssStrength = 0.52 * (1.0 - mat.metallic * 0.6);
  mat.sssTint = mix(vec3(0.95, 0.42, 0.16), pal.highlight, 0.48);

  #elif MATERIAL_ID == 1
  // --- Carved Sandstone & Inlaid Metallic Brass ---
  float mortar = aux.x;
  float sed = aux.y;
  float blockTone = aux.z;
  float brassBand = aux.w;

  vec3 stoneCol = baseAlbedo * blockTone * mix(0.82, 1.14, sed);
  stoneCol = mix(stoneCol, pal.shadow * 0.35, mortar * 0.76);
  stoneCol = mix(stoneCol, pal.highlight * 1.05, convexWear * (1.0 - mortar) * 0.24);
  stoneCol = mix(stoneCol, pal.shadow * 0.45, concaveDust * 0.32);

  vec3 brassCol = mix(vec3(0.78, 0.49, 0.14), pal.highlight * 1.18, 0.38);
  vec3 texturedCol = mix(stoneCol, brassCol, brassBand * 0.90);

  mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
  mat.normal = normalize(n - tangentGrad * (0.014 * texAmt));
  mat.roughness = mix(0.52, clamp(mix(0.86, 0.18, brassBand) + mortar * 0.10, 0.14, 0.95), texAmt);
  mat.metallic = mix(0.04, mix(0.0, 0.92, brassBand) * (1.0 - mortar), texAmt);
  mat.sssStrength = 0.16 * (1.0 - brassBand);
  mat.sssTint = mix(vec3(0.92, 0.56, 0.26), pal.highlight, 0.4);

  #elif MATERIAL_ID == 2
  // --- Faceted Quartz & Mineral Strata ---
  float strataWave = aux.x;
  float facet = aux.y;
  float band = smoothstep(-0.35, 0.55, sin(strataWave * 2.4));
  float crystalSpark = smoothstep(0.32, 0.03, facet);

  vec3 darkVein = mix(baseAlbedo * 0.62, pal.shadow * 0.92, 0.38);
  vec3 quartzLayer = mix(baseAlbedo * 1.18, pal.highlight * 1.22 + vec3(0.04), 0.42);
  vec3 texturedCol = mix(darkVein, quartzLayer, band);
  texturedCol = mix(texturedCol, pal.highlight * 1.35 + vec3(0.08), (crystalSpark * 0.22 + convexWear * 0.26));

  mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
  mat.normal = normalize(n - tangentGrad * (0.013 * texAmt));
  mat.roughness = mix(0.30, clamp(mix(0.30, 0.09, crystalSpark) - band * 0.08, 0.08, 0.52), texAmt);
  mat.metallic = mix(0.04, mix(0.06, 0.30, crystalSpark), texAmt);
  mat.sssStrength = 0.72;
  mat.sssTint = mix(vec3(0.14, 0.85, 0.78), pal.highlight * 1.25, 0.52);

  #else
  // --- Columnar Basalt & Gilded Ore Veins ---
  float ledges = 0.5 + 0.5 * aux.x;
  float cracks = aux.y;
  float rockGrain = aux.z;
  float veinMask = smoothstep(0.115, 0.016, cracks) * smoothstep(0.26, 0.68, fbm3D(tp * 4.8 + vec3(7.3)));

  vec3 basaltCol = baseAlbedo * mix(0.68, 1.18, ledges * 0.52 + rockGrain * 0.48);
  basaltCol = mix(basaltCol, pal.shadow * 0.42, smoothstep(0.22, 0.04, cracks) * 0.55);
  basaltCol = mix(basaltCol, basaltCol * 1.35 + vec3(0.025, 0.024, 0.028), convexWear * 0.28);

  vec3 oreCol = mix(pal.highlight * 1.25, vec3(0.95, 0.54, 0.16), 0.55);
  vec3 texturedCol = mix(basaltCol, oreCol, veinMask * 0.94);

  mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
  mat.normal = normalize(n - tangentGrad * (0.015 * texAmt));
  mat.roughness = mix(0.64, clamp(mix(0.88, 0.16, veinMask) - convexWear * 0.06, 0.12, 0.95), texAmt);
  mat.metallic = mix(0.04, mix(0.02, 0.94, veinMask), texAmt);
  mat.sssStrength = 0.06;
  mat.sssTint = oreCol;
  #endif

  if (uPatina > 0.001) {
    float crevice = smoothstep(0.08, -0.42, curvature);
    float noiseWash = fbm3D(p * 8.5);
    float patinaMask = clamp((crevice * 0.72 + noiseWash * 0.38) * uPatina * 1.35, 0.0, 1.0);
    #if MATERIAL_ID == 0
    vec3 verdigris = mix(vec3(0.08, 0.44, 0.38), vec3(0.24, 0.68, 0.58), noiseWash);
    mat.albedo = mix(mat.albedo, verdigris, patinaMask * 0.88);
    mat.roughness = mix(mat.roughness, 0.86, patinaMask * 0.8);
    mat.metallic = mix(mat.metallic, 0.02, patinaMask * 0.95);
    #elif MATERIAL_ID == 1
    vec3 mossWash = mix(vec3(0.09, 0.16, 0.08), vec3(0.22, 0.34, 0.14), noiseWash);
    mat.albedo = mix(mat.albedo, mossWash, patinaMask * 0.78);
    mat.roughness = mix(mat.roughness, 0.92, patinaMask * 0.7);
    #elif MATERIAL_ID == 2
    vec3 mineralFrost = mix(vec3(0.85, 0.92, 0.95), pal.highlight * 1.15, 0.4);
    mat.albedo = mix(mat.albedo, mineralFrost, patinaMask * 0.72);
    mat.roughness = mix(mat.roughness, 0.68, patinaMask * 0.6);
    #else
    vec3 rustCrust = mix(vec3(0.38, 0.14, 0.08), vec3(0.68, 0.28, 0.12), noiseWash);
    mat.albedo = mix(mat.albedo, rustCrust, patinaMask * 0.82);
    mat.roughness = mix(mat.roughness, 0.88, patinaMask * 0.75);
    mat.metallic = mix(mat.metallic, 0.04, patinaMask * 0.9);
    #endif
  }

  return mat;
}

// Short one-bounce secondary reflection ray for glossy quartz, brass inlays, and gilded ore veins
vec3 traceInterSurfaceReflection(
  vec3 ro,
  vec3 rd,
  vec3 sunDir,
  vec3 sunColor,
  PaletteLinear pal,
  vec3 fallbackEnv
) {
  #if IS_SOFTWARE_GL == 1
  const int maxReflSteps = 11;
  #else
  const int maxReflSteps = 16;
  #endif
  float t = 0.03;
  bool hit = false;
  for (int i = 0; i < 16; i++) {
    if (i >= maxReflSteps) break;
    float d = mapDist(ro + rd * t);
    if (d < max(0.004, t * 0.009)) {
      hit = true;
      break;
    }
    t += d * 0.95;
    if (t > 3.6) break;
  }

  if (!hit) {
    return fallbackEnv;
  }

  vec3 rp = ro + rd * t;
  vec3 rn = calcFastNormal(rp, max(0.003, t * 0.01));
  float rTrap;
  mapDistWithTrap(rp, rTrap);
  vec3 rAlbedo = getMaterialAlbedo(rTrap, pal);

  float rDiff = max(dot(rn, sunDir), 0.0);
  float rHemi = clamp(rn.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 rSkyAmb = pal.sky * 2.2 + vec3(0.05, 0.075, 0.12);
  vec3 rGroundAmb = pal.shadow * 1.1 + vec3(0.028, 0.022, 0.018);

  vec3 rCol = rAlbedo * (
    sunColor * clamp(uKeyIntensity, 0.2, 2.8) * 1.15 * rDiff +
    mix(rGroundAmb, rSkyAmb, rHemi) * 0.85
  );
  float rFog = 1.0 - exp(-t * t * max(uFog, 0.02) * 0.16);
  return mix(rCol, fallbackEnv, clamp(rFog, 0.0, 1.0));
}

// Lightweight 4-tap IGN-dithered volumetric sun-shaft scatter (hardware GPU path only)
float sampleVolumetricScatter(vec3 ro, vec3 rd, float maxT, vec3 sunDir, float dither) {
  #if IS_SOFTWARE_GL == 1
  return 0.0;
  #else
  float marchDist = min(maxT, 4.6);
  if (marchDist < 0.35) return 0.0;
  float stepLen = marchDist * 0.25;
  float accum = 0.0;
  for (int i = 0; i < 4; i++) {
    float sampleT = (float(i) + dither) * stepLen;
    vec3 sp = ro + rd * sampleT;
    float dLight = mapDist(sp + sunDir * 0.38);
    float openAir = smoothstep(0.02, 0.32, dLight);
    accum += openAir;
  }
  return accum * 0.25 * clamp(marchDist / 4.2, 0.0, 1.0);
  #endif
}

vec3 renderSceneLayer(
  vec3 ro,
  vec3 rd,
  PaletteLinear pal,
  vec3 sunDir,
  vec3 sunColor,
  float dither,
  float pixelCone,
  bool hasPreDepth,
  float minPreDepth
) {
  float t = 0.0;
  float maxDist = FAR_DIST;
  bool shouldMarch = true;

  #if REALM_ID == 0 || REALM_ID == 1
  if (uDiveMix < 0.001) {
    vec2 bHit = intersectBoundingSphere(ro, rd, 2.05);
    if (bHit.y < 0.0) {
      shouldMarch = false;
    } else {
      t = max(0.0, bHit.x);
      maxDist = min(maxDist, bHit.y);
    }
  }
  #endif

  // Jump past empty air using the single-fetch pre-dilated conservative depth buffer
  if (shouldMarch && hasPreDepth) {
    float margin = 0.085 + minPreDepth * 0.05 + uDofAperture * 18.0;
    float safeStart = max(0.0, minPreDepth - margin);
    t = max(t, safeStart);
    if (t >= maxDist) {
      shouldMarch = false;
    }
  }

  bool hit = false;
  int stepsUsed = 0;

  // Enhanced Sphere Tracing (over-relaxation in empty air + safe rollback + crisp precision close-up)
  if (shouldMarch) {
    bool isBudding = uDiveMix > 0.001 && fract(gDiveOctaves) > 0.01;
    float omega = isBudding ? 1.0 : 1.18;
    float prevD = 0.0;
    float prevStep = 0.0;
    for (int i = 0; i < 110; i++) {
      if (i >= uMaxSteps) break;
      stepsUsed = i;
      float d = mapDist(ro + rd * t);
      if (omega > 1.0 && prevD + d < prevStep) {
        t -= prevStep * (1.0 - 1.0 / omega);
        omega = 1.0;
        prevD = 0.0;
        prevStep = 0.0;
        continue;
      }
      float eps = max(0.00072, t * pixelCone);
      if (d < eps) {
        t = max(0.0, t - max(0.0, eps - d) * 0.45);
        hit = true;
        break;
      }
      float stepMult = isBudding ? 0.74 : (d > 0.018 ? omega : 0.90);
      float stepLen = d * stepMult;
      t += stepLen;
      prevD = d;
      prevStep = stepLen;
      if (t > maxDist) break;
    }
  }

  vec3 col;

  if (!hit) {
    // Only evaluate high-altitude fbm2D cirrus clouds on actual open-sky pixels
    col = getSkyColor(rd, sunDir, pal, true);
  } else {
    vec3 p = ro + rd * t;
    float eps = max(0.001, t * pixelCone * 1.4);
    vec4 nCurv = calcNormalAndCurvature(p, eps);
    vec3 geomN = nCurv.xyz;
    float curvature = nCurv.w;

    float trap;
    mapDistWithTrap(p, trap);
    vec3 baseAlbedo = getMaterialAlbedo(trap, pal);

    SurfaceMaterialSample surf = evaluateSurfaceMaterial(
      p,
      geomN,
      curvature,
      baseAlbedo,
      pal,
      t,
      pixelCone
    );
    vec3 n = surf.normal;
    vec3 v = -rd;
    vec3 albedo = surf.albedo;

    float NdotL = max(dot(n, sunDir), 0.0);
    float NdotV = max(dot(n, v), 0.001);
    float ao = calcAO(p, geomN);
    vec3 coloredAO = multiBounceAO(ao, albedo);

    float shadow = dot(geomN, sunDir) > 0.001 ? calcSoftShadow(p + geomN * 0.015, sunDir) : 0.08;

    // --- Direct Sunlight: Energy-Conserving Cook-Torrance GGX BRDF ---
    vec3 h = normalize(sunDir + v);
    float NdotH = max(dot(n, h), 0.0);
    float HdotV = max(dot(h, v), 0.0);

    vec3 F0 = mix(vec3(0.04), albedo, surf.metallic);
    float D = distributionGGX(NdotH, surf.roughness);
    float G = geometrySmith(NdotV, NdotL, surf.roughness);
    vec3 F = fresnelSchlick(HdotV, F0);

    float specControl = clamp(uSpecular / 0.42, 0.0, 2.8);
    vec3 specBRDF = (D * G * F) / max(4.0 * NdotV * NdotL, 0.001) * specControl;
    vec3 kD = (vec3(1.0) - F) * (1.0 - surf.metallic);
    vec3 keyRadiance = sunColor * clamp(uKeyIntensity, 0.2, 2.8) * 2.85;

    vec3 directLight = (kD * albedo / PI + specBRDF) * keyRadiance * NdotL * shadow;

    // --- Indirect IBL + True One-Bounce Raymarched Inter-Surface Reflections ---
    float hemi = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 skyAmb = pal.sky * 2.45 + vec3(0.055, 0.082, 0.135);
    vec3 groundAmb = pal.shadow * 1.15 + pal.mid * 0.22 + vec3(0.032, 0.024, 0.020);
    float backFill = max(dot(n, normalize(vec3(-sunDir.x, 0.22, -sunDir.z))), 0.0);

    vec3 F_ibl = fresnelSchlickRoughness(NdotV, F0, surf.roughness);
    vec3 kD_ibl = (vec3(1.0) - F_ibl) * (1.0 - surf.metallic);
    vec3 irradiance = mix(groundAmb, skyAmb, hemi) + groundAmb * backFill * 0.45;
    vec3 indirectDiffuse = kD_ibl * albedo * irradiance * coloredAO * 0.92;

    vec3 reflDir = reflect(rd, n);
    vec3 envRefl = sampleEnvIBL(reflDir, sunDir, pal, surf.roughness);

    // Cast real secondary reflection ray on glossy quartz, brass inlays, and gilded ore veins
    float glossFactor = 1.0 - smoothstep(0.10, 0.36, surf.roughness);
    float reflTrigger = max(glossFactor, surf.metallic * 0.85);
    if (reflTrigger > 0.18 && specControl > 0.05) {
      vec3 bounceCol = traceInterSurfaceReflection(
        p + geomN * 0.026,
        reflDir,
        sunDir,
        sunColor,
        pal,
        envRefl
      );
      envRefl = mix(envRefl, bounceCol, clamp(reflTrigger * 0.88, 0.0, 0.92));
    }

    float specAO = computeSpecularAO(NdotV, ao, surf.roughness);
    vec3 indirectSpec = envRefl * F_ibl * specAO * clamp(0.45 + specControl * 0.60, 0.0, 1.9);

    col = directLight + indirectDiffuse + indirectSpec;

    // --- Real-Time Subsurface Scattering through thin fractal ridges & spires ---
    if (surf.sssStrength > 0.02) {
      float thickSun = clamp(mapDist(p + sunDir * 0.14) / 0.14, 0.0, 1.0);
      float thickView = clamp(mapDist(p + rd * 0.11) / 0.11, 0.0, 1.0);
      float thinness = pow(clamp(0.58 * thickSun + 0.42 * thickView, 0.0, 1.0), 1.65);
      float backScatter = pow(clamp(dot(rd, sunDir), 0.0, 1.0), 3.0) * 0.85 + 0.24;
      float wrapDiff = clamp((dot(geomN, sunDir) + 0.45) / 1.45, 0.0, 1.0);
      col += surf.sssTint * keyRadiance * thinness * backScatter * wrapDiff * surf.sssStrength * 0.26 * (0.35 + 0.65 * ao);
    }

    // Subtle delicate rim catch on fine high-iteration fractal filigree
    float filigree = float(stepsUsed) / float(max(uMaxSteps, 1));
    col += pal.highlight * filigree * filigree * 0.075 * (0.4 + 0.6 * ao);

    // --- Dual-Component Aerial Perspective (cloud-free Rayleigh/Mie sky eliminates wasted fbm2D) ---
    float fogDensity = max(uFog, 0.02);
    float fogExtinction = 1.0 - exp(-t * t * fogDensity * 0.095);
    float miePhase = pow(max(dot(rd, sunDir), 0.0), 4.5);
    vec3 fogSky = getSkyColor(rd, sunDir, pal, false);
    vec3 fogColor = mix(fogSky, sunColor * (0.42 + 0.45 * clamp(uKeyIntensity * 0.5, 0.2, 1.2)), miePhase * 0.52);
    col = mix(col, fogColor, clamp(fogExtinction, 0.0, 1.0));

    // Subtle volumetric sun-shaft veil streaming through open fractal cavities (GPU only)
    float godRay = sampleVolumetricScatter(ro, rd, t, sunDir, dither);
    col += sunColor * godRay * (0.045 + 0.14 * miePhase) * clamp(uKeyIntensity * 0.6, 0.25, 1.4) * clamp(fogDensity * 3.8, 0.35, 1.15);
  }

  return col;
}

void main() {
  gDivePhase = uDivePhase;
  gDiveZoom = uDiveZoom;
  gDiveOctaves = uDiveOctaves;

  vec2 prevUv = clamp(vUv * uAccumUvScale, vec2(0.0), uAccumUvMax);

  // Single texture fetch against pre-dilated 3x3 minimum quarter-res depth pre-pass
  float minPreDepth = 0.0;
  bool hasPreDepth = false;
  if (uUseDepthPrepass == 1 && uDofAperture <= 0.003) {
    vec2 dUv = clamp(vUv * uDepthUvScale, vec2(0.0), uDepthUvMax);
    minPreDepth = decodeDepthRG(texture(uDepthTex, dUv).rg);
    hasPreDepth = true;
    // Fast-path: pure sky pixels converge identically at sample 0 when DoF is off
    if (uSampleIndex > 0 && uBlendWeight < 0.999 && minPreDepth >= FAR_DIST - 0.02) {
      outColor = texture(uPrevAccum, prevUv);
      return;
    }
  }

  vec2 fragCoord = vUv * uResolution + uJitter;
  float minRes = min(uResolution.x, uResolution.y);
  vec2 uv = (fragCoord - 0.5 * uResolution) / minRes;

  float fov = 1.25;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamForward * fov + uCamRight * uv.x + uCamUp * uv.y);

  // Automatic subtle macro Depth-of-Field thin-lens aperture ray shift
  if (uDofAperture > 0.0001) {
    vec3 focalPoint = ro + rd * uFocusDist;
    vec3 lensOffset = (uCamRight * uApertureOffset.x + uCamUp * uApertureOffset.y) * uDofAperture;
    ro += lensOffset;
    rd = normalize(focalPoint - ro);
  }

  PaletteLinear pal;
  pal.shadow = srgbToLinear(uColorShadow);
  pal.mid = srgbToLinear(uColorMid);
  pal.highlight = srgbToLinear(uColorHighlight);
  pal.sky = srgbToLinear(uColorSky);

  vec3 sunDir = normalize(uSunDir);
  float dither = ign(vUv * uResolution, uSampleIndex);
  float pixelCone = 0.72 / max(minRes, 1.0);
  vec3 sunColor = mix(vec3(1.0, 0.78, 0.52), pal.highlight * 1.35 + vec3(0.18), 0.32);

  vec3 col = renderSceneLayer(ro, rd, pal, sunDir, sunColor, dither, pixelCone, hasPreDepth, minPreDepth);
  #if REALM_ID == 0 || REALM_ID == 3
  if (uDiveMix > 0.001 && uDiveCrossfade > 0.002) {
    gDivePhase = uDivePhase - 1.0;
    gDiveZoom = uDiveNextZoom;
    gDiveOctaves = uDiveNextOctaves;
    vec3 colNext = renderSceneLayer(ro, rd, pal, sunDir, sunColor, dither, pixelCone, false, 0.0);
    col = mix(col, colNext, clamp(uDiveCrossfade, 0.0, 1.0));
  }
  #endif

  // Progressive linear HDR accumulation blend with soft specular firefly suppression on DoF samples
  vec3 finalLinear = max(col, vec3(0.0));
  if (uDofAperture > 0.0005) {
    float luma = dot(finalLinear, vec3(0.2126, 0.7152, 0.0722));
    if (luma > 2.8) {
      float softLuma = 2.8 + (luma - 2.8) / (1.0 + (luma - 2.8) * 0.48);
      finalLinear *= softLuma / max(luma, 1e-5);
    }
  }
  if (uBlendWeight < 0.999) {
    vec3 prevLinear = decodeAccum(texture(uPrevAccum, prevUv).rgb);
    finalLinear = mix(prevLinear, finalLinear, clamp(uBlendWeight, 0.0, 1.0));
  }

  outColor = vec4(encodeAccum(finalLinear), 1.0);
}
`;

// Pass 3: Cinematic Present Pass (Dual-Ring Filmic Highlight Micro-Bloom + ACES + Vignette + IGN Dither)
const PRESENT_FRAGMENT_BODY = `precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uAccumTex;
uniform vec2 uResolution;
uniform vec2 uAccumUvScale;
uniform vec2 uAccumUvMax;
uniform float uExposure;

vec3 decodeAccum(vec3 enc) {
  #if USE_HDR_FALLBACK == 0
  return enc;
  #else
  vec3 clamped = clamp(enc, vec3(0.0), vec3(0.996));
  return clamped / max(vec3(1.0) - clamped, vec3(0.004));
  #endif
}

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

vec3 extractBloom(vec3 lin) {
  float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  float knee = smoothstep(0.88, 2.05, lum);
  return lin * knee;
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 invRes = 1.0 / max(uResolution, vec2(1.0));
  vec2 srcUv = clamp(vUv * uAccumUvScale, vec2(0.0), uAccumUvMax);
  vec3 center = decodeAccum(texture(uAccumTex, srcUv).rgb);

  // Subtle radial optical edge dispersion (strictly outer-frame so center remains razor sharp)
  vec2 centered = vUv - 0.5;
  float edgeWeight = dot(centered, centered) * 4.0;
  vec2 caOffset = centered * invRes * (1.35 * edgeWeight);
  float edgeR = decodeAccum(texture(uAccumTex, clamp(srcUv + caOffset, vec2(0.0), uAccumUvMax)).rgb).r;
  float edgeB = decodeAccum(texture(uAccumTex, clamp(srcUv - caOffset, vec2(0.0), uAccumUvMax)).rgb).b;
  center.r = mix(center.r, edgeR, clamp(edgeWeight * 0.55, 0.0, 0.45));
  center.b = mix(center.b, edgeB, clamp(edgeWeight * 0.55, 0.0, 0.45));

  // Whisper-soft dual-ring optical micro-bloom on bright HDR specular glints & horizon sun
  vec2 d1 = invRes * 1.85;
  vec2 d2 = invRes * 4.25;
  vec3 bloom = vec3(0.0);
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2( d1.x,  d1.y), vec2(0.0), uAccumUvMax)).rgb)) * 0.16;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2(-d1.x,  d1.y), vec2(0.0), uAccumUvMax)).rgb)) * 0.16;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2( d1.x, -d1.y), vec2(0.0), uAccumUvMax)).rgb)) * 0.16;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2(-d1.x, -d1.y), vec2(0.0), uAccumUvMax)).rgb)) * 0.16;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2( d2.x,  0.0), vec2(0.0), uAccumUvMax)).rgb)) * 0.09;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2(-d2.x,  0.0), vec2(0.0), uAccumUvMax)).rgb)) * 0.09;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2( 0.0,  d2.y), vec2(0.0), uAccumUvMax)).rgb)) * 0.09;
  bloom += extractBloom(decodeAccum(texture(uAccumTex, clamp(srcUv + vec2( 0.0, -d2.y), vec2(0.0), uAccumUvMax)).rgb)) * 0.09;

  vec3 col = center + bloom * 0.20;

  // Subtle natural optical lens vignette
  vec2 q = vUv * (1.0 - vUv);
  float vig = pow(clamp(q.x * q.y * 16.0, 0.0, 1.0), 0.14);
  col *= mix(0.72, 1.0, vig);

  // Filmic ACES tone mapping + sRGB encoding
  col = acesToneMap(col * clamp(uExposure, 0.5, 2.2) * 1.12);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Fine organic 35mm monochrome micro-grain + 1-LSB IGN dither (zero extra texture taps)
  float noise = ign(vUv * uResolution) - 0.5;
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float grainAmp = mix(0.012, 0.004, smoothstep(0.15, 0.85, luma));
  col += noise * grainAmp + noise / 255.0;
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export interface ShaderSpecializationOptions {
  isSoftwareGl?: boolean;
  useHdrFallback?: boolean;
}

/**
 * Generates a lightweight quarter-res depth pre-pass shader specialized for a fractal realm.
 */
export function createDepthPrepassShaderSource(realmIndex: number): string {
  return `#version 300 es\n#define REALM_ID ${realmIndex}\n${DEPTH_PREPASS_BODY}`;
}

/**
 * Generates a compile-time specialized GLSL ES 3.00 fragment shader for a specific
 * (realm, material, renderer capability) tuple—eliminating runtime branching and
 * minimizing GPU register pressure per thread.
 */
export function createFragmentShaderSource(
  realmIndex: number,
  materialIndex: number,
  options: ShaderSpecializationOptions = {},
): string {
  const swFlag = options.isSoftwareGl ? 1 : 0;
  const hdrFlag = options.useHdrFallback ? 1 : 0;
  return `#version 300 es
#define REALM_ID ${realmIndex}
#define MATERIAL_ID ${materialIndex}
#define IS_SOFTWARE_GL ${swFlag}
#define USE_HDR_FALLBACK ${hdrFlag}
${MAIN_FRAGMENT_BODY}`;
}

/**
 * Generates a compile-time specialized present shader matching the active accumulation buffer format.
 */
export function createPresentShaderSource(useHdrFallback = false): string {
  return `#version 300 es\n#define USE_HDR_FALLBACK ${useHdrFallback ? 1 : 0}\n${PRESENT_FRAGMENT_BODY}`;
}
