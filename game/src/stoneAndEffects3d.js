// Borealis Rink 3D Sculpted Granite Stones, Animated Trajectory Ribbons,
// Luminous Frosted Brush Trails, 3D Ice-Crystal Spray Particles, Impact Shockwaves,
// and Golden End-Measurement Calipers.
import * as THREE from '../vendor/three.module.min.js';
import {
  SHEET,
  TEAM_AMBER,
  TEAM_CRIMSON,
  TEAMS,
} from './rinkConstants.js';

const STONE_R = SHEET.stoneRadius ?? 0.178;
const STONE_H = SHEET.stoneHeight ?? 0.125;
const HACK_X = SHEET.hackX ?? 0.72;
const FAR_HOG_X = SHEET.farHogX ?? 7.35;
const TEE_X = SHEET.teeX ?? 11.45;
const R12 = SHEET.houseOuterRadius ?? 1.83;

const MAX_RIBBON_PTS = 340;
const MAX_BRUSH_TRAILS = 8;
const MAX_BRUSH_PTS = 420;
const MAX_PARTICLES = 300;
const MAX_SHOCKWAVES = 8;
const MAX_CALIPERS = 8;

function makePrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function getZ(obj) {
  if (!obj) return 0;
  return obj.z !== undefined ? obj.z : (obj.y ?? 0);
}

function getVz(obj) {
  if (!obj) return 0;
  return obj.vz !== undefined ? obj.vz : (obj.vy ?? 0);
}

function getUz(obj) {
  if (!obj) return 0;
  return obj.uz !== undefined ? obj.uz : (obj.uy ?? 0);
}

function distToButton(x, z) {
  return Math.hypot(x - TEE_X, z);
}

function isInFgz(x, z) {
  return x >= FAR_HOG_X + STONE_R && x < TEE_X && distToButton(x, z) > R12 + STONE_R;
}

export class StoneAndEffects3D {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'BorealisStonesAndEffects';
    this.scene.add(this.root);

    this.elapsedTime = 0;
    this.disposables = [];

    this.stoneVisuals = new Map();
    this.prevVelocities = new Map();
    this.recentImpactRecords = [];
    this.prng = makePrng(20261231);

    this._initStoneAssets();
    this._initHackPreviewStone();
    this._initChargeRing();
    this._initAimRibbons();
    this._initBrushTrails();
    this._initParticlesAndShockwaves();
    this._initCalipers();
  }

  _initStoneAssets() {
    // 1. Authentic Ailsa Craig sculpted curling stone profile via LatheGeometry.
    const profile = [
      new THREE.Vector2(0.0, 0.008),
      new THREE.Vector2(0.072, 0.006),
      new THREE.Vector2(0.092, 0.0),      // Concave running band touches ice at y = 0
      new THREE.Vector2(0.112, 0.002),
      new THREE.Vector2(0.142, 0.015),    // Lower chamfer
      new THREE.Vector2(0.168, 0.036),
      new THREE.Vector2(STONE_R, 0.054),  // Equatorial striking band bottom
      new THREE.Vector2(STONE_R, 0.074),  // Equatorial striking band top
      new THREE.Vector2(0.171, 0.092),
      new THREE.Vector2(0.150, 0.111),    // Rounded upper granite shoulder
      new THREE.Vector2(0.118, 0.123),    // Crown bevel
      new THREE.Vector2(0.098, STONE_H),
      new THREE.Vector2(0.0, STONE_H),
    ];
    this.stoneBodyGeo = new THREE.LatheGeometry(profile, 36);
    this.stoneBodyGeo.computeVertexNormals();

    // Procedural speckled Scottish granite + brushed-steel striking band textures.
    const { graniteMap, graniteBump } = this._createGraniteTextures();
    this.graniteMat = new THREE.MeshStandardMaterial({
      map: graniteMap,
      bumpMap: graniteBump,
      bumpScale: 0.0038,
      roughness: 0.34,
      metalness: 0.14,
    });

    // Glossy team-colored crown disc & subtle trim ring.
    this.crownGeo = new THREE.CylinderGeometry(0.104, 0.112, 0.014, 32);
    this.boltGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.018, 18);

    // Sculpted 3D gooseneck curling handle via CatmullRomCurve3 + TubeGeometry.
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, STONE_H + 0.002, 0.0),
      new THREE.Vector3(-0.008, STONE_H + 0.036, 0.0),
      new THREE.Vector3(0.008, STONE_H + 0.056, 0.0),
      new THREE.Vector3(0.062, STONE_H + 0.062, 0.0),
      new THREE.Vector3(0.124, STONE_H + 0.058, 0.0),
    ]);
    this.handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.0165, 10, false);

    // Bright directional tip cap on front of handle so spin rotation reads crisply.
    this.handleTipGeo = new THREE.SphereGeometry(0.018, 12, 10);
    // Subtle dark ergonomic grip collar along the top of the handle.
    const gripCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.022, STONE_H + 0.060, 0.0),
      new THREE.Vector3(0.066, STONE_H + 0.063, 0.0),
      new THREE.Vector3(0.104, STONE_H + 0.060, 0.0),
    ]);
    this.handleGripGeo = new THREE.TubeGeometry(gripCurve, 10, 0.0182, 10, false);

    // Shared team materials (Ruby Crimson vs Viking Amber).
    const c0 = TEAMS[TEAM_CRIMSON] || { primary: '#d63342', light: '#ff7d87' };
    const c1 = TEAMS[TEAM_AMBER] || { primary: '#f2a724', light: '#ffe08a' };

    this.teamCrownMats = [
      new THREE.MeshPhysicalMaterial({
        color: c0.primary,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      }),
      new THREE.MeshPhysicalMaterial({
        color: c1.primary,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      }),
    ];

    this.teamHandleMats = [
      new THREE.MeshPhysicalMaterial({
        color: '#e53848',
        emissive: '#38090e',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.06,
        clearcoat: 0.75,
      }),
      new THREE.MeshPhysicalMaterial({
        color: '#f5b028',
        emissive: '#3a2204',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.06,
        clearcoat: 0.75,
      }),
    ];

    this.teamTipMats = [
      new THREE.MeshStandardMaterial({ color: '#ffd6da', roughness: 0.25, metalness: 0.1 }),
      new THREE.MeshStandardMaterial({ color: '#fff2c2', roughness: 0.25, metalness: 0.1 }),
    ];

    this.handleGripMat = new THREE.MeshStandardMaterial({
      color: '#1e2733',
      roughness: 0.78,
      metalness: 0.08,
    });

    this.chromeMat = new THREE.MeshStandardMaterial({
      color: '#d8e3ec',
      roughness: 0.2,
      metalness: 0.88,
    });

    // Grounded contact shadow, shot-rock gold ring, FGZ cyan ring, active glow ring.
    this.shadowGeo = new THREE.PlaneGeometry(STONE_R * 2.55, STONE_R * 2.55);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowTex = this._createContactShadowTexture();
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    this.ringPlaneGeo = new THREE.PlaneGeometry(STONE_R * 3.1, STONE_R * 3.1);
    this.ringPlaneGeo.rotateX(-Math.PI / 2);

    this.shotRingTex = this._createGlowRingTexture('#ffe478', '#c97600', false);
    this.fgzRingTex = this._createGlowRingTexture('#7eeeff', '#027ab8', true);
    this.activeRingTex = this._createGlowRingTexture('#e2fbff', '#0284c7', false);

    this.disposables.push(
      this.stoneBodyGeo,
      graniteMap,
      graniteBump,
      this.graniteMat,
      this.crownGeo,
      this.boltGeo,
      this.handleGeo,
      this.handleTipGeo,
      this.handleGripGeo,
      ...this.teamCrownMats,
      ...this.teamHandleMats,
      ...this.teamTipMats,
      this.handleGripMat,
      this.chromeMat,
      this.shadowGeo,
      this.shadowTex,
      this.shadowMat,
      this.ringPlaneGeo,
      this.shotRingTex,
      this.fgzRingTex,
      this.activeRingTex,
    );
  }

  _createGraniteTextures() {
    const W = 512;
    const H = 256;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = W;
    colCanvas.height = H;
    const ctx = colCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = W;
    bumpCanvas.height = H;
    const bCtx = bumpCanvas.getContext('2d');
    const rng = makePrng(51501);

    // Note: In Three.js LatheGeometry, v = 0 is bottom profile point, v = 1 is top profile point.
    // Canvas y = 0 corresponds to v = 1 (top crown), y = H corresponds to v = 0 (running bottom).
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0.0, '#46505b');  // Top crown granite
    baseGrad.addColorStop(0.32, '#545f6b'); // Upper shoulder
    baseGrad.addColorStop(0.45, '#96a2af'); // Brushed steel / scuffed striking band top
    baseGrad.addColorStop(0.56, '#adb8c4'); // Bright center of striking band
    baseGrad.addColorStop(0.67, '#8995a2'); // Striking band bottom
    baseGrad.addColorStop(0.76, '#4d5763'); // Lower bevel
    baseGrad.addColorStop(1.0, '#363e47');  // Concave running band
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, W, H);

    // Dense Scottish granite mineral speckles (feldspar quartz + dark mica).
    for (let i = 0; i < 6500; i += 1) {
      const x = rng() * W;
      const y = rng() * H;
      const r = 0.7 + rng() * 1.9;
      const inBand = y > H * 0.43 && y < H * 0.68;
      const pick = rng();
      if (pick > 0.68) {
        ctx.fillStyle = inBand ? 'rgba(235, 242, 248, 0.32)' : 'rgba(190, 204, 218, 0.36)';
      } else if (pick > 0.35) {
        ctx.fillStyle = inBand ? 'rgba(92, 102, 114, 0.25)' : 'rgba(34, 40, 48, 0.45)';
      } else {
        ctx.fillStyle = inBand ? 'rgba(255, 255, 255, 0.18)' : 'rgba(122, 134, 148, 0.32)';
      }
      ctx.fillRect(x, y, r, r);

      const bv = Math.floor(92 + rng() * 76);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, r, r);
    }

    // Horizontal brushed-steel / granite scuff lines across the striking band.
    for (let i = 0; i < 42; i += 1) {
      const y = H * (0.45 + rng() * 0.21);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(65, 74, 84, 0.22)';
      ctx.fillRect(0, y, W, 1.2);
    }

    const graniteMap = new THREE.CanvasTexture(colCanvas);
    graniteMap.wrapS = THREE.RepeatWrapping;
    graniteMap.colorSpace = THREE.SRGBColorSpace;

    const graniteBump = new THREE.CanvasTexture(bumpCanvas);
    graniteBump.wrapS = THREE.RepeatWrapping;

    return { graniteMap, graniteBump };
  }

  _createContactShadowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
    grad.addColorStop(0.0, 'rgba(12, 28, 46, 0.85)');
    grad.addColorStop(0.55, 'rgba(16, 36, 58, 0.45)');
    grad.addColorStop(1.0, 'rgba(16, 36, 58, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createGlowRingTexture(innerColor, outerColor, segmented) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    ctx.save();
    ctx.translate(128, 128);
    ctx.lineCap = 'round';

    const drawCircle = (r, width, color, alpha, dash = null) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    if (segmented) {
      drawCircle(96, 20, outerColor, 0.45, [28, 20]);
      drawCircle(96, 9, innerColor, 0.96, [28, 20]);
    } else {
      drawCircle(96, 26, outerColor, 0.55);
      drawCircle(96, 11, innerColor, 0.98);
      drawCircle(80, 4.5, innerColor, 0.72);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createStoneVisual(team) {
    const t = team === TEAM_AMBER ? TEAM_AMBER : TEAM_CRIMSON;
    const group = new THREE.Group();

    const body = new THREE.Mesh(this.stoneBodyGeo, this.graniteMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const crown = new THREE.Mesh(this.crownGeo, this.teamCrownMats[t]);
    crown.position.y = STONE_H + 0.004;
    crown.castShadow = true;
    crown.receiveShadow = true;
    group.add(crown);

    const bolt = new THREE.Mesh(this.boltGeo, this.chromeMat);
    bolt.position.y = STONE_H + 0.008;
    group.add(bolt);

    const handleGroup = new THREE.Group();
    const handle = new THREE.Mesh(this.handleGeo, this.teamHandleMats[t]);
    handle.castShadow = true;
    handleGroup.add(handle);

    const grip = new THREE.Mesh(this.handleGripGeo, this.handleGripMat);
    handleGroup.add(grip);

    const tip = new THREE.Mesh(this.handleTipGeo, this.teamTipMats[t]);
    tip.position.set(0.125, STONE_H + 0.058, 0);
    handleGroup.add(tip);
    group.add(handleGroup);

    const contactShadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    contactShadow.position.y = 0.0025;
    contactShadow.userData.noIceReflection = true;
    group.add(contactShadow);

    const shotMat = new THREE.MeshBasicMaterial({
      map: this.shotRingTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const shotRing = new THREE.Mesh(this.ringPlaneGeo, shotMat);
    shotRing.position.y = 0.007;
    shotRing.visible = false;
    shotRing.userData.noIceReflection = true;
    group.add(shotRing);

    const fgzMat = new THREE.MeshBasicMaterial({
      map: this.fgzRingTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const fgzRing = new THREE.Mesh(this.ringPlaneGeo, fgzMat);
    fgzRing.position.y = 0.011;
    fgzRing.visible = false;
    fgzRing.userData.noIceReflection = true;
    group.add(fgzRing);

    const activeMat = new THREE.MeshBasicMaterial({
      map: this.activeRingTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const activeRing = new THREE.Mesh(this.ringPlaneGeo, activeMat);
    activeRing.position.y = 0.0055;
    activeRing.visible = false;
    activeRing.userData.noIceReflection = true;
    group.add(activeRing);

    this.root.add(group);
    return {
      team: t,
      group,
      crown,
      handle,
      tip,
      handleGroup,
      shotRing,
      fgzRing,
      activeRing,
      ownMaterials: [shotMat, fgzMat, activeMat],
    };
  }

  _setVisualTeam(vis, team) {
    const t = team === TEAM_AMBER ? TEAM_AMBER : TEAM_CRIMSON;
    if (vis.team === t) return;
    vis.team = t;
    vis.crown.material = this.teamCrownMats[t];
    vis.handle.material = this.teamHandleMats[t];
    vis.tip.material = this.teamTipMats[t];
  }

  _initHackPreviewStone() {
    this.hackStoneVis = this._createStoneVisual(TEAM_CRIMSON);
    this.hackStoneVis.group.visible = false;
  }

  /**
   * Diegetic 3D radial charge glow ring around the hack stone on the ice (y = 0.015).
   * Fills smoothly from Guard-cyan -> Draw-emerald -> Tee-gold -> Hack-orange -> Takeout-crimson.
   */
  _initChargeRing() {
    const chargeVert = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    const chargeFrag = /* glsl */ `
      uniform float uPower;
      uniform float uTime;
      varying vec2 vUv;

      vec3 powerPalette(float p) {
        vec3 cGuard   = vec3(0.24, 0.78, 0.96); // Guard cyan
        vec3 cDraw    = vec3(0.22, 0.85, 0.62); // Draw emerald
        vec3 cTee     = vec3(0.98, 0.78, 0.24); // Tee gold
        vec3 cHack    = vec3(0.96, 0.52, 0.18); // Hack orange
        vec3 cTakeout = vec3(0.94, 0.22, 0.30); // Takeout crimson

        if (p < 0.29) return mix(cGuard, cDraw, smoothstep(0.10, 0.29, p));
        if (p < 0.44) return mix(cDraw, cTee, smoothstep(0.29, 0.44, p));
        if (p < 0.68) return mix(cTee, cHack, smoothstep(0.44, 0.68, p));
        return mix(cHack, cTakeout, smoothstep(0.68, 0.95, p));
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);

        // Ring radial band in normalized quad coords (stone footprint ~0.40, charge ring ~0.58..0.80).
        float track = smoothstep(0.54, 0.58, r) * (1.0 - smoothstep(0.80, 0.84, r));
        float fillBand = smoothstep(0.57, 0.60, r) * (1.0 - smoothstep(0.77, 0.80, r));
        float outerGlow = exp(-pow((r - 0.68) / 0.11, 2.0));

        // Clockwise sweep starting from back of stone (-X -> top -Z -> front +X -> bottom +Z).
        float ang = atan(p.y, p.x); // [-PI..PI]
        float progress = fract((ang + 3.14159265) / 6.2831853);

        // Subtle zone boundary notch ticks at Guard/Draw/Tee/Hack thresholds (0.29, 0.40, 0.48, 0.68).
        float tickMask = 0.0;
        tickMask = max(tickMask, 1.0 - smoothstep(0.004, 0.011, abs(progress - 0.29)));
        tickMask = max(tickMask, 1.0 - smoothstep(0.004, 0.011, abs(progress - 0.40)));
        tickMask = max(tickMask, 1.0 - smoothstep(0.004, 0.011, abs(progress - 0.48)));
        tickMask = max(tickMask, 1.0 - smoothstep(0.004, 0.011, abs(progress - 0.68)));

        float pClamped = clamp(uPower, 0.0, 1.0);
        float inFill = 1.0 - smoothstep(pClamped - 0.012, pClamped + 0.008, progress);
        if (pClamped <= 0.005) inFill = 0.0;

        // Luminous white-hot leading spark tip at exact current charge angle.
        float tipDist = abs(progress - pClamped);
        float tipGlow = exp(-pow(tipDist / 0.028, 2.0)) * smoothstep(0.02, 0.08, pClamped);

        vec3 activeCol = powerPalette(pClamped);
        vec3 arcGradCol = powerPalette(min(progress, pClamped));
        vec3 arcCol = mix(arcGradCol, activeCol, 0.55);

        float pulse = 0.90 + 0.10 * sin(uTime * 11.0);

        // Dark frosted glass base track so the glowing arc pops crisply on snowy white ice!
        vec3 trackCol = vec3(0.07, 0.15, 0.24);
        float trackAlpha = track * 0.52;

        // Zone ticks in crisp frost-white.
        vec3 color = mix(trackCol, vec3(0.88, 0.96, 1.0), tickMask * 0.65);
        float alpha = max(trackAlpha, track * tickMask * 0.72);

        // Filled power arc + glowing outer aura + leading tip highlight.
        float fillAlpha = fillBand * inFill * 0.96;
        float auraAlpha = outerGlow * inFill * 0.32 * pulse;
        float tipAlpha = outerGlow * tipGlow * 0.92;

        color = mix(color, arcCol * (0.95 + 0.20 * pulse), clamp(fillAlpha + auraAlpha, 0.0, 1.0));
        color = mix(color, vec3(1.0, 0.99, 0.94), clamp(tipAlpha * 0.85, 0.0, 1.0));
        alpha = clamp(max(alpha, max(fillAlpha, max(auraAlpha, tipAlpha))), 0.0, 1.0);

        if (alpha < 0.01) discard;
        gl_FragColor = vec4(color, alpha);
      }
    `;

    const chargeGeo = new THREE.PlaneGeometry(0.88, 0.88);
    chargeGeo.rotateX(-Math.PI / 2);
    this.chargeRingMat = new THREE.ShaderMaterial({
      uniforms: {
        uPower: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: chargeVert,
      fragmentShader: chargeFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.chargeRingMesh = new THREE.Mesh(chargeGeo, this.chargeRingMat);
    this.chargeRingMesh.position.set(HACK_X, 0.015, 0);
    this.chargeRingMesh.visible = false;
    this.chargeRingMesh.renderOrder = 3;
    this.chargeRingMesh.userData.noIceReflection = true;
    this.root.add(this.chargeRingMesh);

    this.disposables.push(chargeGeo, this.chargeRingMat);
  }

  _createRibbonBufferGeometry(maxPts) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(maxPts * 2 * 3);
    const uvs = new Float32Array(maxPts * 2 * 2);
    const colors = new Float32Array(maxPts * 2 * 4);
    const indices = new Uint16Array((maxPts - 1) * 6);

    for (let i = 0; i < maxPts - 1; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const o = i * 6;
      indices[o] = a;
      indices[o + 1] = c;
      indices[o + 2] = b;
      indices[o + 3] = b;
      indices[o + 4] = c;
      indices[o + 5] = d;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.setDrawRange(0, 0);
    return geo;
  }

  _createChevronRibbonTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);

    // Saturated high-contrast ribbon body with crisp subtle rim so both crimson & amber pop on white ice.
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 64);
    bgGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    bgGrad.addColorStop(0.14, 'rgba(180, 180, 180, 0.58)');
    bgGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.86)');
    bgGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.96)');
    bgGrad.addColorStop(0.72, 'rgba(255, 255, 255, 0.86)');
    bgGrad.addColorStop(0.86, 'rgba(180, 180, 180, 0.58)');
    bgGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 256, 64);

    // Crisp forward chevrons pointing along +U (direction of travel).
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let x = 24; x < 256; x += 64) {
      ctx.strokeStyle = 'rgba(70, 70, 70, 0.45)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(x - 14, 14);
      ctx.lineTo(x + 12, 32);
      ctx.lineTo(x - 14, 50);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(x - 14, 14);
      ctx.lineTo(x + 12, 32);
      ctx.lineTo(x - 14, 50);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createDashedRibbonTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);

    for (let x = 12; x < 256; x += 64) {
      const grad = ctx.createLinearGradient(0, 10, 0, 54);
      grad.addColorStop(0.0, 'rgba(2, 132, 199, 0)');
      grad.addColorStop(0.2, 'rgba(2, 132, 199, 0.85)');
      grad.addColorStop(0.42, 'rgba(56, 212, 255, 0.95)');
      grad.addColorStop(0.5, 'rgba(240, 253, 255, 1.0)');
      grad.addColorStop(0.58, 'rgba(56, 212, 255, 0.95)');
      grad.addColorStop(0.8, 'rgba(2, 132, 199, 0.85)');
      grad.addColorStop(1.0, 'rgba(2, 132, 199, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 10, 38, 44);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _initAimRibbons() {
    this.aimGroup = new THREE.Group();
    this.aimGroup.name = 'AimingRibbons';
    this.aimGroup.userData.noIceReflection = true;
    this.root.add(this.aimGroup);

    this.chevronTex = this._createChevronRibbonTexture();
    this.dashedTex = this._createDashedRibbonTexture();

    this.naturalRibbonGeo = this._createRibbonBufferGeometry(MAX_RIBBON_PTS);
    this.naturalRibbonMat = new THREE.MeshBasicMaterial({
      map: this.chevronTex,
      color: '#ff4b5e',
      transparent: true,
      opacity: 0.92,
      vertexColors: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.naturalRibbonMesh = new THREE.Mesh(this.naturalRibbonGeo, this.naturalRibbonMat);
    this.naturalRibbonMesh.frustumCulled = false;
    this.aimGroup.add(this.naturalRibbonMesh);

    this.sweptRibbonGeo = this._createRibbonBufferGeometry(MAX_RIBBON_PTS);
    this.sweptRibbonMat = new THREE.MeshBasicMaterial({
      map: this.dashedTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      vertexColors: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.sweptRibbonMesh = new THREE.Mesh(this.sweptRibbonGeo, this.sweptRibbonMat);
    this.sweptRibbonMesh.frustumCulled = false;
    this.aimGroup.add(this.sweptRibbonMesh);

    // Resting target ring + stone-size translucent ghost footprint.
    this.targetGroup = new THREE.Group();
    const targetRingGeo = new THREE.RingGeometry(STONE_R * 0.96, STONE_R * 1.24, 40);
    targetRingGeo.rotateX(-Math.PI / 2);
    this.targetRingMat = new THREE.MeshBasicMaterial({
      color: '#ff4b5e',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.targetRingMesh = new THREE.Mesh(targetRingGeo, this.targetRingMat);
    this.targetRingMesh.position.y = 0.015;
    this.targetGroup.add(this.targetRingMesh);

    const ghostDiscGeo = new THREE.CircleGeometry(STONE_R, 36);
    ghostDiscGeo.rotateX(-Math.PI / 2);
    this.targetGhostMat = new THREE.MeshBasicMaterial({
      color: '#ff6675',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.targetGhostMesh = new THREE.Mesh(ghostDiscGeo, this.targetGhostMat);
    this.targetGhostMesh.position.y = 0.012;
    this.targetGroup.add(this.targetGhostMesh);

    const centerDotGeo = new THREE.CircleGeometry(0.036, 20);
    centerDotGeo.rotateX(-Math.PI / 2);
    const centerDotMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const centerDot = new THREE.Mesh(centerDotGeo, centerDotMat);
    centerDot.position.y = 0.017;
    this.targetGroup.add(centerDot);
    this.aimGroup.add(this.targetGroup);

    // Swept endpoint comparison ring.
    const sweptEndGeo = new THREE.RingGeometry(STONE_R * 0.88, STONE_R * 1.08, 36);
    sweptEndGeo.rotateX(-Math.PI / 2);
    this.sweptEndMat = new THREE.MeshBasicMaterial({
      color: '#6ce8ff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.sweptEndRing = new THREE.Mesh(sweptEndGeo, this.sweptEndMat);
    this.sweptEndRing.position.y = 0.013;
    this.aimGroup.add(this.sweptEndRing);

    // Fiery 3D collision crosshair for take-out / tap-back first impact.
    this.impactMarkerGroup = new THREE.Group();
    const hitRingGeo = new THREE.RingGeometry(0.16, 0.22, 32);
    hitRingGeo.rotateX(-Math.PI / 2);
    this.hitRingMat = new THREE.MeshBasicMaterial({
      color: '#ff9638',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hitRing = new THREE.Mesh(hitRingGeo, this.hitRingMat);
    hitRing.position.y = 0.025;
    this.impactMarkerGroup.add(hitRing);

    const hitCoreGeo = new THREE.CircleGeometry(0.055, 20);
    hitCoreGeo.rotateX(-Math.PI / 2);
    const hitCoreMat = new THREE.MeshBasicMaterial({
      color: '#fff3c4',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const hitCore = new THREE.Mesh(hitCoreGeo, hitCoreMat);
    hitCore.position.y = 0.027;
    this.impactMarkerGroup.add(hitCore);

    // 4 rotating tactical crosshair ticks around the impact point.
    this.hitCrossGroup = new THREE.Group();
    this.hitCrossGroup.position.y = 0.026;
    const tickGeo = new THREE.PlaneGeometry(0.11, 0.028);
    tickGeo.rotateX(-Math.PI / 2);
    const tickMat = new THREE.MeshBasicMaterial({
      color: '#ff5240',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      const tick = new THREE.Mesh(tickGeo, tickMat);
      tick.position.set(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25);
      tick.rotation.y = -a;
      this.hitCrossGroup.add(tick);
    }
    this.impactMarkerGroup.add(this.hitCrossGroup);
    this.impactMarkerGroup.visible = false;
    this.aimGroup.add(this.impactMarkerGroup);

    this.disposables.push(
      this.chevronTex,
      this.dashedTex,
      this.naturalRibbonGeo,
      this.naturalRibbonMat,
      this.sweptRibbonGeo,
      this.sweptRibbonMat,
      targetRingGeo,
      this.targetRingMat,
      ghostDiscGeo,
      this.targetGhostMat,
      centerDotGeo,
      centerDotMat,
      sweptEndGeo,
      this.sweptEndMat,
      hitRingGeo,
      this.hitRingMat,
      hitCoreGeo,
      hitCoreMat,
      tickGeo,
      tickMat,
    );
  }

  _updateFlatRibbon(geo, points, { y = 0.016, halfWidth = 0.055, uvScale = 1.4, fadeHead = true, sweepScale = false }) {
    const posArr = geo.attributes.position.array;
    const maxPts = Math.floor(posArr.length / 6);
    const count = Math.min(points.length, maxPts);
    if (count < 2) {
      geo.setDrawRange(0, 0);
      return;
    }

    const uvArr = geo.attributes.uv.array;
    const colArr = geo.attributes.color.array;

    let accDist = 0;
    let prevX = points[0].x;
    let prevZ = getZ(points[0]);

    for (let i = 0; i < count; i += 1) {
      const pt = points[i];
      const px = pt.x;
      const pz = getZ(pt);
      if (i > 0) {
        accDist += Math.hypot(px - prevX, pz - prevZ);
      }

      // Compute smooth tangent along ribbon.
      const prevPt = points[Math.max(0, i - 1)];
      const nextPt = points[Math.min(count - 1, i + 1)];
      let tx = nextPt.x - prevPt.x;
      let tz = getZ(nextPt) - getZ(prevPt);
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;

      // Right-hand perpendicular in XZ.
      const nx = -tz;
      const nz = tx;

      const sweepVal = pt.sweep !== undefined ? pt.sweep : (pt.intensity ?? 0);
      const sClamped = Math.max(0, Math.min(1, sweepVal));
      const hw = sweepScale
        ? halfWidth * (0.55 + sClamped * 0.85)
        : halfWidth;

      const vi = i * 2;
      const pIdx = vi * 3;
      posArr[pIdx] = px - nx * hw;
      posArr[pIdx + 1] = y;
      posArr[pIdx + 2] = pz - nz * hw;

      posArr[pIdx + 3] = px + nx * hw;
      posArr[pIdx + 4] = y;
      posArr[pIdx + 5] = pz + nz * hw;

      const uIdx = vi * 2;
      const u = accDist * uvScale;
      uvArr[uIdx] = u;
      uvArr[uIdx + 1] = 0;
      uvArr[uIdx + 2] = u;
      uvArr[uIdx + 3] = 1;

      // Drive transparency via 4-component RGBA vertex alpha while keeping RGB bright & pure
      // (prevents NormalBlending from turning faded or unswept segments into dark grey smudges!).
      let vr = 1.0;
      let vg = 1.0;
      let vb = 1.0;
      let va = 1.0;

      if (fadeHead) {
        const t = i / (count - 1);
        const startFade = Math.min(1, t * 14);
        const endFade = Math.min(1, (1 - t) * 18);
        va = startFade * endFade;
      }
      if (sweepScale) {
        vr = 0.92;
        vg = 0.99;
        vb = 1.0;
        const endFade = i < 3 ? i / 3 : (i > count - 4 ? (count - 1 - i) / 3 : 1);
        const sweepAlpha = sClamped <= 0.04 ? 0.0 : Math.pow((sClamped - 0.04) / 0.96, 0.65);
        va = sweepAlpha * Math.max(0, endFade);
      }

      const cIdx = vi * 4;
      colArr[cIdx] = vr;
      colArr[cIdx + 1] = vg;
      colArr[cIdx + 2] = vb;
      colArr[cIdx + 3] = va;
      colArr[cIdx + 4] = vr;
      colArr[cIdx + 5] = vg;
      colArr[cIdx + 6] = vb;
      colArr[cIdx + 7] = va;

      prevX = px;
      prevZ = pz;
    }

    geo.attributes.position.needsUpdate = true;
    geo.attributes.uv.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.setDrawRange(0, (count - 1) * 6);
  }

  _createBrushTrailTexture() {
    const W = 512;
    const H = 128;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    // High-contrast glacial-cyan frosted melt sheen with crystalline sparkle core tailored for reflective ice.
    const sheen = ctx.createLinearGradient(0, 0, 0, H);
    sheen.addColorStop(0.0, 'rgba(6, 152, 218, 0)');
    sheen.addColorStop(0.14, 'rgba(18, 178, 240, 0.46)');
    sheen.addColorStop(0.32, 'rgba(72, 220, 255, 0.80)');
    sheen.addColorStop(0.5, 'rgba(242, 254, 255, 0.96)');
    sheen.addColorStop(0.68, 'rgba(72, 220, 255, 0.80)');
    sheen.addColorStop(0.86, 'rgba(18, 178, 240, 0.46)');
    sheen.addColorStop(1.0, 'rgba(6, 152, 218, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);

    // Crisp cross-brush scrubbing chevron streaks laid by rapid sweeping pads!
    ctx.lineCap = 'round';
    for (let x = 16; x < W; x += 36) {
      ctx.strokeStyle = 'rgba(4, 134, 198, 0.66)';
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.moveTo(x - 11, 20);
      ctx.lineTo(x + 11, H * 0.5);
      ctx.lineTo(x - 11, H - 20);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(x - 11, 20);
      ctx.lineTo(x + 11, H * 0.5);
      ctx.lineTo(x - 11, H - 20);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 216, 255, 0.65)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x + 6, 26);
      ctx.lineTo(x - 10, H - 26);
      ctx.stroke();
    }

    // Fine crystalline frost diamond sparkles embedded along the polished melt trail.
    const rng = makePrng(31337);
    for (let i = 0; i < 135; i += 1) {
      const sx = rng() * W;
      const sy = 16 + rng() * (H - 32);
      const rad = 1.4 + rng() * 2.4;
      ctx.fillStyle = rng() > 0.35 ? 'rgba(255, 255, 255, 0.94)' : 'rgba(165, 244, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createSweepZoneGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);

    const grad = ctx.createRadialGradient(128, 64, 8, 128, 64, 118);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.32, 'rgba(110, 230, 255, 0.88)');
    grad.addColorStop(0.66, 'rgba(14, 165, 233, 0.52)');
    grad.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Cross-scrub frost highlight ribs inside the active sweeping contact patch.
    ctx.strokeStyle = 'rgba(2, 118, 180, 0.68)';
    ctx.lineWidth = 7;
    for (let x = 52; x <= 204; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x + 10, 102);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 3.5;
    for (let x = 52; x <= 204; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x + 10, 102);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _initBrushTrails() {
    this.brushGroup = new THREE.Group();
    this.brushGroup.name = 'FrostedBrushTrails';
    this.brushGroup.userData.noIceReflection = true;
    this.root.add(this.brushGroup);

    this.brushTex = this._createBrushTrailTexture();
    this.brushMeshes = [];

    for (let i = 0; i < MAX_BRUSH_TRAILS; i += 1) {
      const geo = this._createRibbonBufferGeometry(MAX_BRUSH_PTS);
      const mat = new THREE.MeshBasicMaterial({
        map: this.brushTex,
        color: '#a8f2ff',
        transparent: true,
        opacity: 0.92,
        vertexColors: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.brushGroup.add(mesh);
      this.brushMeshes.push(mesh);
      this.disposables.push(geo, mat);
    }

    // Active sweeping frost-melt glow zone & oscillating scrub highlight right ahead of the active stone.
    this.sweepZoneGroup = new THREE.Group();
    this.sweepZoneTex = this._createSweepZoneGlowTexture();
    const zoneGeo = new THREE.PlaneGeometry(0.95, 0.62);
    zoneGeo.rotateX(-Math.PI / 2);
    this.sweepZoneMat = new THREE.MeshBasicMaterial({
      map: this.sweepZoneTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.sweepZoneMesh = new THREE.Mesh(zoneGeo, this.sweepZoneMat);
    this.sweepZoneMesh.position.y = 0.012;
    this.sweepZoneGroup.add(this.sweepZoneMesh);

    // Bright oscillating cross-brush scrub bar synced to brushPhase.
    const barGeo = new THREE.PlaneGeometry(0.14, 0.44);
    barGeo.rotateX(-Math.PI / 2);
    this.scrubBarMat = new THREE.MeshBasicMaterial({
      color: '#d8fbff',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.scrubBarMesh = new THREE.Mesh(barGeo, this.scrubBarMat);
    this.scrubBarMesh.position.y = 0.014;
    this.sweepZoneGroup.add(this.scrubBarMesh);

    this.sweepZoneGroup.visible = false;
    this.brushGroup.add(this.sweepZoneGroup);

    this.disposables.push(this.brushTex, this.sweepZoneTex, zoneGeo, this.sweepZoneMat, barGeo, this.scrubBarMat);
  }

  _initParticlesAndShockwaves() {
    // 1. Pooled 3D faceted ice-crystal spray & granite spark InstancedMesh.
    this.crystalGeo = new THREE.OctahedronGeometry(0.024, 0);
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#88eeff',
      emissiveIntensity: 0.72,
      roughness: 0.12,
      metalness: 0.14,
    });
    this.particleInstanced = new THREE.InstancedMesh(this.crystalGeo, this.crystalMat, MAX_PARTICLES);
    this.particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstanced.frustumCulled = false;
    this.particleInstanced.count = 0;
    this.root.add(this.particleInstanced);

    this.internalParticles = [];
    this.sweepEmitAccum = 0;
    this._dummy = new THREE.Object3D();
    this._tmpColor = new THREE.Color();

    // 2. Expanding 3D Impact Shockwave Rings pool.
    this.shockwaveGeo = new THREE.RingGeometry(0.76, 1.0, 40);
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    this.shockwaves = [];

    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffae2b',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.position.y = 0.022;
      mesh.visible = false;
      mesh.userData.noIceReflection = true;
      this.root.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        age: 0,
        duration: 0.42,
        maxRadius: 0.9,
      });
      this.disposables.push(mat);
    }

    this.disposables.push(this.crystalGeo, this.crystalMat, this.shockwaveGeo);
  }

  _initCalipers() {
    this.caliperGroup = new THREE.Group();
    this.caliperGroup.name = 'EndMeasurementCalipers';
    this.caliperGroup.visible = false;
    this.caliperGroup.userData.noIceReflection = true;
    this.root.add(this.caliperGroup);

    // Glowing golden button pin marker at (TEE_X, 0.022, 0).
    const pinGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.032, 20);
    const pinMat = new THREE.MeshStandardMaterial({
      color: '#ffe07a',
      emissive: '#f5b832',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.8,
    });
    this.buttonPinMesh = new THREE.Mesh(pinGeo, pinMat);
    this.buttonPinMesh.position.set(TEE_X, 0.016, 0);
    this.caliperGroup.add(this.buttonPinMesh);

    const haloGeo = new THREE.RingGeometry(0.06, 0.105, 28);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#ffe690',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pinHalo = new THREE.Mesh(haloGeo, haloMat);
    pinHalo.position.set(TEE_X, 0.018, 0);
    this.caliperGroup.add(pinHalo);

    this.caliperEntries = [];
    this._caliperSegs = 72;
    const baseLineGeo = new THREE.PlaneGeometry(1, 0.024);
    baseLineGeo.rotateX(-Math.PI / 2);
    baseLineGeo.translate(0.5, 0, 0);

    for (let i = 0; i < MAX_CALIPERS; i += 1) {
      // Constant-thickness annular ring BufferGeometry updated dynamically for exact radius!
      const ringGeo = this._createConstantWidthRingGeo(this._caliperSegs);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#e69d00',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(TEE_X, 0.016, 0);
      ringMesh.frustumCulled = false;
      ringMesh.visible = false;
      this.caliperGroup.add(ringMesh);

      const armMat = new THREE.MeshBasicMaterial({
        color: '#f5a600',
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const armMesh = new THREE.Mesh(baseLineGeo, armMat);
      armMesh.position.set(TEE_X, 0.017, 0);
      armMesh.visible = false;
      this.caliperGroup.add(armMesh);

      this.caliperEntries.push({ ringMesh, ringGeo, ringMat, armMesh, armMat, lastRadius: -1 });
      this.disposables.push(ringGeo, ringMat, armMat);
    }

    this.disposables.push(pinGeo, pinMat, haloGeo, haloMat, baseLineGeo);
  }

  _createConstantWidthRingGeo(segs) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const indices = new Uint16Array(segs * 6);
    for (let i = 0; i < segs; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const o = i * 6;
      indices[o] = a;
      indices[o + 1] = c;
      indices[o + 2] = b;
      indices[o + 3] = b;
      indices[o + 4] = c;
      indices[o + 5] = d;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    return geo;
  }

  _updateConstantWidthRing(entry, radius, halfThickness = 0.014) {
    if (Math.abs(entry.lastRadius - radius) < 1e-4) return;
    entry.lastRadius = radius;
    const segs = this._caliperSegs;
    const pos = entry.ringGeo.attributes.position.array;
    const rIn = Math.max(0.01, radius - halfThickness);
    const rOut = radius + halfThickness;
    for (let i = 0; i <= segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const idx = i * 6;
      pos[idx] = ca * rIn;
      pos[idx + 1] = 0;
      pos[idx + 2] = sa * rIn;
      pos[idx + 3] = ca * rOut;
      pos[idx + 4] = 0;
      pos[idx + 5] = sa * rOut;
    }
    entry.ringGeo.attributes.position.needsUpdate = true;
  }

  /**
   * Public trigger for granite-on-granite impact shockwave ring + 3D ice/spark shard burst.
   */
  triggerImpact(x, z, intensity = 1.0) {
    const power = Math.max(0.25, Math.min(1.6, Number(intensity) || 0.8));

    // Record timestamp/position for duplicate-fire suppression against velocity delta detection.
    this.recentImpactRecords.push({ x, z, time: this.elapsedTime });
    if (this.recentImpactRecords.length > 12) this.recentImpactRecords.shift();

    // Activate next free shockwave slot.
    let slot = this.shockwaves.find((s) => !s.active);
    if (!slot) {
      slot = this.shockwaves.reduce((oldest, cur) => (cur.age > oldest.age ? cur : oldest), this.shockwaves[0]);
    }
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.34 + power * 0.14;
    slot.maxRadius = 0.55 + power * 0.48;
    slot.mesh.position.set(x, 0.024, z);
    slot.mesh.scale.setScalar(0.18);
    slot.mesh.visible = true;
    slot.mat.opacity = 0.95;

    // Spawn burst of 3D ballistic ice shards & warm granite sparks.
    const shardCount = Math.min(36, Math.round(14 + power * 18));
    for (let i = 0; i < shardCount; i += 1) {
      const ang = this.prng() * Math.PI * 2;
      const horizSpd = (0.55 + this.prng() * 2.15) * (0.65 + power * 0.5);
      const upSpd = (1.1 + this.prng() * 2.2) * (0.7 + power * 0.4);
      const isWarm = i % 3 === 0;
      this._pushParticle({
        x: x + Math.cos(ang) * 0.04,
        y: 0.055 + this.prng() * 0.05,
        z: z + Math.sin(ang) * 0.04,
        vx: Math.cos(ang) * horizSpd,
        vy: upSpd,
        vz: Math.sin(ang) * horizSpd,
        life: 0.32 + this.prng() * 0.34,
        maxLife: 0.66,
        scale: (0.75 + this.prng() * 0.95) * (0.85 + power * 0.25),
        r: isWarm ? 1.0 : 0.78,
        g: isWarm ? 0.91 : 0.96,
        b: isWarm ? 0.62 : 1.0,
        spinX: (this.prng() - 0.5) * 14,
        spinY: (this.prng() - 0.5) * 14,
      });
    }
  }

  resetEffects() {
    this.internalParticles.length = 0;
    this.prevVelocities.clear();
    this.recentImpactRecords.length = 0;
    this.sweepEmitAccum = 0;
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    this.particleInstanced.count = 0;
  }

  _pushParticle(p) {
    if (this.internalParticles.length >= MAX_PARTICLES - 60) {
      this.internalParticles.shift();
    }
    this.internalParticles.push(p);
  }

  /**
   * Synchronize all 3D stones, trajectory ribbons, luminous frosted brush trails,
   * ice-crystal spray particles, impact shockwaves, and measurement calipers with game view state.
   */
  sync(state, dt = 1 / 60) {
    if (!state) return;
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    this.elapsedTime += safeDt;

    const animTime = state.elapsedTime !== undefined ? state.elapsedTime : this.elapsedTime;

    this._syncStones(state, safeDt, animTime);
    this._syncChargeRing(state, animTime);
    this._syncAimRibbons(state, safeDt, animTime);
    this._syncBrushTrails(state, safeDt, animTime);
    this._syncShockwavesAndParticles(state, safeDt, animTime);
    this._syncCalipers(state, animTime);
  }

  _syncStones(state, dt, animTime) {
    const stones = state.stones || [];
    const scoringIds = new Set(state.houseSummary?.scoringStoneIds || []);
    const topInHouse = state.houseSummary?.inHouse?.[0];
    const shotRockId = topInHouse?.id ?? topInHouse?.stone?.id ?? state.houseSummary?.scoringStoneIds?.[0] ?? null;
    const fgzActive = Boolean(state.fgzActive);
    const explicitProtectedIds = Array.isArray(state.protectedGuardIds) ? new Set(state.protectedGuardIds) : null;
    const activeId = state.activeStoneId;

    const seenIds = new Set();
    let stoneNearHack = false;

    for (let i = 0; i < stones.length; i += 1) {
      const s = stones[i];
      if (!s || !s.active) continue;

      const sz = getZ(s);
      const svz = getVz(s);
      seenIds.add(s.id);

      if (Math.hypot(s.x - HACK_X, sz) < 0.38) {
        stoneNearHack = true;
      }

      let vis = this.stoneVisuals.get(s.id);
      if (!vis) {
        vis = this._createStoneVisual(s.team);
        this.stoneVisuals.set(s.id, vis);
      } else {
        this._setVisualTeam(vis, s.team);
      }

      vis.group.visible = true;
      vis.group.position.set(s.x, 0, sz);
      // Right-handed Y-up: positive clockwise stone.angle rotates around -Y.
      vis.handleGroup.rotation.y = -(s.angle || 0);

      // Automatic collision impulse detector (fallback if gameEngine doesn't call triggerImpact directly).
      if (dt > 0 && state.phase === 'sliding') {
        const prev = this.prevVelocities.get(s.id);
        if (prev) {
          const dv = Math.hypot((s.vx || 0) - prev.vx, svz - prev.vz);
          if (dv > 0.55) {
            const recentlyFired = this.recentImpactRecords.some(
              (r) => this.elapsedTime - r.time < 0.08 && Math.hypot(r.x - s.x, r.z - sz) < 0.55,
            );
            if (!recentlyFired) {
              this.triggerImpact(s.x, sz, Math.min(1.5, dv * 0.42));
            }
          }
        }
      }
      this.prevVelocities.set(s.id, { vx: s.vx || 0, vz: svz });

      // Shot rock / scoring stone pulsing gold aura.
      const isScoring = scoringIds.has(s.id);
      if (isScoring) {
        const isTopShot = s.id === shotRockId;
        const pulse = 1 + Math.sin(animTime * 4.5) * (isTopShot ? 0.08 : 0.04);
        vis.shotRing.visible = true;
        vis.shotRing.scale.setScalar(isTopShot ? 1.12 * pulse : 0.96 * pulse);
        vis.shotRing.material.opacity = isTopShot ? 0.92 : 0.52;
      } else {
        vis.shotRing.visible = false;
      }

      // Free Guard Zone frost-cyan shield halo.
      const isProtected = explicitProtectedIds
        ? explicitProtectedIds.has(s.id)
        : (fgzActive && isInFgz(s.x, sz));
      if (isProtected) {
        vis.fgzRing.visible = true;
        vis.fgzRing.rotation.y = animTime * 0.85;
        vis.fgzRing.material.opacity = 0.72 + Math.sin(animTime * 3.0) * 0.14;
      } else {
        vis.fgzRing.visible = false;
      }

      // Active sliding stone cyan underglow.
      const speed = Math.hypot(s.vx || 0, svz);
      if (s.id === activeId && speed > 0.06) {
        vis.activeRing.visible = true;
        const sweepBoost = 1 + (state.sweepIntensity || 0) * 0.22;
        vis.activeRing.scale.setScalar(sweepBoost);
        vis.activeRing.material.opacity = 0.35 + (state.sweepIntensity || 0) * 0.45;
      } else {
        vis.activeRing.visible = false;
      }
    }

    // Hide pooled stone meshes that are no longer active.
    for (const [id, vis] of this.stoneVisuals.entries()) {
      if (!seenIds.has(id)) {
        vis.group.visible = false;
        this.prevVelocities.delete(id);
      }
    }

    // Display a poised 3D stone resting in the hack during aiming/powering phases.
    const showHackStone = (state.phase === 'aim' || state.phase === 'power') && !stoneNearHack;
    if (showHackStone) {
      this._setVisualTeam(this.hackStoneVis, state.deliveringTeam);
      this.hackStoneVis.group.visible = true;
      this.hackStoneVis.group.position.set(HACK_X, 0, 0);
      const aimAngle = state.aimAngle || 0;
      const spinPreCock = (state.aimSpin ?? 1) >= 0 ? -0.42 : 0.42;
      this.hackStoneVis.handleGroup.rotation.y = -aimAngle + spinPreCock;
      this.hackStoneVis.shotRing.visible = false;
      this.hackStoneVis.fgzRing.visible = false;
      this.hackStoneVis.activeRing.visible = true;
      const isCharging = Boolean(state.chargeActive) || state.phase === 'power';
      const chPower = Math.max(0, Math.min(1, state.chargePower ?? state.aimPower ?? 0));
      this.hackStoneVis.activeRing.scale.setScalar(
        isCharging
          ? 0.98 + chPower * 0.14 + Math.sin(animTime * 10) * 0.03
          : 0.95 + Math.sin(animTime * 3.8) * 0.05,
      );
      this.hackStoneVis.activeRing.material.opacity = isCharging ? 0.55 + chPower * 0.35 : 0.38;
    } else {
      this.hackStoneVis.group.visible = false;
    }
  }

  _syncChargeRing(state, animTime) {
    if (!this.chargeRingMesh || !this.chargeRingMat) return;
    const active = Boolean(state.chargeActive) || state.phase === 'power';
    this.chargeRingMesh.visible = active;
    if (!active) return;

    const power = Math.max(0, Math.min(1, Number(state.chargePower ?? state.aimPower ?? 0) || 0));
    this.chargeRingMat.uniforms.uPower.value = power;
    this.chargeRingMat.uniforms.uTime.value = animTime;
    const pulseScale = 1.0 + power * 0.065;
    this.chargeRingMesh.scale.setScalar(pulseScale);
  }

  _syncAimRibbons(state, dt, animTime) {
    const showAim = (state.phase === 'aim' || state.phase === 'power') && state.preview && state.preview.points && state.preview.points.length > 1;
    this.aimGroup.visible = Boolean(showAim);
    if (!showAim) return;

    const team = state.deliveringTeam === TEAM_AMBER ? TEAM_AMBER : TEAM_CRIMSON;
    const teamColor = team === TEAM_AMBER ? '#e08200' : '#e0283c';
    const teamGhost = team === TEAM_AMBER ? '#f5a623' : '#ff5466';

    this.naturalRibbonMat.color.set(teamColor);
    this.targetRingMat.color.set(teamColor);
    this.targetGhostMat.color.set(teamGhost);

    // Animate chevron & dashed texture scroll along direction of travel.
    this.chevronTex.offset.x = -((animTime * 1.45) % 1);
    this.dashedTex.offset.x = -((animTime * 1.95) % 1);

    const naturalPts = state.preview.points;
    this._updateFlatRibbon(this.naturalRibbonGeo, naturalPts, {
      y: 0.018,
      halfWidth: 0.064,
      uvScale: 1.55,
      fadeHead: true,
      sweepScale: false,
    });

    const sweptPts = state.sweptPreview?.points;
    if (sweptPts && sweptPts.length > 1) {
      this.sweptRibbonMesh.visible = true;
      this._updateFlatRibbon(this.sweptRibbonGeo, sweptPts, {
        y: 0.014,
        halfWidth: 0.04,
        uvScale: 1.75,
        fadeHead: true,
        sweepScale: false,
      });
    } else {
      this.sweptRibbonMesh.visible = false;
    }

    // Target resting footprint ring at end of natural curl line (hidden if stone exits out of bounds on a peel/takeout).
    const finalNatural = state.preview.finalStone || naturalPts[naturalPts.length - 1];
    const targetX = finalNatural ? finalNatural.x : naturalPts[naturalPts.length - 1].x;
    const targetZ = finalNatural ? getZ(finalNatural) : getZ(naturalPts[naturalPts.length - 1]);
    if (finalNatural && finalNatural.active !== false) {
      this.targetGroup.position.set(targetX, 0, targetZ);
      const pulse = 1 + Math.sin(animTime * 5.2) * 0.07;
      this.targetRingMesh.scale.setScalar(pulse);
      this.targetGroup.visible = true;
    } else {
      this.targetGroup.visible = false;
    }

    // Swept carry endpoint ring (visible when meaningfully different from unswept stop point).
    const finalSwept = state.sweptPreview?.finalStone || (sweptPts && sweptPts[sweptPts.length - 1]);
    if (finalSwept && finalSwept.active !== false) {
      const sx = finalSwept.x;
      const sz = getZ(finalSwept);
      if (Math.hypot(sx - targetX, sz - targetZ) > 0.16) {
        this.sweptEndRing.position.set(sx, 0.013, sz);
        this.sweptEndRing.visible = true;
      } else {
        this.sweptEndRing.visible = false;
      }
    } else {
      this.sweptEndRing.visible = false;
    }

    // Fiery 3D impact crosshair on first stone collision (for take-out / tap-back aiming!).
    const firstHit = state.preview.firstHit || state.preview.firstCollision || null;
    if (firstHit) {
      this.impactMarkerGroup.visible = true;
      this.impactMarkerGroup.position.set(firstHit.x, 0, getZ(firstHit));
      const hitPulse = 1 + Math.sin(animTime * 8.0) * 0.11;
      this.impactMarkerGroup.scale.setScalar(hitPulse);
      this.hitCrossGroup.rotation.y = animTime * 1.8;
    } else {
      this.impactMarkerGroup.visible = false;
    }
  }

  _syncBrushTrails(state, dt, animTime) {
    const trails = state.brushTrails || [];
    const startIdx = Math.max(0, trails.length - MAX_BRUSH_TRAILS);

    // Subtle shimmer on cross-brush frost texture.
    this.brushTex.offset.x = -((animTime * 0.15) % 1);

    for (let slot = 0; slot < MAX_BRUSH_TRAILS; slot += 1) {
      const mesh = this.brushMeshes[slot];
      const trail = trails[startIdx + slot];
      if (!trail || !trail.points || trail.points.length < 2 || (trail.alpha ?? 1) < 0.03) {
        mesh.visible = false;
        continue;
      }

      const isActiveTrail = startIdx + slot === trails.length - 1 && state.phase === 'sliding';
      const alpha = Math.max(0, Math.min(1, trail.alpha ?? 1));
      mesh.visible = true;
      mesh.material.opacity = isActiveTrail ? Math.max(0.75, alpha * 0.96) : alpha * 0.42;
      mesh.material.color.set(isActiveTrail ? '#d8fbff' : '#a8eeff');

      this._updateFlatRibbon(mesh.geometry, trail.points, {
        y: 0.0065 + slot * 0.00035,
        halfWidth: 0.255,
        uvScale: 1.65,
        fadeHead: false,
        sweepScale: true,
      });
    }

    // Active luminous frosted broom-contact zone directly ahead of the moving swept stone.
    const activeStone = (state.stones || []).find((s) => s && s.active && s.id === state.activeStoneId);
    const sweepInt = state.sweepIntensity || 0;
    if (activeStone && state.phase === 'sliding' && sweepInt > 0.04) {
      const vx = activeStone.vx || 0;
      const vz = getVz(activeStone);
      const speed = Math.hypot(vx, vz);
      if (speed > 0.08) {
        const ux = vx / speed;
        const uz = vz / speed;
        const headingAngle = Math.atan2(uz, ux);
        const zoneX = activeStone.x + ux * 0.56;
        const zoneZ = getZ(activeStone) + uz * 0.56;

        this.sweepZoneGroup.visible = true;
        this.sweepZoneGroup.position.set(zoneX, 0, zoneZ);
        this.sweepZoneGroup.rotation.y = -headingAngle;

        const intensityPulse = 0.72 + Math.sin(animTime * 18) * 0.16;
        this.sweepZoneMat.opacity = Math.min(1, sweepInt * 0.98 * intensityPulse);
        this.sweepZoneMesh.scale.set(0.85 + sweepInt * 0.35, 1, 0.8 + sweepInt * 0.42);

        const brushPhase = state.brushPhase ?? animTime * 16;
        const swing = Math.sin(brushPhase * 1.0) * 0.2;
        this.scrubBarMesh.position.set(Math.cos(brushPhase * 2.0) * 0.12, 0.014, swing);
        this.scrubBarMat.opacity = sweepInt * 0.92;

        // Emit sparkling 3D ice-crystal spray particles from the scrubbing zone!
        if (dt > 0) {
          this.sweepEmitAccum += dt * (42 + sweepInt * 78);
          const toEmit = Math.min(8, Math.floor(this.sweepEmitAccum));
          this.sweepEmitAccum -= toEmit;
          const px = -uz;
          const pz = ux;
          for (let i = 0; i < toEmit; i += 1) {
            const side = this.prng() > 0.5 ? 1 : -1;
            const along = (this.prng() - 0.35) * 0.55;
            const across = (this.prng() - 0.5) * 0.42;
            const isCyan = this.prng() > 0.45;
            this._pushParticle({
              x: zoneX + ux * along + px * across,
              y: 0.025 + this.prng() * 0.03,
              z: zoneZ + uz * along + pz * across,
              vx: ux * (speed * 0.25) + px * side * (0.45 + this.prng() * 1.05),
              vy: 0.75 + this.prng() * 1.35,
              vz: uz * (speed * 0.25) + pz * side * (0.45 + this.prng() * 1.05),
              life: 0.22 + this.prng() * 0.26,
              maxLife: 0.48,
              scale: 0.55 + this.prng() * 0.75,
              r: isCyan ? 0.52 : 0.92,
              g: isCyan ? 0.93 : 0.99,
              b: 1.0,
              spinX: (this.prng() - 0.5) * 16,
              spinY: (this.prng() - 0.5) * 16,
            });
          }
        }
        return;
      }
    }

    this.sweepZoneGroup.visible = false;
  }

  _syncShockwavesAndParticles(state, dt, animTime) {
    // 1. Update expanding impact shockwave rings.
    for (let i = 0; i < this.shockwaves.length; i += 1) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      const t = Math.min(1, sw.age / sw.duration);
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      const radius = 0.18 + (sw.maxRadius - 0.18) * easeOut;
      sw.mesh.scale.setScalar(radius);
      sw.mat.opacity = (1 - t) * (1 - t) * 0.95;
    }

    // 2. Step internal ballistic 3D ice-crystal & spark particles.
    if (dt > 0) {
      for (let i = this.internalParticles.length - 1; i >= 0; i -= 1) {
        const p = this.internalParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.internalParticles.splice(i, 1);
          continue;
        }
        p.vy -= 5.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.014) {
          p.y = 0.014;
          p.vy = Math.abs(p.vy) * 0.35;
          p.vx *= 0.72;
          p.vz *= 0.72;
        }
      }
    }

    // 3. Populate InstancedMesh from internal particles + external state.particles + static showcase burst.
    let instanceIdx = 0;

    const writeInstance = (x, y, z, scale, rotX, rotY, r, g, b) => {
      if (instanceIdx >= MAX_PARTICLES) return;
      this._dummy.position.set(x, y, z);
      this._dummy.rotation.set(rotX, rotY, 0);
      this._dummy.scale.setScalar(scale);
      this._dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(instanceIdx, this._dummy.matrix);
      this._tmpColor.setRGB(r, g, b);
      this.particleInstanced.setColorAt(instanceIdx, this._tmpColor);
      instanceIdx += 1;
    };

    for (let i = 0; i < this.internalParticles.length; i += 1) {
      const p = this.internalParticles[i];
      const lifeRatio = Math.max(0, Math.min(1, p.life / p.maxLife));
      const sc = p.scale * (0.35 + 0.65 * Math.sin(lifeRatio * Math.PI * 0.85));
      writeInstance(p.x, p.y, p.z, sc, animTime * p.spinX, animTime * p.spinY, p.r, p.g, p.b);
    }

    // Mirror any external 2D/3D particles supplied by gameEngine.js.
    const extParticles = state.particles || [];
    for (let i = 0; i < extParticles.length; i += 1) {
      const ep = extParticles[i];
      if (!ep || ep.life <= 0) continue;
      const ratio = Math.max(0, Math.min(1, ep.life / (ep.maxLife || 0.5)));
      const pz = getZ(ep);
      const py = ep.y !== undefined && ep.z !== undefined ? ep.y : (0.04 + Math.sin(ratio * Math.PI) * 0.22);
      const sc = (0.45 + (ep.size ? ep.size * 0.16 : 0.4)) * ratio;
      const isWarm = typeof ep.color === 'string' && ep.color.includes('255, 244');
      writeInstance(
        ep.x,
        py,
        pz,
        sc,
        ratio * 6.0 + i,
        ratio * 4.5 - i,
        isWarm ? 1.0 : 0.68,
        isWarm ? 0.92 : 0.96,
        isWarm ? 0.66 : 1.0,
      );
    }

    // Deterministic mid-air sparkling spray when capturing static showcase sweep scene (dt === 0).
    if (dt === 0 && state.phase === 'sliding' && (state.sweepIntensity || 0) > 0.2 && this.sweepZoneGroup.visible) {
      const zx = this.sweepZoneGroup.position.x;
      const zz = this.sweepZoneGroup.position.z;
      const staticRng = makePrng(884422);
      for (let i = 0; i < 36; i += 1) {
        const rx = (staticRng() - 0.5) * 0.95;
        const rz = (staticRng() - 0.5) * 0.72;
        const ry = 0.03 + staticRng() * 0.28;
        const sc = 0.55 + staticRng() * 0.75;
        const cyan = staticRng() > 0.45;
        writeInstance(
          zx + rx,
          ry,
          zz + rz,
          sc,
          staticRng() * 3.14,
          staticRng() * 3.14,
          cyan ? 0.55 : 0.95,
          cyan ? 0.94 : 0.99,
          1.0,
        );
      }
    }

    this.particleInstanced.count = instanceIdx;
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }
  }

  _syncCalipers(state, animTime) {
    const show =
      state.phase === 'endSummary' ||
      state.phase === 'matchOver' ||
      Boolean(state.showLiveCalipers);

    this.caliperGroup.visible = show;
    if (!show) return;

    const inHouse = state.houseSummary?.inHouse || [];
    const scoringIds = new Set(state.houseSummary?.scoringStoneIds || []);
    const scoringTeam = state.houseSummary?.scoringTeam;

    // Collect scoring stones + closest opponent stone for unmistakable visual measurement comparison.
    const measured = [];
    for (let i = 0; i < inHouse.length; i += 1) {
      const item = inHouse[i];
      const stone = item.stone || item;
      if (!stone || stone.active === false) continue;
      const isScorer = scoringIds.has(stone.id);
      if (isScorer) {
        measured.push({ stone, dist: item.dist ?? distToButton(stone.x, getZ(stone)), isScorer: true });
      }
    }
    // Add the opponent's single closest stone in silver-cyan so players see the exact scoring cutoff.
    if (scoringTeam !== null && scoringTeam !== undefined) {
      const closestOpp = inHouse.find((item) => {
        const st = item.stone || item;
        return st && st.active !== false && st.team !== scoringTeam;
      });
      if (closestOpp) {
        const st = closestOpp.stone || closestOpp;
        measured.push({
          stone: st,
          dist: closestOpp.dist ?? distToButton(st.x, getZ(st)),
          isScorer: false,
        });
      }
    }

    const pulse = 0.86 + Math.sin(animTime * 4.0) * 0.14;
    this.buttonPinMesh.scale.setScalar(1 + Math.sin(animTime * 4.0) * 0.08);

    for (let i = 0; i < MAX_CALIPERS; i += 1) {
      const entry = this.caliperEntries[i];
      const m = measured[i];
      if (!m || m.dist < 0.02) {
        entry.ringMesh.visible = false;
        entry.armMesh.visible = false;
        continue;
      }

      const sx = m.stone.x;
      const sz = getZ(m.stone);
      const dx = sx - TEE_X;
      const dz = sz;
      const radius = Math.hypot(dx, dz);
      const ang = Math.atan2(dz, dx);

      entry.ringMesh.visible = true;
      this._updateConstantWidthRing(entry, radius, m.isScorer ? 0.015 : 0.011);
      entry.ringMat.color.set(m.isScorer ? '#e69d00' : '#0284c7');
      entry.ringMat.opacity = (m.isScorer ? 0.94 : 0.58) * pulse;

      entry.armMesh.visible = m.isScorer;
      entry.armMesh.scale.set(radius, 1, 1);
      entry.armMesh.rotation.y = -ang;
      entry.armMat.color.set('#f5a600');
      entry.armMat.opacity = 0.82 * pulse;
    }
  }

  dispose() {
    for (const vis of this.stoneVisuals.values()) {
      for (const m of vis.ownMaterials) m.dispose();
    }
    this.stoneVisuals.clear();
    if (this.hackStoneVis) {
      for (const m of this.hackStoneVis.ownMaterials) m.dispose();
    }
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
  }
}
