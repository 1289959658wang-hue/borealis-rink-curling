// Custom GLSL Ice Surface Shader for Borealis Rink:
// Combines high-res inlaid Olympic markings beneath translucent pebbled ice,
// real-time planar mirror reflections with Schlick Fresnel, pebbled micro-normal
// distortion, overhead stadium spotlight pools, sparkling ice crystal glints,
// board-edge contact AO, and Three.js real-time PCFSoftShadowMap shadows.
import * as THREE from '../../vendor/three.module.min.js';

const ICE_VERTEX_SHADER = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>

uniform mat4 uReflectionMatrix;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec4 vReflClip;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vReflClip = uReflectionMatrix * worldPosition;

  vec3 transformedNormal = normalize(normalMatrix * normal);
  #include <shadowmap_vertex>

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const ICE_FRAGMENT_SHADER = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>

uniform sampler2D uAlbedoMap;
uniform sampler2D uReflectionMap;
uniform float uTime;
uniform vec2 uSheetSize;
uniform vec2 uTeePos;
uniform float uReflectivity;
uniform float uFresnelF0;
uniform float uDistortion;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec4 vReflClip;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Multi-scale pebbled curling ice height field (fine frozen water droplets + subtle polish lanes).
float pebbleHeight(vec2 xz) {
  float droplets = valueNoise(xz * 34.0) * 0.55 + valueNoise(xz * 72.0 + 13.7) * 0.30;
  float glazeWaves = valueNoise(vec2(xz.x * 1.15, xz.y * 5.8)) * 0.15;
  return droplets + glazeWaves;
}

vec3 computeIceNormal(vec2 xz) {
  float eps = 0.014;
  float hL = pebbleHeight(xz - vec2(eps, 0.0));
  float hR = pebbleHeight(xz + vec2(eps, 0.0));
  float hD = pebbleHeight(xz - vec2(0.0, eps));
  float hU = pebbleHeight(xz + vec2(0.0, eps));
  float strength = 0.095;
  return normalize(vec3((hL - hR) * strength / eps * 0.04, 1.0, (hD - hU) * strength / eps * 0.04));
}

float evalSpotlightSpec(vec3 lightPos, vec3 worldPos, vec3 N, vec3 V, float broadPow, float glintPow) {
  vec3 L = lightPos - worldPos;
  float dist = length(L);
  L /= max(0.001, dist);
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0);
  float atten = 1.0 / (1.0 + 0.022 * dist * dist);
  float broad = pow(ndh, broadPow) * 0.24;
  float glint = pow(ndh, glintPow) * 0.42;
  return (broad + glint) * atten;
}

void main() {
  // 1. Inlaid ice paint albedo beneath clear translucent ice glaze.
  vec3 albedo = texture2D(uAlbedoMap, vUv).rgb;

  // 2. Procedural pebbled-ice micro-normal perturbation.
  vec3 N = computeIceNormal(vWorldPos.xz);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);

  // 3. Real-time Three.js directional PCFSoftShadowMap shadow sampling.
  float shadowFactor = 1.0;
  #ifdef USE_SHADOWMAP
    #if NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow dirShadow = directionalLightShadows[0];
      shadowFactor = getShadow(
        directionalShadowMap[0],
        dirShadow.shadowMapSize,
        dirShadow.shadowIntensity,
        dirShadow.shadowBias,
        dirShadow.shadowRadius,
        vDirectionalShadowCoord[0]
      );
    #endif
  #endif

  // Keep ice shadows luminous alpine-blue rather than harsh charcoal.
  vec3 shadowTint = mix(vec3(0.58, 0.69, 0.80), vec3(1.0), shadowFactor);

  // 4. Real-time Planar Mirror Reflection lookup with pebbled-ice micro-distortion + soft 5-tap satin blur.
  vec2 rawReflUv = (vReflClip.xy / max(0.0001, vReflClip.w)) * 0.5 + 0.5;
  vec2 distortedUv = rawReflUv + N.xz * uDistortion;

  float edgeMask =
    smoothstep(0.0, 0.025, distortedUv.x) *
    smoothstep(1.0, 0.975, distortedUv.x) *
    smoothstep(0.0, 0.025, distortedUv.y) *
    smoothstep(1.0, 0.975, distortedUv.y);

  vec2 clampedUv = clamp(distortedUv, vec2(0.002), vec2(0.998));
  float blurOff = 0.0017;
  vec3 reflSum = texture2D(uReflectionMap, clampedUv).rgb * 0.40;
  reflSum += texture2D(uReflectionMap, clamp(clampedUv + vec2(blurOff, blurOff), vec2(0.002), vec2(0.998))).rgb * 0.15;
  reflSum += texture2D(uReflectionMap, clamp(clampedUv + vec2(-blurOff, blurOff), vec2(0.002), vec2(0.998))).rgb * 0.15;
  reflSum += texture2D(uReflectionMap, clamp(clampedUv + vec2(blurOff, -blurOff), vec2(0.002), vec2(0.998))).rgb * 0.15;
  reflSum += texture2D(uReflectionMap, clamp(clampedUv + vec2(-blurOff, -blurOff), vec2(0.002), vec2(0.998))).rgb * 0.15;

  // Lift subtle aurora / athlete / stone reflections cleanly while tinting through cold glacier ice.
  vec3 reflectionColor = reflSum * vec3(0.95, 0.99, 1.04);

  // 5. Physical Schlick Fresnel + smart House-Ring chroma protection so 12ft/4ft rings stay vivid.
  float fresnel = uFresnelF0 + (1.0 - uFresnelF0) * pow(1.0 - NdotV, 2.2);
  float chroma = max(albedo.r, max(albedo.g, albedo.b)) - min(albedo.r, min(albedo.g, albedo.b));
  float ringProtect = 1.0 - smoothstep(0.16, 0.52, chroma) * 0.28;
  float reflBlend = clamp(fresnel * uReflectivity * ringProtect * edgeMask, 0.0, 0.46);

  // 6. Subtle chilled ambient occlusion where cedar boards meet the ice edge.
  float halfW = uSheetSize.y * 0.5;
  float distEdgeZ = halfW - abs(vWorldPos.z);
  float distEdgeX = min(vWorldPos.x, uSheetSize.x - vWorldPos.x);
  float boardAo = mix(0.84, 1.0, smoothstep(0.0, 0.34, min(distEdgeZ, distEdgeX)));

  // 7. Overhead stadium spotlight specular gloss pools + sparkling pebbled-ice crystal glints.
  float spec = 0.0;
  spec += evalSpotlightSpec(vec3(2.2, 5.4, -0.5), vWorldPos, N, V, 26.0, 120.0) * 0.85;
  spec += evalSpotlightSpec(vec3(6.8, 5.8, -0.6), vWorldPos, N, V, 24.0, 120.0) * 1.0;
  spec += evalSpotlightSpec(vec3(uTeePos.x, 5.4, -0.45), vWorldPos, N, V, 28.0, 130.0) * 1.12;

  // Delicate animated micro-crystal sparkle on fine pebble tips.
  float microCell = hash21(floor(vWorldPos.xz * 48.0));
  float sparkleWave = pow(max(0.0, sin(microCell * 62.8318 + uTime * 1.8 + vWorldPos.x * 1.4)), 14.0);
  float microSparkle = sparkleWave * smoothstep(0.76, 0.99, microCell) * 0.085 * shadowFactor;

  // Soft direct key-light diffuse lift across the sculpted ice surface.
  vec3 keyDir = normalize(vec3(-0.18, 0.88, 0.44));
  float diffuseLift = 0.88 + 0.14 * max(dot(N, keyDir), 0.0);

  vec3 baseIce = albedo * diffuseLift * boardAo * shadowTint;
  vec3 color = mix(baseIce, reflectionColor, reflBlend);

  // Add glossy spotlight sheen & crisp pebble crystal glints (damped slightly in shadow).
  vec3 specTint = vec3(0.95, 0.985, 1.0);
  color += specTint * (spec * (0.45 + 0.55 * shadowFactor) + microSparkle);

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createIceSurfaceMaterial({
  albedoMap,
  reflectionMap,
  reflectionMatrix,
  sheetLength = 14.4,
  sheetWidth = 4.75,
  teeX = 11.45,
}) {
  const customUniforms = {
    uAlbedoMap: { value: null },
    uReflectionMap: { value: null },
    uReflectionMatrix: { value: reflectionMatrix || new THREE.Matrix4() },
    uTime: { value: 0 },
    uSheetSize: { value: new THREE.Vector2(sheetLength, sheetWidth) },
    uTeePos: { value: new THREE.Vector2(teeX, 0) },
    uReflectivity: { value: 1.05 },
    uFresnelF0: { value: 0.26 },
    uDistortion: { value: 0.0065 },
  };

  // Merge light uniforms BEFORE assigning textures (WebGLRenderTarget.texture cannot be cloned by UniformsUtils.merge!).
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, customUniforms]);
  uniforms.uAlbedoMap.value = albedoMap;
  uniforms.uReflectionMap.value = reflectionMap;

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: ICE_VERTEX_SHADER,
    fragmentShader: ICE_FRAGMENT_SHADER,
    lights: true,
    transparent: false,
    depthWrite: true,
  });
}
