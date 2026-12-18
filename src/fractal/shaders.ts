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

const FRAGMENT_SHADER_BODY = `precision highp float;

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
uniform int uSoftShadow;
uniform vec3 uSunDir;
uniform float uKeyIntensity;
uniform float uAoStrength;
uniform float uSpecular;
uniform float uExposure;
uniform int uMaterialMode;
uniform float uTextureStrength;
uniform vec3 uColorShadow;
uniform vec3 uColorMid;
uniform vec3 uColorHighlight;
uniform vec3 uColorSky;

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
float mapDist(vec3 p) {
  vec3 z = p;
  float dr = 1.0;
  float r = 0.0;
  float power = clamp(uPower, 2.5, 14.0);
  float twist = (uScale - 1.0) * 0.45;

  for (int i = 0; i < 8; i++) {
    r = length(z);
    if (r > 2.2) break;
    float safeR = max(r, 1e-5);
    float theta = acos(clamp(z.y / safeR, -1.0, 1.0));
    float phi = atan(z.z, z.x) + twist * float(i) * 0.12;
    // Single pow() per iteration halves transcendental cost in the hottest loop
    float zrMinus1 = pow(safeR, power - 1.0);
    dr = zrMinus1 * power * dr + 1.0;
    float zr = zrMinus1 * safeR;
    theta *= power;
    phi *= power;

    float sinT = sin(theta);
    z = zr * vec3(sinT * cos(phi), cos(theta), sinT * sin(phi)) + p;
  }
  return 0.5 * log(max(r, 1e-4)) * r / max(dr, 1e-4);
}

float evalOrbitTrap(vec3 p) {
  vec3 z = p;
  float trap = 1e6;
  float power = clamp(uPower, 2.5, 14.0);
  float twist = (uScale - 1.0) * 0.45;

  for (int i = 0; i < 8; i++) {
    float r = length(z);
    if (r > 2.2) break;
    float safeR = max(r, 1e-5);
    float theta = acos(clamp(z.y / safeR, -1.0, 1.0)) * power;
    float phi = (atan(z.z, z.x) + twist * float(i) * 0.12) * power;
    float zr = pow(safeR, power);
    float sinT = sin(theta);
    z = zr * vec3(sinT * cos(phi), cos(theta), sinT * sin(phi)) + p;
    trap = min(trap, dot(z, z));
  }
  return clamp(1.0 - exp(-trap * 1.15), 0.0, 1.0);
}

#elif REALM_ID == 1
// --- Menger Cathedral ---
float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float mapDist(vec3 p) {
  vec3 q = p;
  float twist = (uScale - 1.0) * 0.55;
  q.xz *= rot2(twist * q.y * 0.45);
  float d = sdBox(q, vec3(1.12));
  float s = 1.0;
  float ratio = clamp(uPower, 2.2, 3.8);

  for (int m = 0; m < 5; m++) {
    vec3 a = mod(q * s, 2.0) - 1.0;
    s *= ratio;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;
    d = max(d, c);
  }
  return d;
}

float evalOrbitTrap(vec3 p) {
  vec3 q = p;
  float twist = (uScale - 1.0) * 0.55;
  q.xz *= rot2(twist * q.y * 0.45);
  float d = sdBox(q, vec3(1.12));
  float s = 1.0;
  float trap = 1.0;
  float ratio = clamp(uPower, 2.2, 3.8);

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
      trap = min(trap, float(m) * 0.22 + length(a) * 0.25);
    }
  }
  return clamp(trap, 0.0, 1.0);
}

#elif REALM_ID == 2
// --- Apollonian Spires ---
float mapDist(vec3 p) {
  vec3 q = p;
  float scale = 1.0;
  float invScale = clamp(uPower, 1.05, 1.75);
  float foldBias = clamp(uScale, 0.55, 1.65);

  for (int i = 0; i < 7; i++) {
    q = -1.0 + 2.0 * fract(0.5 * q + 0.5);
    q *= foldBias;
    float r2 = dot(q, q);
    float k = invScale / max(r2, 0.14);
    q *= k;
    scale *= k * foldBias;
  }
  return 0.24 * abs(q.y) / max(scale, 1e-4);
}

float evalOrbitTrap(vec3 p) {
  vec3 q = p;
  float trap = 1e6;
  float invScale = clamp(uPower, 1.05, 1.75);
  float foldBias = clamp(uScale, 0.55, 1.65);

  for (int i = 0; i < 7; i++) {
    q = -1.0 + 2.0 * fract(0.5 * q + 0.5);
    q *= foldBias;
    float r2 = dot(q, q);
    float k = invScale / max(r2, 0.14);
    q *= k;
    trap = min(trap, r2);
  }
  return clamp(trap * 0.8, 0.0, 1.0);
}

#else
// --- Kleinian Canyon ---
float mapDist(vec3 p) {
  vec3 z = p;
  float dr = 1.0;
  float boxScale = -clamp(uPower, 1.8, 3.0);
  float absBoxScale = abs(boxScale);
  float foldLimit = clamp(uScale, 0.6, 1.5);

  for (int i = 0; i < 8; i++) {
    z = clamp(z, -foldLimit, foldLimit) * 2.0 - z;
    float r2 = dot(z, z);
    if (r2 < 0.25) {
      z *= 4.0;
      dr *= 4.0;
    } else if (r2 < 1.0) {
      float inv = 1.0 / r2;
      z *= inv;
      dr *= inv;
    }
    z = z * boxScale + p;
    dr = dr * absBoxScale + 1.0;
  }
  float d = (length(z) - abs(boxScale - 1.0)) / max(abs(dr), 1e-4) - pow(absBoxScale, -7.0);
  return max(d, 0.0);
}

float evalOrbitTrap(vec3 p) {
  vec3 z = p;
  float trap = 1e6;
  float boxScale = -clamp(uPower, 1.8, 3.0);
  float foldLimit = clamp(uScale, 0.6, 1.5);

  for (int i = 0; i < 8; i++) {
    z = clamp(z, -foldLimit, foldLimit) * 2.0 - z;
    float r2 = dot(z, z);
    if (r2 < 0.25) {
      z *= 4.0;
    } else if (r2 < 1.0) {
      z /= r2;
    }
    z = z * boxScale + p;
    trap = min(trap, r2);
  }
  return clamp(sqrt(trap) * 0.45, 0.0, 1.0);
}
#endif

vec3 calcNormal(vec3 p, float eps) {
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
    float h = 0.025 + 0.085 * float(i);
    float d = mapDist(p + n * h);
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  float rawAo = clamp(1.0 - 2.6 * occ, 0.08, 1.0);
  return mix(1.0, rawAo, clamp(uAoStrength, 0.0, 1.0));
}

float calcSoftShadow(vec3 ro, vec3 rd) {
  if (uSoftShadow == 0) return 1.0;
  float res = 1.0;
  float t = 0.04;
  for (int i = 0; i < 18; i++) {
    float h = mapDist(ro + rd * t);
    res = min(res, 7.0 * h / t);
    t += clamp(h, 0.025, 0.25);
    if (res < 0.05 || t > 3.5) break;
  }
  return clamp(res, 0.2, 1.0);
}

vec3 getSkyColor(vec3 rd, vec3 sunDir) {
  float sunAmt = max(dot(rd, sunDir), 0.0);
  float horizon = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);

  vec3 mist = uColorSky;
  vec3 zenith = uColorSky * vec3(0.32, 0.42, 0.62) + vec3(0.012, 0.018, 0.032);
  vec3 sunTint = mix(vec3(0.96, 0.78, 0.52), uColorHighlight, 0.45);

  vec3 sky = mix(mist, zenith, pow(horizon, 0.72));
  float sunStrength = clamp(uKeyIntensity * 0.55, 0.25, 1.25);
  sky += sunTint * pow(sunAmt, 9.0) * 0.32 * sunStrength;
  sky += sunTint * pow(sunAmt, 56.0) * 0.48 * sunStrength;
  return sky;
}

vec3 getMaterialAlbedo(float trap) {
  vec3 col = mix(uColorShadow, uColorMid, smoothstep(0.1, 0.58, trap));
  return mix(col, uColorHighlight, smoothstep(0.56, 0.94, trap));
}

// --- Procedural 3D Surface Materials (evaluated once per hit pixel, zero cost in raymarch loop) ---
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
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

// Evaluates scalar surface heightfield for tangent-plane normal bump relief
float sampleSurfaceHeight(vec3 p, vec3 n) {
  if (uMaterialMode == 0) {
    // Coral Bronze: organic calcareous pores + rippling travertine micro-ridges
    float g1 = gyroid3D(p * 13.0);
    float g2 = gyroid3D(p * 31.0 + vec3(g1 * 1.15));
    float g3 = gyroid3D(p * 64.0 - vec3(g2 * 0.7));
    return 0.48 * g1 + 0.36 * smoothstep(-0.75, 0.75, g2) + 0.16 * g3;
  } else if (uMaterialMode == 1) {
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
    return (sed * 0.55 + pit) * (1.0 - mortar * 0.75) - mortar * 0.95;
  } else if (uMaterialMode == 2) {
    // Quartz Strata: domain-warped geological bands + sharp crystalline cleavage facets
    float warp = fbm3D(p * 4.2) * 1.25;
    float strata = sin(p.y * 12.0 + (p.x + p.z) * 4.5 + warp * 5.0);
    float facetA = abs(gyroid3D(p * 19.0 + vec3(warp)));
    float facetB = abs(gyroid3D(p * 42.0 - vec3(warp * 0.5)));
    return 0.42 * strata + 0.40 * (1.0 - facetA) + 0.18 * (1.0 - facetB);
  } else {
    // Basalt Ore: stratified canyon ledges + fractured volcanic rock + recessed metallic veins
    float stratN = fbm3D(vec3(p.x * 3.4, p.y * 12.5, p.z * 3.4));
    float ledges = sin(p.y * 13.0 + stratN * 4.8);
    float cracks = abs(gyroid3D(p * 7.2 + vec3(stratN * 1.6)));
    float rockGrain = fbm3D(p * 24.0) * 0.65 + gyroid3D(p * 50.0) * 0.18;
    float veinGroove = smoothstep(0.14, 0.015, cracks);
    return 0.36 * ledges + 0.46 * rockGrain - 0.38 * veinGroove;
  }
}

struct SurfaceMaterialSample {
  vec3 albedo;
  vec3 normal;
  float specScale;
  float shininess;
  float fresnelBoost;
};

SurfaceMaterialSample evaluateSurfaceMaterial(
  vec3 p,
  vec3 n,
  vec3 baseAlbedo,
  float t,
  float pixelCone
) {
  SurfaceMaterialSample mat;
  mat.albedo = baseAlbedo;
  mat.normal = n;
  mat.specScale = 1.0;
  mat.shininess = 36.0;
  mat.fresnelBoost = 1.0;

  float rawStrength = clamp(uTextureStrength, 0.0, 1.0);
  if (rawStrength < 0.005) {
    return mat;
  }

  // Normalize world-space texture scale per realm (Kleinian Canyon is ~2x wider scale)
  #if REALM_ID == 3
  float realmTexScale = 0.52;
  #else
  float realmTexScale = 1.0;
  #endif
  vec3 tp = p * realmTexScale;

  // Distance attenuation keeps far surfaces silky and shimmer-free
  float distFade = clamp(1.0 / (1.0 + t * t * 0.042), 0.14, 1.0);
  float texAmt = rawStrength * distFade;

  // Adaptive finite-difference step matched to screen footprint for natural anti-aliasing
  float bumpEps = max(0.0032, t * pixelCone * 1.65) * realmTexScale;
  vec2 e = vec2(bumpEps, -bumpEps);
  vec3 grad = (
    e.xyy * sampleSurfaceHeight(tp + e.xyy, n) +
    e.yyx * sampleSurfaceHeight(tp + e.yyx, n) +
    e.yxy * sampleSurfaceHeight(tp + e.yxy, n) +
    e.xxx * sampleSurfaceHeight(tp + e.xxx, n)
  ) / max(4.0 * bumpEps * bumpEps, 1e-6);
  // Clamp extreme gradient spikes on sharp creases before projecting onto tangent plane
  float gradLen = length(grad);
  if (gradLen > 38.0) {
    grad *= 38.0 / gradLen;
  }
  vec3 tangentGrad = grad - n * dot(grad, n);

  if (uMaterialMode == 0) {
    // --- Coral Bronze ---
    float g1 = gyroid3D(tp * 13.0);
    float g2 = gyroid3D(tp * 31.0 + vec3(g1 * 1.15));
    float pore = smoothstep(0.15, -0.85, g2);
    float crest = smoothstep(-0.15, 0.92, g1 * 0.65 + g2 * 0.35);

    vec3 patinaCol = mix(uColorShadow * 0.72, vec3(0.07, 0.17, 0.16), 0.36);
    vec3 gildedCrest = mix(baseAlbedo * 1.16, uColorHighlight * 1.12, 0.28);
    vec3 texturedCol = mix(baseAlbedo, patinaCol, pore * 0.44);
    texturedCol = mix(texturedCol, gildedCrest, crest * 0.36);

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.011 * texAmt));
    mat.specScale = mix(1.0, mix(0.45, 1.55, crest) * (1.0 - pore * 0.4), texAmt);
    mat.shininess = mix(36.0, mix(22.0, 54.0, crest), texAmt);
    mat.fresnelBoost = mix(1.0, 1.15, crest * texAmt);
  } else if (uMaterialMode == 1) {
    // --- Carved Sandstone & Inlaid Brass ---
    vec3 bp = tp * 6.8;
    float course = floor(bp.y);
    bp.xz += mod(course, 2.0) * 0.5;
    vec3 cellId = floor(bp);
    vec3 f = abs(fract(bp) - 0.5);
    vec3 faceMask = 1.0 - smoothstep(0.68, 0.92, abs(n));

    float seamX = smoothstep(0.43, 0.485, f.x) * faceMask.x;
    float seamY = smoothstep(0.42, 0.485, f.y) * faceMask.y;
    float seamZ = smoothstep(0.43, 0.485, f.z) * faceMask.z;
    float mortar = clamp(max(seamY, max(seamX, seamZ)), 0.0, 1.0);

    // Subtle per-block tonal shift + horizontal sedimentary sandstone grain
    float blockTone = mix(0.88, 1.12, hash31(cellId));
    float sed = fbm3D(vec3(tp.x * 8.5, tp.y * 26.0, tp.z * 8.5));
    float brassBand =
      smoothstep(0.385, 0.415, f.y) *
      (1.0 - smoothstep(0.43, 0.46, f.y)) *
      faceMask.y *
      step(0.5, mod(course, 2.0));

    vec3 stoneCol = baseAlbedo * blockTone * mix(0.86, 1.10, sed);
    stoneCol = mix(stoneCol, uColorShadow * 0.55, mortar * 0.65);
    vec3 brassCol = mix(vec3(0.88, 0.69, 0.34), uColorHighlight * 1.15, 0.42);
    vec3 texturedCol = mix(stoneCol, brassCol, brassBand * 0.78);

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.013 * texAmt));
    mat.specScale = mix(1.0, mix(0.42, 2.25, brassBand) * (1.0 - mortar * 0.75), texAmt);
    mat.shininess = mix(36.0, mix(18.0, 68.0, brassBand), texAmt);
    mat.fresnelBoost = mix(1.0, mix(0.85, 1.35, brassBand), texAmt);
  } else if (uMaterialMode == 2) {
    // --- Faceted Quartz & Mineral Strata ---
    float warp = fbm3D(tp * 4.2) * 1.25;
    float strataWave = sin(tp.y * 12.0 + (tp.x + tp.z) * 4.5 + warp * 5.0);
    float band = smoothstep(-0.35, 0.55, sin(strataWave * 2.4));
    float facet = abs(gyroid3D(tp * 19.0 + vec3(warp)));
    float crystalSpark = smoothstep(0.34, 0.04, facet);

    vec3 darkVein = mix(baseAlbedo * 0.72, uColorShadow * 0.95, 0.32);
    vec3 quartzLayer = mix(baseAlbedo * 1.14, uColorHighlight * 1.18 + vec3(0.05), 0.38);
    vec3 texturedCol = mix(darkVein, quartzLayer, band);
    texturedCol += uColorHighlight * crystalSpark * 0.16;

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.012 * texAmt));
    mat.specScale = mix(1.0, mix(1.15, 2.15, crystalSpark), texAmt);
    mat.shininess = mix(36.0, mix(56.0, 96.0, crystalSpark), texAmt);
    mat.fresnelBoost = mix(1.0, 1.48, texAmt);
  } else {
    // --- Columnar Basalt & Gilded Ore Veins ---
    float stratN = fbm3D(vec3(tp.x * 3.4, tp.y * 12.5, tp.z * 3.4));
    float ledges = 0.5 + 0.5 * sin(tp.y * 13.0 + stratN * 4.8);
    float cracks = abs(gyroid3D(tp * 7.2 + vec3(stratN * 1.6)));
    float rockGrain = fbm3D(tp * 24.0);
    float veinMask = smoothstep(0.115, 0.018, cracks) * smoothstep(0.28, 0.70, fbm3D(tp * 4.8 + vec3(7.3)));

    vec3 basaltCol = baseAlbedo * mix(0.76, 1.14, ledges * 0.55 + rockGrain * 0.45);
    basaltCol = mix(basaltCol, uColorShadow * 0.62, smoothstep(0.22, 0.04, cracks) * 0.45);
    vec3 oreCol = mix(uColorHighlight * 1.2, vec3(0.98, 0.73, 0.36), 0.52);
    vec3 texturedCol = mix(basaltCol, oreCol, veinMask * 0.88);

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.014 * texAmt));
    mat.specScale = mix(1.0, mix(0.36, 2.45, veinMask), texAmt);
    mat.shininess = mix(36.0, mix(18.0, 74.0, veinMask), texAmt);
    mat.fresnelBoost = mix(1.0, mix(0.88, 1.4, veinMask), texAmt);
  }

  return mat;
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
  vec2 fragCoord = vUv * uResolution;
  float minRes = min(uResolution.x, uResolution.y);
  vec2 uv = (fragCoord - 0.5 * uResolution) / minRes;

  float fov = 1.25;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamForward * fov + uCamRight * uv.x + uCamUp * uv.y);

  vec3 sunDir = normalize(uSunDir);
  vec3 skyCol = getSkyColor(rd, sunDir);

  float t = 0.0;
  float maxDist = 11.5;
  bool shouldMarch = true;

  #if REALM_ID == 0 || REALM_ID == 1
  // Analytical bounding sphere early-out: sky rays skip the entire raymarch loop
  vec2 bHit = intersectBoundingSphere(ro, rd, 2.05);
  if (bHit.y < 0.0) {
    shouldMarch = false;
  } else {
    t = max(0.0, bHit.x);
    maxDist = min(maxDist, bHit.y);
  }
  #endif

  bool hit = false;
  int stepsUsed = 0;
  // Cone-matched surface threshold saves iterations at distance while staying crisp up close
  float pixelCone = 0.72 / max(minRes, 1.0);

  if (shouldMarch) {
    for (int i = 0; i < 110; i++) {
      if (i >= uMaxSteps) break;
      stepsUsed = i;
      float d = mapDist(ro + rd * t);
      float eps = max(0.00075, t * pixelCone);
      if (d < eps) {
        hit = true;
        break;
      }
      t += d * 0.92;
      if (t > maxDist) break;
    }
  }

  vec3 col = skyCol;
  if (hit) {
    vec3 p = ro + rd * t;
    float eps = max(0.001, t * pixelCone * 1.45);
    vec3 geomN = calcNormal(p, eps);
    float trap = evalOrbitTrap(p);
    vec3 baseAlbedo = getMaterialAlbedo(trap);

    // Evaluate per-realm 3D procedural surface texture & tangent-plane normal relief
    SurfaceMaterialSample surf = evaluateSurfaceMaterial(p, geomN, baseAlbedo, t, pixelCone);
    vec3 n = surf.normal;
    vec3 albedo = surf.albedo;

    float diff = max(dot(n, sunDir), 0.0);
    float ao = calcAO(p, geomN);
    // Skip expensive 18-step soft shadow march when macro geometry faces away from the sun
    float shadow = dot(geomN, sunDir) > 0.001 ? calcSoftShadow(p + geomN * 0.015, sunDir) : 0.2;

    // Directional sunlight + cool sky hemisphere fill + warm ground bounce
    float hemi = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    float back = max(dot(n, normalize(vec3(-sunDir.x, 0.15, -sunDir.z))), 0.0);

    vec3 h = normalize(sunDir - rd);
    float spec =
      diff > 0.001
        ? pow(max(dot(n, h), 0.0), surf.shininess) * clamp(uSpecular, 0.0, 1.4) * surf.specScale
        : 0.0;
    float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 4.0) * surf.fresnelBoost;

    vec3 keyColor = mix(vec3(1.04, 0.88, 0.70), uColorHighlight * 1.15 + vec3(0.2), 0.3);
    vec3 skyFill = uColorSky * 1.45 + vec3(0.14, 0.22, 0.34);
    vec3 bounceFill = uColorShadow * 0.85 + vec3(0.16, 0.12, 0.10);

    vec3 lighting = vec3(0.0);
    lighting += keyColor * diff * shadow * clamp(uKeyIntensity, 0.2, 2.8);
    lighting += mix(bounceFill, skyFill, hemi) * ao * 0.72;
    lighting += bounceFill * back * ao * 0.34;

    col = albedo * lighting;
    col += keyColor * spec * shadow * ao;
    col += skyFill * fresnel * ao * 0.36;

    // Subtle ridge accent on fine recursive detail
    float ridgeGlow = float(stepsUsed) / float(max(uMaxSteps, 1));
    col += uColorHighlight * ridgeGlow * 0.12;

    // Horizon-matched exponential atmospheric fog
    float fogAmount = 1.0 - exp(-t * t * max(uFog, 0.02) * 0.11);
    col = mix(col, skyCol, clamp(fogAmount, 0.0, 1.0));
  }

  // Subtle architectural edge vignette
  vec2 q = vUv * (1.0 - vUv);
  float vig = pow(clamp(q.x * q.y * 16.0, 0.0, 1.0), 0.14);
  col *= mix(0.74, 1.0, vig);

  col = acesToneMap(col * clamp(uExposure, 0.5, 2.2));
  col = pow(col, vec3(1.0 / 2.2));
  outColor = vec4(col, 1.0);
}
`;

/**
 * Generates a compile-time specialized GLSL ES 3.00 fragment shader for a specific fractal realm,
 * eliminating runtime branching and minimizing GPU register pressure per thread.
 */
export function createFragmentShaderSource(realmIndex: number): string {
  return `#version 300 es\n#define REALM_ID ${realmIndex}\n${FRAGMENT_SHADER_BODY}`;
}
