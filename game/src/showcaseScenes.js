// Deterministic 3D gameplay showcase scenes (?shot=sweep|aim|end|title) built by simulating real
// curling deliveries through the live 120Hz (x, z) physics engine & inverse-curl solver.
import { MATCH_DEFAULTS, PHYSICS, SHEET, TEAM_AMBER, TEAM_CRIMSON } from './rinkConstants.js';
import {
  createStone,
  hasMovingStones,
  powerToSpeed,
  solveShotToTarget,
  stepCurlingPhysics,
} from './curlingPhysics.js';
import { finalizeEndScore, getProtectedGuardIds, measureHouse } from './matchRules.js';
import { getTacticalSkipCall } from './skipAi.js';
import { SeededRng } from './seededRng.js';

/**
 * Play a scripted delivery from the hack using the real inverse-curl solver & 120Hz physics.
 */
function simulateSolvedDelivery(stones, trails, rng, spec) {
  const solved = solveShotToTarget({
    targetX: spec.targetX,
    targetZ: spec.targetZ,
    spin: spec.spin,
    existingStones: stones,
    team: spec.team,
    sweepLevel: spec.solveSweep ?? 0,
    includeSweptPreview: false,
  });

  const speed = spec.speedOverride ?? solved.speed ?? powerToSpeed(solved.power);
  const aimAngle = spec.angleOverride ?? solved.aimAngle;
  const stone = createStone({
    id: spec.id,
    team: spec.team,
    x: SHEET.hackX,
    z: 0,
    vx: Math.cos(aimAngle) * speed,
    vz: Math.sin(aimAngle) * speed,
    spin: spec.spin,
    deliveryIndex: spec.deliveryIndex ?? (spec.id - 1),
  });
  stones.push(stone);

  const trail = {
    points: [],
    alpha: spec.trailAlpha ?? 0.36,
    team: spec.team,
  };
  trails.push(trail);

  const maxSteps = spec.maxSteps ?? 2000;
  let brushPhase = spec.initialBrushPhase ?? 0;
  let sweepNow = 0;

  for (let step = 0; step < maxSteps; step += 1) {
    const inSweepZone =
      spec.sweepXRange && stone.x >= spec.sweepXRange[0] && stone.x <= spec.sweepXRange[1];
    sweepNow = inSweepZone ? (spec.sweepStrength ?? 0.94) : 0;
    brushPhase += (inSweepZone ? 24 : 4) * PHYSICS.fixedDt;

    stepCurlingPhysics(stones, PHYSICS.fixedDt, {
      activeStoneId: stone.id,
      sweepIntensity: sweepNow,
      brushPhase,
      onTrailPoint: (pt) => {
        const last = trail.points[trail.points.length - 1];
        if (!last || Math.hypot(pt.x - last.x, pt.z - last.z) >= 0.085) {
          trail.points.push({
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

    if (spec.stopAtX != null && stone.x >= spec.stopAtX) {
      break;
    }
    if (!hasMovingStones(stones)) break;
  }

  return { stone, solved, aimAngle, speed, brushPhase, sweepNow };
}

/**
 * Stage an authentic End 3 tactical mid-end curling board with clean, collision-free
 * real-physics placements (guards in the FGZ + biting rocks in the 4ft/8ft rings).
 */
function buildMidEndBoard(rng) {
  const stones = [];
  const trails = [];

  const openingShots = [
    // 1. Crimson sets a classic tight center guard right on the center line in the FGZ.
    { id: 1, team: TEAM_CRIMSON, targetX: 8.65, targetZ: 0.08, spin: 1, trailAlpha: 0.14 },
    // 2. Amber draws cleanly under the guard into the lower 4-foot (44cm shot rock to beat!).
    { id: 2, team: TEAM_AMBER, targetX: 11.40, targetZ: 0.44, spin: -1, trailAlpha: 0.18 },
    // 3. Crimson draws deep into the upper-back 12-foot (clear of the swept button draw lane).
    { id: 3, team: TEAM_CRIMSON, targetX: 12.42, targetZ: -1.26, spin: 1, trailAlpha: 0.14 },
    // 4. Amber sits biting the lower-back 8-foot for multi-point pressure.
    { id: 4, team: TEAM_AMBER, targetX: 12.05, targetZ: 1.04, spin: -1, trailAlpha: 0.16 },
    // 5. Crimson places a biting lower-front 8-foot draw (keeps upper-center sweeping lane wide open!).
    { id: 5, team: TEAM_CRIMSON, targetX: 10.68, targetZ: 0.92, spin: -1, trailAlpha: 0.16 },
    // 6. Amber places a wide near-wing corner guard (last of opening 6, zero collision with earlier rocks!).
    { id: 6, team: TEAM_AMBER, targetX: 8.85, targetZ: 1.52, spin: -1, trailAlpha: 0.14 },
  ];

  for (const shot of openingShots) {
    simulateSolvedDelivery(stones, trails, rng, shot);
  }

  return { stones, trails };
}

/**
 * Configure engine state for a deterministic showcase scene (?shot=sweep|aim|end|title).
 */
export function applyShowcaseScene(engine, shotName) {
  const rng = new SeededRng(20261230);
  const { stones, trails } = buildMidEndBoard(rng);

  engine.gameMode = 'ai';
  engine.totalEnds = 4;
  engine.currentEnd = 3;
  engine.hammerTeam = TEAM_AMBER;
  engine.endScores = [
    [2, 0, null, null],
    [0, 1, null, null],
  ];
  engine.totals = [2, 1];
  engine.stones = stones;
  engine.brushTrails = trails;
  engine.nextStoneId = 10;
  engine.elapsedTime = 1.45;
  engine.sweepIntensity = 0;
  engine.sweeperStamina = 1.0;
  engine.brushPhase = 0;
  engine.lastEndResult = null;
  engine.lastSolveResult = null;
  engine.showHelp = false;
  engine.showScoreboard = false;
  engine.showLiveCalipers = false;
  engine.bannerMessage = null;
  engine.bannerTimer = 0;
  const targetCam =
    shotName === 'title' ? 'titleCloseup' : shotName === 'end' ? 'endCloseup' : 'broadcast25d';
  engine.cameraMode = targetCam;
  if (engine.arenaWorld3d) {
    engine.arenaWorld3d.setCameraMode(targetCam, { snap: true });
    engine.arenaWorld3d.setChargeAnticipation?.(0);
    engine.arenaWorld3d.setEndShowcase?.(shotName === 'end');
  }

  if (shotName === 'sweep') {
    // 7th stone (Crimson) actively sliding around the guard with fierce sweeping & luminous frosted brush trail!
    const live = simulateSolvedDelivery(stones, trails, rng, {
      id: 7,
      team: TEAM_CRIMSON,
      targetX: 11.55,
      targetZ: -0.04,
      spin: 1,
      solveSweep: 0.35,
      sweepXRange: [3.0, 10.8],
      sweepStrength: 0.96,
      trailAlpha: 1.0,
      stopAtX: 8.15,
      initialBrushPhase: 1.15,
    });
    engine.stonesThrownInEnd = 7;
    engine.stonesRemaining = [2, 3];
    engine.deliveringTeam = TEAM_CRIMSON;
    engine.activeStoneId = live.stone.id;
    engine.phase = 'sliding';
    engine.sweepIntensity = 0.96;
    engine.sweeperStamina = 0.62;
    engine.brushPhase = live.brushPhase;
    engine.aimAngle = live.aimAngle;
    engine.aimPower = live.solved.power;
    engine.aimSpin = 1;
    engine.targetX = 11.55;
    engine.targetZ = -0.04;
    engine.preview = null;
    engine.sweptPreview = null;
    engine.houseSummary = measureHouse(stones);
    engine.protectedGuardIds = getProtectedGuardIds(stones, TEAM_CRIMSON, 7);
    engine.skipCall = 'HURRY HARD! Dual sweepers polishing ice to straighten past the guard toward the button.';
    return;
  }

  if (shotName === 'aim') {
    // Strategic Aiming showcase: poised Delivery Curler in hack, Skip planting broom right on the button,
    // unobstructed curling draw around the center guard so BOTH Natural Curl & Swept Line ribbons diverge vividly!
    engine.stonesThrownInEnd = 6;
    engine.stonesRemaining = [3, 3];
    engine.deliveringTeam = TEAM_CRIMSON;
    engine.activeStoneId = null;
    engine.phase = 'aim';
    engine.sweepIntensity = 0;
    engine.sweeperStamina = 1.0;
    engine.aimSpin = 1;
    engine.houseSummary = measureHouse(stones);
    engine.protectedGuardIds = getProtectedGuardIds(stones, TEAM_CRIMSON, 6);
    engine.setTargetPoint(SHEET.teeX - 0.08, -0.02);
    engine.skipCall = 'Skip Call: In-Turn draw around center guard onto the button pin — hold SPACE to straighten & carry!';
    return;
  }

  if (shotName === 'end') {
    // Complete End 3 through real physics, then open End Measurement summary with golden rings & outward cm labels!
    simulateSolvedDelivery(stones, trails, rng, {
      id: 7,
      team: TEAM_CRIMSON,
      targetX: 11.34,
      targetZ: -0.10,
      spin: 1,
      trailAlpha: 0.34,
    });
    simulateSolvedDelivery(stones, trails, rng, {
      id: 8,
      team: TEAM_AMBER,
      targetX: 11.66,
      targetZ: 0.18,
      spin: -1,
      trailAlpha: 0.42,
    });

    const endResult = finalizeEndScore(stones, TEAM_AMBER);
    if (endResult.scoringTeam !== null) {
      engine.endScores[endResult.scoringTeam][2] = endResult.points;
      engine.endScores[1 - endResult.scoringTeam][2] = 0;
      engine.totals[endResult.scoringTeam] += endResult.points;
    } else {
      engine.endScores[0][2] = 0;
      engine.endScores[1][2] = 0;
    }
    engine.stonesThrownInEnd = MATCH_DEFAULTS.stonesPerTeam * 2;
    engine.stonesRemaining = [0, 0];
    engine.deliveringTeam = TEAM_AMBER;
    engine.activeStoneId = null;
    engine.phase = 'endSummary';
    engine.lastEndResult = endResult;
    engine.houseSummary = measureHouse(stones);
    engine.protectedGuardIds = [];
    engine.showLiveCalipers = true;
    engine.preview = null;
    engine.sweptPreview = null;
    engine.skipCall = 'End 3 measured: golden rings & calipers highlight scoring stones closest to the button.';
    return;
  }

  // Default ('title'): live populated 3D Nordic arena behind sleek translucent title overlay.
  engine.stonesThrownInEnd = 6;
  engine.stonesRemaining = [3, 3];
  engine.deliveringTeam = TEAM_CRIMSON;
  engine.activeStoneId = null;
  engine.phase = 'title';
  engine.targetX = SHEET.teeX;
  engine.targetZ = 0;
  engine.aimAngle = -0.08;
  engine.aimPower = 0.48;
  engine.aimSpin = 1;
  engine.preview = null;
  engine.sweptPreview = null;
  engine.houseSummary = measureHouse(stones);
  engine.protectedGuardIds = getProtectedGuardIds(stones, TEAM_CRIMSON, 6);
  engine.skipCall = 'Choose 1P vs AI Skip or 2P Local to step onto the Borealis Rink 3D ice.';
}
