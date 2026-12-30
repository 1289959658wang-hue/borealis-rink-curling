// Custom GLSL Atmospheric Shaders for Borealis Rink:
// 1. Animated Borealis Aurora Clerestory Skylight (flowing Northern Lights behind Nordic glass bays)
// 2. Volumetric Arena Spotlight Shafts / God Rays (Fresnel soft-edge cones + drifting ice motes)
// 3. Low-Lying Chilled Rink Vapor / Cold Ice Mist (animated 2D FBM mist hugging aprons & board edges)
import * as THREE from '../../vendor/three.module.min.js';

// ============================================================================
// 1. ANIMATED BOREALIS AURORA CLERESTORY SKYLIGHT
// ============================================================================
const AURORA_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03;
    a *= 0.5;
  }
  return v;
}

float auroraCurtain(vec2 uv, float t, float freq, float phase, float baseH) {
  float wave =
    sin(uv.x * freq + t * 0.45 + phase) * 0.14 +
    sin(uv.x * freq * 2.2 - t * 0.30 + phase * 1.7) * 0.06;
  float n = fbm(vec2(uv.x * 5.2 + t * 0.09, uv.y * 1.8 - t * 0.04));
  float ridge = baseH + wave + (n - 0.5) * 0.16;
  float dist = uv.y - ridge;
  // Crisp luminous bottom edge sweeping upward into fine vertical aurora curtains!
  float belowFade = smoothstep(-0.08, 0.015, dist);
  float aboveFade = exp(-max(0.0, dist) * 6.8);
  float striations = 0.45 + 0.55 * pow(noise(vec2(uv.x * 34.0 + sin(t * 0.25) * 1.8, uv.y * 1.9)), 1.4);
  float horizMask = 0.52 + 0.48 * sin(uv.x * 6.28318 * 1.4 + phase + t * 0.18);
  return belowFade * aboveFade * striations * horizMask;
}

void main() {
  // Deep arctic midnight-sapphire sky behind Nordic clerestory windows so aurora curtains pop vividly!
  vec3 skyBottom = vec3(0.025, 0.065, 0.135);
  vec3 skyTop = vec3(0.008, 0.022, 0.060);
  vec3 col = mix(skyBottom, skyTop, smoothstep(0.0, 1.0, vUv.y));

  // Distant snowy mountain ridge silhouette along lower window horizon.
  float mtn = 0.13 + 0.07 * sin(vUv.x * 11.0 + 0.6) + 0.045 * sin(vUv.x * 23.0 + 1.9) + 0.025 * noise(vec2(vUv.x * 24.0, 1.0));
  float isMtn = 1.0 - smoothstep(mtn - 0.012, mtn + 0.012, vUv.y);
  col = mix(col, vec3(0.018, 0.042, 0.082), isMtn);

  // Subtle arctic twilight horizon rim just behind the peaks.
  col += vec3(0.015, 0.075, 0.11) * exp(-max(0.0, vUv.y - mtn) * 6.5) * (1.0 - isMtn);

  // Crisp pinpoint circular northern stars in upper night sky (aspect-corrected for macro close-up!).
  vec2 starUv = vec2(vUv.x * 115.0, vUv.y * 10.5);
  vec2 starId = floor(starUv);
  vec2 starF = fract(starUv);
  float starSeed = hash21(starId);
  if (starSeed > 0.88 && vUv.y > mtn + 0.08) {
    vec2 starCenter = vec2(
      0.22 + 0.56 * hash21(starId + vec2(17.3, 4.1)),
      0.22 + 0.56 * hash21(starId + vec2(9.7, 31.4))
    );
    float dStar = length(starF - starCenter);
    float pin = smoothstep(0.13, 0.015, dStar);
    float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + starSeed * 4.5) + starSeed * 60.0);
    col += vec3(0.84, 0.94, 1.0) * pin * twinkle * 0.72 * smoothstep(0.24, 0.68, vUv.y);
  }

  // Three layered flowing Borealis Northern Lights ribbons (vivid emerald -> glacier cyan -> arctic violet).
  float c1 = auroraCurtain(vUv, uTime, 5.5, 0.4, 0.28);
  float c2 = auroraCurtain(vUv, uTime * 1.15, 8.2, 2.5, 0.44);
  float c3 = auroraCurtain(vUv, uTime * 0.85, 4.3, 4.6, 0.22);

  vec3 emerald = vec3(0.04, 0.88, 0.52);
  vec3 glacierCyan = vec3(0.06, 0.72, 0.96);
  vec3 arcticViolet = vec3(0.46, 0.24, 0.92);

  vec3 ribbon1 = mix(emerald, glacierCyan, smoothstep(0.24, 0.72, vUv.y));
  vec3 ribbon2 = mix(glacierCyan, arcticViolet, smoothstep(0.36, 0.88, vUv.y));
  vec3 ribbon3 = mix(vec3(0.05, 0.78, 0.66), vec3(0.22, 0.64, 0.98), vUv.y);

  float skyMask = 1.0 - isMtn * 0.92;
  col += (ribbon1 * c1 * 0.72 + ribbon2 * c2 * 0.54 + ribbon3 * c3 * 0.36) * skyMask;

  // Delicate dark horizontal architectural transom bar across clerestory glass bays.
  float transom = 1.0 - smoothstep(0.010, 0.022, abs(vUv.y - 0.50));
  col = mix(col, vec3(0.05, 0.07, 0.10), transom * 0.82);

  // Soft edge vignette at extreme left/right hall ends.
  float endVignette = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
  col *= 0.65 + 0.35 * endVignette;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createAuroraSkylight({
  centerX = 7.2,
  centerY = 2.18,
  wallZ = -4.08,
  width = 25.0,
  height = 2.45,
} = {}) {
  const group = new THREE.Group();
  group.name = 'BorealisAuroraSkylight';

  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: AURORA_VERTEX_SHADER,
    fragmentShader: AURORA_FRAGMENT_SHADER,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(centerX, centerY, wallZ);
  group.add(mesh);

  return {
    group,
    mesh,
    material: mat,
    disposables: [geo, mat],
    update(elapsedTime) {
      mat.uniforms.uTime.value = elapsedTime;
    },
  };
}

// ============================================================================
// 2. VOLUMETRIC ARENA SPOTLIGHT SHAFTS (GOD RAYS)
// ============================================================================
const SHAFT_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SHAFT_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSeed;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  // Crisp soft-edged Fresnel cone falloff so diagonal stadium light shafts read clearly against the dark timber hall.
  float edgeFade = pow(abs(dot(normalize(vWorldNormal), V)), 1.45);

  // Smooth fade at overhead lamp aperture and silky feather-out well above the ice sheet.
  float topFade = smoothstep(1.0, 0.84, vUv.y);
  float bottomFade = smoothstep(0.10, 0.64, vUv.y);
  float vertical = topFade * bottomFade * (0.48 + 0.52 * vUv.y);

  // Subtle internal light-ray striations & gently drifting sparkling ice-crystal dust motes.
  float rays = 0.70 + 0.30 * noise(vec2(vUv.x * 12.0 + uSeed, vUv.y * 1.8 - uTime * 0.08));
  float moteField = noise(vec2(vWorldPos.x * 3.0 + uTime * 0.14 + uSeed, vWorldPos.y * 3.0 - uTime * 0.12));
  float motes = smoothstep(0.70, 0.94, moteField) * 0.65;

  float alpha = edgeFade * vertical * (rays + motes) * uOpacity;
  gl_FragColor = vec4(uColor * alpha, alpha);
}
`;

export function createVolumetricLightShafts({
  positions = [
    { x: 2.0, y: 4.35, z: -3.65, color: '#ffe4b5', opacity: 0.22, tiltX: -0.52, tiltZ: -0.14 },
    { x: 5.5, y: 4.45, z: -3.72, color: '#a8ebff', opacity: 0.20, tiltX: -0.54, tiltZ: -0.05 },
    { x: 9.1, y: 4.45, z: -3.72, color: '#a8ebff', opacity: 0.20, tiltX: -0.54, tiltZ: 0.05 },
    { x: 12.6, y: 4.35, z: -3.65, color: '#ffe6bb', opacity: 0.23, tiltX: -0.52, tiltZ: 0.14 },
  ],
} = {}) {
  const group = new THREE.Group();
  group.name = 'VolumetricLightShafts';

  const disposables = [];
  const materials = [];

  const coneGeo = new THREE.CylinderGeometry(0.24, 1.58, 6.4, 28, 1, true);
  const lensGeo = new THREE.CircleGeometry(0.24, 16);
  lensGeo.rotateX(Math.PI / 2);

  const lensMat = new THREE.MeshBasicMaterial({
    color: '#fff6e0',
  });

  disposables.push(coneGeo, lensGeo, lensMat);

  positions.forEach((cfg, idx) => {
    const holder = new THREE.Group();
    holder.position.set(cfg.x, cfg.y, cfg.z);
    holder.rotation.set(cfg.tiltX ?? 0.44, 0, cfg.tiltZ ?? 0);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(cfg.color ?? '#e6f4ff') },
        uOpacity: { value: cfg.opacity ?? 0.2 },
        uSeed: { value: idx * 3.71 },
      },
      vertexShader: SHAFT_VERTEX_SHADER,
      fragmentShader: SHAFT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    materials.push(mat);
    disposables.push(mat);

    const shaft = new THREE.Mesh(coneGeo, mat);
    shaft.position.y = -3.35;
    shaft.renderOrder = 6;
    holder.add(shaft);

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.y = 0.02;
    holder.add(lens);

    group.add(holder);
  });

  return {
    group,
    materials,
    disposables,
    update(elapsedTime) {
      for (let i = 0; i < materials.length; i += 1) {
        materials[i].uniforms.uTime.value = elapsedTime;
      }
    },
  };
}

// ============================================================================
// 3. LOW-LYING CHILLED RINK VAPOR / COLD ICE MIST
// ============================================================================
const MIST_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MIST_FRAGMENT_SHADER = /* glsl */ `
uniform float uTime;
uniform vec2 uSheetSize;
uniform float uOpacity;
uniform float uLayerOffset;

varying vec2 vUv;
varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  // Silky elongated drifting chilled winter vapor wisps hugging the boards and aprons.
  vec2 stretched = vec2(vWorldPos.x * 0.24, vWorldPos.z * 0.62);
  vec2 p1 = stretched + vec2(uTime * 0.055 + uLayerOffset, -uTime * 0.022);
  vec2 p2 = stretched * 1.75 + vec2(-uTime * 0.038, uTime * 0.028 + uLayerOffset * 1.7);
  float n1 = fbm(p1);
  float n2 = fbm(p2 + vec2(n1 * 0.75, -n1 * 0.55));
  float mistCloud = smoothstep(0.36, 0.84, n2);

  // Keep central playing lane & Olympic house crisp while letting silky cold mist hug far/near boards & corners!
  float halfW = uSheetSize.y * 0.5;
  float farBoardBand = exp(-pow((vWorldPos.z + halfW + 0.30) / 1.05, 2.0)) * 0.92;
  float nearApronBand = exp(-pow((vWorldPos.z - halfW - 0.55) / 1.05, 2.0)) * 0.62;
  float endCapLeft = exp(-pow((vWorldPos.x + 0.35) / 1.5, 2.0)) * 0.65;
  float endCapRight = exp(-pow((vWorldPos.x - uSheetSize.x - 0.35) / 1.5, 2.0)) * 0.65;
  float zoneMask = clamp(max(max(farBoardBand, nearApronBand), max(endCapLeft, endCapRight)), 0.0, 1.0);

  // Smooth fade at outer plane boundary so rectangle edges are never visible.
  float outerFade =
    smoothstep(0.0, 0.14, vUv.x) *
    smoothstep(1.0, 0.86, vUv.x) *
    smoothstep(0.0, 0.16, vUv.y) *
    smoothstep(1.0, 0.84, vUv.y);

  // Subtle suppression directly over the Olympic house center so rings & stones stay 10/10 legible.
  float distHouse = length(vWorldPos.xz - vec2(11.45, 0.0));
  float houseClear = smoothstep(1.3, 2.55, distHouse);

  float alpha = mistCloud * zoneMask * outerFade * (0.24 + 0.76 * houseClear) * uOpacity;
  vec3 mistColor = mix(vec3(0.54, 0.84, 0.98), vec3(0.84, 0.96, 1.0), n1);

  gl_FragColor = vec4(mistColor, alpha);
}
`;

export function createColdRinkMist({
  sheetLength = 14.4,
  sheetWidth = 4.75,
} = {}) {
  const group = new THREE.Group();
  group.name = 'ColdRinkMist';

  const geo = new THREE.PlaneGeometry(sheetLength + 8.5, sheetWidth + 6.4, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const layerConfigs = [
    { y: 0.065, opacity: 0.17, offset: 0.0 },
    { y: 0.185, opacity: 0.11, offset: 4.3 },
  ];

  const materials = [];
  const disposables = [geo];

  for (const cfg of layerConfigs) {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSheetSize: { value: new THREE.Vector2(sheetLength, sheetWidth) },
        uOpacity: { value: cfg.opacity },
        uLayerOffset: { value: cfg.offset },
      },
      vertexShader: MIST_VERTEX_SHADER,
      fragmentShader: MIST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(sheetLength * 0.5, cfg.y, -0.15);
    mesh.renderOrder = 4;
    group.add(mesh);
    materials.push(mat);
    disposables.push(mat);
  }

  return {
    group,
    materials,
    disposables,
    update(elapsedTime) {
      for (let i = 0; i < materials.length; i += 1) {
        materials[i].uniforms.uTime.value = elapsedTime;
      }
    },
  };
}
