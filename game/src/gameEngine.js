// Main Borealis Rink 3D curling game engine (Milestone 4: Editorial Title Swoop & Fluid Choreography):
// orchestrates fixed-timestep 120Hz (x, z) physics (baseDecel=0.52),
// Title Close-Up macro camera -> 1.15s swooping pull-back choreography,
// cursor-bearing aiming + tactile Hold-to-Charge power ramp (0.06 -> 1.00 ping-pong) + FOV anticipation,
// exact inverse-curl solver (`setTargetPoint`), subtle camera cursor parallax & stone tracking,
// zero-drift 3D curling athletes with 0.45s post-stop settle beat, Swiss-Nordic HUD, and Web Audio.
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  MATCH_DEFAULTS,
  PHYSICS,
  SHEET,
  TEAM_AMBER,
  TEAM_CRIMSON,
  TEAMS,
} from './rinkConstants.js';
import { SeededRng } from './seededRng.js';
import {
  createStone,
  hasMovingStones,
  powerToSpeed,
  predictShotTrajectory,
  solveShotToTarget,
  speedToPower,
  stepCurlingPhysics,
} from './curlingPhysics.js';
import {
  captureFgzSnapshot,
  finalizeEndScore,
  getDeliveringTeam,
  getProtectedGuardIds,
  measureHouse,
  resolvePostShotViolations,
} from './matchRules.js';
import { chooseAiShot, getTacticalSkipCall } from './skipAi.js';
import { ArenaWorld3D } from './arenaWorld3d.js';
import { StoneAndEffects3D } from './stoneAndEffects3d.js';
import { CurlerCharacters3D } from './curlerCharacters3d.js';
import { IceAudioEngine } from './iceAudio.js';
import { ScoreboardHud } from './scoreboardHud.js';
import { InputController } from './inputController.js';
import { applyShowcaseScene } from './showcaseScenes.js';

const POST_STOP_SETTLE_SEC = 0.45;
const CHARGE_MIN_POWER = 0.06;
const CHARGE_MAX_POWER = 1.0;
const CHARGE_RAMP_SEC = 3.0;
const CHARGE_RAMP_RATE = (CHARGE_MAX_POWER - CHARGE_MIN_POWER) / CHARGE_RAMP_SEC;
const DEFAULT_PREVIEW_POWER = speedToPower(3.36); // Crisp Tee/Draw default weight (~0.42)

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export class CurlingGameEngine {
  constructor(stageWrap, glCanvas, hudCanvas, statusEl) {
    this.stageWrap = stageWrap;
    this.glCanvas = glCanvas;
    this.hudCanvas = hudCanvas;
    this.hudCtx = hudCanvas.getContext('2d');
    this.statusEl = statusEl;

    this.rng = new SeededRng(20261230);
    this.playCameraMode = 'broadcast25d';
    this.cameraMode = 'titleCloseup';

    const initDpr = Math.min(2, window.devicePixelRatio || 1);
    this.arenaWorld3d = new ArenaWorld3D(glCanvas, {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      dpr: initDpr,
      cameraMode: 'titleCloseup',
    });
    this.stoneEffects3d = new StoneAndEffects3D(this.arenaWorld3d.scene);
    this.characters3d = new CurlerCharacters3D(this.arenaWorld3d.scene);
    this.hud = new ScoreboardHud();
    this.audio = new IceAudioEngine();

    this.gameMode = 'ai'; // 'ai' | 'local'
    this.totalEnds = MATCH_DEFAULTS.defaultEnds;
    this.stonesPerTeam = MATCH_DEFAULTS.stonesPerTeam;

    this.currentEnd = 1;
    this.hammerTeam = TEAM_AMBER;
    this.deliveringTeam = TEAM_CRIMSON;
    this.stonesThrownInEnd = 0;
    this.stonesRemaining = [this.stonesPerTeam, this.stonesPerTeam];
    this.endScores = [[], []];
    this.totals = [0, 0];

    this.stones = [];
    this.brushTrails = [];
    this.particles = [];
    this.activeStoneId = null;
    this.nextStoneId = 1;
    this.fgzSnapshot = null;
    this.protectedGuardIds = [];

    // 'title' | 'aim' | 'power' | 'sliding' | 'settling' | 'endSummary' | 'matchOver'
    this.phase = 'title';
    this.postStopTimer = 0;
    this.targetX = SHEET.teeX;
    this.targetZ = 0;
    this.aimBearing = 0;
    this.aimMode = 'bearing'; // 'bearing' | 'target'
    this.aimAngle = -0.085;
    this.aimPower = DEFAULT_PREVIEW_POWER;
    this.aimSpin = 1;
    this.preview = null;
    this.sweptPreview = null;
    this.lastSolveResult = null;
    this.curlOffsetCache = new Map();

    // Hold-to-Charge state.
    this.chargeActive = false;
    this.chargePower = DEFAULT_PREVIEW_POWER;
    this.chargeDir = 1;
    this.chargeElapsed = 0;
    this.preChargePower = DEFAULT_PREVIEW_POWER;

    // UI button hover/press feedback state.
    this.hoveredButtonId = null;
    this.pressedButtonId = null;

    this.pointerSweep = false;
    this.sweepIntensity = 0;
    this.sweeperStamina = 1.0;
    this.brushPhase = 0;
    this.shotHeavyTakeoutNotified = false;

    this.aiThinkTimer = 0;
    this.aiActiveSweepTarget = 0;
    this.houseSummary = { inHouse: [], scoringTeam: null, points: 0, scoringStoneIds: [], closestDist: null };
    this.lastEndResult = null;
    this.skipCall = '';
    this.bannerMessage = null;
    this.bannerTimer = 0;
    this.showHelp = false;
    this.showScoreboard = false;
    this.showLiveCalipers = false;

    this.elapsedTime = 0;
    this.accumulator = 0;
    this.lastFrameTs = 0;
    this.isStaticShot = false;
    this.rafId = 0;

    this.boundProjectToScreen = (x, y, z, w = CANVAS_WIDTH, h = CANVAS_HEIGHT) =>
      this.arenaWorld3d.projectToScreen(x, y, z, w, h);

    this.input = new InputController(this.hudCanvas, this.arenaWorld3d, this.hud, {
      getState: () => this.getViewState(),
      isHumanTurn: () => this.isHumanTurn(),
      onUnlockAudio: () => this.audio.unlock(),
      onSetButtonInteraction: (hoveredId, pressedId) => {
        this.hoveredButtonId = hoveredId;
        this.pressedButtonId = pressedId;
      },
      onSetCursorParallax: (ndcX, ndcY) => this.setCursorParallax(ndcX, ndcY),
      onSetPointerSweep: (down) => {
        this.pointerSweep = down;
      },
      onSetAimDirection: (wx, wz) => this.setAimDirection(wx, wz),
      onStartCharge: () => this.startCharge(),
      onReleaseCharge: () => this.releaseCharge(),
      onCancelCharge: () => this.cancelCharge(),
      onSetAim: (angle, power) => this.setAim(angle, power),
      onAdjustAim: (dBearing, dPower) => this.adjustAim(dBearing, dPower),
      onDeliver: () => this.deliverStone(),
      onButtonAction: (id) => this.handleButtonAction(id),
    });

    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    this.bootstrapFromQuery();
  }

  handleResize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewW = window.innerWidth || CANVAS_WIDTH;
    const viewH = window.innerHeight || CANVAS_HEIGHT;
    const targetAspect = CANVAS_WIDTH / CANVAS_HEIGHT;

    let cssW = viewW;
    let cssH = viewH;
    if (viewW / viewH > targetAspect) {
      cssW = Math.floor(viewH * targetAspect);
    } else {
      cssH = Math.floor(viewW / targetAspect);
    }

    if (this.stageWrap) {
      this.stageWrap.style.width = `${cssW}px`;
      this.stageWrap.style.height = `${cssH}px`;
    }

    this.hudCanvas.width = Math.round(CANVAS_WIDTH * dpr);
    this.hudCanvas.height = Math.round(CANVAS_HEIGHT * dpr);
    this.hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.arenaWorld3d.setSize(CANVAS_WIDTH, CANVAS_HEIGHT, dpr);
    if (this.isStaticShot) {
      this.render(0);
    }
  }

  bootstrapFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      this.isStaticShot = true;
      this.loadShowcase(shot);
      return;
    }

    this.stoneEffects3d.resetEffects();
    applyShowcaseScene(this, 'title');
    this.render(0);
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  loadShowcase(shotName) {
    this.showHelp = false;
    this.showScoreboard = false;
    this.postStopTimer = 0;
    this.chargeActive = false;
    this.arenaWorld3d.setCursorParallax?.(0, 0, { snap: true });
    this.arenaWorld3d.setFocusStone?.(null, null, { snap: true });
    this.arenaWorld3d.setChargeAnticipation?.(0);
    this.stoneEffects3d.resetEffects();
    applyShowcaseScene(this, shotName);
    this.render(0);
  }

  announce(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  showBanner(text, seconds = 2.6) {
    this.bannerMessage = text;
    this.bannerTimer = seconds;
    this.announce(text);
  }

  isHumanTurn() {
    if (this.gameMode === 'local') return true;
    return this.deliveringTeam === TEAM_CRIMSON;
  }

  setCursorParallax(ndcX, ndcY) {
    if (this.isStaticShot) return;
    this.arenaWorld3d.setCursorParallax?.(ndcX, ndcY);
  }

  transitionCamera(mode, opts = {}) {
    if (typeof this.arenaWorld3d.transitionToMode === 'function') {
      this.arenaWorld3d.transitionToMode(mode, opts);
    } else {
      this.arenaWorld3d.setCameraMode(mode, opts);
    }
    this.cameraMode = this.arenaWorld3d.cameraMode || mode;
    if (mode === 'broadcast25d' || mode === 'overhead') {
      this.playCameraMode = mode;
    }
    return this.cameraMode;
  }

  setCameraMode(mode, snap = false) {
    this.transitionCamera(mode, { snap });
    return this.cameraMode;
  }

  pickIcePoint(ndcX, ndcY) {
    return this.arenaWorld3d.pickIcePoint(ndcX, ndcY);
  }

  projectToScreen(x, y, z, w = CANVAS_WIDTH, h = CANVAS_HEIGHT) {
    return this.arenaWorld3d.projectToScreen(x, y, z, w, h);
  }

  getCharacterPositions() {
    return this.characters3d.getCharacterPositions();
  }

  startNewMatch(mode = this.gameMode) {
    const comingFromTitle = this.phase === 'title';
    const comingFromEnd = this.phase === 'endSummary' || this.phase === 'matchOver';
    this.gameMode = mode;
    this.currentEnd = 1;
    this.hammerTeam = TEAM_AMBER;
    this.endScores = [
      new Array(this.totalEnds).fill(null),
      new Array(this.totalEnds).fill(null),
    ];
    this.totals = [0, 0];
    this.lastEndResult = null;
    this.showHelp = false;
    this.showScoreboard = false;
    this.showLiveCalipers = false;
    this.startEnd();

    // Seamless camera crane pull-back swoop from Title macro close-up (1.15s) or End House close-up (1.05s)!
    if (comingFromTitle) {
      this.transitionCamera(this.playCameraMode, { duration: 1.15, snap: false });
      this.audio.playCameraWhoosh();
    } else if (comingFromEnd) {
      this.transitionCamera(this.playCameraMode, { duration: 1.05, snap: false });
      this.audio.playCameraWhoosh();
    } else {
      this.transitionCamera(this.playCameraMode, { duration: 0.65, snap: false });
    }
    this.showBanner(`HAMMER · ${TEAMS[this.hammerTeam].name} HOLDS OPENING LAST ROCK`, 2.4);
  }

  startEnd() {
    this.stones = [];
    this.brushTrails = [];
    this.particles = [];
    this.activeStoneId = null;
    this.postStopTimer = 0;
    this.chargeActive = false;
    this.stonesThrownInEnd = 0;
    this.stonesRemaining = [this.stonesPerTeam, this.stonesPerTeam];
    this.deliveringTeam = getDeliveringTeam(this.hammerTeam, 0);
    this.houseSummary = measureHouse(this.stones);
    this.protectedGuardIds = [];
    this.showLiveCalipers = false;
    this.showScoreboard = false;
    this.stoneEffects3d.resetEffects();
    this.arenaWorld3d.setFocusStone?.(null);
    this.arenaWorld3d.setChargeAnticipation?.(0);
    this.arenaWorld3d.setEndShowcase?.(false);
    this.prepareNextTurn();
  }

  prepareNextTurn() {
    this.deliveringTeam = getDeliveringTeam(this.hammerTeam, this.stonesThrownInEnd);
    this.activeStoneId = null;
    this.postStopTimer = 0;
    this.chargeActive = false;
    this.chargeElapsed = 0;
    this.chargeDir = 1;
    this.sweepIntensity = 0;
    this.sweeperStamina = 1.0;
    this.pointerSweep = false;
    this.shotHeavyTakeoutNotified = false;
    this.phase = 'aim';
    this.aimSpin = this.deliveringTeam === TEAM_CRIMSON ? 1 : -1;
    this.aimBearing = 0;
    this.aimMode = 'bearing';
    this.aimPower = DEFAULT_PREVIEW_POWER;
    this.chargePower = DEFAULT_PREVIEW_POWER;
    this.protectedGuardIds = getProtectedGuardIds(this.stones, this.deliveringTeam, this.stonesThrownInEnd);
    this.skipCall = getTacticalSkipCall({
      stones: this.stones,
      deliveringTeam: this.deliveringTeam,
      hammerTeam: this.hammerTeam,
      stonesThrownInEnd: this.stonesThrownInEnd,
      stonesPerTeam: this.stonesPerTeam,
    });

    this.applyBearingPreview();

    if (this.stonesThrownInEnd === this.stonesPerTeam * 2 - 1) {
      this.showBanner(`HAMMER · LAST ROCK (${TEAMS[this.deliveringTeam].name})`, 2.2);
    }

    if (!this.isHumanTurn()) {
      this.aiThinkTimer = 0.65;
    }
  }

  computeBearingAimAngle(bearing, power, spin) {
    const pBucket = Math.round(clamp(power, 0.02, 1) * 200);
    const sSign = spin >= 0 ? 1 : -1;
    const key = `${pBucket}_${sSign}`;
    let curlOffset = this.curlOffsetCache.get(key);

    if (curlOffset === undefined) {
      const sim = predictShotTrajectory({
        existingStones: [],
        team: this.deliveringTeam,
        aimAngle: 0,
        power: pBucket / 200,
        spin: sSign,
        sweepLevel: 0,
        maxSteps: 1400,
      });
      const pts = sim.points || [];
      let refPt = sim.finalStone || { x: SHEET.teeX, z: 0 };
      const teeDx = SHEET.teeX - SHEET.hackX;
      if (refPt.x - SHEET.hackX > teeDx && pts.length > 1) {
        for (let i = 1; i < pts.length; i += 1) {
          if (pts[i].x >= SHEET.teeX) {
            const p0 = pts[i - 1];
            const p1 = pts[i];
            const f = (SHEET.teeX - p0.x) / Math.max(1e-5, p1.x - p0.x);
            refPt = { x: SHEET.teeX, z: p0.z + (p1.z - p0.z) * f };
            break;
          }
        }
      }
      curlOffset = Math.atan2(refPt.z, Math.max(1.2, refPt.x - SHEET.hackX));
      this.curlOffsetCache.set(key, curlOffset);
    }

    return clamp(bearing - curlOffset, -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
  }

  applyBearingPreview() {
    if (this.phase !== 'aim' && this.phase !== 'power') {
      this.preview = null;
      this.sweptPreview = null;
      return;
    }
    this.aimAngle = this.computeBearingAimAngle(this.aimBearing, this.aimPower, this.aimSpin);
    this.refreshPreview();
  }

  setAimDirection(wx, wz) {
    if (this.phase !== 'aim' && this.phase !== 'power') return;
    const dx = Math.max(1.5, wx - SHEET.hackX);
    this.aimBearing = clamp(Math.atan2(wz, dx), -0.26, 0.26);
    this.aimMode = 'bearing';
    this.applyBearingPreview();
  }

  startCharge() {
    if (this.phase !== 'aim') return;
    this.preChargePower = this.aimPower;
    this.phase = 'power';
    this.chargeActive = true;
    this.chargePower = CHARGE_MIN_POWER;
    this.chargeDir = 1;
    this.chargeElapsed = 0;
    this.aimPower = CHARGE_MIN_POWER;
    this.aimMode = 'bearing';
    this.applyBearingPreview();
    this.audio.playUiClick();
  }

  releaseCharge() {
    if (this.phase !== 'power') return;
    const finalPower = this.chargeElapsed < 0.06 ? Math.max(0.18, this.chargePower) : this.chargePower;
    this.aimPower = clamp(finalPower, CHARGE_MIN_POWER, CHARGE_MAX_POWER);
    this.chargePower = this.aimPower;
    this.aimAngle = this.computeBearingAimAngle(this.aimBearing, this.aimPower, this.aimSpin);
    this.chargeActive = false;
    this.arenaWorld3d.setChargeAnticipation?.(0);
    this.deliverStone();
  }

  cancelCharge() {
    if (this.phase !== 'power') return;
    this.phase = 'aim';
    this.chargeActive = false;
    this.chargeElapsed = 0;
    this.aimPower = this.preChargePower || DEFAULT_PREVIEW_POWER;
    this.chargePower = this.aimPower;
    this.arenaWorld3d.setChargeAnticipation?.(0);
    this.applyBearingPreview();
  }

  setTargetPoint(tx, tz) {
    const minX = SHEET.nearHogX + 0.35;
    const maxX = SHEET.length - 0.30;
    const maxZ = SHEET.halfWidth - SHEET.stoneRadius - 0.02;

    this.targetX = clamp(tx, minX, maxX);
    this.targetZ = clamp(tz, -maxZ, maxZ);
    this.aimBearing = clamp(Math.atan2(this.targetZ, Math.max(1.5, this.targetX - SHEET.hackX)), -0.26, 0.26);
    this.aimMode = 'target';

    if (this.phase !== 'aim' && this.phase !== 'power') {
      return null;
    }

    const solved = solveShotToTarget({
      targetX: this.targetX,
      targetZ: this.targetZ,
      spin: this.aimSpin,
      existingStones: this.stones,
      team: this.deliveringTeam,
      sweepLevel: 0,
      includeSweptPreview: true,
    });

    this.lastSolveResult = solved;
    this.aimAngle = solved.aimAngle;
    this.aimPower = solved.power;
    this.chargePower = solved.power;
    this.preview = solved.preview;
    this.sweptPreview = solved.sweptPreview;
    return solved;
  }

  setAim(angle, power) {
    this.aimMode = 'bearing';
    if (angle !== null && angle !== undefined) {
      this.aimAngle = clamp(angle, -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
    }
    if (power !== null && power !== undefined) {
      this.aimPower = clamp(power, 0.02, 1);
      this.chargePower = this.aimPower;
    }
    this.refreshPreview();
  }

  adjustAim(dBearing, dPower) {
    this.aimMode = 'bearing';
    if (dBearing) {
      this.aimBearing = clamp(this.aimBearing + dBearing, -0.26, 0.26);
    }
    if (dPower && this.phase === 'aim') {
      this.aimPower = clamp(this.aimPower + dPower, CHARGE_MIN_POWER, CHARGE_MAX_POWER);
      this.chargePower = this.aimPower;
    }
    this.applyBearingPreview();
  }

  refreshPreview() {
    if (this.phase !== 'aim' && this.phase !== 'power') {
      this.preview = null;
      this.sweptPreview = null;
      return;
    }
    this.preview = predictShotTrajectory({
      existingStones: this.stones,
      team: this.deliveringTeam,
      aimAngle: this.aimAngle,
      power: this.aimPower,
      spin: this.aimSpin,
      sweepLevel: 0,
      maxSteps: 1400,
    });
    this.sweptPreview = predictShotTrajectory({
      existingStones: this.stones,
      team: this.deliveringTeam,
      aimAngle: this.aimAngle,
      power: this.aimPower,
      spin: this.aimSpin,
      sweepLevel: 0.78,
      maxSteps: 1400,
    });

    const anchor = this.preview?.firstHit || this.preview?.finalStone;
    if (anchor) {
      this.targetX = clamp(anchor.x, SHEET.nearHogX + 0.35, SHEET.length - 0.30);
      this.targetZ = clamp(anchor.z ?? 0, -(SHEET.halfWidth - SHEET.stoneRadius), SHEET.halfWidth - SHEET.stoneRadius);
    }
  }

  deliverStone(aiSweepTarget = 0) {
    if (this.phase !== 'aim' && this.phase !== 'power') return;

    this.chargeActive = false;
    this.arenaWorld3d.setChargeAnticipation?.(0);

    for (let i = 0; i < this.brushTrails.length; i += 1) {
      this.brushTrails[i].alpha *= 0.45;
    }

    this.fgzSnapshot = captureFgzSnapshot(this.stones, this.deliveringTeam, this.stonesThrownInEnd);

    const speed = powerToSpeed(this.aimPower);
    const id = this.nextStoneId++;
    const stone = createStone({
      id,
      team: this.deliveringTeam,
      x: SHEET.hackX,
      z: 0,
      vx: Math.cos(this.aimAngle) * speed,
      vz: Math.sin(this.aimAngle) * speed,
      spin: this.aimSpin,
      deliveryIndex: this.stonesThrownInEnd,
    });

    this.stones.push(stone);
    this.brushTrails.push({ points: [], alpha: 1.0, team: this.deliveringTeam });
    if (this.brushTrails.length > 8) {
      this.brushTrails.shift();
    }

    this.activeStoneId = id;
    this.stonesRemaining[this.deliveringTeam] = Math.max(0, this.stonesRemaining[this.deliveringTeam] - 1);
    this.stonesThrownInEnd += 1;
    this.aiActiveSweepTarget = aiSweepTarget;
    this.sweepIntensity = 0;
    this.sweeperStamina = 1.0;
    this.postStopTimer = 0;
    this.shotHeavyTakeoutNotified = false;
    this.phase = 'sliding';
    this.preview = null;
    this.sweptPreview = null;

    this.audio.playReleaseClick();
    this.announce(`${TEAMS[this.deliveringTeam].name} delivers stone ${this.stonesThrownInEnd}.`);
  }

  handleButtonAction(id) {
    switch (id) {
      case 'cameraMode': {
        if (this.phase === 'title') break;
        const nextCam = this.playCameraMode === 'overhead' ? 'broadcast25d' : 'overhead';
        this.transitionCamera(nextCam, { duration: 0.65, snap: false });
        this.audio.playCameraWhoosh();
        this.announce(`Camera switched to ${nextCam === 'overhead' ? 'Overhead Tactical' : '2.5D Broadcast'} view.`);
        break;
      }
      case 'toggleScoreboard':
        this.showScoreboard = !this.showScoreboard;
        this.showHelp = false;
        this.audio.playUiClick();
        break;
      case 'closeScoreboard':
        this.showScoreboard = false;
        this.audio.playUiClick();
        break;
      case 'mute':
        this.audio.toggleMute();
        break;
      case 'help':
        this.showHelp = !this.showHelp;
        this.audio.playUiClick();
        break;
      case 'closeHelp':
        this.showHelp = false;
        this.audio.playUiClick();
        break;
      case 'menu': {
        const fromEnd = this.phase === 'endSummary' || this.phase === 'matchOver';
        this.phase = 'title';
        this.chargeActive = false;
        this.showHelp = false;
        this.showScoreboard = false;
        this.showLiveCalipers = false;
        this.arenaWorld3d.setFocusStone?.(null);
        this.arenaWorld3d.setChargeAnticipation?.(0);
        this.arenaWorld3d.setEndShowcase?.(false);
        this.transitionCamera('titleCloseup', { duration: fromEnd ? 0.95 : 1.05, snap: false });
        this.audio.playCameraWhoosh();
        this.audio.updateMotion(0, 0, 0);
        break;
      }
      case 'ends4':
        this.totalEnds = 4;
        this.audio.playUiClick();
        break;
      case 'ends8':
        this.totalEnds = 8;
        this.audio.playUiClick();
        break;
      case 'startAi':
        this.audio.playUiClick();
        this.startNewMatch('ai');
        break;
      case 'startLocal':
        this.audio.playUiClick();
        this.startNewMatch('local');
        break;
      case 'rematch':
        this.audio.playUiClick();
        this.startNewMatch(this.gameMode);
        break;
      case 'spinOut':
        this.aimSpin = -1;
        this.audio.playUiClick();
        if (this.aimMode === 'target') {
          this.setTargetPoint(this.targetX, this.targetZ);
        } else {
          this.applyBearingPreview();
        }
        break;
      case 'spinIn':
        this.aimSpin = 1;
        this.audio.playUiClick();
        if (this.aimMode === 'target') {
          this.setTargetPoint(this.targetX, this.targetZ);
        } else {
          this.applyBearingPreview();
        }
        break;
      case 'throwBtn':
        if (this.isHumanTurn()) this.deliverStone();
        break;
      case 'nextEnd':
        if (this.phase === 'endSummary' && this.lastEndResult) {
          this.audio.playUiClick();
          this.hammerTeam = this.lastEndResult.nextHammerTeam;
          this.currentEnd += 1;
          this.startEnd();
          // Smooth 1.05s crane pull-back swoop from endCloseup back to full 2.5D play view!
          this.transitionCamera(this.playCameraMode, { duration: 1.05, snap: false });
          this.audio.playCameraWhoosh();
        }
        break;
      default:
        break;
    }
  }

  stepChargeRamp(dt) {
    if (this.phase !== 'power' || !this.chargeActive) return;
    this.chargeElapsed += dt;
    this.chargePower += this.chargeDir * CHARGE_RAMP_RATE * dt;
    if (this.chargePower >= CHARGE_MAX_POWER) {
      this.chargePower = CHARGE_MAX_POWER - (this.chargePower - CHARGE_MAX_POWER);
      this.chargeDir = -1;
    } else if (this.chargePower <= CHARGE_MIN_POWER) {
      this.chargePower = CHARGE_MIN_POWER + (CHARGE_MIN_POWER - this.chargePower);
      this.chargeDir = 1;
    }
    this.chargePower = clamp(this.chargePower, CHARGE_MIN_POWER, CHARGE_MAX_POWER);
    this.aimPower = this.chargePower;
  }

  stepSimulation(dt, inputTick, deterministicSweepOverride = null) {
    this.elapsedTime += dt;
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    }

    if (this.phase === 'power' && this.chargeActive) {
      this.stepChargeRamp(dt);
      this.audio.updateMotion(0, 0, this.brushPhase);
      return;
    }

    if (this.phase === 'settling') {
      this.sweepIntensity = 0;
      this.audio.updateMotion(0, 0, this.brushPhase);
      this.postStopTimer -= dt;
      if (this.postStopTimer <= 0) {
        this.onShotComplete();
      }
      return;
    }

    if (this.phase === 'aim' && !this.isHumanTurn()) {
      this.aiThinkTimer -= dt;
      if (this.aiThinkTimer <= 0) {
        const plan = chooseAiShot({
          stones: this.stones,
          team: this.deliveringTeam,
          hammerTeam: this.hammerTeam,
          stonesThrownInEnd: this.stonesThrownInEnd,
          stonesPerTeam: this.stonesPerTeam,
          rng: this.rng,
        });
        this.targetX = plan.targetX ?? SHEET.teeX;
        this.targetZ = plan.targetZ ?? 0;
        this.aimAngle = plan.aimAngle;
        this.aimPower = plan.power;
        this.aimSpin = plan.spin;
        this.skipCall = `AI Skip plays: ${plan.label}`;
        this.deliverStone(plan.sweepTarget);
      }
      return;
    }

    if (this.phase !== 'sliding') {
      this.audio.updateMotion(0, 0, this.brushPhase);
      return;
    }

    const activeStone = this.stones.find((s) => s.id === this.activeStoneId && s.active);
    let desiredSweep = 0;

    if (deterministicSweepOverride !== null) {
      const sVal = typeof deterministicSweepOverride === 'boolean'
        ? (deterministicSweepOverride ? 1.0 : 0.0)
        : clamp(Number(deterministicSweepOverride) || 0, 0, 1);
      if (activeStone && activeStone.x > SHEET.nearHogX) {
        desiredSweep = sVal;
      }
    } else if (activeStone && activeStone.x > SHEET.nearHogX) {
      if (this.isHumanTurn()) {
        if (this.pointerSweep || inputTick.wantSweep) {
          desiredSweep = this.pointerSweep ? 1.0 : inputTick.scrubStrength;
        }
      } else if (
        this.aiActiveSweepTarget > 0.05 &&
        activeStone.x > SHEET.nearHogX + 1.1 &&
        activeStone.x < SHEET.teeX - 0.25
      ) {
        desiredSweep = this.aiActiveSweepTarget;
      }
    }

    if (desiredSweep > 0.05 && this.sweeperStamina > 0.02) {
      this.sweepIntensity = Math.min(1, this.sweepIntensity + dt * 6.5) * Math.max(0.45, desiredSweep);
      this.sweeperStamina = Math.max(0, this.sweeperStamina - PHYSICS.sweeperStaminaDrain * this.sweepIntensity * dt);
    } else {
      this.sweepIntensity = Math.max(0, this.sweepIntensity - dt * 7.5);
      this.sweeperStamina = Math.min(1, this.sweeperStamina + PHYSICS.sweeperStaminaRegen * dt);
    }

    this.brushPhase += (this.sweepIntensity > 0.06 ? 24 : 4) * dt;
    const currentTrail = this.brushTrails[this.brushTrails.length - 1];

    stepCurlingPhysics(this.stones, dt, {
      activeStoneId: this.activeStoneId,
      sweepIntensity: this.sweepIntensity,
      brushPhase: this.brushPhase,
      onCollision: ({ a, b, impactSpeed, x, z }) => {
        this.audio.playStoneClack(impactSpeed);
        const intensity = clamp(impactSpeed / 3.5, 0.18, 1.0);
        this.stoneEffects3d.triggerImpact(x, z, intensity);
        this.arenaWorld3d.triggerShake(intensity * 0.48);
        if (!this.shotHeavyTakeoutNotified && impactSpeed >= 2.15 && a && b && a.team !== b.team) {
          this.shotHeavyTakeoutNotified = true;
          this.showBanner('GREAT TAKE-OUT!', 1.8);
        }
      },
      onTrailPoint: (pt) => {
        if (!currentTrail) return;
        const last = currentTrail.points[currentTrail.points.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) > 0.085) {
          currentTrail.points.push({
            x: pt.x,
            z: pt.z,
            ux: pt.ux,
            uz: pt.uz,
            speed: pt.speed,
            sweep: pt.sweep,
            phase: pt.phase,
          });
        }
      },
    });

    let maxSpeed = 0;
    for (let i = 0; i < this.stones.length; i += 1) {
      const s = this.stones[i];
      if (!s.active) continue;
      const spd = Math.hypot(s.vx, s.vz);
      if (spd > maxSpeed) maxSpeed = spd;
    }
    this.audio.updateMotion(maxSpeed, this.sweepIntensity, this.brushPhase);
    this.houseSummary = measureHouse(this.stones);

    if (!hasMovingStones(this.stones)) {
      this.sweepIntensity = 0;
      this.pointerSweep = false;
      this.audio.updateMotion(0, 0, this.brushPhase);
      this.phase = 'settling';
      this.postStopTimer = POST_STOP_SETTLE_SEC;
    }
  }

  onShotComplete() {
    this.audio.updateMotion(0, 0, 0);
    const resolved = resolvePostShotViolations(this.stones, this.activeStoneId, this.fgzSnapshot);
    this.stones = resolved.stones;
    if (resolved.message) {
      this.showBanner(resolved.message, 3.2);
    }

    this.houseSummary = measureHouse(this.stones);

    if (this.stonesThrownInEnd >= this.stonesPerTeam * 2) {
      const endResult = finalizeEndScore(this.stones, this.hammerTeam);
      this.lastEndResult = endResult;
      const endIdx = this.currentEnd - 1;
      if (endResult.scoringTeam !== null) {
        this.endScores[endResult.scoringTeam][endIdx] = endResult.points;
        this.endScores[1 - endResult.scoringTeam][endIdx] = 0;
        this.totals[endResult.scoringTeam] += endResult.points;
      } else {
        this.endScores[0][endIdx] = 0;
        this.endScores[1][endIdx] = 0;
      }

      this.audio.playEndChime(!endResult.blankEnd);
      this.showLiveCalipers = true;
      this.protectedGuardIds = [];
      this.arenaWorld3d.setEndShowcase?.(true);
      this.transitionCamera('endCloseup', { duration: 0.95, snap: false });
      this.audio.playCameraWhoosh();

      if (this.currentEnd >= this.totalEnds) {
        this.phase = 'matchOver';
        this.announce(`Match complete. Final score Crimson ${this.totals[0]}, Amber ${this.totals[1]}.`);
      } else {
        this.phase = 'endSummary';
        this.announce(`End ${this.currentEnd} complete.`);
      }
      return;
    }

    this.prepareNextTurn();
  }

  /**
   * Deterministic step-and-render helper for headless verification & smooth 30fps FFmpeg capture.
   * Advances physics, Hold-to-Charge ramp, 1.15s camera swoop, and fluid HUD animations cleanly!
   */
  stepDeterministic(dt = 1 / 30, sweep = 0) {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.isStaticShot = true;

    const totalDt = Math.max(0, Number(dt) || 0);
    const subDt = PHYSICS.fixedDt;
    const steps = Math.max(0, Math.round(totalDt / subDt));
    const idleTick = { wantSweep: false, scrubStrength: 0 };

    for (let i = 0; i < steps; i += 1) {
      this.stepSimulation(subDt, idleTick, sweep);
    }

    if (this.phase === 'power' && this.chargeActive) {
      this.applyBearingPreview();
    }

    this.render(totalDt);
    const activeStone = this.stones.find((s) => s.id === this.activeStoneId && s.active) || null;
    return {
      phase: this.phase,
      cameraMode: this.cameraMode,
      cameraTransitioning: Boolean(this.arenaWorld3d.isTransitioning?.()),
      cameraTransitionProgress: this.arenaWorld3d.getTransitionProgress?.() ?? 1,
      elapsedTime: this.elapsedTime,
      chargeActive: this.chargeActive,
      chargePower: this.chargePower,
      aimPower: this.aimPower,
      sweepIntensity: this.sweepIntensity,
      activeStone: activeStone
        ? { id: activeStone.id, x: activeStone.x, z: activeStone.z, vx: activeStone.vx, vz: activeStone.vz }
        : null,
      stonesCount: this.stones.filter((s) => s.active).length,
      houseSummary: this.houseSummary,
      characterPositions: this.getCharacterPositions(),
    };
  }

  getViewState() {
    return {
      gameMode: this.gameMode,
      cameraMode: this.cameraMode,
      cameraTransitioning: Boolean(this.arenaWorld3d.isTransitioning?.()),
      cameraTransitionProgress: this.arenaWorld3d.getTransitionProgress?.() ?? 1,
      totalEnds: this.totalEnds,
      currentEnd: this.currentEnd,
      stonesPerTeam: this.stonesPerTeam,
      hammerTeam: this.hammerTeam,
      deliveringTeam: this.deliveringTeam,
      stonesThrownInEnd: this.stonesThrownInEnd,
      stonesRemaining: this.stonesRemaining,
      fgzActive: this.stonesThrownInEnd < MATCH_DEFAULTS.fgzProtectedStones,
      protectedGuardIds: this.protectedGuardIds,
      endScores: this.endScores,
      totals: this.totals,
      stones: this.stones,
      brushTrails: this.brushTrails,
      particles: this.particles,
      activeStoneId: this.activeStoneId,
      phase: this.phase,
      targetX: this.targetX,
      targetZ: this.targetZ,
      aimBearing: this.aimBearing,
      aimAngle: this.aimAngle,
      aimPower: this.aimPower,
      aimSpin: this.aimSpin,
      chargeActive: this.chargeActive,
      chargePower: this.chargePower,
      hoveredButtonId: this.hoveredButtonId,
      pressedButtonId: this.pressedButtonId,
      preview: this.preview,
      sweptPreview: this.sweptPreview,
      lastSolveResult: this.lastSolveResult,
      sweepIntensity: this.sweepIntensity,
      sweeperStamina: this.sweeperStamina,
      brushPhase: this.brushPhase,
      houseSummary: this.houseSummary,
      lastEndResult: this.lastEndResult,
      skipCall: this.skipCall,
      bannerMessage: this.bannerMessage,
      bannerTimer: this.bannerTimer,
      showHelp: this.showHelp,
      showScoreboard: this.showScoreboard,
      showLiveCalipers: this.showLiveCalipers,
      muted: this.audio.muted,
      elapsedTime: this.elapsedTime,
      projectToScreen: this.boundProjectToScreen,
    };
  }

  render(dt = 1 / 60) {
    // Sync subtle camera focus stone, charge anticipation FOV, and end showcase state.
    if (!this.isStaticShot || dt > 0) {
      const activeStone =
        this.phase === 'sliding' && this.activeStoneId != null
          ? this.stones.find((s) => s.id === this.activeStoneId && s.active)
          : null;
      if (activeStone) {
        this.arenaWorld3d.setFocusStone?.(activeStone.x, activeStone.z);
      } else {
        this.arenaWorld3d.setFocusStone?.(null);
      }
      this.arenaWorld3d.setChargeAnticipation?.(this.phase === 'power' && this.chargeActive ? this.chargePower : 0);
    }

    const state = this.getViewState();
    this.stoneEffects3d.sync(state, dt);
    this.characters3d.sync(state, dt);
    this.arenaWorld3d.render(dt);

    this.hudCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    this.hud.render(this.hudCtx, state, dt);
  }

  loop(timestamp) {
    if (this.lastFrameTs === 0) this.lastFrameTs = timestamp;
    const rawDt = Math.min(0.05, (timestamp - this.lastFrameTs) / 1000);
    this.lastFrameTs = timestamp;

    const inputTick = this.input.tick(rawDt);
    if (!this.showScoreboard && !this.showHelp) {
      this.accumulator += rawDt;
      let guard = 0;
      while (this.accumulator >= PHYSICS.fixedDt && guard < 8) {
        this.stepSimulation(PHYSICS.fixedDt, inputTick, null);
        this.accumulator -= PHYSICS.fixedDt;
        guard += 1;
      }
      if (this.phase === 'power' && this.chargeActive) {
        this.applyBearingPreview();
      }
      this.render(rawDt);
    } else {
      this.audio.updateMotion(0, 0, this.brushPhase);
      this.render(0);
    }

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }
}

const stageWrapEl = document.getElementById('stageWrap');
const glCanvasEl = document.getElementById('glCanvas');
const hudCanvasEl = document.getElementById('hudCanvas');
const statusEl = document.getElementById('liveStatus');

if (glCanvasEl && hudCanvasEl) {
  window.__borealisRink = new CurlingGameEngine(stageWrapEl, glCanvasEl, hudCanvasEl, statusEl);
}
