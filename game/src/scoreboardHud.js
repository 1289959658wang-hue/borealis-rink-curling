// Bespoke Chiseled Glacial Ice-Crystal Winter-Sport HUD & Fluid Motion Choreography (Milestone 5):
// - ZERO plastic rounded capsules: every slab, chronometer bar, gauge, button & caliper tag is
//   carved with angular 45-deg crystal bevel facets over a procedural offscreen fractured-ice
//   texture (internal crystalline fracture veins, trapped micro-bubbles, frosted rime sheen,
//   physical upper-left frost-white / lower-right deep-arctic bevel lighting & hover shimmer!).
// - Ultra-minimal active play: ONLY the top-center chamfered ice chronometer (<1.4% viewport)
//   + morphing beveled ice Aim/Charge bar (hiding completely on delivery for >98.5% 3D cinema!).
// - Open Swiss-Nordic Editorial Title Screen with carved ice blocks over seamless left scrim.
// - Grand Chiseled Glacier Scoreboard Slab for End Measurement / Match Over (with smooth 0.35s
//   exit dissolve when swooping out of endCloseup back to full 2.5D play!).
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLORS,
  SHEET,
  TEAM_AMBER,
  TEAM_CRIMSON,
  TEAMS,
  WEIGHT_ZONES,
} from './rinkConstants.js';
import { SeededRng } from './seededRng.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function easeOutCubic(t) {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t) {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function approach(current, target, rate, dt) {
  if (dt <= 0) return target;
  const delta = target - current;
  const step = rate * dt;
  if (Math.abs(delta) <= step) return target;
  return current + Math.sign(delta) * step;
}

function getStoneZ(s) {
  return s.z !== undefined ? s.z : (s.y ?? 0);
}

/**
 * Procedurally synthesize a deterministic 512x512 crystalline cut-ice slab texture offline:
 * deep glacier-slate base, cold caustic blooms, diagonal ice-refraction light bands,
 * branching internal crystalline fracture veins, angular crystal facets, and trapped air bubbles.
 */
function buildIceBlockTexture() {
  if (typeof document === 'undefined' || !document.createElement) return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const rng = new SeededRng(20261231);

  // 1. Deep translucent alpine glacier-slate base gradient.
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0.0, '#12324c');
  baseGrad.addColorStop(0.38, '#0c243a');
  baseGrad.addColorStop(0.72, '#102d46');
  baseGrad.addColorStop(1.0, '#081a2c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Cold submerged teal/cyan glacial caustic blooms.
  for (let i = 0; i < 6; i += 1) {
    const cx = rng.range(40, size - 40);
    const cy = rng.range(40, size - 40);
    const rad = rng.range(90, 210);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(94, 210, 248, 0.16)' : 'rgba(186, 238, 255, 0.11)');
    g.addColorStop(1, 'rgba(10, 28, 46, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // 3. Angular translucent internal ice crystal facet planes.
  for (let i = 0; i < 18; i += 1) {
    const cx = rng.range(-30, size + 30);
    const cy = rng.range(-30, size + 30);
    const r = rng.range(42, 130);
    const a0 = rng.range(0, Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    ctx.lineTo(cx + Math.cos(a0 + 2.05) * r * 0.88, cy + Math.sin(a0 + 2.05) * r * 0.88);
    ctx.lineTo(cx + Math.cos(a0 + 4.15) * r * 0.94, cy + Math.sin(a0 + 4.15) * r * 0.94);
    ctx.closePath();
    ctx.fillStyle = i % 3 === 0 ? 'rgba(218, 247, 255, 0.055)' : 'rgba(6, 18, 32, 0.09)';
    ctx.fill();
  }

  // 4. Diagonal cold-light refraction sheen bands across the cut ice block.
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.rotate(-0.52);
  for (let b = -3; b <= 3; b += 1) {
    const bx = b * 96 + rng.range(-18, 18);
    const bw = rng.range(26, 62);
    const bg = ctx.createLinearGradient(bx - bw, 0, bx + bw, 0);
    bg.addColorStop(0, 'rgba(205, 244, 255, 0)');
    bg.addColorStop(0.5, b % 2 === 0 ? 'rgba(210, 246, 255, 0.095)' : 'rgba(110, 212, 248, 0.065)');
    bg.addColorStop(1, 'rgba(205, 244, 255, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(bx - bw, -size, bw * 2, size * 2);
  }
  ctx.restore();

  // 5. Branching internal crystalline fracture veins (crisp icy cracks + soft cyan halo!).
  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';
  for (let v = 0; v < 28; v += 1) {
    let x = rng.range(-20, size + 20);
    let y = rng.range(-20, size + 20);
    let angle = rng.range(-Math.PI, Math.PI);
    const segs = Math.floor(rng.range(4, 9));
    const pts = [[x, y]];
    const forks = [];

    for (let s = 0; s < segs; s += 1) {
      angle += rng.range(-0.55, 0.55);
      const len = rng.range(22, 58);
      x += Math.cos(angle) * len;
      y += Math.sin(angle) * len;
      pts.push([x, y]);
      if (s > 0 && s < segs - 1 && rng.next() > 0.55) {
        const fa = angle + (rng.next() > 0.5 ? 1 : -1) * rng.range(0.45, 0.95);
        const fl = rng.range(16, 36);
        forks.push([x, y, x + Math.cos(fa) * fl, y + Math.sin(fa) * fl]);
      }
    }

    const alphaBoost = rng.range(0.65, 1.15);
    // Soft glacial refraction halo.
    ctx.strokeStyle = `rgba(118, 224, 255, ${(0.14 * alphaBoost).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.stroke();

    // Razor-sharp bright frost fracture filament.
    ctx.strokeStyle = `rgba(232, 251, 255, ${(0.34 * alphaBoost).toFixed(3)})`;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Fine crystalline splinter forks.
    if (forks.length > 0) {
      ctx.strokeStyle = `rgba(215, 246, 255, ${(0.24 * alphaBoost).toFixed(3)})`;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      for (const f of forks) {
        ctx.moveTo(f[0], f[1]);
        ctx.lineTo(f[2], f[3]);
      }
      ctx.stroke();
    }
  }

  // 6. Frosted granular rime specks & trapped lake-ice micro air bubbles.
  for (let i = 0; i < 380; i += 1) {
    const bx = rng.range(0, size);
    const by = rng.range(0, size);
    const br = rng.range(0.55, 2.0);
    const ba = rng.range(0.08, 0.28);
    ctx.fillStyle = i % 4 === 0 ? `rgba(165, 232, 255, ${ba.toFixed(3)})` : `rgba(236, 251, 255, ${ba.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

export class ScoreboardHud {
  constructor() {
    this.hitRegions = [];
    this.uiRects = [];
    this.hoverMap = new Map();
    this.iceTexture = buildIceBlockTexture();

    // Fluid HUD animation states (snapped cleanly on dt === 0 for deterministic ?shot= renders).
    this.titleT = 1;
    this.scorebugT = 0;
    this.aimPillT = 0;
    this.chargeUiT = 0;
    this.modalT = 0;
    this.caliperRevealT = 1;
    this.endsToggleT = 0;
    this.scorePopT = 0;
    this.lastScoreSum = 0;
    this.lastModalKey = '';
    this.exitingModalKind = '';
    this.exitingModalState = null;
    this.animClock = 0;
  }

  registerButton(id, x, y, w, h) {
    this.hitRegions.push({ id, x, y, w, h });
    this.uiRects.push({ x, y, w, h });
  }

  registerUiRect(x, y, w, h) {
    this.uiRects.push({ x, y, w, h });
  }

  hitTest(x, y) {
    for (let i = this.hitRegions.length - 1; i >= 0; i -= 1) {
      const r = this.hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r.id;
      }
    }
    return null;
  }

  isOverUi(x, y) {
    for (let i = 0; i < this.uiRects.length; i += 1) {
      const r = this.uiRects[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return true;
      }
    }
    return false;
  }

  getHover(id, state, dt) {
    const target = state.hoveredButtonId === id ? 1 : 0;
    const prev = this.hoverMap.get(id) ?? 0;
    const next = dt <= 0 ? target : approach(prev, target, 10.5, dt);
    this.hoverMap.set(id, next);
    return next;
  }

  isPressed(id, state) {
    return state.pressedButtonId === id;
  }

  /**
   * Angular 45-deg chamfered cut-ice crystal polygon path (ZERO generic rounded plastic pills!).
   */
  chamferPath(ctx, x, y, w, h, cTL = 8, cTR = cTL, cBR = cTL, cBL = cTL) {
    const maxC = Math.min(w * 0.45, h * 0.45);
    const tl = Math.min(cTL, maxC);
    const tr = Math.min(cTR, maxC);
    const br = Math.min(cBR, maxC);
    const bl = Math.min(cBL, maxC);

    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.lineTo(x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    if (br > 0) ctx.lineTo(x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    if (bl > 0) ctx.lineTo(x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.closePath();
  }

  /**
   * Reusable Chiseled Glacial Ice-Slab renderer:
   * Clips & tiles procedural fractured-ice texture, applies translucent winter tint,
   * internal crystal facet sheen, hover light sweep, and physical 3D cut-ice bevel edges!
   */
  drawIceSlab(ctx, x, y, w, h, opts = {}) {
    const cTL = opts.cutTL ?? opts.cut ?? 10;
    const cTR = opts.cutTR ?? opts.cut ?? 10;
    const cBR = opts.cutBR ?? opts.cut ?? 10;
    const cBL = opts.cutBL ?? opts.cut ?? 10;
    const tint = opts.tint || 'glacier';
    const hover = opts.hover || 0;
    const active = Boolean(opts.active);
    const texOffX = opts.texOffX ?? ((Math.abs(Math.round(x * 1.7)) + Math.abs(Math.round(y * 1.3))) % 180);
    const texOffY = opts.texOffY ?? ((Math.abs(Math.round(y * 1.9)) + Math.abs(Math.round(x * 0.7))) % 180);
    const shadowBlur = opts.shadowBlur ?? 0;

    ctx.save();

    // Optional soft cold drop shadow behind grand ice slabs.
    if (shadowBlur > 0) {
      ctx.save();
      ctx.shadowColor = tint === 'rubyIce'
        ? `rgba(176, 28, 46, ${lerp(0.32, 0.56, hover)})`
        : 'rgba(2, 10, 20, 0.58)';
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetY = opts.shadowOffsetY ?? 8;
      this.chamferPath(ctx, x, y, w, h, cTL, cTR, cBR, cBL);
      ctx.fillStyle = 'rgba(8, 22, 36, 0.92)';
      ctx.fill();
      ctx.restore();
    }

    // Clip to angular cut-ice crystal silhouette.
    ctx.save();
    this.chamferPath(ctx, x, y, w, h, cTL, cTR, cBR, cBL);
    ctx.clip();

    // 1. Procedural fractured-ice texture fill (or clean gradient fallback in headless Node).
    if (this.iceTexture) {
      const texW = this.iceTexture.width;
      const texH = this.iceTexture.height;
      const sx = texOffX % Math.max(1, texW - Math.min(texW - 1, w));
      const sy = texOffY % Math.max(1, texH - Math.min(texH - 1, h));
      const sw = Math.min(texW - sx, Math.max(64, w));
      const sh = Math.min(texH - sy, Math.max(32, h));
      ctx.drawImage(this.iceTexture, sx, sy, sw, sh, x, y, w, h);
    } else {
      ctx.fillStyle = '#0d263d';
      ctx.fillRect(x, y, w, h);
    }

    // 2. Translucent crystalline tint glaze (keeps fracture veins visibly glinting underneath!).
    const glaze = ctx.createLinearGradient(x, y, x + w * 0.45, y + h);
    if (tint === 'rubyIce') {
      glaze.addColorStop(0.0, `rgba(222, 46, 66, ${lerp(0.76, 0.86, hover)})`);
      glaze.addColorStop(0.55, `rgba(176, 26, 44, ${lerp(0.80, 0.86, hover)})`);
      glaze.addColorStop(1.0, 'rgba(116, 14, 28, 0.88)');
    } else if (tint === 'cobaltIce') {
      glaze.addColorStop(0.0, `rgba(34, 128, 186, ${lerp(0.72, 0.84, hover)})`);
      glaze.addColorStop(1.0, 'rgba(14, 62, 102, 0.86)');
    } else if (tint === 'goldIce') {
      glaze.addColorStop(0.0, `rgba(232, 190, 104, ${active ? 0.42 : 0.28})`);
      glaze.addColorStop(1.0, `rgba(146, 104, 34, ${active ? 0.36 : 0.22})`);
    } else if (tint === 'cyanIce') {
      glaze.addColorStop(0.0, 'rgba(18, 126, 168, 0.72)');
      glaze.addColorStop(1.0, 'rgba(8, 66, 98, 0.82)');
    } else if (tint === 'glacierDeep') {
      glaze.addColorStop(0.0, `rgba(9, 24, 38, ${lerp(0.64, 0.54, hover)})`);
      glaze.addColorStop(1.0, `rgba(5, 15, 26, ${lerp(0.76, 0.66, hover)})`);
    } else {
      // 'glacier': frosted translucent cut ice block.
      glaze.addColorStop(0.0, `rgba(14, 36, 56, ${lerp(0.56, 0.44, hover)})`);
      glaze.addColorStop(1.0, `rgba(7, 20, 34, ${lerp(0.68, 0.56, hover)})`);
    }
    ctx.fillStyle = glaze;
    ctx.fillRect(x, y, w, h);

    // 3. Upper-left frosted rime sheen & diagonal internal crystal facet reflection.
    const frostTop = ctx.createLinearGradient(x, y, x, y + Math.min(h * 0.55, 28));
    frostTop.addColorStop(0.0, `rgba(225, 248, 255, ${lerp(0.18, 0.28, hover)})`);
    frostTop.addColorStop(1.0, 'rgba(225, 248, 255, 0.0)');
    ctx.fillStyle = frostTop;
    ctx.fillRect(x, y, w, Math.min(h * 0.55, 28));

    // Crisp angled glacial facet triangle in upper-left corner.
    ctx.fillStyle = `rgba(218, 248, 255, ${lerp(0.06, 0.12, hover)})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.min(w * 0.42, 110), y);
    ctx.lineTo(x, y + Math.min(h * 0.85, 72));
    ctx.closePath();
    ctx.fill();

    // 4. Diagonal glacial light shimmer sweep (on hover or periodic CTA glint).
    const shimmerPos = opts.shimmerPos ?? (hover > 0.02 ? hover * 1.15 - 0.15 : -1);
    if (shimmerPos >= -0.2 && shimmerPos <= 1.2) {
      const sx = lerp(x - w * 0.35, x + w * 1.35, shimmerPos);
      const sw = Math.max(36, w * 0.24);
      const sg = ctx.createLinearGradient(sx - sw, y, sx + sw, y + h * 0.6);
      sg.addColorStop(0, 'rgba(224, 250, 255, 0)');
      sg.addColorStop(0.5, `rgba(232, 252, 255, ${tint === 'rubyIce' ? 0.24 : 0.20})`);
      sg.addColorStop(1, 'rgba(224, 250, 255, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x, y, w, h);
    }

    // 5. Recessed inner beveled crystal wireframe (gives genuine carved-ice wall depth!).
    if (w >= 90 && h >= 30) {
      const inset = 2.5;
      this.chamferPath(
        ctx,
        x + inset,
        y + inset,
        w - inset * 2,
        h - inset * 2,
        Math.max(2, cTL - 1.5),
        Math.max(2, cTR - 1.5),
        Math.max(2, cBR - 1.5),
        Math.max(2, cBL - 1.5),
      );
      ctx.strokeStyle = `rgba(186, 236, 255, ${lerp(0.11, 0.22, hover)})`;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    ctx.restore(); // end clip

    // 6. Physical 3D Cut-Ice Bevel Rim Lighting:
    //    Lower-right shadow rim first, then luminous frost-white upper-left sunlit crystal edge!
    const maxC = Math.min(w * 0.45, h * 0.45);
    const tl = Math.min(cTL, maxC);
    const tr = Math.min(cTR, maxC);
    const br = Math.min(cBR, maxC);
    const bl = Math.min(cBL, maxC);

    // Base arctic border all around.
    this.chamferPath(ctx, x, y, w, h, tl, tr, br, bl);
    ctx.strokeStyle =
      opts.borderColor ||
      (tint === 'goldIce' || active
        ? `rgba(246, 214, 142, ${lerp(0.65, 0.95, hover)})`
        : tint === 'rubyIce'
          ? `rgba(255, 198, 206, ${lerp(0.45, 0.82, hover)})`
          : `rgba(88, 158, 202, ${lerp(0.44, 0.78, hover)})`);
    ctx.lineWidth = opts.borderWidth ?? 1.25;
    ctx.stroke();

    // Sunlit upper-left frost-white specular crystal bevel!
    ctx.beginPath();
    ctx.moveTo(x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.lineTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr > 0) ctx.lineTo(x + w, y + tr);
    ctx.strokeStyle =
      tint === 'goldIce'
        ? `rgba(255, 240, 195, ${lerp(0.72, 0.96, hover)})`
        : `rgba(222, 248, 255, ${lerp(0.58, 0.94, hover)})`;
    ctx.lineWidth = lerp(1.25, 1.85, hover);
    ctx.stroke();

    // Deep icy shadow along bottom-right chamfer.
    ctx.beginPath();
    ctx.moveTo(x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.lineTo(x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    ctx.strokeStyle = 'rgba(18, 52, 82, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  drawTrackedText(ctx, text, x, y, tracking = 2.0) {
    let cursor = x;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      ctx.fillText(ch, cursor, y);
      cursor += ctx.measureText(ch).width + tracking;
    }
  }

  updateTransitions(state, dt) {
    const phase = state.phase || 'title';
    const isTitle = phase === 'title';
    const isActivePlay = phase === 'aim' || phase === 'power' || phase === 'sliding' || phase === 'settling';
    const isAimOrPower = (phase === 'aim' || phase === 'power') && !state.showScoreboard && !state.showHelp;
    const isPower = phase === 'power';

    const modalKey = state.showHelp
      ? 'help'
      : phase === 'endSummary'
        ? `end_${state.currentEnd}`
        : phase === 'matchOver'
          ? 'matchOver'
          : state.showScoreboard
            ? 'pause'
            : '';

    this.animClock = state.elapsedTime ?? (this.animClock + Math.max(0, dt));

    const scoreSum = (state.totals?.[0] ?? 0) + (state.totals?.[1] ?? 0);
    if (dt > 0 && scoreSum > this.lastScoreSum) {
      this.scorePopT = 1.0;
    }
    this.lastScoreSum = scoreSum;

    const targetEndsT = state.totalEnds === 8 ? 1 : 0;

    if (dt <= 0) {
      this.titleT = isTitle ? 1 : 0;
      this.scorebugT = isActivePlay ? 1 : 0;
      this.aimPillT = isAimOrPower ? 1 : 0;
      this.chargeUiT = isPower ? 1 : 0;
      this.modalT = modalKey ? 1 : 0;
      this.caliperRevealT = 1;
      this.endsToggleT = targetEndsT;
      this.scorePopT = 0;
      this.lastModalKey = modalKey;
      this.exitingModalKind = '';
      this.exitingModalState = null;
      return;
    }

    // 1. Title fade/slide-left (0.38s crisp exit, 0.45s return).
    this.titleT = approach(this.titleT, isTitle ? 1 : 0, isTitle ? 2.2 : 2.65, dt);

    // 2. Top Broadcast Chronometer slides down right as camera pull-back settles (>= 52%).
    const camReady = !state.cameraTransitioning || (state.cameraTransitionProgress ?? 1) >= 0.52;
    this.scorebugT = approach(this.scorebugT, isActivePlay && camReady ? 1 : 0, 2.6, dt);

    // 3. Bottom Aim / Charge crystal bar fades smoothly in during aim/power and vanishes on release!
    const pillTarget = isAimOrPower && camReady ? 1 : 0;
    this.aimPillT = approach(this.aimPillT, pillTarget, pillTarget > 0 ? 4.2 : 5.4, dt);
    this.chargeUiT = approach(this.chargeUiT, isPower ? 1 : 0, 5.8, dt);

    // 4. Segmented ends toggle indicator.
    this.endsToggleT = approach(this.endsToggleT, targetEndsT, 8.0, dt);

    // 5. Modal slide-up/down + smooth 0.35s dissolve exit when swooping out of endCloseup!
    if (modalKey !== this.lastModalKey) {
      if (modalKey) {
        this.modalT = 0;
        this.exitingModalKind = '';
        this.exitingModalState = null;
        if (modalKey.startsWith('end_') || modalKey === 'matchOver') {
          this.caliperRevealT = 0;
        }
      } else if (this.lastModalKey && (this.lastModalKey.startsWith('end_') || this.lastModalKey === 'matchOver')) {
        // Preserve snapshot cleanly so End Slab glides away over 0.35s while camera pulls back!
        this.exitingModalKind = this.lastModalKey === 'matchOver' ? 'matchOver' : 'endSummary';
      }
      this.lastModalKey = modalKey;
    }

    if (modalKey) {
      const endCamReady =
        !(phase === 'endSummary' || phase === 'matchOver') ||
        !state.cameraTransitioning ||
        (state.cameraTransitionProgress ?? 1) >= 0.32;
      this.modalT = approach(this.modalT, endCamReady ? 1 : 0, 3.4, dt);
    } else {
      // Smooth 0.35s exit dissolve!
      this.modalT = approach(this.modalT, 0, 2.9, dt);
      if (this.modalT <= 0.01) {
        this.exitingModalKind = '';
        this.exitingModalState = null;
      }
    }

    if (phase === 'endSummary' || phase === 'matchOver' || state.showLiveCalipers) {
      this.caliperRevealT = Math.min(1, this.caliperRevealT + dt * 1.45);
    } else {
      this.caliperRevealT = 0;
    }

    if (this.scorePopT > 0) {
      this.scorePopT = Math.max(0, this.scorePopT - dt * 1.8);
    }
  }

  render(ctx, state, dt = 0) {
    this.hitRegions = [];
    this.uiRects = [];

    // Snapshot End/Match state before transition clears it so exit dissolve stays crisp.
    if (state.phase === 'endSummary' || state.phase === 'matchOver') {
      this.exitingModalState = {
        phase: state.phase,
        currentEnd: state.currentEnd,
        totalEnds: state.totalEnds,
        hammerTeam: state.hammerTeam,
        endScores: state.endScores.map((r) => [...r]),
        totals: [...state.totals],
        lastEndResult: state.lastEndResult,
        cameraMode: state.cameraMode,
        muted: state.muted,
      };
    }

    this.updateTransitions(state, dt);
    const phase = state.phase || 'title';

    // 1. Outward 3D-projected faceted ice-crystal cm tags around the macro House.
    if ((phase === 'endSummary' || phase === 'matchOver' || state.showLiveCalipers) && state.projectToScreen) {
      this.drawHouseMeasurementLabels(ctx, state);
    }

    // 2. Ultra-slim chamfered glacial-ice Broadcast Chronometer (<1.4% viewport).
    if (this.scorebugT > 0.01 && (phase === 'aim' || phase === 'power' || phase === 'sliding' || phase === 'settling')) {
      this.drawBroadcastScorebug(ctx, state, dt);
    }

    // 3. Morphing beveled ice-crystal Aim / Charge bar (hidden completely on release!).
    if (this.aimPillT > 0.01 && !state.showScoreboard && !state.showHelp) {
      this.drawMorphedBottomPill(ctx, state, dt);
    }

    // 4. Carved ice toast callouts.
    if (state.bannerMessage && state.bannerTimer > 0 && phase !== 'title' && this.titleT < 0.25) {
      this.drawTransientBanner(ctx, state.bannerMessage, state.bannerTimer);
    }

    // 5. Open Swiss-Nordic Editorial Title Screen with chiseled ice controls.
    if (this.titleT > 0.01) {
      this.drawTitleOverlay(ctx, state, dt);
    }

    // 6. Grand Chiseled Glacier Scoreboard Slabs (with smooth 0.35s dissolve exit!).
    if (phase === 'endSummary') {
      this.drawEndSummaryOverlay(ctx, state, dt, true);
    } else if (phase === 'matchOver') {
      this.drawMatchOverOverlay(ctx, state, dt, true);
    } else if (state.showScoreboard) {
      this.drawPauseScoreboardOverlay(ctx, state, dt);
    } else if (this.modalT > 0.01 && this.exitingModalState) {
      if (this.exitingModalKind === 'matchOver') {
        this.drawMatchOverOverlay(ctx, this.exitingModalState, dt, false);
      } else if (this.exitingModalKind === 'endSummary') {
        this.drawEndSummaryOverlay(ctx, this.exitingModalState, dt, false);
      }
    }

    if (state.showHelp) {
      this.drawHelpOverlay(ctx, state, dt);
    }
  }

  /**
   * Ultra-slim chamfered glacial-ice Broadcast Chronometer at top-center (376 x 32 px = 1.30% viewport).
   */
  drawBroadcastScorebug(ctx, state, dt) {
    const t = easeOutCubic(this.scorebugT);
    const hover = this.getHover('toggleScoreboard', state, dt);
    const w = 376;
    const h = 32;
    const x = Math.round((CANVAS_WIDTH - w) * 0.5);
    const y = Math.round(lerp(-38, 10, t));

    if (this.scorebugT > 0.7) {
      this.registerButton('toggleScoreboard', x, y, w, h);
    }

    ctx.save();
    ctx.globalAlpha = t;

    this.drawIceSlab(ctx, x, y, w, h, {
      cutTL: 10,
      cutTR: 10,
      cutBR: 10,
      cutBL: 10,
      tint: 'glacierDeep',
      hover,
      texOffX: 40,
      texOffY: 24,
      shadowBlur: 14,
      shadowOffsetY: 5,
    });

    const midY = y + h * 0.5 + 0.5;
    ctx.textBaseline = 'middle';

    // Segment 1: END X/Y
    ctx.fillStyle = '#f6d88c';
    ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`END ${state.currentEnd}/${state.totalEnds}`, x + 44, midY);

    // Chiseled angled icy divider 1
    ctx.strokeStyle = 'rgba(186, 232, 255, 0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 86, y + 6);
    ctx.lineTo(x + 82, y + h - 6);
    ctx.stroke();

    // Segment 2: Faceted Team Gems + Etched Numerals + Chiseled HMR Shard
    const crimson = TEAMS[TEAM_CRIMSON];
    const amber = TEAMS[TEAM_AMBER];
    const cScore = state.totals[TEAM_CRIMSON] ?? 0;
    const aScore = state.totals[TEAM_AMBER] ?? 0;
    const cHammer = state.hammerTeam === TEAM_CRIMSON;
    const aHammer = state.hammerTeam === TEAM_AMBER;
    const cTurn = state.deliveringTeam === TEAM_CRIMSON;
    const aTurn = state.deliveringTeam === TEAM_AMBER;

    if (cHammer) {
      this.drawMiniHammer(ctx, x + 91, y + 8.5);
    }

    // Faceted diamond team emblem (Crimson)
    this.drawTeamCrystalPip(ctx, x + 141, midY - 0.5, 5.8, crimson.primary, cTurn);

    const popScale = 1 + 0.20 * Math.sin(this.scorePopT * Math.PI);
    ctx.save();
    ctx.translate(x + 181, midY);
    ctx.scale(popScale, popScale);
    ctx.fillStyle = this.scorePopT > 0.1 ? '#f8dc92' : '#f4fbff';
    ctx.font = '800 14.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(cScore), -18, 0);
    ctx.fillStyle = '#7da9c7';
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('–', 0, -0.5);
    ctx.fillStyle = this.scorePopT > 0.1 ? '#f8dc92' : '#f4fbff';
    ctx.font = '800 14.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(aScore), 18, 0);
    ctx.restore();

    // Faceted diamond team emblem (Amber)
    this.drawTeamCrystalPip(ctx, x + 221, midY - 0.5, 5.8, amber.primary, aTurn);

    if (aHammer) {
      this.drawMiniHammer(ctx, x + 233, y + 8.5);
    }

    // Chiseled angled icy divider 2
    ctx.strokeStyle = 'rgba(186, 232, 255, 0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 283, y + 6);
    ctx.lineTo(x + 279, y + h - 6);
    ctx.stroke();

    // Segment 3: 2-row angular faceted diamond stone pips!
    const perTeam = state.stonesPerTeam || 6;
    const pipStartX = x + 295;
    const pipStep = 11.5;
    for (let tm = 0; tm < 2; tm += 1) {
      const rem = state.stonesRemaining[tm] ?? 0;
      const py = y + (tm === 0 ? 11.5 : 20.5);
      const col = TEAMS[tm].primary;
      for (let s = 0; s < perTeam; s += 1) {
        const px = pipStartX + s * pipStep;
        this.drawDiamondPip(ctx, px, py, 3.2, s < rem ? col : 'rgba(148, 184, 212, 0.20)');
      }
    }

    // Glowing crystalline SWEEPING shard beside chronometer ONLY when sweeping!
    if (state.phase === 'sliding' && (state.sweepIntensity || 0) > 0.1) {
      const sx = x + w + 8;
      const sy = y + 4;
      const sw = 80;
      const sh = 24;
      this.drawIceSlab(ctx, sx, sy, sw, sh, {
        cut: 7,
        tint: 'cyanIce',
        borderColor: '#7dd3fc',
        texOffX: 120,
        texOffY: 80,
      });
      ctx.fillStyle = '#e8faff';
      ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SWEEPING', sx + sw * 0.5, sy + sh * 0.5 + 0.5);
    }

    ctx.restore();
  }

  drawDiamondPip(ctx, cx, cy, r, fill) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  drawTeamCrystalPip(ctx, cx, cy, r, fill, activeTurn) {
    if (activeTurn) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 2.6);
      ctx.lineTo(cx + r + 2.6, cy);
      ctx.lineTo(cx, cy + r + 2.6);
      ctx.lineTo(cx - r - 2.6, cy);
      ctx.closePath();
      ctx.strokeStyle = '#e6f8ff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    this.drawDiamondPip(ctx, cx, cy, r, fill);
    // Tiny specular top facet glint on crystal pip.
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.55, cy - r * 0.15);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx - r * 0.55, cy - r * 0.15);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fill();
  }

  /**
   * Morphing beveled ice-crystal Aim / Charge bar at bottom-center (hides completely on delivery!).
   */
  drawMorphedBottomPill(ctx, state, dt) {
    const showT = easeOutCubic(this.aimPillT);
    const morphT = easeInOutCubic(this.chargeUiT);

    const w = Math.round(lerp(384, 422, morphT));
    const h = Math.round(lerp(28, 46, morphT));
    const x = Math.round((CANVAS_WIDTH - w) * 0.5);
    const y = Math.round(CANVAS_HEIGHT - h - 10 + (1 - showT) * 18);

    if (this.aimPillT > 0.5) {
      this.registerUiRect(x, y, w, h);
    }

    const power = clamp(state.chargePower ?? state.aimPower ?? 0, 0, 1);
    const zone = this.getWeightZone(power);
    const outActive = (state.aimSpin ?? 1) < 0;

    ctx.save();
    ctx.globalAlpha = showT;

    this.drawIceSlab(ctx, x, y, w, h, {
      cut: 9,
      tint: 'glacierDeep',
      borderColor: morphT > 0.35 ? (zone.color || COLORS.brassBright) : 'rgba(176, 224, 248, 0.45)',
      borderWidth: lerp(1.15, 1.5, morphT),
      texOffX: 90,
      texOffY: 140,
      shadowBlur: 12,
      shadowOffsetY: 4,
    });

    // Layer A: Aim Micro-Bar content.
    if (morphT < 0.92) {
      ctx.save();
      ctx.globalAlpha = showT * (1 - morphT);
      const midY = y + h * 0.5 + 0.5;
      ctx.textBaseline = 'middle';

      const spinId = outActive ? 'spinIn' : 'spinOut';
      const spinHover = this.getHover(spinId, state, dt);
      if (morphT < 0.4 && this.aimPillT > 0.6) {
        this.registerButton(spinId, x + 6, y + 2, 114, h - 4);
      }
      ctx.fillStyle = spinHover > 0.1 ? '#ffffff' : (outActive ? '#fbbf24' : '#56ccf2');
      ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(outActive ? '↺ OUT [Q/E]' : '↻ IN [Q/E]', x + 63, midY);

      ctx.fillStyle = 'rgba(176, 220, 244, 0.45)';
      ctx.fillText('◆', x + 125, midY);

      ctx.fillStyle = '#e8f6ff';
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Hold Click / Space to Charge', x + 216, midY);

      ctx.fillStyle = 'rgba(176, 220, 244, 0.45)';
      ctx.fillText('◆', x + 306, midY);

      const camHover = this.getHover('cameraMode', state, dt);
      if (morphT < 0.4 && this.aimPillT > 0.6) {
        this.registerButton('cameraMode', x + 312, y + 2, 66, h - 4);
      }
      const isTop = state.cameraMode === 'overhead';
      ctx.fillStyle = camHover > 0.1 ? '#ffffff' : (isTop ? '#7dd3fc' : '#d8eefc');
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(isTop ? '[V] TOP' : '[V] 2.5D', x + 345, midY);
      ctx.restore();
    }

    // Layer B: Live Chiseled Ice-Crystal Charge Weight Gauge.
    if (morphT > 0.08) {
      ctx.save();
      ctx.globalAlpha = showT * morphT;
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      ctx.fillStyle = outActive ? '#fbbf24' : '#56ccf2';
      ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(outActive ? '↺ OUT-TURN' : '↻ IN-TURN', x + 14, y + 12.5);

      ctx.textAlign = 'center';
      ctx.fillStyle = zone.color || COLORS.brassBright;
      ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`CHARGING · ${zone.label}`, x + w * 0.5, y + 12.5);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#f5fcff';
      ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${Math.round(power * 100)}%`, x + w - 14, y + 12.5);

      // Chamfered recessed ice track.
      const barX = x + 14;
      const barY = y + 23;
      const barW = w - 28;
      const barH = 14;

      ctx.save();
      this.chamferPath(ctx, barX, barY, barW, barH, 4);
      ctx.clip();

      ctx.fillStyle = 'rgba(5, 14, 24, 0.85)';
      ctx.fillRect(barX, barY, barW, barH);

      for (let i = 0; i < WEIGHT_ZONES.length; i += 1) {
        const z = WEIGHT_ZONES[i];
        const zx = barX + z.min * barW;
        const zw = (z.max - z.min) * barW;
        const isActiveZone = z.id === zone.id;
        ctx.fillStyle = z.color;
        ctx.globalAlpha = showT * morphT * (isActiveZone ? 0.34 : 0.16);
        ctx.fillRect(zx, barY, zw, barH);
        ctx.globalAlpha = showT * morphT;

        if (i > 0) {
          ctx.strokeStyle = 'rgba(186, 234, 255, 0.42)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(zx, barY);
          ctx.lineTo(zx, barY + barH);
          ctx.stroke();
        }

        ctx.fillStyle = isActiveZone ? '#ffffff' : 'rgba(218, 242, 255, 0.78)';
        ctx.font = isActiveZone ? '800 8px "Segoe UI", system-ui, sans-serif' : '700 7.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(z.label, zx + zw * 0.5, barY + barH * 0.5 + 0.5);
      }

      // Crystalline frost-to-gold-to-ruby luminous fill!
      const fillW = Math.max(3, power * barW);
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0.0, 'rgba(103, 232, 249, 0.72)');
      grad.addColorStop(0.35, 'rgba(69, 207, 160, 0.76)');
      grad.addColorStop(0.55, 'rgba(246, 210, 120, 0.84)');
      grad.addColorStop(1.0, 'rgba(232, 72, 88, 0.90)');
      ctx.fillStyle = grad;
      ctx.fillRect(barX, barY, fillW, barH);

      // Top ice gloss streak on track.
      ctx.fillStyle = 'rgba(240, 252, 255, 0.24)';
      ctx.fillRect(barX, barY, fillW, 3.5);
      ctx.restore();

      // Etched crystal track border.
      this.chamferPath(ctx, barX, barY, barW, barH, 4);
      ctx.strokeStyle = 'rgba(186, 234, 255, 0.42)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Diamond-faceted ice needle!
      const nx = barX + power * barW;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(nx, barY - 3);
      ctx.lineTo(nx + 3.5, barY + barH * 0.5);
      ctx.lineTo(nx, barY + barH + 3);
      ctx.lineTo(nx - 3.5, barY + barH * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Open Swiss-Nordic Editorial Title Screen with carved glacial ice-crystal controls
   * over a seamless atmospheric left scrim (ZERO plastic pills, ZERO heavy box!).
   */
  drawTitleOverlay(ctx, state, dt) {
    const t = easeOutCubic(this.titleT);
    const slideX = Math.round((1 - t) * -52);

    ctx.save();
    ctx.globalAlpha = t;

    // 1. Seamless atmospheric left-to-transparent scrim (reaches alpha=0 well before fill edge!).
    const scrim = ctx.createLinearGradient(0, 0, 640, 0);
    scrim.addColorStop(0.0, 'rgba(6, 13, 24, 0.84)');
    scrim.addColorStop(0.42, 'rgba(7, 15, 27, 0.62)');
    scrim.addColorStop(0.74, 'rgba(8, 16, 29, 0.24)');
    scrim.addColorStop(1.0, 'rgba(8, 16, 29, 0.0)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, 720, CANVAS_HEIGHT);

    // Seamless radial bottom-left whisper scrim (zero vertical cutoff over bright ice!).
    const footScrim = ctx.createRadialGradient(210, CANVAS_HEIGHT + 16, 20, 260, CANVAS_HEIGHT + 16, 420);
    footScrim.addColorStop(0.0, 'rgba(6, 13, 24, 0.56)');
    footScrim.addColorStop(0.55, 'rgba(6, 13, 24, 0.24)');
    footScrim.addColorStop(1.0, 'rgba(6, 13, 24, 0.0)');
    ctx.fillStyle = footScrim;
    ctx.fillRect(0, CANVAS_HEIGHT - 420, 720, 420);

    const x = 58 + slideX;
    const baseY = 128;

    if (this.titleT > 0.5) {
      this.registerUiRect(0, 0, 440, CANVAS_HEIGHT);
    }

    // 2. Diamond crystal motif + tracked champagne-brass eyebrow.
    this.drawDiamondPip(ctx, x + 5, baseY + 1, 4.5, '#e8c474');
    ctx.fillStyle = 'rgba(232, 196, 116, 0.65)';
    ctx.fillRect(x + 16, baseY, 22, 1.8);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e8c474';
    ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
    this.drawTrackedText(ctx, 'ALPINE CURLING CLUB · SHEET 04', x + 46, baseY + 1.5, 1.8);

    // 3. Bold editorial stacked display wordmark: BOREALIS / RINK
    ctx.save();
    ctx.shadowColor = 'rgba(4, 10, 18, 0.68)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;

    ctx.fillStyle = '#f8fdff';
    ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('BOREALIS', x - 2, baseY + 62);

    const goldGrad = ctx.createLinearGradient(x, baseY + 90, x + 220, baseY + 132);
    goldGrad.addColorStop(0, '#fae09e');
    goldGrad.addColorStop(1, '#d9a44b');
    ctx.fillStyle = goldGrad;
    ctx.font = '800 50px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('RINK', x - 1, baseY + 114);
    ctx.restore();

    // 4. Clean subtitle + frosted ice hairline divider.
    ctx.fillStyle = '#cbe7fa';
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('3D Tactical Curling', x, baseY + 160);

    ctx.fillStyle = 'rgba(232, 196, 116, 0.88)';
    ctx.font = '700 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('◆  5-ROCK FGZ  ◆  REAL CURL', x + 144, baseY + 160.5);

    const ruleGrad = ctx.createLinearGradient(x, 0, x + 340, 0);
    ruleGrad.addColorStop(0, 'rgba(196, 238, 255, 0.65)');
    ruleGrad.addColorStop(0.6, 'rgba(232, 196, 116, 0.35)');
    ruleGrad.addColorStop(1, 'rgba(232, 196, 116, 0.0)');
    ctx.fillStyle = ruleGrad;
    ctx.fillRect(x, baseY + 186, 340, 1.2);

    // 5. Chiseled Ice-Cut Match Length Block (4 ENDS | 8 ENDS) + Ice-Shard SFX / RULES!
    const rowY = baseY + 210;
    const segW = 186;
    const segH = 34;

    this.drawIceSlab(ctx, x, rowY, segW, segH, {
      cut: 8,
      tint: 'glacierDeep',
      texOffX: 16,
      texOffY: 64,
    });

    // Sliding carved champagne-frost crystal thumb!
    const thumbX = x + 3 + easeInOutCubic(this.endsToggleT) * (segW * 0.5 - 3);
    this.drawIceSlab(ctx, thumbX, rowY + 3, segW * 0.5 - 3, segH - 6, {
      cut: 6,
      tint: 'goldIce',
      active: true,
      texOffX: 90,
      texOffY: 32,
    });

    const h4 = this.getHover('ends4', state, dt);
    const h8 = this.getHover('ends8', state, dt);
    if (this.titleT > 0.6) {
      this.registerButton('ends4', x, rowY, segW * 0.5, segH);
      this.registerButton('ends8', x + segW * 0.5, rowY, segW * 0.5, segH);
    }

    ctx.textAlign = 'center';
    ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = state.totalEnds === 4 ? '#ffffff' : (h4 > 0.1 ? '#e2f4ff' : '#96bad4');
    ctx.fillText('4 ENDS', x + segW * 0.25, rowY + segH * 0.5 + 0.5);
    ctx.fillStyle = state.totalEnds === 8 ? '#ffffff' : (h8 > 0.1 ? '#e2f4ff' : '#96bad4');
    ctx.fillText('8 ENDS', x + segW * 0.75, rowY + segH * 0.5 + 0.5);

    // Chiseled ice-shard SFX & RULES chips.
    this.drawIceShardChip(ctx, state, dt, 'mute', x + segW + 10, rowY, 70, segH, state.muted ? 'SFX OFF' : 'SFX ON', this.titleT > 0.6);
    this.drawIceShardChip(ctx, state, dt, 'help', x + segW + 88, rowY, 66, segH, 'RULES', this.titleT > 0.6);

    // 6. Grand Ruby-Glazed Carved-Ice Primary CTA: PLAY vs AI SKIP
    const ctaW = 340;
    const ctaY = baseY + 266;
    this.drawHeroIceCta(ctx, state, dt, 'startAi', x, ctaY, ctaW, 56, 'PLAY vs AI SKIP', 'Crimson vs Amber AI', this.titleT > 0.6);

    // 7. Frosted Glacier Carved-Ice Secondary Slab: 2P LOCAL
    this.drawSecondaryIceSlab(ctx, state, dt, 'startLocal', x, ctaY + 70, ctaW, 46, '2P LOCAL', 'Pass & Play', this.titleT > 0.6);

    // 8. Whisper control hint along bottom-left.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(212, 236, 252, 0.80)';
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Aim with cursor · Hold Click / Space to charge & sweep · Q/E Spin · V Cam', x, CANVAS_HEIGHT - 30);

    ctx.restore();
  }

  drawHeroIceCta(ctx, state, dt, id, x, y, w, h, title, sub, interactive) {
    const hover = this.getHover(id, state, dt);
    const pressed = this.isPressed(id, state);
    if (interactive) this.registerButton(id, x, y, w, h);

    const liftY = -2.2 * hover + (pressed ? 1.5 : 0);
    const scale = pressed ? 0.985 : 1 + 0.008 * hover;
    const idleSheen = ((this.animClock * 0.30) % 1.85);
    const shimmerPos = hover > 0.05 ? hover * 1.1 : (idleSheen < 1.0 ? idleSheen : -1);

    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.5 + liftY);
    ctx.scale(scale, scale);

    this.drawIceSlab(ctx, -w * 0.5, -h * 0.5, w, h, {
      cutTL: 13,
      cutBR: 13,
      cutTR: 5,
      cutBL: 5,
      tint: 'rubyIce',
      hover,
      shimmerPos,
      texOffX: 52,
      texOffY: 112,
      shadowBlur: lerp(16, 26, hover),
      shadowOffsetY: lerp(6, 10, hover),
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 14.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, -w * 0.5 + 22, -7);

    ctx.fillStyle = 'rgba(255, 236, 240, 0.86)';
    ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(sub, -w * 0.5 + 22, 11);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('→', w * 0.5 - 20 + hover * 4, 0);

    ctx.restore();
  }

  drawSecondaryIceSlab(ctx, state, dt, id, x, y, w, h, title, sub, interactive) {
    const hover = this.getHover(id, state, dt);
    const pressed = this.isPressed(id, state);
    if (interactive) this.registerButton(id, x, y, w, h);

    const liftY = -1.6 * hover + (pressed ? 1.2 : 0);
    const scale = pressed ? 0.985 : 1 + 0.005 * hover;

    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.5 + liftY);
    ctx.scale(scale, scale);

    this.drawIceSlab(ctx, -w * 0.5, -h * 0.5, w, h, {
      cutTL: 10,
      cutBR: 10,
      cutTR: 4,
      cutBL: 4,
      tint: 'glacier',
      hover,
      texOffX: 145,
      texOffY: 70,
      shadowBlur: 12,
      shadowOffsetY: 5,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2faff';
    ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, -w * 0.5 + 22, 0.5);

    ctx.textAlign = 'right';
    ctx.fillStyle = hover > 0.1 ? '#c8ebff' : '#96c0dd';
    ctx.font = '600 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(sub, w * 0.5 - 20, 0.5);

    ctx.restore();
  }

  drawIceShardChip(ctx, state, dt, id, x, y, w, h, label, interactive) {
    const hover = this.getHover(id, state, dt);
    const pressed = this.isPressed(id, state);
    if (interactive) this.registerButton(id, x, y, w, h);

    const liftY = -1.2 * hover + (pressed ? 1 : 0);

    ctx.save();
    ctx.translate(0, liftY);
    this.drawIceSlab(ctx, x, y, w, h, {
      cut: 7,
      tint: 'glacier',
      hover,
      texOffX: 20 + x * 0.4,
      texOffY: 160,
    });

    ctx.fillStyle = hover > 0.1 ? '#ffffff' : '#d6eefc';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5);
    ctx.restore();
  }

  drawMiniHammer(ctx, x, y) {
    ctx.save();
    this.drawIceSlab(ctx, x, y, 36, 15, {
      cut: 4,
      tint: 'goldIce',
      active: true,
      borderWidth: 0.9,
      texOffX: 12,
      texOffY: 12,
    });
    ctx.fillStyle = '#fae09e';
    ctx.font = '800 8.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HMR', x + 18, y + 8);
    ctx.restore();
  }

  drawHammerBadge(ctx, x, y) {
    ctx.save();
    this.drawIceSlab(ctx, x, y, 42, 16, {
      cut: 4,
      tint: 'goldIce',
      active: true,
      borderWidth: 1,
      texOffX: 24,
      texOffY: 24,
    });

    ctx.strokeStyle = '#fae09e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 6.5, y + 12);
    ctx.lineTo(x + 12.5, y + 6);
    ctx.stroke();
    ctx.fillStyle = '#fae09e';
    ctx.fillRect(x + 9.5, y + 3.5, 6, 3.2);

    ctx.font = '800 8.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HMR', x + 18.5, y + 8.5);
    ctx.restore();
  }

  drawEndScoreGrid(ctx, state, x, y, w) {
    const endsCount = state.totalEnds || 4;
    const h = 74;
    const nameW = 148;
    const totW = 52;
    const cellW = Math.floor((w - nameW - totW - 14) / endsCount);

    ctx.save();
    // Recessed carved frost table box.
    this.chamferPath(ctx, x, y, w, h, 8, 8, 8, 8);
    ctx.fillStyle = 'rgba(5, 14, 24, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(176, 224, 248, 0.32)';
    ctx.lineWidth = 1.05;
    ctx.stroke();

    // Subtle horizontal etched frost hairline under header.
    ctx.strokeStyle = 'rgba(176, 224, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 21);
    ctx.lineTo(x + w - 10, y + 21);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let e = 0; e < endsCount; e += 1) {
      const cx = x + nameW + e * cellW + cellW * 0.5;
      const isCurr = e + 1 === state.currentEnd;
      if (isCurr) {
        ctx.fillStyle = 'rgba(232, 196, 116, 0.13)';
        ctx.fillRect(x + nameW + e * cellW + 2, y + 3, cellW - 4, h - 6);
        ctx.fillStyle = '#fae09e';
      } else {
        ctx.fillStyle = '#8db4cf';
      }
      ctx.fillText(`E${e + 1}`, cx, y + 12);
    }
    const totX = x + nameW + endsCount * cellW + 6;
    ctx.fillStyle = '#fae09e';
    ctx.fillText('TOT', totX + (totW - 6) * 0.5, y + 12);

    for (let tm = 0; tm < 2; tm += 1) {
      const team = TEAMS[tm];
      const rowY = y + 25 + tm * 23;
      const hasHammer = state.hammerTeam === tm;

      this.drawTeamCrystalPip(ctx, x + 17, rowY + 8.5, 5.5, team.primary, false);

      ctx.fillStyle = '#f4fbff';
      ctx.font = '800 11.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(team.name, x + 29, rowY + 9);

      if (hasHammer) {
        this.drawHammerBadge(ctx, x + 98, rowY + 0.5);
      }

      ctx.textAlign = 'center';
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      for (let e = 0; e < endsCount; e += 1) {
        const cx = x + nameW + e * cellW + cellW * 0.5;
        const val = state.endScores[tm]?.[e] ?? null;
        ctx.fillStyle = val === null ? '#4a657d' : val > 0 ? '#ffffff' : '#95b2c9';
        ctx.fillText(val === null ? '·' : String(val), cx, rowY + 9);
      }

      this.chamferPath(ctx, totX, rowY - 1, totW - 6, 19, 4);
      ctx.fillStyle = 'rgba(186, 232, 255, 0.08)';
      ctx.fill();
      ctx.fillStyle = '#fae09e';
      ctx.font = '800 13.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(state.totals[tm] ?? 0), totX + (totW - 6) * 0.5, rowY + 9);
    }

    ctx.restore();
    return h;
  }

  /**
   * Outward radial measurement callout badges around the macro 3D House —
   * styled as faceted ice-crystal cm tags (ZERO plastic pills!).
   */
  drawHouseMeasurementLabels(ctx, state) {
    const hs = state.houseSummary;
    if (!hs || !Array.isArray(hs.inHouse) || hs.inHouse.length === 0) return;

    const btnProj = state.projectToScreen(SHEET.teeX, 0.04, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    if (!btnProj) return;

    const scoringSet = new Set(hs.scoringStoneIds || []);
    const entries = hs.inHouse.slice(0, 4);
    const placed = [];

    ctx.save();
    for (let i = 0; i < entries.length; i += 1) {
      const reveal = easeOutCubic(clamp((this.caliperRevealT - i * 0.14) / 0.45, 0, 1));
      if (reveal <= 0.01) continue;

      const item = entries[i];
      const stone = item.stone || item;
      if (!stone) continue;
      const isScoring = scoringSet.has(stone.id);
      const sz = getStoneZ(stone);
      const p = state.projectToScreen(stone.x, 0.14, sz, CANVAS_WIDTH, CANVAS_HEIGHT);
      if (!p) continue;

      let dx = p.x - btnProj.x;
      let dy = p.y - btnProj.y;
      const len = Math.hypot(dx, dy);
      if (len < 6) {
        dx = i % 2 === 0 ? 1 : -1;
        dy = -0.8;
      } else {
        dx /= len;
        dy /= len;
      }

      const distPx = isScoring ? 76 : 62;
      let lx = Math.max(544, Math.min(CANVAS_WIDTH - 96, p.x + dx * distPx));
      let ly = Math.max(36, Math.min(CANVAS_HEIGHT - 36, p.y + dy * distPx));

      for (const prev of placed) {
        if (Math.abs(lx - prev.x) < 96 && Math.abs(ly - prev.y) < 28) {
          ly = prev.y + (ly >= prev.y ? 30 : -30);
          ly = Math.max(36, Math.min(CANVAS_HEIGHT - 36, ly));
        }
      }
      placed.push({ x: lx, y: ly });

      const curLx = lerp(p.x, lx, reveal);
      const curLy = lerp(p.y, ly, reveal);

      const team = TEAMS[stone.team] || TEAMS[0];
      const cm = Math.round(item.dist * 100);
      const badgeText = isScoring ? `#${i + 1} · ${cm}cm` : `${cm}cm`;

      ctx.save();
      ctx.globalAlpha = reveal;

      // Crisp etched leader line + diamond anchor pin.
      ctx.strokeStyle = isScoring ? '#fae09e' : 'rgba(206, 236, 255, 0.72)';
      ctx.lineWidth = isScoring ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(curLx, curLy);
      ctx.stroke();

      this.drawDiamondPip(ctx, p.x, p.y, 4.2, isScoring ? '#fae09e' : '#e6f6ff');

      // Faceted ice-crystal cm tag!
      const bw = isScoring ? 88 : 60;
      const bh = 23;
      this.drawIceSlab(ctx, curLx - bw * 0.5, curLy - bh * 0.5, bw, bh, {
        cut: 6,
        tint: isScoring ? 'glacierDeep' : 'glacier',
        borderColor: isScoring ? '#fae09e' : team.primary,
        borderWidth: isScoring ? 1.5 : 1.15,
        texOffX: 40 + i * 35,
        texOffY: 40 + i * 25,
      });

      ctx.fillStyle = isScoring ? '#fae09e' : '#ebf7ff';
      ctx.font = isScoring ? '800 10.5px "Segoe UI", system-ui, sans-serif' : '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, curLx, curLy + 0.5);
      ctx.restore();
    }
    ctx.restore();
  }

  drawUtilityRow(ctx, state, dt, x, y, w, interactive = true) {
    const gap = 8;
    const bw = Math.floor((w - gap * 3) / 4);
    const isTop = state.cameraMode === 'overhead';
    this.drawIceActionButton(ctx, state, dt, 'cameraMode', x, y, bw, 31, isTop ? 'CAM: TOP [V]' : 'CAM: 2.5D [V]', interactive);
    this.drawIceActionButton(ctx, state, dt, 'mute', x + (bw + gap), y, bw, 31, state.muted ? 'SFX: OFF [M]' : 'SFX: ON [M]', interactive);
    this.drawIceActionButton(ctx, state, dt, 'help', x + (bw + gap) * 2, y, bw, 31, 'RULES [H]', interactive);
    this.drawIceActionButton(ctx, state, dt, 'menu', x + (bw + gap) * 3, y, bw, 31, 'MENU', interactive);
  }

  drawIceActionButton(ctx, state, dt, id, x, y, w, h, label, interactive = true) {
    const hover = this.getHover(id, state, dt);
    const pressed = this.isPressed(id, state);
    if (interactive) this.registerButton(id, x, y, w, h);

    const liftY = -1.4 * hover + (pressed ? 1 : 0);
    ctx.save();
    ctx.translate(0, liftY);
    this.drawIceSlab(ctx, x, y, w, h, {
      cut: 6,
      tint: 'glacier',
      hover,
      texOffX: (x * 0.7) % 160,
      texOffY: 110,
    });

    ctx.fillStyle = hover > 0.1 ? '#ffffff' : '#e6f5ff';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w * 0.5, y + h * 0.5 + 0.5, w - 6);
    ctx.restore();
  }

  drawCarvedPrimaryButton(ctx, state, dt, id, x, y, w, h, title, sub, tint = 'cobaltIce', interactive = true) {
    const hover = this.getHover(id, state, dt);
    const pressed = this.isPressed(id, state);
    if (interactive) this.registerButton(id, x, y, w, h);

    const liftY = -1.8 * hover + (pressed ? 1.4 : 0);
    const scale = pressed ? 0.985 : 1 + 0.006 * hover;

    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.5 + liftY);
    ctx.scale(scale, scale);

    this.drawIceSlab(ctx, -w * 0.5, -h * 0.5, w, h, {
      cutTL: 11,
      cutBR: 11,
      cutTR: 5,
      cutBL: 5,
      tint,
      hover,
      texOffX: 70,
      texOffY: 130,
      shadowBlur: lerp(10, 20, hover),
      shadowOffsetY: 5,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, 0, -7);

    ctx.fillStyle = 'rgba(232, 248, 255, 0.85)';
    ctx.font = '600 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(sub, 0, 10);
    ctx.restore();
  }

  getWeightZone(power) {
    for (let i = 0; i < WEIGHT_ZONES.length; i += 1) {
      if (power <= WEIGHT_ZONES[i].max || i === WEIGHT_ZONES.length - 1) {
        return WEIGHT_ZONES[i];
      }
    }
    return WEIGHT_ZONES[2] || { label: 'TEE', color: COLORS.brassBright };
  }

  drawTransientBanner(ctx, text, timer) {
    const fadeIn = easeOutCubic(clamp((2.6 - timer) / 0.22, 0, 1));
    const fadeOut = easeOutCubic(clamp(timer / 0.32, 0, 1));
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 11.5px "Segoe UI", system-ui, sans-serif';
    const w = Math.min(600, ctx.measureText(text).width + 42);
    const x = Math.round((CANVAS_WIDTH - w) * 0.5);
    const y = Math.round(50 + (1 - fadeIn) * -8);

    this.drawIceSlab(ctx, x, y, w, 28, {
      cut: 8,
      tint: 'glacierDeep',
      borderColor: 'rgba(246, 210, 133, 0.72)',
      texOffX: 110,
      texOffY: 40,
      shadowBlur: 12,
    });

    ctx.fillStyle = '#f5fcff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, CANVAS_WIDTH * 0.5, y + 14.5);
    ctx.restore();
  }

  /**
   * Grand Chiseled Glacier Scoreboard Slab revealed beside the macro 'endCloseup' 3D House!
   */
  drawEndSummaryOverlay(ctx, state, dt, interactive = true) {
    const res = state.lastEndResult;
    if (!res) return;

    const t = easeOutCubic(this.modalT);
    const cardW = 474;
    const cardH = 348;
    const x = Math.round(36 + (1 - t) * -28);
    const y = Math.round((CANVAS_HEIGHT - cardH) * 0.5 + (1 - t) * 14);
    if (interactive) this.registerUiRect(x, y, cardW, cardH);

    ctx.save();
    ctx.globalAlpha = t;

    this.drawIceSlab(ctx, x, y, cardW, cardH, {
      cutTL: 18,
      cutBR: 18,
      cutTR: 7,
      cutBL: 7,
      tint: 'glacierDeep',
      borderColor: 'rgba(246, 214, 142, 0.78)',
      borderWidth: 1.6,
      texOffX: 18,
      texOffY: 22,
      shadowBlur: 32,
      shadowOffsetY: 14,
    });

    // Subtle frosted eyebrow accent bar.
    this.drawDiamondPip(ctx, x + 28, y + 30, 3.8, '#fae09e');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fae09e';
    ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
    this.drawTrackedText(ctx, `END ${state.currentEnd} OF ${state.totalEnds} · MEASUREMENT`, x + 38, y + 30.5, 1.3);

    if (res.blankEnd) {
      ctx.fillStyle = '#f8fdff';
      ctx.font = '800 25px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('BLANK END (0 – 0)', x + 24, y + 67);
      ctx.fillStyle = '#bce0f7';
      ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${TEAMS[res.nextHammerTeam].name} retains the Hammer for End ${state.currentEnd + 1}.`, x + 24, y + 97);
    } else {
      const winner = TEAMS[res.scoringTeam];
      ctx.fillStyle = winner.light;
      ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
      const verb = res.steal ? 'STEALS' : 'SCORES';
      ctx.fillText(`${winner.name} ${verb} +${res.points}!`, x + 24, y + 65);

      ctx.fillStyle = '#ddf0fc';
      ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
      const closestCm = res.inHouse?.[0] ? Math.round(res.inHouse[0].dist * 100) : 0;
      ctx.fillText(
        `Shot rock ${closestCm}cm from pin  ◆  Hammer → ${TEAMS[res.nextHammerTeam].name}`,
        x + 24,
        y + 97,
      );
    }

    this.drawEndScoreGrid(ctx, state, x + 24, y + 119, cardW - 48);

    this.drawCarvedPrimaryButton(
      ctx,
      state,
      dt,
      'nextEnd',
      x + 24,
      y + 210,
      cardW - 48,
      54,
      `START END ${state.currentEnd + 1}`,
      'Press SPACE or Click to Continue',
      'cobaltIce',
      interactive,
    );

    this.drawUtilityRow(ctx, state, dt, x + 24, y + 282, cardW - 48, interactive);
    ctx.restore();
  }

  drawMatchOverOverlay(ctx, state, dt, interactive = true) {
    const t = easeOutCubic(this.modalT);
    const cardW = 478;
    const cardH = 352;
    const x = Math.round(36 + (1 - t) * -28);
    const y = Math.round((CANVAS_HEIGHT - cardH) * 0.5 + (1 - t) * 14);
    if (interactive) this.registerUiRect(x, y, cardW, cardH);

    const cScore = state.totals[TEAM_CRIMSON] ?? 0;
    const aScore = state.totals[TEAM_AMBER] ?? 0;
    const headline =
      cScore > aScore
        ? 'CRIMSON WINS THE MATCH!'
        : aScore > cScore
          ? 'AMBER WINS THE MATCH!'
          : 'DRAW MATCH — ALL SQUARE!';

    ctx.save();
    ctx.globalAlpha = t;

    this.drawIceSlab(ctx, x, y, cardW, cardH, {
      cutTL: 18,
      cutBR: 18,
      cutTR: 7,
      cutBL: 7,
      tint: 'glacierDeep',
      borderColor: 'rgba(250, 224, 158, 0.85)',
      borderWidth: 1.7,
      texOffX: 44,
      texOffY: 36,
      shadowBlur: 32,
      shadowOffsetY: 14,
    });

    this.drawDiamondPip(ctx, x + 28, y + 32, 3.8, '#fae09e');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fae09e';
    ctx.font = '800 10.5px "Segoe UI", system-ui, sans-serif';
    this.drawTrackedText(ctx, `FINAL SCORE · ${state.totalEnds} ENDS COMPLETE`, x + 38, y + 32.5, 1.3);

    ctx.fillStyle = '#f8fdff';
    ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(headline, x + 24, y + 71);

    this.drawEndScoreGrid(ctx, state, x + 24, y + 108, cardW - 48);

    this.drawCarvedPrimaryButton(ctx, state, dt, 'rematch', x + 24, y + 200, 208, 54, 'PLAY REMATCH', 'New Match', 'rubyIce', interactive);
    this.drawCarvedPrimaryButton(ctx, state, dt, 'menu', x + 246, y + 200, 208, 54, 'MAIN MENU', 'Change Mode', 'cobaltIce', interactive);

    this.drawUtilityRow(ctx, state, dt, x + 24, y + 276, cardW - 48, interactive);
    ctx.restore();
  }

  drawPauseScoreboardOverlay(ctx, state, dt) {
    const t = easeOutCubic(this.modalT);
    const cardW = 478;
    const cardH = 294;
    const x = Math.round((CANVAS_WIDTH - cardW) * 0.5);
    const y = Math.round((CANVAS_HEIGHT - cardH) * 0.5 + (1 - t) * 20);
    this.registerUiRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.save();
    ctx.fillStyle = `rgba(5, 12, 20, ${0.58 * t})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.globalAlpha = t;
    this.drawIceSlab(ctx, x, y, cardW, cardH, {
      cutTL: 16,
      cutBR: 16,
      cutTR: 6,
      cutBL: 6,
      tint: 'glacierDeep',
      borderColor: 'rgba(246, 214, 142, 0.72)',
      borderWidth: 1.5,
      texOffX: 60,
      texOffY: 50,
      shadowBlur: 30,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fae09e';
    ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('BOREALIS RINK · SCOREBOARD', x + 24, y + 32);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#9ec4de';
    ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `END ${state.currentEnd}/${state.totalEnds} · ${state.fgzActive ? '5-ROCK FGZ' : 'OPEN PLAY'}`,
      x + cardW - 24,
      y + 32,
    );

    this.drawEndScoreGrid(ctx, state, x + 24, y + 58, cardW - 48);

    this.drawCarvedPrimaryButton(
      ctx,
      state,
      dt,
      'closeScoreboard',
      x + 24,
      y + 150,
      cardW - 48,
      50,
      'RESUME MATCH',
      '[TAB / ESC]',
      'cobaltIce',
      true,
    );

    this.drawUtilityRow(ctx, state, dt, x + 24, y + 220, cardW - 48, true);
    ctx.restore();
  }

  drawHelpOverlay(ctx, state, dt) {
    const t = easeOutCubic(this.modalT);
    const cardW = 564;
    const cardH = 330;
    const x = Math.round((CANVAS_WIDTH - cardW) * 0.5);
    const y = Math.round((CANVAS_HEIGHT - cardH) * 0.5 + (1 - t) * 18);
    this.registerUiRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.save();
    ctx.fillStyle = `rgba(5, 12, 20, ${0.70 * t})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.globalAlpha = t;
    this.drawIceSlab(ctx, x, y, cardW, cardH, {
      cutTL: 16,
      cutBR: 16,
      cutTR: 6,
      cutBL: 6,
      tint: 'glacierDeep',
      borderColor: 'rgba(217, 167, 82, 0.78)',
      borderWidth: 1.5,
      texOffX: 85,
      texOffY: 95,
      shadowBlur: 30,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fae09e';
    ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('CURLING RULES & CONTROLS', x + 26, y + 34);

    const lines = [
      '• Aim Direction: Point mouse on the 3D ice to aim your curl bearing line.',
      '• Hold-to-Charge Power: Hold Left-Click or SPACE to ramp shot weight, release to deliver!',
      '• Curl Turn: Press Q (Out-Turn ↺) or E (In-Turn ↻) to curve cleanly around guards.',
      '• Sweep Ice: Hold Left-Click or SPACE while sliding to melt ice, carry farther & straighten!',
      '• Scoring & Hammer: Closest team scores 1 pt per closer stone; non-scoring team gets Hammer.',
      '• 5-Rock Free Guard Zone: First 5 stones cannot knock opponent guards out of play.',
      '• Shortcuts: Arrows/WASD fine-tune · V Camera · Tab/Esc Scoreboard · M Mute · H Rules.',
    ];
    ctx.fillStyle = '#dff1fc';
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, x + 26, y + 72 + idx * 27, cardW - 52);
    });

    this.drawCarvedPrimaryButton(ctx, state, dt, 'closeHelp', x + cardW - 154, y + cardH - 58, 128, 40, 'GOT IT', '[ESC]', 'cobaltIce', true);
    ctx.restore();
  }
}
