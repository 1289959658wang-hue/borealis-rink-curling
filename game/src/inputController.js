// Pinpoint 3D raycasting, Hold-to-Charge, and hover/press interaction controller for Borealis Rink 3D:
// - Tracks hoveredButtonId & pressedButtonId for silky spring micro-interactions & pointer cursor.
// - Mouse move during 'aim' steers direction bearing ONLY + feeds subtle cursor camera parallax.
// - Holding Left-Click on ice or holding Space enters 'power' (Hold-to-Charge ramp);
//   releasing delivers at the exact charged weight; Right-Click/Esc cancels charge cleanly.
// - During 'sliding', hold Left-Click/Space or scrub mouse across ice to sweep!
import { CANVAS_HEIGHT, CANVAS_WIDTH, SHEET } from './rinkConstants.js';

export class InputController {
  constructor(canvas, arenaWorld3d, hud, handlers) {
    this.canvas = canvas;
    this.arenaWorld3d = arenaWorld3d;
    this.hud = hud;
    this.handlers = handlers;

    this.keys = new Set();
    this.pointerDown = false;
    this.pointerCharging = false;
    this.keyCharging = false;
    this.hoveredButtonId = null;
    this.pressedButtonId = null;
    this.lastPointer = { x: 0, y: 0 };
    this.scrubEnergy = 0;

    this.bindEvents();
  }

  bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    window.addEventListener('pointermove', (e) => this.onPointerMove(e));
    window.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('pointerleave', () => this.clearHover());
    window.addEventListener('blur', () => this.clearHover());
    this.canvas.addEventListener('contextmenu', (e) => {
      if (this.pointerCharging || this.keyCharging) {
        e.preventDefault();
        this.cancelCharge();
      }
    });
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
  }

  clearHover() {
    this.hoveredButtonId = null;
    this.pressedButtonId = null;
    this.handlers.onSetButtonInteraction?.(null, null);
  }

  cancelCharge() {
    this.pointerCharging = false;
    this.keyCharging = false;
    this.handlers.onCancelCharge();
  }

  toCanvasCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const nx = (event.clientX - rect.left) / w;
    const ny = (event.clientY - rect.top) / h;
    return {
      x: nx * CANVAS_WIDTH,
      y: ny * CANVAS_HEIGHT,
      ndcX: nx * 2 - 1,
      ndcY: -(ny * 2 - 1),
      inside: nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1,
    };
  }

  onPointerDown(event) {
    if (event.button === 2) {
      if (this.pointerCharging || this.keyCharging) {
        event.preventDefault();
        this.cancelCharge();
      }
      return;
    }
    if (event.button !== 0) return;

    this.handlers.onUnlockAudio();
    const pt = this.toCanvasCoords(event);
    this.lastPointer = pt;
    this.pointerDown = true;

    const hit = this.hud.hitTest(pt.x, pt.y);
    if (hit) {
      this.hoveredButtonId = hit;
      this.pressedButtonId = hit;
      this.handlers.onSetButtonInteraction?.(this.hoveredButtonId, this.pressedButtonId);
      this.handlers.onButtonAction(hit);
      return;
    }

    if (this.hud.isOverUi(pt.x, pt.y)) return;

    const state = this.handlers.getState();
    if (state.showHelp || state.showScoreboard) return;

    if (state.phase === 'sliding' && this.handlers.isHumanTurn()) {
      this.handlers.onSetPointerSweep(true);
      return;
    }

    if (state.phase === 'aim' && this.handlers.isHumanTurn()) {
      const world = this.arenaWorld3d.pickIcePoint(pt.ndcX, pt.ndcY);
      if (world && (world.inSheet || world.rawX >= SHEET.hackX + 0.4)) {
        this.handlers.onSetAimDirection(world.x, world.z);
        this.pointerCharging = true;
        this.handlers.onStartCharge();
      }
    }
  }

  onPointerMove(event) {
    const pt = this.toCanvasCoords(event);
    const dx = pt.x - this.lastPointer.x;
    const dy = pt.y - this.lastPointer.y;
    this.lastPointer = pt;

    const state = this.handlers.getState();

    if (pt.inside) {
      const hit = this.hud.hitTest(pt.x, pt.y);
      this.hoveredButtonId = hit;
      this.handlers.onSetButtonInteraction?.(this.hoveredButtonId, this.pressedButtonId);
      this.canvas.style.cursor = hit ? 'pointer' : (state.phase === 'title' ? 'default' : 'crosshair');
      this.handlers.onSetCursorParallax(pt.ndcX, pt.ndcY);
    } else if (this.hoveredButtonId !== null) {
      this.hoveredButtonId = null;
      this.handlers.onSetButtonInteraction?.(null, this.pressedButtonId);
    }

    if (state.showHelp || state.showScoreboard) return;

    // Rapid mouse scrubbing on the ice while sliding boosts sweeping energy.
    if (state.phase === 'sliding' && this.handlers.isHumanTurn()) {
      const moveSpeed = Math.hypot(dx, dy);
      if (pt.inside && moveSpeed > 3.5 && !this.hud.isOverUi(pt.x, pt.y)) {
        this.scrubEnergy = Math.min(1, this.scrubEnergy + moveSpeed * 0.025);
      }
      return;
    }

    // Mouse movement steers ONLY the aiming bearing direction (both in 'aim' and gentle micro-steer in 'power').
    if ((state.phase === 'aim' || state.phase === 'power') && this.handlers.isHumanTurn()) {
      if (pt.inside && !this.hud.isOverUi(pt.x, pt.y)) {
        const world = this.arenaWorld3d.pickIcePoint(pt.ndcX, pt.ndcY);
        const nearSheet =
          world &&
          (world.inSheet ||
            (world.rawX >= SHEET.hackX + 0.5 &&
              world.rawX <= SHEET.length + 0.4 &&
              Math.abs(world.rawZ) <= SHEET.halfWidth + 0.6));
        if (nearSheet && world.x >= SHEET.hackX + 0.6) {
          this.handlers.onSetAimDirection(world.x, world.z);
        }
      }
    }
  }

  onPointerUp() {
    if (this.pressedButtonId !== null) {
      this.pressedButtonId = null;
      this.handlers.onSetButtonInteraction?.(this.hoveredButtonId, null);
    }
    if (this.pointerCharging) {
      this.pointerCharging = false;
      this.handlers.onReleaseCharge();
    }
    this.pointerDown = false;
    this.handlers.onSetPointerSweep(false);
  }

  onWheel(event) {
    const state = this.handlers.getState();
    if (state.showHelp || state.showScoreboard) return;
    if (state.phase !== 'aim' || !this.handlers.isHumanTurn()) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.025 : -0.025;
    this.handlers.onAdjustAim(0, delta);
  }

  onKeyDown(event) {
    this.handlers.onUnlockAudio();
    const code = event.code;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      event.preventDefault();
    }
    this.keys.add(code);

    const state = this.handlers.getState();
    if (code === 'KeyM') {
      if (!event.repeat) this.handlers.onButtonAction('mute');
      return;
    }
    if (code === 'KeyH') {
      if (!event.repeat) this.handlers.onButtonAction('help');
      return;
    }
    if (code === 'KeyV') {
      if (!event.repeat) this.handlers.onButtonAction('cameraMode');
      return;
    }
    if (code === 'Tab') {
      if (!event.repeat && (state.phase === 'aim' || state.phase === 'power' || state.phase === 'sliding' || state.phase === 'settling')) {
        if (this.pointerCharging || this.keyCharging) this.cancelCharge();
        this.handlers.onButtonAction('toggleScoreboard');
      }
      return;
    }
    if (code === 'Escape') {
      if (event.repeat) return;
      if (this.pointerCharging || this.keyCharging || state.phase === 'power') {
        this.cancelCharge();
      } else if (state.showHelp) {
        this.handlers.onButtonAction('closeHelp');
      } else if (state.showScoreboard) {
        this.handlers.onButtonAction('closeScoreboard');
      } else if (state.phase === 'aim' || state.phase === 'sliding' || state.phase === 'settling') {
        this.handlers.onButtonAction('toggleScoreboard');
      }
      return;
    }

    if (state.showHelp || state.showScoreboard) {
      if (!event.repeat && (code === 'Space' || code === 'Enter')) {
        this.handlers.onButtonAction(state.showHelp ? 'closeHelp' : 'closeScoreboard');
      }
      return;
    }

    if (code === 'KeyQ') {
      if (!event.repeat) this.handlers.onButtonAction('spinOut');
      return;
    }
    if (code === 'KeyE') {
      if (!event.repeat) this.handlers.onButtonAction('spinIn');
      return;
    }

    if (code === 'Space') {
      if (event.repeat) return;
      if (state.phase === 'title') {
        this.handlers.onButtonAction('startAi');
      } else if (state.phase === 'endSummary') {
        this.handlers.onButtonAction('nextEnd');
      } else if (state.phase === 'matchOver') {
        this.handlers.onButtonAction('rematch');
      } else if (state.phase === 'aim' && this.handlers.isHumanTurn()) {
        this.keyCharging = true;
        this.handlers.onStartCharge();
      }
      return;
    }

    if (code === 'Enter') {
      if (event.repeat) return;
      if (state.phase === 'title') {
        this.handlers.onButtonAction('startAi');
      } else if (state.phase === 'endSummary') {
        this.handlers.onButtonAction('nextEnd');
      } else if (state.phase === 'matchOver') {
        this.handlers.onButtonAction('rematch');
      } else if (state.phase === 'aim' && this.handlers.isHumanTurn()) {
        this.handlers.onDeliver();
      }
    }
  }

  onKeyUp(event) {
    const code = event.code;
    this.keys.delete(code);

    if (code === 'Space' && this.keyCharging) {
      this.keyCharging = false;
      this.handlers.onReleaseCharge();
    }
  }

  tick(dt) {
    const state = this.handlers.getState();
    this.scrubEnergy = Math.max(0, this.scrubEnergy - dt * 2.4);

    if (
      (state.phase === 'aim' || state.phase === 'power') &&
      this.handlers.isHumanTurn() &&
      !state.showHelp &&
      !state.showScoreboard
    ) {
      let dBearing = 0;
      let dPower = 0;
      if (this.keys.has('ArrowUp') || this.keys.has('KeyA')) dBearing -= 0.24 * dt;
      if (this.keys.has('ArrowDown') || this.keys.has('KeyD')) dBearing += 0.24 * dt;
      if (state.phase === 'aim') {
        if (this.keys.has('ArrowRight') || this.keys.has('KeyW')) dPower += 0.34 * dt;
        if (this.keys.has('ArrowLeft') || this.keys.has('KeyS')) dPower -= 0.34 * dt;
      }
      if (dBearing !== 0 || dPower !== 0) {
        this.handlers.onAdjustAim(dBearing, dPower);
      }
    }

    const keySweeping = state.phase === 'sliding' && (this.keys.has('Space') || this.keys.has('KeyF'));
    return {
      wantSweep: keySweeping || this.scrubEnergy > 0.14,
      scrubStrength: keySweeping ? 1.0 : Math.min(1, this.scrubEnergy),
    };
  }
}
