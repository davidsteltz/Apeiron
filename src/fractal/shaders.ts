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

export const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uResolution;
uniform float uTime;
uniform int uRealm;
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
uniform vec3 uColorShadow;
uniform vec3 uColorMid;
uniform vec3 uColorHighlight;
uniform vec3 uColorSky;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Returns vec2(distance, orbitTrap)
vec2 deMandelbulb(vec3 p) {
  vec3 z = p;
  float dr = 1.0;
  float r = 0.0;
  float trap = 1e6;
  float power = clamp(uPower, 2.5, 14.0);
  float twist = (uScale - 1.0) * 0.45;

  for (int i = 0; i < 8; i++) {
    r = length(z);
    if (r > 2.2) break;
    float safeR = max(r, 1e-5);
    float theta = acos(clamp(z.y / safeR, -1.0, 1.0));
    float phi = atan(z.z, z.x) + twist * float(i) * 0.12;
    dr = pow(safeR, power - 1.0) * power * dr + 1.0;

    float zr = pow(safeR, power);
    theta *= power;
    phi *= power;

    z = zr * vec3(
      sin(theta) * cos(phi),
      cos(theta),
      sin(theta) * sin(phi)
    );
    z += p;
    trap = min(trap, dot(z, z));
  }
  float d = 0.5 * log(max(r, 1e-4)) * r / max(dr, 1e-4);
  float trapNorm = clamp(1.0 - exp(-trap * 1.15), 0.0, 1.0);
  return vec2(d, trapNorm);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

vec2 deMenger(vec3 p) {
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
  return vec2(d, clamp(trap, 0.0, 1.0));
}

vec2 deApollonian(vec3 p) {
  vec3 q = p;
  float scale = 1.0;
  float trap = 1e6;
  float invScale = clamp(uPower, 1.05, 1.75);
  float foldBias = clamp(uScale, 0.55, 1.65);

  for (int i = 0; i < 7; i++) {
    q = -1.0 + 2.0 * fract(0.5 * q + 0.5);
    q *= foldBias;
    float r2 = dot(q, q);
    float k = invScale / max(r2, 0.14);
    q *= k;
    scale *= k * foldBias;
    trap = min(trap, r2);
  }
  float d = 0.24 * abs(q.y) / max(scale, 1e-4);
  return vec2(d, clamp(trap * 0.8, 0.0, 1.0));
}

vec2 deKleinian(vec3 p) {
  vec3 z = p;
  float dr = 1.0;
  float trap = 1e6;
  float boxScale = -clamp(uPower, 1.8, 3.0);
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
    dr = dr * abs(boxScale) + 1.0;
    trap = min(trap, r2);
  }
  float d = (length(z) - abs(boxScale - 1.0)) / max(abs(dr), 1e-4) - pow(abs(boxScale), -7.0);
  return vec2(max(d, 0.0), clamp(sqrt(trap) * 0.45, 0.0, 1.0));
}

vec2 mapScene(vec3 p) {
  if (uRealm == 0) return deMandelbulb(p);
  if (uRealm == 1) return deMenger(p);
  if (uRealm == 2) return deApollonian(p);
  return deKleinian(p);
}

vec3 calcNormal(vec3 p, float eps) {
  vec2 e = vec2(eps, -eps);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

float calcAO(vec3 p, vec3 n) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.025 + 0.085 * float(i);
    float d = mapScene(p + n * h).x;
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
    float h = mapScene(ro + rd * t).x;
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
  vec2 uv = (fragCoord - 0.5 * uResolution) / min(uResolution.x, uResolution.y);

  float fov = 1.25;
  vec3 ro = uCamPos;
  vec3 rd = normalize(uCamForward * fov + uCamRight * uv.x + uCamUp * uv.y);

  vec3 sunDir = normalize(uSunDir);
  vec3 skyCol = getSkyColor(rd, sunDir);

  float t = 0.0;
  float maxDist = 11.5;
  float trap = 0.0;
  bool hit = false;
  int stepsUsed = 0;

  for (int i = 0; i < 110; i++) {
    if (i >= uMaxSteps) break;
    stepsUsed = i;
    vec3 p = ro + rd * t;
    vec2 res = mapScene(p);
    float d = res.x;
    trap = res.y;
    float eps = 0.0008 + t * 0.0009;
    if (d < eps) {
      hit = true;
      break;
    }
    t += d * 0.88;
    if (t > maxDist) break;
  }

  vec3 col = skyCol;
  if (hit) {
    vec3 p = ro + rd * t;
    float eps = max(0.001, t * 0.0014);
    vec3 n = calcNormal(p, eps);
    float ao = calcAO(p, n);
    float shadow = calcSoftShadow(p + n * 0.015, sunDir);

    vec3 albedo = getMaterialAlbedo(trap);

    // Directional sunlight + cool sky hemisphere fill + warm ground bounce
    float diff = max(dot(n, sunDir), 0.0);
    float hemi = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
    float back = max(dot(n, normalize(vec3(-sunDir.x, 0.15, -sunDir.z))), 0.0);

    vec3 h = normalize(sunDir - rd);
    float spec = pow(max(dot(n, h), 0.0), 36.0) * clamp(uSpecular, 0.0, 1.4);
    float fresnel = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);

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
