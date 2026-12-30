// Borealis Rink 3D Nordic Curling Arena:
// Real-time planar ice mirror reflection pass, custom GLSL Fresnel pebbled-ice shader,
// animated Borealis Aurora clerestory skylight, volumetric spotlight shafts, cold rink vapor,
// full-viewport 2.5D & overhead cameras, and exact WebGL raycasting onto y = 0.
import * as THREE from '../vendor/three.module.min.js';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLORS,
  SHEET,
} from './rinkConstants.js';
import { createIceSurfaceMaterial } from './shaders/iceSurfaceShader.js';
import {
  createAuroraSkylight,
  createColdRinkMist,
  createVolumetricLightShafts,
} from './shaders/atmosphereShaders.js';

const SHEET_LEN = SHEET.length ?? 14.4;
const SHEET_W = SHEET.width ?? 4.75;
const SHEET_HALF_W = SHEET_W * 0.5;
const HACK_X = SHEET.hackX ?? 0.72;
const NEAR_HOG_X = SHEET.nearHogX ?? 2.55;
const FAR_HOG_X = SHEET.farHogX ?? 7.35;
const TEE_X = SHEET.teeX ?? 11.45;
const BACK_LINE_X = SHEET.backLineX ?? 13.28;
const R12 = SHEET.houseOuterRadius ?? 1.83;
const R8 = SHEET.houseMidRadius ?? 1.22;
const R4 = SHEET.houseInnerRadius ?? 0.61;
const R_BTN = SHEET.buttonRadius ?? 0.165;

// Full-viewport cinematic camera presets tuned for the unobstructed ultra-minimal HUD & macro hero shots.
const CAMERA_PRESETS = {
  titleCloseup: {
    pos: new THREE.Vector3(8.25, 1.75, 3.45),
    look: new THREE.Vector3(10.55, 0.68, -0.40),
    fov: 37.0,
  },
  endCloseup: {
    pos: new THREE.Vector3(9.05, 4.45, 4.75),
    look: new THREE.Vector3(10.12, 0.06, -0.15),
    fov: 35.0,
  },
  broadcast25d: {
    pos: new THREE.Vector3(7.2, 11.4, 8.35),
    look: new THREE.Vector3(7.2, 0.0, -0.22),
    fov: 38.2,
  },
  overhead: {
    pos: new THREE.Vector3(7.2, 13.4, 1.55),
    look: new THREE.Vector3(7.2, 0.0, -0.05),
    fov: 37.0,
  },
};

function makePrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function normalizeCameraMode(mode) {
  if (mode === 'titleCloseup' || mode === 'title' || mode === 'closeup') {
    return 'titleCloseup';
  }
  if (mode === 'endCloseup' || mode === 'end' || mode === 'houseCloseup') {
    return 'endCloseup';
  }
  if (mode === 'overhead' || mode === 'top' || mode === 'topdown') {
    return 'overhead';
  }
  return 'broadcast25d';
}

function quinticEaseInOut(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * u * (u * (u * 6 - 15) + 10);
}

export class ArenaWorld3D {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.width = options.width ?? CANVAS_WIDTH;
    this.height = options.height ?? CANVAS_HEIGHT;
    this.dpr = options.dpr ?? Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);

    this._mainBgColor = new THREE.Color('#0c1826');
    this._reflectionBgColor = new THREE.Color('#d2eaf8');
    this.scene = new THREE.Scene();
    this.scene.background = this._mainBgColor;
    this.scene.fog = new THREE.Fog('#0c1826', 28, 56);

    this.cameraMode = normalizeCameraMode(options.cameraMode ?? 'broadcast25d');
    const initialPreset = CAMERA_PRESETS[this.cameraMode];
    this.camera = new THREE.PerspectiveCamera(initialPreset.fov, this.width / this.height, 0.1, 100);
    this.camPosCurrent = initialPreset.pos.clone();
    this.camLookCurrent = initialPreset.look.clone();
    this.camFovCurrent = initialPreset.fov;

    this.camPosTarget = initialPreset.pos.clone();
    this.camLookTarget = initialPreset.look.clone();
    this.camFovTarget = initialPreset.fov;

    this.shakeIntensity = 0;
    this.shakeTime = 0;
    this.elapsedTime = 0;

    // Choreographed camera swoop transition state (quintic ease-in-out with graceful arc lift).
    this.transition = {
      active: false,
      elapsed: 0,
      duration: 1.15,
      fromPos: initialPreset.pos.clone(),
      fromLook: initialPreset.look.clone(),
      fromFov: initialPreset.fov,
      toPos: initialPreset.pos.clone(),
      toLook: initialPreset.look.clone(),
      toFov: initialPreset.fov,
      arcLiftY: 0,
      arcLiftZ: 0,
    };

    // Subtle live idle figure-8 orbital drift in titleCloseup (0 when snapped for deterministic ?shot=title).
    this.titleIdleTime = 0;
    this._titleOrbitPos = new THREE.Vector3(0, 0, 0);
    this._titleOrbitLook = new THREE.Vector3(0, 0, 0);

    // Subtle charge anticipation zoom-in & end-summary house framing shift.
    this.chargeAnticipationTarget = 0;
    this.chargeAnticipationCurrent = 0;
    this.endShowcaseTarget = 0;
    this.endShowcaseCurrent = 0;
    this._extraPosOffset = new THREE.Vector3(0, 0, 0);
    this._extraLookOffset = new THREE.Vector3(0, 0, 0);

    // Subtle cursor-following parallax & sliding-stone camera lead (anti-oscillation damped).
    this.cursorNdcTarget = new THREE.Vector2(0, 0);
    this.cursorNdcCurrent = new THREE.Vector2(0, 0);
    this.focusStoneActive = false;
    this.focusNormTarget = new THREE.Vector2(0, 0);
    this.focusPosCurrent = new THREE.Vector3(0, 0, 0);
    this.focusLookCurrent = new THREE.Vector3(0, 0, 0);
    this.parallaxPosCurrent = new THREE.Vector3(0, 0, 0);
    this.parallaxLookCurrent = new THREE.Vector3(0, 0, 0);
    this._breathPos = new THREE.Vector3(0, 0, 0);

    this.raycaster = new THREE.Raycaster();
    this.icePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._rayHit = new THREE.Vector3();
    this._projVec = new THREE.Vector3();
    this._ndcVec = new THREE.Vector2();
    this._shakeOffset = new THREE.Vector3();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.setSize(this.width, this.height, this.dpr);

    // Real-time planar mirror reflection render target & mirrored virtual camera.
    this.reflectionTarget = new THREE.WebGLRenderTarget(1024, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.reflectionCamera = new THREE.PerspectiveCamera(initialPreset.fov, this.width / this.height, 0.1, 100);
    this.reflectionMatrix = new THREE.Matrix4();
    this._tempHiddenDuringReflection = [];

    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'BorealisArenaWorld';
    this.scene.add(this.worldGroup);

    this.iceMesh = null;
    this.iceMaterial = null;
    this.auroraSkylight = null;
    this.lightShafts = null;
    this.coldMist = null;
    this.disposables = [];

    this._buildLighting();
    this._buildIceSheet();
    this._buildSideboardsAndHacks();
    this._buildNordicHallEnvironment();
    this._buildAtmosphericShaders();
    this._applyCameraTransform();
  }

  setSize(w, h, dpr = Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1)) {
    const safeW = Math.max(1, Math.round(w || CANVAS_WIDTH));
    const safeH = Math.max(1, Math.round(h || CANVAS_HEIGHT));
    this.width = safeW;
    this.height = safeH;
    this.dpr = Math.min(2, Math.max(1, dpr || 1));

    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
    if (this.reflectionCamera) {
      this.reflectionCamera.aspect = safeW / safeH;
      this.reflectionCamera.updateProjectionMatrix();
    }
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(safeW, safeH, false);
  }

  setCameraMode(mode, { snap = false, duration = null } = {}) {
    return this.transitionToMode(mode, { snap, duration });
  }

  /**
   * Choreographed camera transition between 'titleCloseup', 'broadcast25d', and 'overhead'.
   * Uses a silky quintic ease-in-out arc swoop when transitioning to/from 'titleCloseup' (1.15s default).
   */
  transitionToMode(mode, { duration = null, snap = false } = {}) {
    const normalized = normalizeCameraMode(mode);
    const prevMode = this.cameraMode;
    this.cameraMode = normalized;
    const preset = CAMERA_PRESETS[normalized];
    this.camPosTarget.copy(preset.pos);
    this.camLookTarget.copy(preset.look);
    this.camFovTarget = preset.fov;

    if (snap) {
      this.transition.active = false;
      this.transition.elapsed = this.transition.duration;
      this.camPosCurrent.copy(preset.pos);
      this.camLookCurrent.copy(preset.look);
      this.camFovCurrent = preset.fov;
      this.titleIdleTime = 0;
      this._titleOrbitPos.set(0, 0, 0);
      this._titleOrbitLook.set(0, 0, 0);
      this.chargeAnticipationTarget = 0;
      this.chargeAnticipationCurrent = 0;
      this.endShowcaseTarget = 0;
      this.endShowcaseCurrent = 0;
      this.cursorNdcTarget.set(0, 0);
      this.cursorNdcCurrent.set(0, 0);
      this.focusStoneActive = false;
      this.focusNormTarget.set(0, 0);
      this.focusPosCurrent.set(0, 0, 0);
      this.focusLookCurrent.set(0, 0, 0);
      this.parallaxPosCurrent.set(0, 0, 0);
      this.parallaxLookCurrent.set(0, 0, 0);
      this._breathPos.set(0, 0, 0);
      this._applyCameraTransform();
      return this.cameraMode;
    }

    const involvesTitle = prevMode === 'titleCloseup' || normalized === 'titleCloseup';
    const involvesEnd = prevMode === 'endCloseup' || normalized === 'endCloseup';
    const isEndToTitle = (prevMode === 'endCloseup' && normalized === 'titleCloseup') || (prevMode === 'titleCloseup' && normalized === 'endCloseup');
    const isEndToPlay = prevMode === 'endCloseup' && (normalized === 'broadcast25d' || normalized === 'overhead');
    const isPlayToEnd = (prevMode === 'broadcast25d' || prevMode === 'overhead') && normalized === 'endCloseup';

    let defaultDuration = 0.55;
    let arcLiftY = 0.35;
    let arcLiftZ = 0.0;
    if (isEndToTitle) {
      defaultDuration = 0.95;
      arcLiftY = 0.38;
      arcLiftZ = 0.16;
    } else if (isPlayToEnd) {
      defaultDuration = 0.95;
      arcLiftY = 0.55;
      arcLiftZ = 0.25;
    } else if (isEndToPlay) {
      defaultDuration = 1.05;
      arcLiftY = 1.15;
      arcLiftZ = 0.50;
    } else if (involvesTitle) {
      defaultDuration = 1.15;
      arcLiftY = 1.45;
      arcLiftZ = 0.65;
    } else if (involvesEnd) {
      defaultDuration = 0.95;
      arcLiftY = 0.55;
      arcLiftZ = 0.25;
    }

    const resolvedDuration = duration !== null && duration !== undefined
      ? Math.max(0.05, Number(duration))
      : defaultDuration;

    // Start smoothly from the exact current visual camera pose (including any active orbit/parallax!).
    const startPos = this.camPosCurrent.clone()
      .add(this._titleOrbitPos)
      .add(this.parallaxPosCurrent)
      .add(this.focusPosCurrent)
      .add(this._extraPosOffset);
    const startLook = this.camLookCurrent.clone()
      .add(this._titleOrbitLook)
      .add(this.parallaxLookCurrent)
      .add(this.focusLookCurrent)
      .add(this._extraLookOffset);

    this.transition.active = true;
    this.transition.elapsed = 0;
    this.transition.duration = resolvedDuration;
    this.transition.fromPos.copy(startPos);
    this.transition.fromLook.copy(startLook);
    this.transition.fromFov = this.camera.fov;
    this.transition.toPos.copy(preset.pos);
    this.transition.toLook.copy(preset.look);
    this.transition.toFov = preset.fov;
    this.transition.arcLiftY = arcLiftY;
    this.transition.arcLiftZ = arcLiftZ;

    // Reset secondary offsets cleanly so arrival lands directly on the target pose.
    this.titleIdleTime = 0;
    this._titleOrbitPos.set(0, 0, 0);
    this._titleOrbitLook.set(0, 0, 0);
    this.parallaxPosCurrent.set(0, 0, 0);
    this.parallaxLookCurrent.set(0, 0, 0);
    this.focusPosCurrent.set(0, 0, 0);
    this.focusLookCurrent.set(0, 0, 0);
    this._extraPosOffset.set(0, 0, 0);
    this._extraLookOffset.set(0, 0, 0);

    return this.cameraMode;
  }

  isTransitioning() {
    return Boolean(this.transition.active);
  }

  getTransitionProgress() {
    if (!this.transition.active) return 1;
    return Math.max(0, Math.min(1, this.transition.elapsed / Math.max(0.001, this.transition.duration)));
  }

  /**
   * Subtle FOV tighten (-1.6 deg) & slight inward lean while player holds to charge power (0..1).
   */
  setChargeAnticipation(level = 0) {
    this.chargeAnticipationTarget = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
  }

  /**
   * Gentle camera framing nudge toward the Olympic House during End Summary / Match Over.
   */
  setEndShowcase(active = false) {
    this.endShowcaseTarget = active ? 1 : 0;
  }

  setEndFocus(active = false) {
    this.setEndShowcase(active);
  }

  toggleCameraMode(options = {}) {
    const next = this.cameraMode === 'broadcast25d' ? 'overhead' : 'broadcast25d';
    return this.setCameraMode(next, options);
  }

  /**
   * Subtle cursor-following parallax target in normalized device coordinates [-1..1].
   * Keeps camera alive & responsive without inducing raycast feedback oscillation.
   */
  setCursorParallax(ndcX = 0, ndcY = 0, { snap = false } = {}) {
    const nx = Number.isFinite(ndcX) ? Math.max(-1, Math.min(1, ndcX)) : 0;
    const ny = Number.isFinite(ndcY) ? Math.max(-1, Math.min(1, ndcY)) : 0;
    this.cursorNdcTarget.set(nx, ny);
    if (snap) {
      this.cursorNdcCurrent.set(nx, ny);
      const scale = this.cameraMode === 'overhead' ? 0.42 : 1.0;
      this.parallaxPosCurrent.set(nx * 0.42 * scale, ny * 0.10 * scale, -ny * 0.24 * scale);
      this.parallaxLookCurrent.set(nx * 0.28 * scale, 0, -ny * 0.15 * scale);
      this._applyCameraTransform();
    }
  }

  /**
   * Gentle camera lead following the active sliding stone; pass null to release back to cursor parallax.
   */
  setFocusStone(x = null, z = null, { snap = false } = {}) {
    if (x === null || x === undefined || !Number.isFinite(x)) {
      this.focusStoneActive = false;
      this.focusNormTarget.set(0, 0);
      if (snap) {
        this.focusPosCurrent.set(0, 0, 0);
        this.focusLookCurrent.set(0, 0, 0);
        this._applyCameraTransform();
      }
      return;
    }

    const safeZ = Number.isFinite(z) ? z : 0;
    const normX = Math.max(-1, Math.min(1, (x - SHEET_LEN * 0.5) / (SHEET_LEN * 0.5)));
    const normZ = Math.max(-1, Math.min(1, safeZ / SHEET_HALF_W));
    this.focusStoneActive = true;
    this.focusNormTarget.set(normX, normZ);

    if (snap) {
      const scale = this.cameraMode === 'overhead' ? 0.45 : 1.0;
      this.focusPosCurrent.set(normX * 0.45 * scale, 0, normZ * 0.16 * scale);
      this.focusLookCurrent.set(normX * 0.32 * scale, 0, normZ * 0.10 * scale);
      this._applyCameraTransform();
    }
  }

  triggerShake(intensity = 0.5) {
    const clamped = Math.max(0, Math.min(1, Number(intensity) || 0));
    this.shakeIntensity = Math.min(1, Math.max(this.shakeIntensity, clamped * 0.9) + clamped * 0.25);
  }

  /**
   * Intersect normalized device coordinates (ndcX in [-1, 1], ndcY in [-1, 1])
   * with the exact horizontal ice surface plane y = 0.
   * Returns { x, z, rawX, rawZ, inSheet } or null if ray does not hit y = 0.
   */
  pickIcePoint(ndcX, ndcY, options = {}) {
    if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return null;

    this.camera.updateMatrixWorld();
    this._ndcVec.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this._ndcVec, this.camera);

    const hit = this.raycaster.ray.intersectPlane(this.icePlane, this._rayHit);
    if (!hit) return null;

    const rawX = hit.x;
    const rawZ = hit.z;
    const inSheet =
      rawX >= 0 &&
      rawX <= SHEET_LEN &&
      rawZ >= -SHEET_HALF_W &&
      rawZ <= SHEET_HALF_W;

    const shouldClamp = options.clamp !== false;
    const minX = options.minX ?? 0;
    const maxX = options.maxX ?? SHEET_LEN;
    const minZ = options.minZ ?? -SHEET_HALF_W;
    const maxZ = options.maxZ ?? SHEET_HALF_W;

    const x = shouldClamp ? Math.max(minX, Math.min(maxX, rawX)) : rawX;
    const z = shouldClamp ? Math.max(minZ, Math.min(maxZ, rawZ)) : rawZ;

    return { x, z, rawX, rawZ, inSheet };
  }

  /**
   * Project 3D world point (x, y, z) to logical viewport coordinates [0..w, 0..h].
   */
  projectToScreen(x, y, z, w = this.width, h = this.height) {
    this.camera.updateMatrixWorld();
    this._projVec.set(x, y, z).project(this.camera);
    return {
      x: (this._projVec.x * 0.5 + 0.5) * w,
      y: (-this._projVec.y * 0.5 + 0.5) * h,
      ndcX: this._projVec.x,
      ndcY: this._projVec.y,
      visible: this._projVec.z >= -1 && this._projVec.z <= 1,
    };
  }

  render(dt = 0) {
    const safeDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    this.elapsedTime += safeDt;

    if (safeDt > 0) {
      if (this.transition.active) {
        this.transition.elapsed += safeDt;
        const u = Math.min(1, this.transition.elapsed / Math.max(0.001, this.transition.duration));
        const e = quinticEaseInOut(u);
        const arc = 4 * e * (1 - e);

        this.camPosCurrent.lerpVectors(this.transition.fromPos, this.transition.toPos, e);
        this.camPosCurrent.y += arc * this.transition.arcLiftY;
        this.camPosCurrent.z += arc * this.transition.arcLiftZ;
        this.camLookCurrent.lerpVectors(this.transition.fromLook, this.transition.toLook, e);
        this.camFovCurrent = this.transition.fromFov + (this.transition.toFov - this.transition.fromFov) * e;

        if (u >= 1) {
          this.transition.active = false;
          this.camPosCurrent.copy(this.transition.toPos);
          this.camLookCurrent.copy(this.transition.toLook);
          this.camFovCurrent = this.transition.toFov;
        }
      } else {
        const alpha = 1 - Math.exp(-8.5 * safeDt);
        this.camPosCurrent.lerp(this.camPosTarget, alpha);
        this.camLookCurrent.lerp(this.camLookTarget, alpha);
        this.camFovCurrent += (this.camFovTarget - this.camFovCurrent) * alpha;
      }

      // Live idle slow figure-8 orbital drift in titleCloseup, or gentle breathing drift in endCloseup.
      if ((this.cameraMode === 'titleCloseup' || this.cameraMode === 'endCloseup') && !this.transition.active) {
        this.titleIdleTime += safeDt;
        const t = this.titleIdleTime;
        const ramp = Math.min(1, t / 0.8);
        if (this.cameraMode === 'titleCloseup') {
          this._titleOrbitPos.set(
            Math.sin(t * 0.34) * 0.42 * ramp,
            Math.cos(t * 0.46) * 0.10 * ramp,
            Math.sin(t * 0.68) * 0.28 * ramp,
          );
          this._titleOrbitLook.set(
            Math.sin(t * 0.34) * 0.12 * ramp,
            0,
            Math.cos(t * 0.34) * 0.08 * ramp,
          );
        } else {
          // Gentle slow breathing drift around the house during End Summary / Match Over.
          this._titleOrbitPos.set(
            Math.sin(t * 0.30) * 0.16 * ramp,
            Math.cos(t * 0.42) * 0.06 * ramp,
            Math.sin(t * 0.56) * 0.10 * ramp,
          );
          this._titleOrbitLook.set(
            Math.sin(t * 0.30) * 0.05 * ramp,
            0,
            Math.cos(t * 0.30) * 0.04 * ramp,
          );
        }
      } else {
        const damp = 1 - Math.exp(-6.0 * safeDt);
        this._titleOrbitPos.multiplyScalar(1 - damp);
        this._titleOrbitLook.multiplyScalar(1 - damp);
      }

      // Smooth charge anticipation & end-summary house framing shifts (disabled in closeup modes or active swoop).
      const isCloseup = this.cameraMode === 'titleCloseup' || this.cameraMode === 'endCloseup';
      const allowPlayFx = !isCloseup && !this.transition.active;
      const chargeAlpha = 1 - Math.exp(-7.5 * safeDt);
      const endAlpha = 1 - Math.exp(-4.2 * safeDt);
      this.chargeAnticipationCurrent += ((allowPlayFx ? this.chargeAnticipationTarget : 0) - this.chargeAnticipationCurrent) * chargeAlpha;
      this.endShowcaseCurrent += ((allowPlayFx ? this.endShowcaseTarget : 0) - this.endShowcaseCurrent) * endAlpha;

      // Smooth damped cursor parallax & sliding stone lead (reduced in overhead, zeroed in titleCloseup/swoop).
      const modeScale = !allowPlayFx ? 0 : (this.cameraMode === 'overhead' ? 0.42 : 1.0);
      const cursorAlpha = 1 - Math.exp(-5.2 * safeDt);
      const focusAlpha = 1 - Math.exp(-3.6 * safeDt);

      const activeCursorX = (!allowPlayFx || this.focusStoneActive) ? 0 : this.cursorNdcTarget.x;
      const activeCursorY = (!allowPlayFx || this.focusStoneActive) ? 0 : this.cursorNdcTarget.y;
      this.cursorNdcCurrent.x += (activeCursorX - this.cursorNdcCurrent.x) * cursorAlpha;
      this.cursorNdcCurrent.y += (activeCursorY - this.cursorNdcCurrent.y) * cursorAlpha;

      const targetParPosX = this.cursorNdcCurrent.x * 0.42 * modeScale;
      const targetParPosY = this.cursorNdcCurrent.y * 0.10 * modeScale;
      const targetParPosZ = -this.cursorNdcCurrent.y * 0.24 * modeScale;
      const targetParLookX = this.cursorNdcCurrent.x * 0.28 * modeScale;
      const targetParLookZ = -this.cursorNdcCurrent.y * 0.15 * modeScale;

      this.parallaxPosCurrent.x += (targetParPosX - this.parallaxPosCurrent.x) * cursorAlpha;
      this.parallaxPosCurrent.y += (targetParPosY - this.parallaxPosCurrent.y) * cursorAlpha;
      this.parallaxPosCurrent.z += (targetParPosZ - this.parallaxPosCurrent.z) * cursorAlpha;
      this.parallaxLookCurrent.x += (targetParLookX - this.parallaxLookCurrent.x) * cursorAlpha;
      this.parallaxLookCurrent.z += (targetParLookZ - this.parallaxLookCurrent.z) * cursorAlpha;

      const targetFocPosX = (allowPlayFx && this.focusStoneActive) ? this.focusNormTarget.x * 0.45 * modeScale : 0;
      const targetFocPosZ = (allowPlayFx && this.focusStoneActive) ? this.focusNormTarget.y * 0.16 * modeScale : 0;
      const targetFocLookX = (allowPlayFx && this.focusStoneActive) ? this.focusNormTarget.x * 0.32 * modeScale : 0;
      const targetFocLookZ = (allowPlayFx && this.focusStoneActive) ? this.focusNormTarget.y * 0.10 * modeScale : 0;

      this.focusPosCurrent.x += (targetFocPosX - this.focusPosCurrent.x) * focusAlpha;
      this.focusPosCurrent.z += (targetFocPosZ - this.focusPosCurrent.z) * focusAlpha;
      this.focusLookCurrent.x += (targetFocLookX - this.focusLookCurrent.x) * focusAlpha;
      this.focusLookCurrent.z += (targetFocLookZ - this.focusLookCurrent.z) * focusAlpha;

      // Subtle organic camera breathing (~0.02m) during live play frames.
      const breathAmp = !allowPlayFx ? 0 : (this.cameraMode === 'overhead' ? 0.35 : 1.0);
      this._breathPos.set(
        Math.sin(this.elapsedTime * 0.62) * 0.018 * breathAmp,
        Math.cos(this.elapsedTime * 0.88) * 0.014 * breathAmp,
        Math.sin(this.elapsedTime * 0.46 + 1.1) * 0.016 * breathAmp,
      );

      if (this.shakeIntensity > 0.001) {
        this.shakeTime += safeDt * 52;
        this.shakeIntensity = Math.max(0, this.shakeIntensity - safeDt * 2.8);
      } else {
        this.shakeIntensity = 0;
      }
    }

    // Update animated atmospheric GLSL shaders (aurora skylight, volumetric light shafts, cold rink mist).
    if (this.auroraSkylight) this.auroraSkylight.update(this.elapsedTime);
    if (this.lightShafts) this.lightShafts.update(this.elapsedTime);
    if (this.coldMist) this.coldMist.update(this.elapsedTime);

    this._applyCameraTransform();
    this._renderPlanarReflectionPass();
    this.renderer.render(this.scene, this.camera);
  }

  _applyCameraTransform() {
    this._shakeOffset.set(0, 0, 0);
    if (this.shakeIntensity > 0.001) {
      const amp = this.shakeIntensity * this.shakeIntensity * 0.13;
      this._shakeOffset.set(
        Math.sin(this.shakeTime * 1.13) * amp,
        Math.cos(this.shakeTime * 1.71) * amp * 0.55,
        Math.sin(this.shakeTime * 0.89 + 1.3) * amp * 0.85,
      );
    }

    const ch = this.chargeAnticipationCurrent;
    const endF = this.endShowcaseCurrent;
    const endScale = this.cameraMode === 'overhead' ? 0.45 : 1.0;
    this._extraPosOffset.set(
      -ch * 0.24 + endF * 0.55 * endScale,
      -ch * 0.20 - endF * 0.60 * endScale,
      -ch * 0.22,
    );
    this._extraLookOffset.set(
      -ch * 0.18 + endF * 0.48 * endScale,
      0,
      0,
    );

    this.camera.position
      .copy(this.camPosCurrent)
      .add(this._titleOrbitPos)
      .add(this.parallaxPosCurrent)
      .add(this.focusPosCurrent)
      .add(this._extraPosOffset)
      .add(this._breathPos)
      .add(this._shakeOffset);

    const lookX =
      this.camLookCurrent.x +
      this._titleOrbitLook.x +
      this.parallaxLookCurrent.x +
      this.focusLookCurrent.x +
      this._extraLookOffset.x +
      this._shakeOffset.x * 0.35;
    const lookY = this.camLookCurrent.y;
    const lookZ =
      this.camLookCurrent.z +
      this._titleOrbitLook.z +
      this.parallaxLookCurrent.z +
      this.focusLookCurrent.z +
      this._extraLookOffset.z +
      this._shakeOffset.z * 0.35;

    this.camera.lookAt(lookX, lookY, lookZ);

    const targetFov = this.camFovCurrent - ch * 1.6;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  _renderPlanarReflectionPass() {
    if (!this.reflectionTarget || !this.iceMaterial) return;

    // Synchronize virtual reflection camera mirrored strictly across y = 0.
    this.reflectionCamera.fov = this.camera.fov;
    this.reflectionCamera.aspect = this.camera.aspect;
    this.reflectionCamera.near = this.camera.near;
    this.reflectionCamera.far = this.camera.far;
    this.reflectionCamera.updateProjectionMatrix();

    this.reflectionCamera.position.set(
      this.camera.position.x,
      -this.camera.position.y,
      this.camera.position.z,
    );
    this.reflectionCamera.up.set(0, 1, 0);
    this.reflectionCamera.lookAt(
      this.camLookCurrent.x +
        this._titleOrbitLook.x +
        this.parallaxLookCurrent.x +
        this.focusLookCurrent.x +
        this._extraLookOffset.x +
        this._shakeOffset.x * 0.35,
      -this.camLookCurrent.y,
      this.camLookCurrent.z +
        this._titleOrbitLook.z +
        this.parallaxLookCurrent.z +
        this.focusLookCurrent.z +
        this._extraLookOffset.z +
        this._shakeOffset.z * 0.35,
    );
    this.reflectionCamera.updateMatrixWorld(true);

    this.reflectionMatrix.multiplyMatrices(
      this.reflectionCamera.projectionMatrix,
      this.reflectionCamera.matrixWorldInverse,
    );
    this.iceMaterial.uniforms.uReflectionMatrix.value.copy(this.reflectionMatrix);
    this.iceMaterial.uniforms.uTime.value = this.elapsedTime;

    // Hide the ice sheet, below-ice floor/aprons, volumetric cones/mist, and flat ice decals
    // so only crisp 3D objects above y = 0 (stones, athletes, cedar boards, hall & aurora) reflect!
    const hidden = this._tempHiddenDuringReflection;
    hidden.length = 0;

    this.scene.traverse((obj) => {
      if (obj.visible && obj.userData && obj.userData.noIceReflection) {
        obj.visible = false;
        hidden.push(obj);
      }
    });

    const prevTarget = this.renderer.getRenderTarget();
    const prevShadowAuto = this.renderer.shadowMap.autoUpdate;
    const prevFog = this.scene.fog;
    this.renderer.shadowMap.autoUpdate = false;
    // Bright luminous Nordic arena ceiling bounce for empty upward rays so reflections stay crystal-clear without greying the ice!
    this.scene.background = this._reflectionBgColor;
    this.scene.fog = null;

    this.renderer.setRenderTarget(this.reflectionTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.reflectionCamera);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.shadowMap.autoUpdate = prevShadowAuto;
    this.scene.background = this._mainBgColor;
    this.scene.fog = prevFog;

    for (let i = 0; i < hidden.length; i += 1) {
      hidden[i].visible = true;
    }
    hidden.length = 0;
  }

  _buildLighting() {
    // Luminous Nordic arena fill: icy skylight above, warm slate-timber bounce below.
    const hemi = new THREE.HemisphereLight(0xdff2ff, 0x354659, 1.05);
    hemi.position.set(SHEET_LEN * 0.5, 16, 0);
    this.scene.add(hemi);

    // Primary overhead-front warm-white arena key light casting crisp soft shadows onto the ice.
    const keyLight = new THREE.DirectionalLight(0xfff7ea, 1.42);
    keyLight.position.set(5.4, 14.5, 6.8);
    keyLight.target.position.set(8.0, 0, 0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 32;
    keyLight.shadow.camera.left = -10.0;
    keyLight.shadow.camera.right = 10.0;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);
    this.scene.add(keyLight.target);

    // Cool aurora-teal rim directional light from behind the far clerestory wall.
    const rimLight = new THREE.DirectionalLight(0x64e2f8, 0.58);
    rimLight.position.set(11.5, 9.5, -9.5);
    rimLight.target.position.set(6.8, 0, 0.4);
    this.scene.add(rimLight);
    this.scene.add(rimLight.target);

    // Overhead arena light pools that illuminate granite stones, curlers, and cedar boards cleanly.
    const houseLamp = new THREE.PointLight(0xfff3de, 18, 16, 1.65);
    houseLamp.position.set(TEE_X, 5.4, -0.35);
    this.scene.add(houseLamp);

    const midLamp = new THREE.PointLight(0xdaf4ff, 14, 16, 1.65);
    midLamp.position.set(5.8, 5.6, -0.25);
    this.scene.add(midLamp);

    const hackLamp = new THREE.PointLight(0xfff0d8, 11, 12, 1.7);
    hackLamp.position.set(1.2, 4.8, 0.2);
    this.scene.add(hackLamp);
  }

  _buildIceSheet() {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 4);
    const albedoTex = this._createIceAlbedoTexture();
    albedoTex.anisotropy = maxAniso;
    albedoTex.colorSpace = THREE.SRGBColorSpace;

    const iceGeo = new THREE.PlaneGeometry(SHEET_LEN, SHEET_W, 1, 1);
    iceGeo.rotateX(-Math.PI / 2);

    this.iceMaterial = createIceSurfaceMaterial({
      albedoMap: albedoTex,
      reflectionMap: this.reflectionTarget.texture,
      reflectionMatrix: this.reflectionMatrix,
      sheetLength: SHEET_LEN,
      sheetWidth: SHEET_W,
      teeX: TEE_X,
    });

    this.iceMesh = new THREE.Mesh(iceGeo, this.iceMaterial);
    this.iceMesh.position.set(SHEET_LEN * 0.5, 0, 0);
    this.iceMesh.receiveShadow = true;
    this.iceMesh.name = 'IceSurface';
    this.iceMesh.userData.noIceReflection = true;
    this.worldGroup.add(this.iceMesh);

    this.disposables.push(iceGeo, this.iceMaterial, albedoTex);
  }

  _createIceAlbedoTexture() {
    const W = 2048;
    const H = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rng = makePrng(20261230);

    const scaleX = W / SHEET_LEN;
    const scaleY = H / SHEET_W;
    const toPxX = (wx) => wx * scaleX;
    const toPxY = (wz) => (wz + SHEET_HALF_W) * scaleY;

    // 1. Crisp luminous glacial ice base with subtle cold board-edge framing.
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0.0, '#c6e0ef');
    baseGrad.addColorStop(0.07, '#e4f3fb');
    baseGrad.addColorStop(0.5, '#f2faff');
    baseGrad.addColorStop(0.93, '#e3f2fa');
    baseGrad.addColorStop(1.0, '#c4deed');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle lengthwise chilled glow near the house for natural visual focal hierarchy.
    const houseGlow = ctx.createRadialGradient(
      toPxX(TEE_X),
      toPxY(0),
      40,
      toPxX(TEE_X),
      toPxY(0),
      R12 * scaleX * 1.45,
    );
    houseGlow.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    houseGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = houseGlow;
    ctx.fillRect(0, 0, W, H);

    // 2. Subtle longitudinal Zamboni polish lanes.
    for (let i = 0; i < 6; i += 1) {
      const cy = (H / 6) * (i + 0.5);
      const laneGrad = ctx.createLinearGradient(0, cy - 52, 0, cy + 52);
      laneGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      laneGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.24)');
      laneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = laneGrad;
      ctx.fillRect(0, cy - 52, W, 104);
    }

    // 3. Seeded pebbled-ice micro-droplets beneath markings.
    for (let i = 0; i < 6400; i += 1) {
      const px = rng() * W;
      const py = rng() * H;
      const rx = 0.7 + rng() * 1.45;
      const ry = rx * (scaleY / scaleX);
      ctx.fillStyle = rng() > 0.45 ? 'rgba(255, 255, 255, 0.56)' : 'rgba(130, 174, 206, 0.17)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Subtle Free Guard Zone tint between Play Hog and Tee line (outside house).
    ctx.fillStyle = 'rgba(54, 156, 218, 0.06)';
    ctx.fillRect(toPxX(FAR_HOG_X), 0, toPxX(TEE_X) - toPxX(FAR_HOG_X), H);

    // Helper for aspect-corrected world text inlaid under the ice glaze.
    const drawInlaidText = (text, wx, wz, fontPx, color, rotation = 0) => {
      ctx.save();
      ctx.translate(toPxX(wx), toPxY(wz));
      ctx.scale(scaleX / scaleY, 1);
      if (rotation) ctx.rotate(rotation);
      ctx.font = `700 ${fontPx}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };

    // 5. Inlaid Borealis Rink Nordic compass watermark at mid-sheet (x = 4.95, z = 0).
    ctx.save();
    ctx.translate(toPxX(4.95), toPxY(0));
    ctx.scale(scaleX / scaleY, 1);
    ctx.strokeStyle = 'rgba(30, 96, 148, 0.13)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 142, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 124, 0, Math.PI * 2);
    ctx.stroke();

    // 4-point Aurora diamond compass star.
    ctx.fillStyle = 'rgba(30, 118, 168, 0.12)';
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 110 : 28;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawInlaidText('B O R E A L I S   R I N K', 4.95, -0.82, 34, 'rgba(26, 86, 134, 0.22)');
    drawInlaidText('N O R D I C   C U R L I N G   H A L L', 4.95, 0.82, 20, 'rgba(26, 86, 134, 0.17)');

    // 6. Vivid Olympic Concentric House Rings (ellipses in texel space = exact circles in 3D!).
    const teePxX = toPxX(TEE_X);
    const teePxY = toPxY(0);

    const drawRing = (radiusM, fill, stroke = null, strokeW = 4) => {
      ctx.beginPath();
      ctx.ellipse(teePxX, teePxY, radiusM * scaleX, radiusM * scaleY, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = strokeW;
        ctx.stroke();
      }
    };

    // Subtle crisp outer halo so the 12ft blue pops cleanly against reflective frosty ice.
    drawRing(R12 + 0.032, 'rgba(255, 255, 255, 0.72)');
    drawRing(R12, COLORS.houseBlue ?? '#1b72b8', '#115185', 4.5);
    drawRing(R8, COLORS.houseWhite ?? '#f5fbff', 'rgba(22, 82, 130, 0.26)', 3);
    drawRing(R4, COLORS.houseRed ?? '#d43342', '#9e1f2c', 3.5);
    drawRing(R_BTN, '#ffffff', 'rgba(22, 68, 108, 0.62)', 3);

    // Inner button pin emblem.
    drawRing(0.036, '#1f6ea8');
    drawRing(0.016, '#f6d285');

    // Crisp aspect-corrected ring distance labels (12FT / 8FT / 4FT).
    drawInlaidText('12FT', TEE_X - 1.52, 0.0, 26, 'rgba(244, 251, 255, 0.90)', -Math.PI / 2);
    drawInlaidText('8FT', TEE_X - 0.91, 0.0, 24, 'rgba(26, 84, 130, 0.75)', -Math.PI / 2);
    drawInlaidText('4FT', TEE_X - 0.39, 0.0, 21, 'rgba(255, 246, 246, 0.92)', -Math.PI / 2);

    // 7. Official Curling Lines (Center, Tee, Back, Delivery Hog, Play Hog).
    ctx.strokeStyle = 'rgba(22, 66, 104, 0.44)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(toPxX(0.38), teePxY);
    ctx.lineTo(toPxX(13.85), teePxY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20, 74, 122, 0.62)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(teePxX, 0);
    ctx.lineTo(teePxX, H);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20, 74, 122, 0.64)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(toPxX(BACK_LINE_X), 0);
    ctx.lineTo(toPxX(BACK_LINE_X), H);
    ctx.stroke();

    const drawHogBand = (wx, label) => {
      const bandW = 0.092 * scaleX;
      const cx = toPxX(wx);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.64)';
      ctx.fillRect(cx - bandW * 0.64, 0, bandW * 1.28, H);
      ctx.fillStyle = 'rgba(206, 46, 62, 0.86)';
      ctx.fillRect(cx - bandW * 0.5, 0, bandW, H);
      drawInlaidText(label, wx + 0.24, -1.96, 19, 'rgba(176, 42, 56, 0.60)', -Math.PI / 2);
    };
    drawHogBand(NEAR_HOG_X, 'DELIVERY HOG');
    drawHogBand(FAR_HOG_X, 'PLAY HOG');

    drawInlaidText('BACK LINE', BACK_LINE_X + 0.22, -1.86, 18, 'rgba(24, 76, 118, 0.50)', -Math.PI / 2);
    drawInlaidText('FREE GUARD ZONE', 8.55, -2.08, 18, 'rgba(26, 98, 146, 0.36)');
    drawInlaidText('FREE GUARD ZONE', 8.55, 2.08, 18, 'rgba(26, 98, 146, 0.36)');

    // Delivery hack stance markings.
    ctx.strokeStyle = 'rgba(26, 72, 112, 0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(
      toPxX(HACK_X - 0.34),
      toPxY(-0.46),
      0.68 * scaleX,
      0.92 * scaleY,
    );
    drawInlaidText('HACK', HACK_X, -0.68, 18, 'rgba(24, 72, 110, 0.50)');

    // 8. Subtle translucent frozen ice top-glaze.
    const glazeGrad = ctx.createLinearGradient(0, 0, W, H * 0.4);
    glazeGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.12)');
    glazeGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
    glazeGrad.addColorStop(0.68, 'rgba(235, 250, 255, 0.11)');
    glazeGrad.addColorStop(1.0, 'rgba(220, 242, 255, 0.04)');
    ctx.fillStyle = glazeGrad;
    ctx.fillRect(0, 0, W, H);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  _createCedarTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const rng = makePrng(40412);

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#8d5b37');
    grad.addColorStop(0.45, '#724628');
    grad.addColorStop(1, '#54321b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    for (let i = 0; i < 160; i += 1) {
      const y = rng() * 256;
      const h = 1 + rng() * 3.5;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 214, 168, 0.085)' : 'rgba(38, 18, 6, 0.14)';
      ctx.fillRect(0, y, 512, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(tex);
    return tex;
  }

  _buildSideboardsAndHacks() {
    const cedarTex = this._createCedarTexture();
    const cedarMat = new THREE.MeshStandardMaterial({
      map: cedarTex,
      roughness: 0.54,
      metalness: 0.06,
    });
    const cedarCapMat = new THREE.MeshStandardMaterial({
      map: cedarTex,
      color: '#dba87a',
      roughness: 0.42,
      metalness: 0.08,
    });
    const bumperMat = new THREE.MeshStandardMaterial({
      color: '#eaf4fb',
      roughness: 0.48,
      metalness: 0.04,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: COLORS.brass ?? '#e2b259',
      roughness: 0.24,
      metalness: 0.85,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#222831',
      roughness: 0.82,
      metalness: 0.08,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#9fb0c0',
      roughness: 0.3,
      metalness: 0.82,
    });
    this.disposables.push(cedarMat, cedarCapMat, bumperMat, brassMat, rubberMat, steelMat);

    const boardThickness = 0.22;
    const farHeight = 0.27;
    const nearHeight = 0.15;
    const endHeight = 0.24;

    const addBox = (w, h, d, x, y, z, mat, cast = true, receive = true) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      this.worldGroup.add(mesh);
      this.disposables.push(geo);
      return mesh;
    };

    // Far sideboard (z = -SHEET_HALF_W).
    const fullLen = SHEET_LEN + boardThickness * 2;
    addBox(fullLen, farHeight, boardThickness, SHEET_LEN * 0.5, farHeight * 0.5, -SHEET_HALF_W - boardThickness * 0.5, cedarMat);
    addBox(fullLen + 0.04, 0.042, boardThickness + 0.04, SHEET_LEN * 0.5, farHeight + 0.02, -SHEET_HALF_W - boardThickness * 0.5, cedarCapMat);
    addBox(SHEET_LEN, 0.11, 0.045, SHEET_LEN * 0.5, 0.055, -SHEET_HALF_W - 0.02, bumperMat, false, true);
    addBox(SHEET_LEN, 0.014, 0.022, SHEET_LEN * 0.5, farHeight + 0.044, -SHEET_HALF_W - boardThickness * 0.22, brassMat, false, false);

    // Near sideboard (z = +SHEET_HALF_W).
    addBox(fullLen, nearHeight, boardThickness, SHEET_LEN * 0.5, nearHeight * 0.5, SHEET_HALF_W + boardThickness * 0.5, cedarMat);
    addBox(fullLen + 0.04, 0.036, boardThickness + 0.04, SHEET_LEN * 0.5, nearHeight + 0.018, SHEET_HALF_W + boardThickness * 0.5, cedarCapMat);
    addBox(SHEET_LEN, 0.085, 0.042, SHEET_LEN * 0.5, 0.0425, SHEET_HALF_W + 0.018, bumperMat, false, true);
    addBox(SHEET_LEN, 0.012, 0.02, SHEET_LEN * 0.5, nearHeight + 0.038, SHEET_HALF_W + boardThickness * 0.22, brassMat, false, false);

    // Hack-end (x = 0) and Backboard-end (x = SHEET_LEN) cedar end boards.
    addBox(boardThickness, endHeight, SHEET_W, -boardThickness * 0.5, endHeight * 0.5, 0, cedarMat);
    addBox(boardThickness + 0.04, 0.04, SHEET_W + 0.04, -boardThickness * 0.5, endHeight + 0.02, 0, cedarCapMat);
    addBox(0.045, 0.1, SHEET_W, -0.02, 0.05, 0, bumperMat, false, true);

    addBox(boardThickness, endHeight, SHEET_W, SHEET_LEN + boardThickness * 0.5, endHeight * 0.5, 0, cedarMat);
    addBox(boardThickness + 0.04, 0.04, SHEET_W + 0.04, SHEET_LEN + boardThickness * 0.5, endHeight + 0.02, 0, cedarCapMat);
    addBox(0.045, 0.1, SHEET_W, SHEET_LEN + 0.02, 0.05, 0, bumperMat, false, true);

    // 4 Beveled Brushed Brass Corner Plates.
    const corners = [
      { x: -boardThickness * 0.5, z: -SHEET_HALF_W - boardThickness * 0.5, h: farHeight + 0.045 },
      { x: SHEET_LEN + boardThickness * 0.5, z: -SHEET_HALF_W - boardThickness * 0.5, h: farHeight + 0.045 },
      { x: -boardThickness * 0.5, z: SHEET_HALF_W + boardThickness * 0.5, h: nearHeight + 0.04 },
      { x: SHEET_LEN + boardThickness * 0.5, z: SHEET_HALF_W + boardThickness * 0.5, h: nearHeight + 0.04 },
    ];
    for (const c of corners) {
      addBox(0.32, 0.022, 0.32, c.x, c.h, c.z, brassMat, false, true);
      addBox(0.28, c.h, 0.28, c.x, c.h * 0.5, c.z, brassMat, true, true);
    }

    // Inlaid brass yardage markers & glowing hog/tee indicators on the far sideboard.
    const hogGlowMat = new THREE.MeshStandardMaterial({
      color: '#ff4f5e',
      emissive: '#e63946',
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });
    const teeGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe082',
      emissive: '#f2b840',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    this.disposables.push(hogGlowMat, teeGlowMat);

    const farCapY = farHeight + 0.048;
    const farZ = -SHEET_HALF_W - boardThickness * 0.5;
    for (const mx of [HACK_X, NEAR_HOG_X, FAR_HOG_X, TEE_X, BACK_LINE_X]) {
      addBox(0.08, 0.016, 0.24, mx, farCapY, farZ, brassMat, false, false);
    }
    addBox(0.11, 0.06, 0.03, NEAR_HOG_X, farHeight * 0.72, -SHEET_HALF_W - 0.01, hogGlowMat, false, false);
    addBox(0.11, 0.06, 0.03, FAR_HOG_X, farHeight * 0.72, -SHEET_HALF_W - 0.01, hogGlowMat, false, false);
    addBox(0.11, 0.06, 0.03, TEE_X, farHeight * 0.72, -SHEET_HALF_W - 0.01, teeGlowMat, false, false);

    // 3D Rubber Hack Blocks at (HACK_X, 0, +-0.16) on a recessed steel anchor bar.
    addBox(0.22, 0.012, 0.54, HACK_X - 0.04, 0.006, 0, steelMat, false, true);
    for (const sign of [-1, 1]) {
      const hz = sign * 0.16;
      const wedge = addBox(0.16, 0.075, 0.12, HACK_X - 0.06, 0.038, hz, rubberMat, true, true);
      wedge.rotation.z = -0.22;
      addBox(0.04, 0.095, 0.125, HACK_X - 0.13, 0.047, hz, rubberMat, true, true);
    }
  }

  _buildNordicHallEnvironment() {
    // 1. Wide Alpine Slate Arena Floor Deck (hidden during upward planar reflection pass).
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const fCtx = floorCanvas.getContext('2d');
    fCtx.fillStyle = '#152333';
    fCtx.fillRect(0, 0, 512, 512);
    fCtx.strokeStyle = 'rgba(170, 212, 240, 0.065)';
    fCtx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      fCtx.beginPath();
      fCtx.moveTo(i, 0);
      fCtx.lineTo(i, 512);
      fCtx.stroke();
      fCtx.beginPath();
      fCtx.moveTo(0, i);
      fCtx.lineTo(512, i);
      fCtx.stroke();
    }
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(12, 8);
    floorTex.colorSpace = THREE.SRGBColorSpace;

    const floorGeo = new THREE.PlaneGeometry(38, 28);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(SHEET_LEN * 0.5, -0.025, 0.3);
    floorMesh.receiveShadow = true;
    floorMesh.userData.noIceReflection = true;
    this.worldGroup.add(floorMesh);

    // 2. Warm Scandinavian Timber Walkway Aprons flanking the sheet.
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#2c2017',
      roughness: 0.72,
      metalness: 0.06,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#6e492d',
      roughness: 0.56,
      metalness: 0.08,
    });
    const darkBeamMat = new THREE.MeshStandardMaterial({
      color: '#3f2a1b',
      roughness: 0.62,
      metalness: 0.08,
    });
    const brassRailMat = new THREE.MeshStandardMaterial({
      color: '#dbb05c',
      roughness: 0.26,
      metalness: 0.84,
    });

    const addMesh = (geo, mat, x, y, z, cast = false, receive = true, noRefl = false) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = receive;
      if (noRefl) m.userData.noIceReflection = true;
      this.worldGroup.add(m);
      this.disposables.push(geo);
      return m;
    };

    // Far & Near walkways (sit at y <= 0.015 so skip in planar reflection pass to avoid occluding upward rays).
    addMesh(new THREE.BoxGeometry(24.0, 0.04, 1.45), apronMat, SHEET_LEN * 0.5, -0.005, -SHEET_HALF_W - 0.92, false, true, true);
    addMesh(new THREE.BoxGeometry(24.0, 0.04, 2.2), apronMat, SHEET_LEN * 0.5, -0.005, SHEET_HALF_W + 1.3, false, true, true);
    // Subtle brass border strip framing the foreground gallery walkway.
    addMesh(new THREE.BoxGeometry(22.0, 0.018, 0.035), brassRailMat, SHEET_LEN * 0.5, 0.018, SHEET_HALF_W + 1.05, false, false, true);

    // 3. Vaulted Far Nordic Timber Gallery Wall framing the Clerestory Aurora Skylight!
    // Extended generously along +X so low-angle titleCloseup hero camera never sees an exposed wall seam.
    const wallZ = -SHEET_HALF_W - 1.62;
    const hallCenterX = SHEET_LEN * 0.5 + 1.4;
    const hallSpanW = 32.0;
    // Lower Scandinavian cedar wainscot panel (y = 0..0.94).
    addMesh(new THREE.BoxGeometry(hallSpanW, 0.94, 0.16), trimMat, hallCenterX, 0.47, wallZ, false, true);
    // Dark recessed plinth & brass horizontal gallery handrail.
    addMesh(new THREE.BoxGeometry(hallSpanW, 0.12, 0.2), darkBeamMat, hallCenterX, 0.06, wallZ + 0.02, false, true);
    addMesh(new THREE.BoxGeometry(hallSpanW - 0.4, 0.048, 0.09), brassRailMat, hallCenterX, 0.96, wallZ + 0.06, false, false);

    // Upper glulam timber header beam capping the Aurora Clerestory windows (y = 3.45).
    addMesh(new THREE.BoxGeometry(hallSpanW, 0.36, 0.26), darkBeamMat, hallCenterX, 3.55, wallZ + 0.05, false, false);
    addMesh(new THREE.BoxGeometry(hallSpanW, 0.045, 0.12), brassRailMat, hallCenterX, 3.36, wallZ + 0.12, false, false);

    // Rhythmic vertical Scandinavian glulam timber columns framing the glowing Aurora bays.
    const colGeo = new THREE.BoxGeometry(0.14, 3.7, 0.16);
    const rafterGeo = new THREE.BoxGeometry(0.16, 0.22, 3.2);
    for (let x = -4.0; x <= 23.0; x += 1.45) {
      const col = new THREE.Mesh(colGeo, trimMat);
      col.position.set(x, 1.85, wallZ + 0.04);
      col.receiveShadow = true;
      this.worldGroup.add(col);

      // Sloped overhead Nordic ceiling glulam rafters projecting toward the ice hall.
      const rafter = new THREE.Mesh(rafterGeo, darkBeamMat);
      rafter.position.set(x, 3.92, wallZ + 1.4);
      rafter.rotation.x = -0.22;
      this.worldGroup.add(rafter);
    }
    this.disposables.push(colGeo, rafterGeo);

    // 4. Tasteful Nordic Club Banners mounted cleanly on the lower wainscot piers (zero skylight occlusion).
    const pennantSpecs = [
      { x: 2.55, color: '#b82a38' },
      { x: 7.2, color: '#1b6ca4' },
      { x: 11.45, color: '#d48d1c' },
    ];
    for (const spec of pennantSpecs) {
      const pMat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.52,
        metalness: 0.08,
      });
      addMesh(new THREE.BoxGeometry(0.68, 0.56, 0.03), pMat, spec.x, 0.52, wallZ + 0.10, false, false);
      addMesh(new THREE.BoxGeometry(0.74, 0.035, 0.045), brassRailMat, spec.x, 0.81, wallZ + 0.10, false, false);
      this.disposables.push(pMat);
    }

    // 5. Subtle Scandinavian team cedar benches on the far walkway behind Hack & House ends.
    for (const bx of [1.4, 13.0]) {
      addMesh(new THREE.BoxGeometry(1.5, 0.06, 0.36), trimMat, bx, 0.38, -SHEET_HALF_W - 1.05, true, true);
      addMesh(new THREE.BoxGeometry(0.08, 0.38, 0.32), apronMat, bx - 0.58, 0.19, -SHEET_HALF_W - 1.05, true, true);
      addMesh(new THREE.BoxGeometry(0.08, 0.38, 0.32), apronMat, bx + 0.58, 0.19, -SHEET_HALF_W - 1.05, true, true);
    }

    this.disposables.push(floorTex, floorGeo, floorMat, apronMat, trimMat, darkBeamMat, brassRailMat);
  }

  _buildAtmosphericShaders() {
    // 1. Live animated Borealis Aurora Clerestory Skylight (visible both directly AND reflected on the ice!).
    this.auroraSkylight = createAuroraSkylight({
      centerX: SHEET_LEN * 0.5 + 1.4,
      centerY: 2.18,
      wallZ: -SHEET_HALF_W - 1.72,
      width: 32.0,
      height: 2.55,
    });
    this.worldGroup.add(this.auroraSkylight.group);
    this.disposables.push(...this.auroraSkylight.disposables);

    // 2. Volumetric Arena Spotlight Shafts descending from overhead Nordic rafters (excluded from planar mirror pass).
    this.lightShafts = createVolumetricLightShafts();
    this.lightShafts.group.userData.noIceReflection = true;
    this.worldGroup.add(this.lightShafts.group);
    this.disposables.push(...this.lightShafts.disposables);

    // 3. Low-lying Chilled Rink Vapor / Cold Ice Mist hugging far boards & aprons (excluded from planar mirror pass).
    this.coldMist = createColdRinkMist({
      sheetLength: SHEET_LEN,
      sheetWidth: SHEET_W,
    });
    this.coldMist.group.userData.noIceReflection = true;
    this.worldGroup.add(this.coldMist.group);
    this.disposables.push(...this.coldMist.disposables);
  }

  dispose() {
    if (this.reflectionTarget) {
      this.reflectionTarget.dispose();
    }
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
