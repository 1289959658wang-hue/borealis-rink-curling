// Tactical AI Skip: evaluates house state, guards, Free Guard Zone, and hammer using the
// inverse-curl solver to play draws, center/corner guards, freezes, and take-outs.
import { MATCH_DEFAULTS, PHYSICS, SHEET, TEAMS } from './rinkConstants.js';
import {
  distanceToButton,
  isInFreeGuardZone,
  isInHouse,
  powerToSpeed,
  predictShotTrajectory,
  solveShotToTarget,
} from './curlingPhysics.js';
import { captureFgzSnapshot, measureHouse, resolvePostShotViolations } from './matchRules.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Evaluate a resulting board configuration from `team`'s perspective.
 */
function evaluateBoard(stones, team, hasHammer, stonesLeftAfter) {
  const house = measureHouse(stones);
  let score = 0;

  // Last-rock scoring is decisive; mid-end values build pressure and house control.
  const endUrgency = stonesLeftAfter === 0 ? 1.55 : stonesLeftAfter <= 2 ? 1.2 : 1.0;

  if (house.scoringTeam === team) {
    score += house.points * 40 * endUrgency;
    if (house.closestDist !== null) {
      score += Math.max(0, 1.85 - house.closestDist) * 16;
    }
  } else if (house.scoringTeam !== null) {
    score -= house.points * 44 * endUrgency;
    if (house.closestDist !== null) {
      score -= Math.max(0, 1.85 - house.closestDist) * 14;
    }
  }

  let ownGuards = 0;
  const ownShotStone =
    house.scoringTeam === team && house.inHouse.length > 0 ? house.inHouse[0] : null;

  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (!s.active) continue;
    const d = distanceToButton(s);
    const sign = s.team === team ? 1 : -1;

    if (isInHouse(s)) {
      const proximity = Math.max(0, SHEET.houseOuterRadius - d);
      score += sign * proximity * 10;
      if (d <= SHEET.houseInnerRadius) {
        score += sign * 13;
      }
      if (d <= SHEET.buttonRadius * 1.45) {
        score += sign * 8;
      }
      // Stones sitting slightly in front of tee line are prime (harder to beat, shield the button).
      if (s.x < SHEET.teeX && s.x >= SHEET.teeX - 0.85) {
        score += sign * 4;
      }
    } else if (isInFreeGuardZone(s)) {
      const centerLineBonus = Math.max(0, 1.25 - Math.abs(s.z));
      const cornerLineBonus = Math.max(0, 1.0 - Math.abs(Math.abs(s.z) - 1.05));
      if (s.team === team) {
        ownGuards += 1;
        if (!hasHammer && stonesLeftAfter >= 4) {
          score += 15 * (0.35 + centerLineBonus * 0.65);
        } else if (hasHammer && stonesLeftAfter >= 5) {
          score += 12 * (0.3 + cornerLineBonus * 0.7);
        } else if (ownShotStone && Math.abs(s.z - ownShotStone.z) < 0.42 && stonesLeftAfter >= 1) {
          // Protective guard directly shielding our shot rock!
          score += 14;
        } else {
          score += 4 * (0.4 + centerLineBonus * 0.6);
        }
      } else {
        score -= 5.5 * (0.4 + centerLineBonus * 0.6);
      }
    }
  }

  // Penalize cluttering the guard zone late in the end.
  if (ownGuards > 2) score -= (ownGuards - 2) * 9;
  if (stonesLeftAfter === 0 && ownGuards > 0 && house.scoringTeam !== team) {
    score -= 6;
  }

  return score;
}

/**
 * Generate a rich tactical set of target-solved curling shots (draws, guards, freezes, take-outs).
 */
function buildCandidateShots(stones, team, hasHammer, stonesThrownInEnd, stonesLeftAfter) {
  const candidates = [];
  const fgzActive = stonesThrownInEnd < MATCH_DEFAULTS.fgzProtectedStones;
  const house = measureHouse(stones);

  const addSolvedCandidate = ({
    label,
    targetX,
    targetZ,
    spin,
    sweepTarget = 0.22,
    takeoutWeight = false,
  }) => {
    const solved = solveShotToTarget({
      targetX,
      targetZ,
      spin,
      existingStones: stones,
      team,
      sweepLevel: sweepTarget,
      takeoutWeight,
      includeSweptPreview: false,
    });
    candidates.push({
      label,
      targetX: solved.targetX,
      targetZ: solved.targetZ,
      aimAngle: solved.aimAngle,
      power: solved.power,
      speed: solved.speed,
      spin: solved.spin,
      sweepTarget,
      preview: solved.preview,
    });
  };

  // 1. High-precision draws to button, top 4-foot, and wings (both turns to curl around guards).
  const drawTargets = [
    { label: 'Draw to the button', x: SHEET.teeX, z: 0 },
    { label: 'Top 4-foot draw', x: SHEET.teeX - 0.36, z: 0 },
    { label: 'Draw to the 4-foot', x: SHEET.teeX - 0.26, z: -0.34 },
    { label: 'Draw to the 4-foot', x: SHEET.teeX - 0.26, z: 0.34 },
    { label: 'Back 4-foot draw', x: SHEET.teeX + 0.24, z: -0.44 },
    { label: 'Back 4-foot draw', x: SHEET.teeX + 0.24, z: 0.44 },
    { label: '8-foot wing draw', x: SHEET.teeX - 0.14, z: -0.82 },
    { label: '8-foot wing draw', x: SHEET.teeX - 0.14, z: 0.82 },
  ];
  for (let i = 0; i < drawTargets.length; i += 1) {
    const t = drawTargets[i];
    for (const spin of [-1, 1]) {
      addSolvedCandidate({
        label: t.label,
        targetX: t.x,
        targetZ: t.z,
        spin,
        sweepTarget: 0.24,
        takeoutWeight: false,
      });
    }
  }

  // 2. Strategic center / corner guards early in the end, or protective guards when sitting shot.
  if (stonesLeftAfter >= 2) {
    if (stonesThrownInEnd <= 6) {
      const guardSpots = !hasHammer
        ? [
            { label: 'Center guard', x: 8.65, z: 0, spin: 1 },
            { label: 'Center guard', x: 8.65, z: 0, spin: -1 },
            { label: 'Tight center guard', x: 9.15, z: -0.18, spin: 1 },
            { label: 'Tight center guard', x: 9.15, z: 0.18, spin: -1 },
          ]
        : [
            { label: 'Corner guard', x: 8.85, z: -1.05, spin: -1 },
            { label: 'Corner guard', x: 8.85, z: 1.05, spin: 1 },
          ];
      for (let i = 0; i < guardSpots.length; i += 1) {
        const g = guardSpots[i];
        addSolvedCandidate({
          label: g.label,
          targetX: g.x,
          targetZ: g.z,
          spin: g.spin,
          sweepTarget: 0.14,
          takeoutWeight: false,
        });
      }
    }

    // Guard our own shot rock if we are leading the house.
    if (house.scoringTeam === team && house.inHouse.length > 0) {
      const shotRock = house.inHouse[0];
      const gx = clamp(shotRock.x - 2.35, SHEET.farHogX + 0.7, SHEET.teeX - SHEET.houseOuterRadius - 0.35);
      const gz = clamp(shotRock.z * 0.76, -1.35, 1.35);
      addSolvedCandidate({
        label: 'Protective guard',
        targetX: gx,
        targetZ: gz,
        spin: gz >= 0 ? -1 : 1,
        sweepTarget: 0.15,
        takeoutWeight: false,
      });
    }
  }

  // 3. Freeze onto opponent's best stone in house (surgical draw resting right on its front face).
  if (house.scoringTeam !== null && house.scoringTeam !== team && house.inHouse.length > 0) {
    const oppShot = house.inHouse[0];
    if (oppShot.x >= SHEET.teeX - 0.95 && oppShot.x <= SHEET.teeX + 1.1) {
      const freezeX = oppShot.x - SHEET.stoneRadius * 2.08;
      const freezeZ = clamp(oppShot.z * 0.96, -1.6, 1.6);
      for (const spin of [-1, 1]) {
        addSolvedCandidate({
          label: 'Freeze on shot rock',
          targetX: freezeX,
          targetZ: freezeZ,
          spin,
          sweepTarget: 0.2,
          takeoutWeight: false,
        });
      }
    }
  }

  // 4. Take-outs & hit-and-rolls targeting opponent stones in house (or unprotected guards).
  for (let i = 0; i < stones.length; i += 1) {
    const target = stones[i];
    if (!target.active || target.team === team) continue;
    if (fgzActive && isInFreeGuardZone(target)) continue;

    // Direct nose take-out with both spins.
    for (const spin of [-1, 1]) {
      addSolvedCandidate({
        label: 'Take-out shot',
        targetX: target.x,
        targetZ: target.z,
        spin,
        sweepTarget: 0.16,
        takeoutWeight: 4.48,
      });
    }

    // Hit-and-roll toward the button center.
    const rollSign = target.z >= 0 ? 1 : -1;
    const hitOffsetZ = clamp(target.z + rollSign * 0.105, -2.1, 2.1);
    addSolvedCandidate({
      label: 'Hit and roll',
      targetX: target.x,
      targetZ: hitOffsetZ,
      spin: rollSign > 0 ? -1 : 1,
      sweepTarget: 0.18,
      takeoutWeight: 4.30,
    });
  }

  return candidates;
}

/**
 * Pick the highest-scoring legal shot for the AI Skip, adding subtle realistic human variance
 * while verifying legality against hog-line and 5-Rock Free Guard Zone rules.
 */
export function chooseAiShot({ stones, team, hammerTeam, stonesThrownInEnd, stonesPerTeam, rng }) {
  const hasHammer = hammerTeam === team;
  const stonesLeftAfter = Math.max(0, stonesPerTeam * 2 - stonesThrownInEnd - 1);
  const fgzSnapshot = captureFgzSnapshot(stones, team, stonesThrownInEnd);
  const candidates = buildCandidateShots(stones, team, hasHammer, stonesThrownInEnd, stonesLeftAfter);

  let bestShot = null;
  let bestScore = -Infinity;

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const resolved = resolvePostShotViolations(c.preview.finalStones, -999, fgzSnapshot);
    let score = evaluateBoard(resolved.stones, team, hasHammer, stonesLeftAfter);
    if (resolved.violation) score -= 240;
    if (!c.preview.finalStone.active && c.label !== 'Take-out shot') score -= 18;
    if (rng) score += rng.range(-1.1, 1.1);

    if (score > bestScore) {
      bestScore = score;
      bestShot = c;
    }
  }

  if (!bestShot) {
    const fallback = solveShotToTarget({
      targetX: SHEET.teeX,
      targetZ: 0,
      spin: 1,
      existingStones: stones,
      team,
      sweepLevel: 0.22,
      takeoutWeight: false,
      includeSweptPreview: false,
    });
    bestShot = {
      label: 'Draw to the button',
      targetX: fallback.targetX,
      targetZ: fallback.targetZ,
      aimAngle: fallback.aimAngle,
      power: fallback.power,
      speed: fallback.speed,
      spin: fallback.spin,
      sweepTarget: 0.22,
    };
  }

  // Subtle realistic human execution imperfection; fall back to clean shot if jitter would cause a foul.
  let finalAngle = bestShot.aimAngle;
  let finalPower = bestShot.power;
  if (rng) {
    const candAngle = clamp(
      bestShot.aimAngle + rng.gaussian(0, 0.0032),
      -PHYSICS.maxAimAngle,
      PHYSICS.maxAimAngle,
    );
    const candPower = clamp(bestShot.power + rng.gaussian(0, 0.0085), 0.08, 0.98);
    const verify = predictShotTrajectory({
      existingStones: stones,
      team,
      aimAngle: candAngle,
      power: candPower,
      spin: bestShot.spin,
      sweepLevel: bestShot.sweepTarget,
    });
    const check = resolvePostShotViolations(verify.finalStones, -999, fgzSnapshot);
    if (!check.violation) {
      finalAngle = candAngle;
      finalPower = candPower;
    }
  }

  return {
    label: bestShot.label,
    targetX: bestShot.targetX,
    targetZ: bestShot.targetZ,
    aimAngle: finalAngle,
    power: finalPower,
    speed: powerToSpeed(finalPower),
    spin: bestShot.spin,
    sweepTarget: bestShot.sweepTarget,
  };
}

/**
 * Produce a concise real-time tactical hint for the active skip in the bottom HUD.
 */
export function getTacticalSkipCall({ stones, deliveringTeam, hammerTeam, stonesThrownInEnd, stonesPerTeam }) {
  const house = measureHouse(stones);
  const hasHammer = deliveringTeam === hammerTeam;
  const oppName = TEAMS[1 - deliveringTeam].name;
  const fgzActive = stonesThrownInEnd < MATCH_DEFAULTS.fgzProtectedStones;
  const remaining = stonesPerTeam * 2 - stonesThrownInEnd;

  if (stonesThrownInEnd === 0) {
    return 'Skip Call: Place a top-center guard or draw lightly into the 8-foot.';
  }
  if (remaining === 1) {
    if (house.scoringTeam === deliveringTeam) {
      return 'Last Rock (Hammer): Draw into the 4-foot to add another point.';
    }
    if (house.scoringTeam !== null) {
      return `Last Rock (Hammer): Take out ${oppName} shot stone or draw closer to the button.`;
    }
    return 'Last Rock (Hammer): Clean draw to the button scores the end.';
  }
  if (house.scoringTeam !== null && house.scoringTeam !== deliveringTeam) {
    if (fgzActive) {
      return `${oppName} sits shot (${house.points}). Draw around guards — 5-Rock FGZ active.`;
    }
    return `${oppName} sits ${house.points} in house — hover opponent rock to take out, or freeze on button.`;
  }
  if (house.scoringTeam === deliveringTeam) {
    return hasHammer
      ? `Leading house (+${house.points}) with hammer — guard your shot rock or freeze.`
      : `Stealing +${house.points} — throw a protective guard to block take-out lanes.`;
  }
  return hasHammer
    ? 'Open house with hammer — set a corner guard or draw the wing.'
    : 'Open house — draw to the 4-foot and pressure the hammer team.';
}
