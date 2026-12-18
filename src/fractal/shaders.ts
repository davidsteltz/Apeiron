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
  if (uSoftShadow == 0) return 1.0;
  float res = 1.0;
  float t = 0.035;
  float ph = 1e10;
  for (int i = 0; i < 18; i++) {
    float h = mapDist(ro + rd * t);
    // Improved penumbra estimator prevents banding near grazing fractal edges
    float y = h * h / max(2.0 * ph, 1e-5);
    float d = sqrt(max(0.0, h * h - y * y));
    res = min(res, 8.0 * d / max(0.001, t - y));
    ph = h;
    t += clamp(h, 0.022, 0.24);
    if (res < 0.03 || t > 3.8) break;
  }
  return clamp(res, 0.08, 1.0);
}

// --- Radiometric Color & PBR Math ---
const float PI = 3.14159265359;

struct PaletteLinear {
  vec3 shadow;
  vec3 mid;
  vec3 highlight;
  vec3 sky;
};

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

// Interleaved Gradient Noise for band-free volumetric dithering and 8-bit output
float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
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

// Physically inspired Rayleigh + Mie sky dome with subtle drifting high-altitude cirrus mist
vec3 getSkyColor(vec3 rd, vec3 sunDir, PaletteLinear pal, bool withClouds) {
  float sunAmt = max(dot(rd, sunDir), 0.0);
  float up = clamp(rd.y, 0.0, 1.0);
  float down = clamp(-rd.y, 0.0, 1.0);
  float horizonBand = exp(-abs(rd.y) * 5.2);

  // Calibrated atmospheric palette in linear space (preserves velvety dark twilight with luminous horizon)
  vec3 baseAtmos = pal.sky * 2.15 + vec3(0.010, 0.013, 0.020);
  vec3 zenith = baseAtmos * vec3(0.32, 0.44, 0.68) + vec3(0.004, 0.008, 0.018);
  vec3 nadir = baseAtmos * 0.42 + pal.shadow * 0.24;
  vec3 sunTint = mix(vec3(1.0, 0.72, 0.42), pal.highlight * 1.35 + vec3(0.18), 0.42);
  vec3 horizonGlow = mix(baseAtmos * 1.95, sunTint * 0.55, 0.28 + 0.42 * pow(sunAmt, 2.2));

  vec3 sky = mix(baseAtmos, zenith, pow(up, 0.58));
  sky = mix(sky, nadir, pow(down, 0.65));
  sky = mix(sky, horizonGlow, horizonBand * 0.72);

  float sunStrength = clamp(uKeyIntensity * 0.62, 0.25, 1.5);
  // Broad Mie atmospheric aureole + crisp solar corona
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
    vec3 cloudLight = mix(baseAtmos * 1.7 + vec3(0.025, 0.03, 0.04), sunTint * 0.92, pow(sunAmt, 3.0) * 0.78 + 0.14);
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

// Jimenez multi-bounce colored AO restores warm saturated bounce inside deep crevices
vec3 multiBounceAO(float ao, vec3 albedo) {
  vec3 a = 2.0404 * albedo - 0.3324;
  vec3 b = -4.7951 * albedo + 0.6417;
  vec3 c = 2.7552 * albedo + 0.6903;
  return max(vec3(ao), ((ao * a + b) * ao + c) * ao);
}

// Lagarde Frostbite specular occlusion prevents bright IBL leaks inside shadowed cavities
float computeSpecularAO(float NdotV, float ao, float roughness) {
  return clamp(pow(NdotV + ao, exp2(-16.0 * roughness - 1.0)) - 1.0 + ao, 0.0, 1.0);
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

  // Macro curvature weathering (sun-bleached convex edges + mineral patina in concave folds)
  float convexWear = smoothstep(0.10, 0.62, curvature);
  float concaveDust = smoothstep(-0.06, -0.48, curvature);

  float rawStrength = clamp(uTextureStrength, 0.0, 1.0);
  if (rawStrength < 0.005) {
    mat.albedo = mix(mat.albedo, mat.albedo * 1.15 + pal.highlight * 0.08, convexWear * 0.25);
    return mat;
  }

  // Normalize world-space texture scale per realm (Kleinian Canyon is ~2x wider scale)
  #if REALM_ID == 3
  float realmTexScale = 0.52;
  #else
  float realmTexScale = 1.0;
  #endif
  vec3 tp = p * realmTexScale;

  // Distance attenuation keeps far surfaces velvety and shimmer-free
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
  float gradLen = length(grad);
  if (gradLen > 38.0) {
    grad *= 38.0 / gradLen;
  }
  vec3 tangentGrad = grad - n * dot(grad, n);

  if (uMaterialMode == 0) {
    // --- Coral Bronze (Calcified Organic Coral + Burnished Bronze Crests + Warm SSS) ---
    float g1 = gyroid3D(tp * 13.0);
    float g2 = gyroid3D(tp * 31.0 + vec3(g1 * 1.15));
    float pore = smoothstep(0.18, -0.85, g2);
    float crest = smoothstep(-0.12, 0.90, g1 * 0.65 + g2 * 0.35);

    vec3 patinaCol = mix(pal.shadow * 0.65, vec3(0.015, 0.055, 0.052), 0.42);
    vec3 gildedCrest = mix(baseAlbedo * 1.18, pal.highlight * 1.14, 0.34);
    vec3 texturedCol = mix(baseAlbedo, patinaCol, pore * 0.48);
    texturedCol = mix(texturedCol, gildedCrest, crest * 0.42);
    // Sun-bleached calcareous coral tips along outer ridges
    texturedCol = mix(texturedCol, pal.highlight * 1.12 + vec3(0.05, 0.03, 0.01), convexWear * 0.30);
    texturedCol = mix(texturedCol, patinaCol, concaveDust * 0.25);

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.012 * texAmt));
    mat.roughness = mix(0.48, clamp(mix(0.84, 0.30, crest) + pore * 0.14 - convexWear * 0.06, 0.18, 0.94), texAmt);
    mat.metallic = mix(0.05, mix(0.02, 0.46, crest) * (1.0 - pore * 0.7), texAmt);
    mat.sssStrength = 0.52 * (1.0 - mat.metallic * 0.6);
    mat.sssTint = mix(vec3(0.95, 0.42, 0.16), pal.highlight, 0.48);
  } else if (uMaterialMode == 1) {
    // --- Carved Sandstone & Inlaid Metallic Brass ---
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

    float blockTone = mix(0.84, 1.16, hash31(cellId));
    float sed = fbm3D(vec3(tp.x * 8.5, tp.y * 26.0, tp.z * 8.5));
    float brassBand =
      smoothstep(0.382, 0.412, f.y) *
      (1.0 - smoothstep(0.432, 0.462, f.y)) *
      faceMask.y *
      step(0.5, mod(course, 2.0));

    vec3 stoneCol = baseAlbedo * blockTone * mix(0.82, 1.14, sed);
    stoneCol = mix(stoneCol, pal.shadow * 0.35, mortar * 0.76);
    // Chiseled pale sandstone edge wear on cathedral corners
    stoneCol = mix(stoneCol, pal.highlight * 1.05, convexWear * (1.0 - mortar) * 0.24);
    stoneCol = mix(stoneCol, pal.shadow * 0.45, concaveDust * 0.32);

    vec3 brassCol = mix(vec3(0.78, 0.49, 0.14), pal.highlight * 1.18, 0.38);
    vec3 texturedCol = mix(stoneCol, brassCol, brassBand * 0.90);

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.014 * texAmt));
    mat.roughness = mix(0.52, clamp(mix(0.86, 0.20, brassBand) + mortar * 0.10, 0.16, 0.95), texAmt);
    mat.metallic = mix(0.04, mix(0.0, 0.90, brassBand) * (1.0 - mortar), texAmt);
    mat.sssStrength = 0.16 * (1.0 - brassBand);
    mat.sssTint = mix(vec3(0.92, 0.56, 0.26), pal.highlight, 0.4);
  } else if (uMaterialMode == 2) {
    // --- Faceted Quartz & Mineral Strata (Glassy Micro-Facets + Translucent Mineral SSS) ---
    float warp = fbm3D(tp * 4.2) * 1.25;
    float strataWave = sin(tp.y * 12.0 + (tp.x + tp.z) * 4.5 + warp * 5.0);
    float band = smoothstep(-0.35, 0.55, sin(strataWave * 2.4));
    float facet = abs(gyroid3D(tp * 19.0 + vec3(warp)));
    float crystalSpark = smoothstep(0.32, 0.03, facet);

    vec3 darkVein = mix(baseAlbedo * 0.62, pal.shadow * 0.92, 0.38);
    vec3 quartzLayer = mix(baseAlbedo * 1.18, pal.highlight * 1.22 + vec3(0.04), 0.42);
    vec3 texturedCol = mix(darkVein, quartzLayer, band);
    // Frosted crystalline cleavage edges
    texturedCol = mix(texturedCol, pal.highlight * 1.35 + vec3(0.08), (crystalSpark * 0.22 + convexWear * 0.26));

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.013 * texAmt));
    mat.roughness = mix(0.32, clamp(mix(0.36, 0.11, crystalSpark) - band * 0.08, 0.09, 0.58), texAmt);
    mat.metallic = mix(0.04, mix(0.04, 0.26, crystalSpark), texAmt);
    mat.sssStrength = 0.72;
    mat.sssTint = mix(vec3(0.14, 0.85, 0.78), pal.highlight * 1.25, 0.52);
  } else {
    // --- Columnar Basalt & Gilded Ore Veins (Matte Volcanic Rock + Metallic Gold Veins) ---
    float stratN = fbm3D(vec3(tp.x * 3.4, tp.y * 12.5, tp.z * 3.4));
    float ledges = 0.5 + 0.5 * sin(tp.y * 13.0 + stratN * 4.8);
    float cracks = abs(gyroid3D(tp * 7.2 + vec3(stratN * 1.6)));
    float rockGrain = fbm3D(tp * 24.0);
    float veinMask = smoothstep(0.115, 0.016, cracks) * smoothstep(0.26, 0.68, fbm3D(tp * 4.8 + vec3(7.3)));

    vec3 basaltCol = baseAlbedo * mix(0.68, 1.18, ledges * 0.52 + rockGrain * 0.48);
    basaltCol = mix(basaltCol, pal.shadow * 0.42, smoothstep(0.22, 0.04, cracks) * 0.55);
    // Eroded slate-gray cliff lips on sharp canyon ridges
    basaltCol = mix(basaltCol, basaltCol * 1.35 + vec3(0.025, 0.024, 0.028), convexWear * 0.28);

    vec3 oreCol = mix(pal.highlight * 1.25, vec3(0.95, 0.54, 0.16), 0.55);
    vec3 texturedCol = mix(basaltCol, oreCol, veinMask * 0.94);

    mat.albedo = mix(baseAlbedo, texturedCol, texAmt);
    mat.normal = normalize(n - tangentGrad * (0.015 * texAmt));
    mat.roughness = mix(0.64, clamp(mix(0.88, 0.18, veinMask) - convexWear * 0.06, 0.14, 0.95), texAmt);
    mat.metallic = mix(0.04, mix(0.02, 0.92, veinMask), texAmt);
    mat.sssStrength = 0.06;
    mat.sssTint = oreCol;
  }

  return mat;
}

// Lightweight 4-tap IGN-dithered volumetric sun-shaft scatter (hardware GPU path only)
float sampleVolumetricScatter(vec3 ro, vec3 rd, float maxT, vec3 sunDir, float dither) {
  if (uSoftShadow == 0) return 0.0;
  float marchDist = min(maxT, 4.6);
  if (marchDist < 0.35) return 0.0;
  float stepLen = marchDist * 0.25;
  float accum = 0.0;
  for (int i = 0; i < 4; i++) {
    float sampleT = (float(i) + dither) * stepLen;
    vec3 sp = ro + rd * sampleT;
    // Measure open sky exposure toward the sun at this point in the air volume
    float dLight = mapDist(sp + sunDir * 0.38);
    float openAir = smoothstep(0.02, 0.32, dLight);
    accum += openAir;
  }
  return accum * 0.25 * clamp(marchDist / 4.2, 0.0, 1.0);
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

  // Decode sRGB palette inputs into true linear radiometric space once per pixel
  PaletteLinear pal;
  pal.shadow = srgbToLinear(uColorShadow);
  pal.mid = srgbToLinear(uColorMid);
  pal.highlight = srgbToLinear(uColorHighlight);
  pal.sky = srgbToLinear(uColorSky);

  vec3 sunDir = normalize(uSunDir);
  vec3 skyCol = getSkyColor(rd, sunDir, pal, true);
  float dither = ign(fragCoord);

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
  vec3 sunColor = mix(vec3(1.0, 0.78, 0.52), pal.highlight * 1.35 + vec3(0.18), 0.32);

  if (hit) {
    vec3 p = ro + rd * t;
    float eps = max(0.001, t * pixelCone * 1.45);
    vec4 nCurv = calcNormalAndCurvature(p, eps);
    vec3 geomN = nCurv.xyz;
    float curvature = nCurv.w;

    float trap = evalOrbitTrap(p);
    vec3 baseAlbedo = getMaterialAlbedo(trap, pal);

    // Evaluate bespoke procedural 3D PBR material + tangent-plane normal relief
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

    // Skip expensive 18-step soft shadow march when macro geometry faces away from the sun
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

    // --- Indirect IBL: Sky Hemisphere Diffuse + Roughness-Filtered Sky Reflections ---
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
    float specAO = computeSpecularAO(NdotV, ao, surf.roughness);
    vec3 indirectSpec = envRefl * F_ibl * specAO * clamp(0.42 + specControl * 0.58, 0.0, 1.8);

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
    col += pal.highlight * filigree * filigree * 0.08 * (0.4 + 0.6 * ao);

    // --- Dual-Component Aerial Perspective (Extinction + Warm Mie Forward In-Scatter) ---
    float fogDensity = max(uFog, 0.02);
    float fogExtinction = 1.0 - exp(-t * t * fogDensity * 0.095);
    float miePhase = pow(max(dot(rd, sunDir), 0.0), 4.5);
    vec3 fogColor = mix(skyCol, sunColor * (0.42 + 0.45 * clamp(uKeyIntensity * 0.5, 0.2, 1.2)), miePhase * 0.52);
    col = mix(col, fogColor, clamp(fogExtinction, 0.0, 1.0));

    // Subtle volumetric sun-shaft veil streaming through open fractal cavities (GPU only)
    float godRay = sampleVolumetricScatter(ro, rd, t, sunDir, dither);
    col += sunColor * godRay * (0.045 + 0.14 * miePhase) * clamp(uKeyIntensity * 0.6, 0.25, 1.4) * clamp(fogDensity * 3.8, 0.35, 1.15);
  }

  // Subtle natural optical lens vignette
  vec2 q = vUv * (1.0 - vUv);
  float vig = pow(clamp(q.x * q.y * 16.0, 0.0, 1.0), 0.13);
  col *= mix(0.76, 1.0, vig);

  // Filmic ACES tone mapping + subtle photographic warm highlight polish
  col = acesToneMap(col * clamp(uExposure, 0.5, 2.2) * 1.12);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Sub-pixel 1-LSB IGN dither eliminates 8-bit sky and fog gradient banding
  col += (dither - 0.5) / 255.0;
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/**
 * Generates a compile-time specialized GLSL ES 3.00 fragment shader for a specific fractal realm,
 * eliminating runtime branching and minimizing GPU register pressure per thread.
 */
export function createFragmentShaderSource(realmIndex: number): string {
  return `#version 300 es\n#define REALM_ID ${realmIndex}\n${FRAGMENT_SHADER_BODY}`;
}
