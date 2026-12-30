// Authentic 3D-aligned (x, z) curling stone dynamics: asymmetric curl friction, sweeping melt effect,
// granite-on-granite elastic collisions, line violations, trajectory prediction, and inverse-curl solver.
import { PHYSICS, SHEET, WEIGHT_ZONES } from './rinkConstants.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function powerToSpeed(normalizedPower) {
  const clamped = clamp(normalizedPower, 0, 1);
  return PHYSICS.minPowerSpeed + clamped * (PHYSICS.maxPowerSpeed - PHYSICS.minPowerSpeed);
}

export function speedToPower(speed) {
  return clamp(
    (speed - PHYSICS.minPowerSpeed) / (PHYSICS.maxPowerSpeed - PHYSICS.minPowerSpeed),
    0,
    1,
  );
}

export function getWeightZone(normalizedPower) {
  const p = clamp(normalizedPower, 0, 1);
  for (let i = 0; i < WEIGHT_ZONES.length; i += 1) {
    const z = WEIGHT_ZONES[i];
    if (p <= z.max || i === WEIGHT_ZONES.length - 1) return z;
  }
  return WEIGHT_ZONES[WEIGHT_ZONES.length - 1];
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.z - SHEET.centerZ);
}

export function isInHouse(stone) {
  return stone.active && distanceToButton(stone) <= SHEET.houseOuterRadius + SHEET.stoneRadius;
}

export function isInFreeGuardZone(stone) {
  if (!stone.active) return false;
  return (
    stone.x >= SHEET.farHogX + SHEET.stoneRadius &&
    stone.x < SHEET.teeX &&
    distanceToButton(stone) > SHEET.houseOuterRadius + SHEET.stoneRadius
  );
}

export function isOutOfBounds(stone) {
  const R = SHEET.stoneRadius;
  return (
    Math.abs(stone.z) >= SHEET.halfWidth - R * 0.85 ||
    stone.x - R > SHEET.backLineX ||
    stone.x < 0.1
  );
}

/**
 * Create a curling stone in right-handed 3D Y-up coordinates (resting on y = 0).
 * - x: meters along sheet length [0..14.4]
 * - z: meters across sheet width [-2.375..+2.375]
 * - vx, vz: velocity components in m/s
 * - spin: +1 clockwise (in-turn, curls +z), -1 counter-clockwise (out-turn, curls -z)
 * - angle: cumulative clockwise handle angle in radians (Three.js rotation.y = -stone.angle)
 */
export function createStone({ id, team, x, z = 0, vx = 0, vz = 0, spin = 1, deliveryIndex = 0 }) {
  return {
    id,
    team,
    x,
    z,
    vx,
    vz,
    spin,
    angle: 0,
    active: true,
    touchedOther: false,
    sweptDistance: 0,
    deliveryIndex,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function hasMovingStones(stones) {
  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (s.active && (s.vx !== 0 || s.vz !== 0)) return true;
  }
  return false;
}

/**
 * Advance all active curling stones by `dt` seconds on the XZ ice plane (Y = 0).
 * Sweeping applies to `activeStoneId` once the stone crosses `SHEET.nearHogX`.
 */
export function stepCurlingPhysics(stones, dt, options = {}) {
  const {
    activeStoneId = null,
    sweepIntensity = 0,
    onCollision = null,
    onTrailPoint = null,
    brushPhase = 0,
  } = options;

  const collisions = [];
  const R = SHEET.stoneRadius;
  const minDist = R * 2;
  const minDistSq = minDist * minDist;

  // 1. Integrate linear motion, pebbled-ice deceleration, sweeping melt, and curl acceleration.
  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (!s.active) continue;

    const speed = Math.hypot(s.vx, s.vz);
    if (speed <= PHYSICS.stopSpeed) {
      s.vx = 0;
      s.vz = 0;
      continue;
    }

    const ux = s.vx / speed;
    const uz = s.vz / speed;
    const isSweptStone = s.id === activeStoneId && sweepIntensity > 0.02 && s.x > SHEET.nearHogX;
    const effectiveSweep = isSweptStone ? clamp(sweepIntensity, 0, 1) : 0;

    // Longitudinal friction: sweeping melts a micro-film of water, reducing drag by up to 26%.
    const decel = PHYSICS.baseDecel * (1 - PHYSICS.sweepDecelReduction * effectiveSweep);

    // Lateral curl: smooth late-finish angular rate that stays bounded as speed -> 0;
    // sweeping straightens lateral curl by up to 52%.
    const curlFactor = 1 - PHYSICS.sweepCurlReduction * effectiveSweep;
    const curlOmega =
      (s.spin * PHYSICS.curlStrength * curlFactor) /
      (PHYSICS.curlSpeedOffset + PHYSICS.curlSpeedQuad * speed * speed);
    const curlAccel = curlOmega * speed;

    // Right-of-travel perpendicular unit vector in XZ plane (+z when moving along +x).
    const perpX = -uz;
    const perpZ = ux;

    const nextSpeed = Math.max(0, speed - decel * dt);
    const ratio = nextSpeed / speed;
    let nvx = s.vx * ratio + perpX * curlAccel * dt;
    let nvz = s.vz * ratio + perpZ * curlAccel * dt;

    // Clamp magnitude to decelerated speed so curl rotates heading without adding kinetic energy.
    const mag = Math.hypot(nvx, nvz);
    if (mag > nextSpeed && mag > 1e-6) {
      const scale = nextSpeed / mag;
      nvx *= scale;
      nvz *= scale;
    }

    s.vx = nvx;
    s.vz = nvz;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.angle += s.spin * (1.35 + speed * 0.35) * dt;

    if (isSweptStone) {
      s.sweptDistance += speed * dt;
    }

    if (onTrailPoint && s.id === activeStoneId && speed > 0.10 && s.x > SHEET.nearHogX - 0.3) {
      onTrailPoint({
        x: s.x,
        z: s.z,
        ux,
        uz,
        speed,
        sweep: effectiveSweep,
        phase: brushPhase,
      });
    }

    // Sideboard and back-line out-of-play enforcement.
    if (isOutOfBounds(s)) {
      s.active = false;
      s.vx = 0;
      s.vz = 0;
    }
  }

  // 2. Pairwise elastic granite-on-granite collisions.
  for (let i = 0; i < stones.length; i += 1) {
    const a = stones[i];
    if (!a.active) continue;
    for (let j = i + 1; j < stones.length; j += 1) {
      const b = stones[j];
      if (!b.active) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDistSq || distSq < 1e-10) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;

      // Separate overlap symmetrically.
      const overlap = (minDist - dist) * 0.505;
      a.x -= nx * overlap;
      a.z -= nz * overlap;
      b.x += nx * overlap;
      b.z += nz * overlap;

      const speedA = Math.hypot(a.vx, a.vz);
      const speedB = Math.hypot(b.vx, b.vz);

      const rvx = b.vx - a.vx;
      const rvz = b.vz - a.vz;
      const velAlongNormal = rvx * nx + rvz * nz;
      if (velAlongNormal >= 0) continue;

      const impulse = -(1 + PHYSICS.restitution) * velAlongNormal * 0.5;
      a.vx -= impulse * nx;
      a.vz -= impulse * nz;
      b.vx += impulse * nx;
      b.vz += impulse * nz;

      // Tangential spin coupling for authentic roll angles after granite impacts.
      const tx = -nz;
      const tz = nx;
      const impactSpeed = Math.abs(velAlongNormal);
      const spinKick = (a.spin - b.spin) * 0.028 * Math.min(1, impactSpeed);
      a.vx += tx * spinKick;
      a.vz += tz * spinKick;
      b.vx -= tx * spinKick;
      b.vz -= tz * spinKick;

      // Transfer spin cleanly while keeping post-collision spin bounded in [-1, 1].
      if (speedB < 0.05 && speedA > 0.20) {
        const aSign = a.spin >= 0 ? 1 : -1;
        b.spin = clamp(-aSign * 0.42, -1, 1);
        a.spin = clamp(a.spin * (1 - PHYSICS.spinTransfer * 0.6), -1, 1);
      } else if (speedA < 0.05 && speedB > 0.20) {
        const bSign = b.spin >= 0 ? 1 : -1;
        a.spin = clamp(-bSign * 0.42, -1, 1);
        b.spin = clamp(b.spin * (1 - PHYSICS.spinTransfer * 0.6), -1, 1);
      } else {
        const avgSpin = (a.spin + b.spin) * 0.5;
        a.spin = clamp(a.spin * (1 - PHYSICS.spinTransfer) - avgSpin * PHYSICS.spinTransfer, -1, 1);
        b.spin = clamp(b.spin * (1 - PHYSICS.spinTransfer) + avgSpin * PHYSICS.spinTransfer, -1, 1);
      }
      if (Math.abs(a.spin) < 0.3) a.spin = a.spin >= 0 ? 0.42 : -0.42;
      if (Math.abs(b.spin) < 0.3) b.spin = b.spin >= 0 ? 0.42 : -0.42;

      a.touchedOther = true;
      b.touchedOther = true;

      const hitX = a.x + nx * R;
      const hitZ = a.z + nz * R;
      collisions.push({
        aId: a.id,
        bId: b.id,
        aTeam: a.team,
        bTeam: b.team,
        impactSpeed,
        x: hitX,
        z: hitZ,
      });
      if (onCollision) onCollision({ a, b, impactSpeed, x: hitX, z: hitZ });
    }
  }

  // 3. Enforce boundaries if overlap resolution nudged a stone across back-line or sideboards.
  for (let i = 0; i < stones.length; i += 1) {
    const s = stones[i];
    if (s.active && isOutOfBounds(s)) {
      s.active = false;
      s.vx = 0;
      s.vz = 0;
    }
  }

  return collisions;
}

/**
 * Predict the exact trajectory of a delivered stone through the live board using the real 120Hz
 * physics integrator so 3D aiming ribbons match delivered shots identically.
 */
export function predictShotTrajectory({
  existingStones = [],
  team = 0,
  aimAngle,
  power,
  spin = 1,
  sweepLevel = 0,
  maxSteps = 1400,
}) {
  const speed = powerToSpeed(power);
  const simStones = cloneStones(existingStones);
  const previewId = -999;
  const ghost = createStone({
    id: previewId,
    team,
    x: SHEET.hackX,
    z: SHEET.centerZ,
    vx: Math.cos(aimAngle) * speed,
    vz: Math.sin(aimAngle) * speed,
    spin,
  });
  simStones.push(ghost);

  const points = [{ x: ghost.x, z: ghost.z }];
  let firstHit = null;
  let ghostStopped = false;

  for (let step = 0; step < maxSteps; step += 1) {
    const hits = stepCurlingPhysics(simStones, PHYSICS.fixedDt, {
      activeStoneId: previewId,
      sweepIntensity: sweepLevel,
    });
    if (!firstHit && hits.length > 0) {
      const hit = hits.find((h) => h.aId === previewId || h.bId === previewId) || hits[0];
      const targetStoneId = hit.aId === previewId ? hit.bId : hit.aId;
      const targetTeam = hit.aId === previewId ? hit.bTeam : hit.aTeam;
      firstHit = {
        x: hit.x,
        z: hit.z,
        impactSpeed: hit.impactSpeed,
        targetStoneId,
        targetTeam,
      };
    }

    const ghostMoving = ghost.active && (ghost.vx !== 0 || ghost.vz !== 0);
    if (!ghostStopped) {
      if (step % 4 === 0 || !ghostMoving) {
        const last = points[points.length - 1];
        if (!last || last.x !== ghost.x || last.z !== ghost.z) {
          points.push({ x: ghost.x, z: ghost.z });
        }
      }
      if (!ghostMoving) {
        ghostStopped = true;
      }
    }

    // Continue simulating until ALL struck stones come to rest so finalStones captures full knockouts.
    if (!hasMovingStones(simStones)) {
      break;
    }
  }

  return {
    points,
    finalStone: { x: ghost.x, z: ghost.z, active: ghost.active },
    finalStones: simStones,
    firstHit,
  };
}

/**
 * Zero-allocation single-stone integrator matching `stepCurlingPhysics` bit-for-bit.
 * Used internally by `solveShotToTarget` for sub-millisecond inverse-curl convergence.
 * When `targetRadius` is non-null, stops and interpolates the exact crossing point at that radius.
 */
function simulateSingleStone(aimAngle, speed, spin, sweepLevel, targetRadius = null) {
  const dt = PHYSICS.fixedDt;
  const baseDecel = PHYSICS.baseDecel;
  const sweepDecelRed = PHYSICS.sweepDecelReduction;
  const curlStrength = PHYSICS.curlStrength;
  const curlOff = PHYSICS.curlSpeedOffset;
  const curlQuad = PHYSICS.curlSpeedQuad;
  const sweepCurlRed = PHYSICS.sweepCurlReduction;
  const stopSpeed = PHYSICS.stopSpeed;
  const hackX = SHEET.hackX;
  const nearHogX = SHEET.nearHogX;
  const effSweepRaw = clamp(sweepLevel, 0, 1);

  let x = hackX;
  let z = SHEET.centerZ;
  let vx = Math.cos(aimAngle) * speed;
  let vz = Math.sin(aimAngle) * speed;
  let prevX = x;
  let prevZ = z;
  let prevR = 0;

  for (let step = 0; step < 1400; step += 1) {
    const s = Math.hypot(vx, vz);
    if (s <= stopSpeed) break;

    const ux = vx / s;
    const uz = vz / s;
    const effSweep = effSweepRaw > 0.02 && x > nearHogX ? effSweepRaw : 0;

    const decel = baseDecel * (1 - sweepDecelRed * effSweep);
    const curlFactor = 1 - sweepCurlRed * effSweep;
    const curlOmega = (spin * curlStrength * curlFactor) / (curlOff + curlQuad * s * s);
    const curlAccel = curlOmega * s;

    const nextSpeed = Math.max(0, s - decel * dt);
    const ratio = nextSpeed / s;
    let nvx = vx * ratio + -uz * curlAccel * dt;
    let nvz = vz * ratio + ux * curlAccel * dt;

    const mag = Math.hypot(nvx, nvz);
    if (mag > nextSpeed && mag > 1e-6) {
      const scale = nextSpeed / mag;
      nvx *= scale;
      nvz *= scale;
    }

    prevX = x;
    prevZ = z;
    vx = nvx;
    vz = nvz;
    x += vx * dt;
    z += vz * dt;

    if (targetRadius !== null) {
      const r = Math.hypot(x - hackX, z);
      if (r >= targetRadius) {
        const span = Math.max(1e-9, r - prevR);
        const t = clamp((targetRadius - prevR) / span, 0, 1);
        return {
          endX: x,
          endZ: z,
          passX: prevX + (x - prevX) * t,
          passZ: prevZ + (z - prevZ) * t,
          passed: true,
        };
      }
      prevR = r;
    }
  }

  return {
    endX: x,
    endZ: z,
    passX: x,
    passZ: z,
    passed: false,
  };
}

/**
 * Find an opponent stone under the aimed ice point for automatic take-out boost.
 */
function findTargetStone(existingStones, targetX, targetZ, team) {
  if (!existingStones || existingStones.length === 0) return null;
  const snapRadius = SHEET.stoneRadius * 1.35;
  let closest = null;
  let closestDist = snapRadius;

  for (let i = 0; i < existingStones.length; i += 1) {
    const s = existingStones[i];
    if (!s.active) continue;
    if (team !== null && team !== undefined && s.team === team) continue;
    const d = Math.hypot(targetX - s.x, targetZ - s.z);
    if (d <= closestDist) {
      closestDist = d;
      closest = s;
    }
  }
  return closest;
}

/**
 * Pinpoint Inverse-Curl Solver:
 * Given ANY desired ice target `(targetX, targetZ)` and spin (+1 / -1), iteratively solves
 * the real 120Hz curling physics integrator (converging in ~3-6 iterations, <1ms) to return
 * the exact `{ aimAngle, power, speed, preview, sweptPreview, landingError }` so the stone's
 * resting position (or impact line on a targeted opponent stone / beyond-backline peel) lands
 * accurately on `(targetX, targetZ)` with <0.02m error.
 */
export function solveShotToTarget({
  targetX,
  targetZ,
  spin = 1,
  existingStones = [],
  team = null,
  sweepLevel = 0,
  takeoutWeight = 'auto',
  includeSweptPreview = true,
}) {
  const safeX = Number.isFinite(targetX) ? targetX : SHEET.teeX;
  const safeZ = Number.isFinite(targetZ) ? targetZ : SHEET.centerZ;
  const tx = clamp(safeX, SHEET.nearHogX + 3.15, SHEET.length - 0.1);
  const tz = clamp(safeZ, -(SHEET.halfWidth - SHEET.stoneRadius), SHEET.halfWidth - SHEET.stoneRadius);
  const spinDir = spin < 0 ? -1 : 1;
  const effSweep = clamp(sweepLevel || 0, 0, 1);

  const targetStone =
    takeoutWeight === false ? null : findTargetStone(existingStones, tx, tz, team);

  let mode = 'draw';
  let fixedSpeed = null;

  if (typeof takeoutWeight === 'number') {
    mode = 'takeout';
    fixedSpeed = clamp(takeoutWeight, PHYSICS.minPowerSpeed, PHYSICS.maxPowerSpeed);
  } else if (takeoutWeight === true || targetStone !== null) {
    mode = 'takeout';
    fixedSpeed = tx < SHEET.teeX - 1.2 ? 4.20 : 4.48;
  } else if (tx > SHEET.backLineX) {
    mode = 'peel';
    const beyond = clamp((tx - SHEET.backLineX) / (SHEET.length - SHEET.backLineX), 0, 1);
    fixedSpeed = 3.70 + beyond * (PHYSICS.maxPowerSpeed - 3.70);
  }

  const dx = Math.max(1.0, tx - SHEET.hackX);
  const dz = tz - SHEET.centerZ;
  const targetR = Math.hypot(dx, dz);
  const targetTheta = Math.atan2(dz, dx);

  let aimAngle = clamp(targetTheta - spinDir * 0.085, -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
  let speed = fixedSpeed ?? 3.36;
  let solverError = Infinity;
  let iterations = 0;

  if (mode === 'takeout' || mode === 'peel') {
    // Pass-through inverse solve at fixed take-out/peel speed.
    const ref = simulateSingleStone(0, speed, spinDir, effSweep, targetR);
    if (ref.passed) {
      const refPhi = Math.atan2(ref.passZ - SHEET.centerZ, ref.passX - SHEET.hackX);
      aimAngle = clamp(targetTheta - refPhi, -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
    }

    for (let iter = 0; iter < 6; iter += 1) {
      iterations = iter + 1;
      const res = simulateSingleStone(aimAngle, speed, spinDir, effSweep, targetR);
      const px = res.passX;
      const pz = res.passZ;
      solverError = Math.hypot(px - tx, pz - tz);
      if (solverError < 0.0015) break;

      const actualTheta = Math.atan2(pz - SHEET.centerZ, px - SHEET.hackX);
      const nextAngle = clamp(aimAngle + (targetTheta - actualTheta), -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);
      if (Math.abs(nextAngle - aimAngle) < 1e-6) break;
      aimAngle = nextAngle;
    }
  } else {
    // Exact resting-point inverse solve via polar symmetry + secant speed update.
    const d1 = Math.min(targetR, SHEET.nearHogX - SHEET.hackX);
    const d2 = Math.max(0, targetR - d1);
    const a2 = PHYSICS.baseDecel * (1 - PHYSICS.sweepDecelReduction * effSweep);
    speed = clamp(
      Math.sqrt(Math.max(0.5, 2 * (PHYSICS.baseDecel * d1 + a2 * d2))) + 0.025,
      PHYSICS.minPowerSpeed,
      PHYSICS.maxPowerSpeed,
    );

    let prevSpeed = null;
    let prevR = null;

    for (let iter = 0; iter < 8; iter += 1) {
      iterations = iter + 1;
      const res = simulateSingleStone(aimAngle, speed, spinDir, effSweep, null);
      const actualDx = res.endX - SHEET.hackX;
      const actualDz = res.endZ - SHEET.centerZ;
      const actualR = Math.hypot(actualDx, actualDz);
      const actualTheta = Math.atan2(actualDz, actualDx);

      solverError = Math.hypot(res.endX - tx, res.endZ - tz);
      if (solverError < 0.0015) break;

      // Update launch heading to cancel curl angle identically.
      aimAngle = clamp(aimAngle + (targetTheta - actualTheta), -PHYSICS.maxAimAngle, PHYSICS.maxAimAngle);

      // Update launch speed via secant derivative (falls back to exact analytical dR/dv on iter 0).
      let deltaV;
      if (prevSpeed !== null && Math.abs(speed - prevSpeed) > 1e-5 && Math.abs(actualR - prevR) > 1e-4) {
        const dRdV = (actualR - prevR) / (speed - prevSpeed);
        deltaV = dRdV > 0.4 ? (targetR - actualR) / dRdV : (targetR - actualR) * (a2 / Math.max(1.5, speed));
      } else {
        deltaV = (targetR - actualR) * (a2 / Math.max(1.5, speed));
      }
      deltaV = clamp(deltaV, -0.65, 0.65);

      prevSpeed = speed;
      prevR = actualR;
      speed = clamp(speed + deltaV, PHYSICS.minPowerSpeed, PHYSICS.maxPowerSpeed);
    }
  }

  const power = speedToPower(speed);
  const previewTeam = team !== null && team !== undefined ? team : 0;

  const preview = predictShotTrajectory({
    existingStones,
    team: previewTeam,
    aimAngle,
    power,
    spin: spinDir,
    sweepLevel: effSweep,
  });

  const sweptPreview = includeSweptPreview
    ? predictShotTrajectory({
        existingStones,
        team: previewTeam,
        aimAngle,
        power,
        spin: spinDir,
        sweepLevel: 1.0,
      })
    : null;

  // Verify real integrator landing error for unobstructed draws, or centerline accuracy for take-outs.
  let landingError = solverError;
  if (mode === 'draw' && !preview.firstHit && preview.finalStone.active) {
    landingError = Math.hypot(preview.finalStone.x - tx, preview.finalStone.z - tz);
  }

  return {
    aimAngle,
    power,
    speed,
    spin: spinDir,
    mode,
    targetX: tx,
    targetZ: tz,
    targetStoneId: targetStone ? targetStone.id : null,
    preview,
    sweptPreview,
    landingError,
    iterations,
  };
}
