// Official curling end rules: 5-Rock Free Guard Zone restoration, hog-line & back-line checks,
// house distance measurement, multi-stone scoring, and hammer alternation.
import { MATCH_DEFAULTS, SHEET, TEAM_AMBER, TEAM_CRIMSON } from './rinkConstants.js';
import {
  cloneStones,
  distanceToButton,
  isInFreeGuardZone,
  isInHouse,
  isOutOfBounds,
} from './curlingPhysics.js';

/**
 * Return the list of opponent stone IDs currently protected by the 5-Rock Free Guard Zone.
 */
export function getProtectedGuardIds(stones, deliveringTeam, stonesThrownInEnd) {
  if (stonesThrownInEnd >= MATCH_DEFAULTS.fgzProtectedStones) return [];
  return stones
    .filter((s) => s.active && s.team !== deliveringTeam && isInFreeGuardZone(s))
    .map((s) => s.id);
}

/**
 * Snapshot stones currently protected by the 5-Rock Free Guard Zone rule prior to delivery.
 */
export function captureFgzSnapshot(stones, deliveringTeam, stonesThrownInEnd) {
  const fgzActive = stonesThrownInEnd < MATCH_DEFAULTS.fgzProtectedStones;
  if (!fgzActive) return { active: false, protectedIds: [], preShotStones: null };

  const protectedIds = getProtectedGuardIds(stones, deliveringTeam, stonesThrownInEnd);

  return {
    active: true,
    protectedIds,
    preShotStones: protectedIds.length > 0 ? cloneStones(stones) : null,
  };
}

/**
 * Resolve back-line, Free Guard Zone (5-Rock Rule), and hog-line violations once all stones stop.
 */
export function resolvePostShotViolations(stones, deliveredStoneId, fgzSnapshot) {
  // 0. Ensure any stone resting past the back line or touching a sideboard is removed from play.
  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (s.active && isOutOfBounds(s)) {
      s.active = false;
      s.vx = 0;
      s.vz = 0;
    }
  }

  const delivered = stones.find((s) => s.id === deliveredStoneId);

  // 1. Free Guard Zone (5-Rock Rule): if an opponent's protected guard was removed from play,
  // restore the board to its pre-shot state and remove the offending delivered stone.
  if (fgzSnapshot && fgzSnapshot.active && fgzSnapshot.protectedIds.length > 0) {
    const knockedOutGuard = fgzSnapshot.protectedIds.some((guardId) => {
      const current = stones.find((s) => s.id === guardId);
      return !current || !current.active;
    });
    if (knockedOutGuard && fgzSnapshot.preShotStones) {
      return {
        stones: cloneStones(fgzSnapshot.preShotStones),
        violation: 'fgz',
        message: '5-Rock Free Guard Zone: protected guard restored',
      };
    }
  }

  // 2. Hog-line violation: delivered stone must completely clear the far hog line
  // unless it contacted another stone already in play.
  if (delivered && delivered.active) {
    const clearedHog = delivered.x >= SHEET.farHogX + SHEET.stoneRadius;
    if (!clearedHog && !delivered.touchedOther) {
      delivered.active = false;
      return {
        stones,
        violation: 'hog',
        message: 'Hog-line violation: stone fell short and was removed',
      };
    }
  }

  return { stones, violation: null, message: null };
}

/**
 * Measure all stones touching the 12-foot house, sorted closest-to-button first.
 */
export function measureHouse(stones) {
  const inHouse = stones
    .filter((s) => isInHouse(s))
    .map((s) => {
      const dist = distanceToButton(s);
      return {
        id: s.id,
        team: s.team,
        x: s.x,
        z: s.z,
        dist,
        edgeDist: Math.max(0, dist - SHEET.stoneRadius),
      };
    })
    .sort((a, b) => a.dist - b.dist);

  if (inHouse.length === 0) {
    return {
      inHouse: [],
      scoringTeam: null,
      points: 0,
      scoringStoneIds: [],
      closestDist: null,
    };
  }

  const scoringTeam = inHouse[0].team;
  const scoringStoneIds = [];
  for (let i = 0; i < inHouse.length; i += 1) {
    if (inHouse[i].team === scoringTeam) {
      scoringStoneIds.push(inHouse[i].id);
    } else {
      break;
    }
  }

  return {
    inHouse,
    scoringTeam,
    points: scoringStoneIds.length,
    scoringStoneIds,
    closestDist: inHouse[0].dist,
  };
}

/**
 * Compute end score and next-end hammer owner (scoring team yields hammer; blank end retains it).
 */
export function finalizeEndScore(stones, currentHammerTeam) {
  const result = measureHouse(stones);
  if (result.scoringTeam === null || result.points === 0) {
    return {
      scoringTeam: null,
      points: 0,
      scoringStoneIds: [],
      inHouse: result.inHouse,
      nextHammerTeam: currentHammerTeam,
      blankEnd: true,
      steal: false,
    };
  }

  const nextHammerTeam = result.scoringTeam === TEAM_CRIMSON ? TEAM_AMBER : TEAM_CRIMSON;
  const steal = result.scoringTeam !== currentHammerTeam;
  return {
    scoringTeam: result.scoringTeam,
    points: result.points,
    scoringStoneIds: result.scoringStoneIds,
    inHouse: result.inHouse,
    nextHammerTeam,
    blankEnd: false,
    steal,
  };
}

/**
 * Return which team delivers a given stone index (0..2*stonesPerTeam - 1) in an end.
 * The team WITHOUT hammer throws first; the hammer team throws last.
 */
export function getDeliveringTeam(hammerTeam, stonesThrownInEnd) {
  const firstTeam = hammerTeam === TEAM_CRIMSON ? TEAM_AMBER : TEAM_CRIMSON;
  return stonesThrownInEnd % 2 === 0 ? firstTeam : hammerTeam;
}
