// Stylized 3D articulated curling athletes & zero-drift procedural animations for Borealis Rink 3D:
// - Delivery Curler: hack crouch -> graceful sliding lunge -> walking step-off -> hard-locked off-lane watch
// - Dual 3D Sweepers: stone-velocity-coupled skating glide + energetic broom scrubbing -> zero-drift planted stop
// - Team Skip: plants upright target broom at exact (targetX, targetZ), waves on sweep, zero-drift stop
// - Clean instant snap across turn/phase transitions (never sideways ghost-drifting with frozen legs!)
import * as THREE from '../vendor/three.module.min.js';
import { SHEET, TEAM_AMBER, TEAM_CRIMSON } from './rinkConstants.js';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

const TEAM_PALETTES = {
  [TEAM_CRIMSON]: {
    jersey: 0xd93545,
    jerseyDark: 0x7a1623,
    stripe: 0xf7fbff,
    accent: 0xf7cb69,
    glove: 0x262f3d,
    broomHead: 0xd93545,
    broomPad: 0x67e8f9,
  },
  [TEAM_AMBER]: {
    jersey: 0xe9a01f,
    jerseyDark: 0x8b5208,
    stripe: 0x162b44,
    accent: 0xfff0b3,
    glove: 0x222d3d,
    broomHead: 0xe9a01f,
    broomPad: 0x7dd3fc,
  },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function moveTowardAngle(current, target, maxStep) {
  let diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

// Local character forward is +X, up is +Y, character-right is +Z.
function faceYaw(dx, dz) {
  return Math.atan2(-dz, dx);
}

/**
 * Move pos toward (tx, tz) at bounded finite speed (never asymptotic exponential tail!).
 * Returns actual speed moved (m/s) so leg animations lock tightly to physical ground velocity.
 */
function moveTowardXZ(pos, tx, tz, maxSpeed, dt) {
  const dx = tx - pos.x;
  const dz = tz - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4 || maxSpeed <= 0 || dt <= 0) {
    return 0;
  }
  const maxStep = maxSpeed * dt;
  if (dist <= maxStep) {
    pos.x = tx;
    pos.z = tz;
    return dist / dt;
  }
  const inv = maxStep / dist;
  pos.x += dx * inv;
  pos.z += dz * inv;
  return maxSpeed;
}

function enableShadows(obj) {
  obj.traverse((child) => {
    if (child.isMesh && !child.userData.noShadow) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function createSharedMaterials() {
  return {
    jersey: new THREE.MeshStandardMaterial({ color: 0xd93545, roughness: 0.46, metalness: 0.06 }),
    jerseyDark: new THREE.MeshStandardMaterial({ color: 0x7a1623, roughness: 0.52, metalness: 0.06 }),
    stripe: new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.38, metalness: 0.05 }),
    accent: new THREE.MeshStandardMaterial({ color: 0xf7cb69, roughness: 0.36, metalness: 0.22 }),
    glove: new THREE.MeshStandardMaterial({ color: 0x262f3d, roughness: 0.55, metalness: 0.08 }),
    pants: new THREE.MeshStandardMaterial({ color: 0x1b2638, roughness: 0.62, metalness: 0.05 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf7d5bc, roughness: 0.62, metalness: 0.02 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x151e2c, roughness: 0.2, metalness: 0.1 }),
    eyeSpec: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    shoeUpper: new THREE.MeshStandardMaterial({ color: 0xeff6fc, roughness: 0.45, metalness: 0.05 }),
    shoeSole: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.05 }),
    sliderSole: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.15 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.48 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75, metalness: 0.05 }),
    broomHead: new THREE.MeshStandardMaterial({ color: 0xd93545, roughness: 0.35, metalness: 0.12 }),
    broomPad: new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.05,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      color: 0x0c2438,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    targetHalo: new THREE.MeshBasicMaterial({
      color: 0xf6d285,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };
}

function createCurlingBroom(mats) {
  const group = new THREE.Group();

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.25), mats.broomPad);
  pad.position.set(0, 0.013, 0);
  group.add(pad);

  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.028, 0.23), mats.broomHead);
  shell.position.set(0, 0.036, 0);
  group.add(shell);

  const hosel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.06, 8), mats.carbon);
  hosel.position.set(0, 0.072, 0);
  group.add(hosel);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0165, 1.36, 10), mats.carbon);
  shaft.position.set(0, 0.76, 0);
  group.add(shaft);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0168, 0.14, 10), mats.accent);
  band.position.set(0, 0.42, 0);
  group.add(band);

  const lowerGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.19, 10), mats.grip);
  lowerGrip.position.set(0, 0.72, 0);
  group.add(lowerGrip);

  const upperGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.22, 10), mats.grip);
  upperGrip.position.set(0, 1.24, 0);
  group.add(upperGrip);

  const endCap = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), mats.broomHead);
  endCap.position.set(0, 1.44, 0);
  group.add(endCap);

  enableShadows(group);
  return group;
}

function createLeg(mats, isSliderFoot) {
  const hip = new THREE.Group();

  const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.37, 10), mats.pants);
  thigh.position.set(0, -0.19, 0);
  hip.add(thigh);

  const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), mats.pants);
  hip.add(hipCap);

  const knee = new THREE.Group();
  knee.position.set(0, -0.38, 0);
  hip.add(knee);

  const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mats.pants);
  knee.add(kneeJoint);

  const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.36, 10), mats.pants);
  shin.position.set(0, -0.18, 0);
  knee.add(shin);

  const ankle = new THREE.Group();
  ankle.position.set(0, -0.37, 0);
  knee.add(ankle);

  const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.105), mats.shoeUpper);
  shoeBody.position.set(0.045, -0.025, 0);
  ankle.add(shoeBody);

  const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), mats.jersey);
  toeCap.scale.set(1.2, 0.78, 0.98);
  toeCap.position.set(0.145, -0.032, 0);
  ankle.add(toeCap);

  const sole = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.022, 0.11),
    isSliderFoot ? mats.sliderSole : mats.shoeSole,
  );
  sole.position.set(0.05, -0.072, 0);
  ankle.add(sole);

  return { hip, knee, ankle };
}

function createIKArm(mats, shoulderPos) {
  const upperLen = 0.27;
  const lowerLen = 0.26;

  const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mats.jersey);
  shoulderJoint.position.copy(shoulderPos);

  const upperMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.041, upperLen, 10), mats.jerseyDark);
  const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), mats.jerseyDark);
  const lowerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.033, lowerLen, 10), mats.jersey);
  const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), mats.glove);

  return {
    shoulderPos: shoulderPos.clone(),
    upperLen,
    lowerLen,
    shoulderJoint,
    upperMesh,
    elbowJoint,
    lowerMesh,
    handMesh,
  };
}

function createAthleteRig(mats, style) {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  shadow.userData.noShadow = true;
  shadow.userData.noIceReflection = true;
  root.add(shadow);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.85, 0);
  root.add(pelvis);

  const hipBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.15, 12), mats.pants);
  hipBlock.scale.set(0.86, 1, 1.18);
  pelvis.add(hipBlock);

  const leftLeg = createLeg(mats, true);
  leftLeg.hip.position.set(0, -0.02, -0.105);
  pelvis.add(leftLeg.hip);

  const rightLeg = createLeg(mats, false);
  rightLeg.hip.position.set(0, -0.02, 0.105);
  pelvis.add(rightLeg.hip);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.06, 0);
  pelvis.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.135, 0.46, 14), mats.jersey);
  chest.scale.set(0.80, 1, 1.14);
  chest.position.set(0, 0.24, 0);
  torsoPivot.add(chest);

  const chestStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.156, 0.10, 14), mats.stripe);
  chestStripe.scale.set(0.82, 1, 1.16);
  chestStripe.position.set(0, 0.29, 0);
  torsoPivot.add(chestStripe);

  const trimStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.150, 0.032, 14), mats.accent);
  trimStripe.scale.set(0.825, 1, 1.165);
  trimStripe.position.set(0, 0.225, 0);
  torsoPivot.add(trimStripe);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 0.075, 12), mats.jerseyDark);
  collar.position.set(0, 0.47, 0);
  torsoPivot.add(collar);

  if (style.scarf) {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.028, 8, 16), mats.stripe);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0.01, 0.495, 0);
    torsoPivot.add(scarf);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0.01, 0.56, 0);
  torsoPivot.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.09, 10), mats.skin);
  neck.position.set(0, -0.02, 0);
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), mats.skin);
  headMesh.scale.set(0.98, 1.04, 0.96);
  headMesh.position.set(0, 0.11, 0);
  headGroup.add(headMesh);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mats.eye);
    eye.scale.set(0.55, 1.15, 0.95);
    eye.position.set(0.132, 0.105, side * 0.048);
    headGroup.add(eye);

    const spec = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), mats.eyeSpec);
    spec.position.set(0.143, 0.115, side * 0.043);
    spec.userData.noShadow = true;
    headGroup.add(spec);
  }

  const hairMat = new THREE.MeshStandardMaterial({
    color: style.hairColor,
    roughness: 0.55,
    metalness: 0.05,
  });
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.153, 14, 12, Math.PI * 0.35, Math.PI * 1.3), hairMat);
  hairBack.position.set(-0.012, 0.125, 0);
  headGroup.add(hairBack);

  const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.21), hairMat);
  bangs.position.set(0.105, 0.185, 0);
  bangs.rotation.z = 0.22;
  headGroup.add(bangs);

  if (style.headgear === 'ponytail') {
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.021, 8, 18), mats.jersey);
    headband.rotation.x = Math.PI / 2;
    headband.rotation.y = 0.15;
    headband.position.set(0, 0.175, 0);
    headGroup.add(headband);

    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hairTop.position.set(0, 0.125, 0);
    headGroup.add(hairTop);

    const ponytail = new THREE.Group();
    ponytail.position.set(-0.14, 0.15, 0);
    const ponyTie = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.012, 6, 12), mats.accent);
    ponyTie.rotation.y = Math.PI / 2;
    ponytail.add(ponyTie);
    const ponyTailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.24, 10), hairMat);
    ponyTailMesh.rotation.z = 2.35;
    ponyTailMesh.position.set(-0.085, -0.055, 0);
    ponytail.add(ponyTailMesh);
    headGroup.add(ponytail);
  } else {
    const beanieMat = style.altBeanie ? mats.jerseyDark : mats.jersey;
    const cuffMat = style.altBeanie ? mats.accent : mats.stripe;
    const beanieDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.156, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      beanieMat,
    );
    beanieDome.position.set(-0.008, 0.145, 0);
    beanieDome.rotation.z = 0.12;
    headGroup.add(beanieDome);

    const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.028, 8, 18), cuffMat);
    beanieCuff.rotation.x = Math.PI / 2;
    beanieCuff.rotation.y = 0.12;
    beanieCuff.position.set(-0.006, 0.178, 0);
    headGroup.add(beanieCuff);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mats.accent);
    pom.position.set(-0.035, 0.315, 0);
    headGroup.add(pom);
  }

  const leftArm = createIKArm(mats, new THREE.Vector3(0, 0.42, -0.21));
  const rightArm = createIKArm(mats, new THREE.Vector3(0, 0.42, 0.21));
  for (const arm of [leftArm, rightArm]) {
    torsoPivot.add(arm.shoulderJoint, arm.upperMesh, arm.elbowJoint, arm.lowerMesh, arm.handMesh);
  }

  enableShadows(root);
  return {
    root,
    shadow,
    pelvis,
    torsoPivot,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
  };
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vElbow = new THREE.Vector3();
const _vHand = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vLocal = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBroomDir = new THREE.Vector3();
const _qTmp = new THREE.Quaternion();

function orientSegment(mesh, from, to) {
  _vMid.addVectors(from, to).multiplyScalar(0.5);
  mesh.position.copy(_vMid);
  _vDir.subVectors(to, from);
  const len = _vDir.length();
  if (len > 1e-5) {
    _vDir.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(DOWN, _vDir);
  }
}

function solveArmLocal(arm, targetLocal, poleLocal) {
  const s = arm.shoulderPos;
  const L1 = arm.upperLen;
  const L2 = arm.lowerLen;

  _vA.subVectors(targetLocal, s);
  const rawDist = _vA.length();
  const maxReach = L1 + L2 - 0.004;
  const dist = clamp(rawDist, 0.07, maxReach);
  if (rawDist > 1e-5) {
    _vDir.copy(_vA).divideScalar(rawDist);
  } else {
    _vDir.set(1, -0.3, 0).normalize();
  }

  const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  _vBend.copy(poleLocal).addScaledVector(_vDir, -poleLocal.dot(_vDir));
  if (_vBend.lengthSq() < 1e-5) {
    _vBend.set(-0.4, -0.5, s.z >= 0 ? 0.6 : -0.6);
    _vBend.addScaledVector(_vDir, -_vBend.dot(_vDir));
  }
  _vBend.normalize();

  _vElbow.copy(s).addScaledVector(_vDir, L1 * cosA).addScaledVector(_vBend, L1 * sinA);
  _vHand.copy(s).addScaledVector(_vDir, dist);

  orientSegment(arm.upperMesh, s, _vElbow);
  arm.elbowJoint.position.copy(_vElbow);
  orientSegment(arm.lowerMesh, _vElbow, _vHand);
  arm.handMesh.position.copy(_vHand);
}

function solveArmWorld(rig, arm, worldTarget, poleLocal) {
  _vLocal.copy(worldTarget);
  rig.torsoPivot.worldToLocal(_vLocal);
  solveArmLocal(arm, _vLocal, poleLocal);
}

function placeBroom(broom, padWorld, topWorld) {
  broom.position.copy(padWorld);
  _vBroomDir.subVectors(topWorld, padWorld);
  if (_vBroomDir.lengthSq() < 1e-6) {
    _vBroomDir.set(0, 1, 0);
  } else {
    _vBroomDir.normalize();
  }
  _qTmp.setFromUnitVectors(UP, _vBroomDir);
  broom.quaternion.copy(_qTmp);
}

export class CurlerCharacters3D {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'CurlerCharacters3D';
    this.scene.add(this.group);

    this.mats = createSharedMaterials();
    this.currentTeam = -1;

    this.curler = createAthleteRig(this.mats, { hairColor: 0x3b251c, headgear: 'ponytail' });
    this.sweeperL = createAthleteRig(this.mats, { hairColor: 0xd9b06a, headgear: 'beanie', altBeanie: false });
    this.sweeperR = createAthleteRig(this.mats, { hairColor: 0x1c212e, headgear: 'beanie', altBeanie: true });
    this.skip = createAthleteRig(this.mats, { hairColor: 0x8b4424, headgear: 'beanie', scarf: true });

    this.curlerBroom = createCurlingBroom(this.mats);
    this.sweeperLBroom = createCurlingBroom(this.mats);
    this.sweeperRBroom = createCurlingBroom(this.mats);
    this.skipBroom = createCurlingBroom(this.mats);

    this.skipTargetRing = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.165, 28), this.mats.targetHalo);
    this.skipTargetRing.rotation.x = -Math.PI / 2;
    this.skipTargetRing.position.y = 0.011;
    this.skipTargetRing.userData.noShadow = true;
    this.skipTargetRing.userData.noIceReflection = true;

    this.group.add(
      this.curler.root,
      this.sweeperL.root,
      this.sweeperR.root,
      this.skip.root,
      this.curlerBroom,
      this.sweeperLBroom,
      this.sweeperRBroom,
      this.skipBroom,
      this.skipTargetRing,
    );

    this.animTime = 0;
    this.skatePhase = 0;
    this.skipWalkPhase = 0;
    this.deliveryElapsed = 0;
    this.deliveryAngle = 0;
    this.lastPhase = null;
    this.lastTeam = null;
    this.lastActiveStoneId = null;
    this.lastStoneX = SHEET.hackX;
    this.initialized = false;

    this.curlerPos = new THREE.Vector3(SHEET.hackX - 0.56, 0, 0);
    this.curlerYaw = 0;
    this.sweeperLPos = new THREE.Vector3(3.15, 0, -1.68);
    this.sweeperLYaw = faceYaw(0.75, 0.65);
    this.sweeperRPos = new THREE.Vector3(3.45, 0, 1.68);
    this.sweeperRYaw = faceYaw(0.75, -0.65);
    this.skipPos = new THREE.Vector3(SHEET.backLineX + 0.56, 0, -0.45);
    this.skipYaw = Math.PI;

    this.applyTeamPalette(TEAM_CRIMSON);
  }

  applyTeamPalette(teamId) {
    const id = teamId === TEAM_AMBER ? TEAM_AMBER : TEAM_CRIMSON;
    if (this.currentTeam === id) return;
    this.currentTeam = id;
    const p = TEAM_PALETTES[id];
    this.mats.jersey.color.setHex(p.jersey);
    this.mats.jerseyDark.color.setHex(p.jerseyDark);
    this.mats.stripe.color.setHex(p.stripe);
    this.mats.accent.color.setHex(p.accent);
    this.mats.glove.color.setHex(p.glove);
    this.mats.broomHead.color.setHex(p.broomHead);
    this.mats.broomPad.color.setHex(p.broomPad);
  }

  /**
   * Expose exact 3D athlete positions for automated zero-drift verification.
   */
  getCharacterPositions() {
    return {
      curler: { x: this.curler.root.position.x, z: this.curler.root.position.z },
      sweeperL: { x: this.sweeperL.root.position.x, z: this.sweeperL.root.position.z },
      sweeperR: { x: this.sweeperR.root.position.x, z: this.sweeperR.root.position.z },
      skip: { x: this.skip.root.position.x, z: this.skip.root.position.z },
    };
  }

  /**
   * Synchronize all 3D athletes & brooms with ZERO residual drift.
   */
  sync(state, dt = 1 / 60) {
    const safeDt = clamp(dt || 0, 0, 0.1);
    const firstFrame = !this.initialized || safeDt === 0;
    this.animTime = state.elapsedTime ?? (this.animTime + safeDt);

    const team = state.deliveringTeam ?? TEAM_CRIMSON;
    this.applyTeamPalette(team);

    const phase = state.phase || 'aim';
    const activeStone =
      state.activeStoneId != null && Array.isArray(state.stones)
        ? state.stones.find((s) => s.id === state.activeStoneId && s.active)
        : null;

    const prevPhase = this.lastPhase;
    const phaseChanged = prevPhase !== null && phase !== prevPhase;
    const teamChanged = this.lastTeam !== null && team !== this.lastTeam;
    const stoneChanged = state.activeStoneId !== this.lastActiveStoneId;
    const bigJump = activeStone && Math.abs(activeStone.x - this.lastStoneX) > 2.0;

    // Continuous motion only happens for (aim <-> power), (aim/power -> sliding), and (sliding -> settling).
    // Every other transition (turn swap, end summary, match over, title, showcase load) SNAPS cleanly
    // so athletes NEVER drift sideways across the ice with frozen legs!
    const isLaunch = (prevPhase === 'aim' || prevPhase === 'power') && phase === 'sliding';
    const isSettle = prevPhase === 'sliding' && phase === 'settling';
    const isAimToggle =
      (prevPhase === 'aim' && phase === 'power') || (prevPhase === 'power' && phase === 'aim');
    const continuousTransition = !phaseChanged || isLaunch || isSettle || isAimToggle;

    const shouldSnap =
      firstFrame ||
      teamChanged ||
      bigJump ||
      !continuousTransition ||
      (stoneChanged && !isLaunch && !isSettle);

    if (isLaunch) {
      this.deliveryElapsed = 0;
      this.deliveryAngle = state.aimAngle || 0;
    } else if (phase === 'sliding' && shouldSnap) {
      // Static showcase or mid-slide jump: derive elapsed delivery timing cleanly from stone distance.
      const dist = activeStone ? Math.max(0, activeStone.x - SHEET.hackX) : 6.0;
      this.deliveryElapsed = dist / 3.2;
      this.deliveryAngle = state.aimAngle || 0;
    } else if (phase === 'sliding' || phase === 'settling') {
      this.deliveryElapsed += safeDt;
    } else {
      this.deliveryElapsed = 0;
      this.deliveryAngle = state.aimAngle || 0;
    }

    this.lastPhase = phase;
    this.lastTeam = team;
    this.lastActiveStoneId = state.activeStoneId ?? null;
    this.lastStoneX = activeStone ? activeStone.x : SHEET.hackX;

    const sweepAmt = phase === 'sliding' ? clamp(state.sweepIntensity || 0, 0, 1) : 0;
    this.mats.broomPad.emissiveIntensity = 0.18 + sweepAmt * 0.95;

    this.updateDeliveryCurler(state, activeStone, safeDt, shouldSnap);
    this.updateDualSweepers(state, activeStone, safeDt, shouldSnap, sweepAmt);
    this.updateSkip(state, activeStone, safeDt, shouldSnap, sweepAmt);

    this.initialized = true;
  }

  updateDeliveryCurler(state, activeStone, dt, snap) {
    const rig = this.curler;
    const phase = state.phase || 'aim';
    const aimAngle = state.aimAngle || 0;
    const breath = Math.sin(this.animTime * 2.4);

    // End Summary / Match Over: snap cleanly onto far apron watching & cheering (zero drift!).
    if (phase === 'endSummary' || phase === 'matchOver') {
      const tx = 5.4;
      const tz = -2.08;
      this.curlerPos.set(tx, 0, tz);
      this.curlerYaw = faceYaw(SHEET.teeX - tx, -tz);
      this.poseStandingWatch(rig, this.curlerBroom, this.curlerPos, this.curlerYaw, 0.0, true, 0);
      return;
    }

    // Title: stand poised beside the hack ready for match start (zero drift!).
    if (phase === 'title') {
      const tx = 1.55;
      const tz = -1.35;
      this.curlerPos.set(tx, 0, tz);
      this.curlerYaw = faceYaw(SHEET.teeX - tx, -tz);
      this.poseStandingWatch(rig, this.curlerBroom, this.curlerPos, this.curlerYaw, 0.0, false, 0);
      return;
    }

    // Aim / Power: crouched in the hack aligned directly to aimAngle.
    // While charging (phase === 'power'), pull deeper back into a tense coiled crouch proportional to chargePower!
    if (phase === 'aim' || phase === 'power') {
      const dirX = Math.cos(aimAngle);
      const dirZ = Math.sin(aimAngle);
      const hackX = SHEET.hackX;
      const charging = phase === 'power' || Boolean(state.chargeActive);
      const chargeAmt = charging ? clamp(state.chargePower ?? state.aimPower ?? 0, 0, 1) : 0;
      const pullBack = chargeAmt * 0.08;
      const quiver = chargeAmt > 0.72 ? Math.sin(this.animTime * 28) * 0.005 * ((chargeAmt - 0.72) / 0.28) : 0;

      this.curlerPos.set(hackX - dirX * (0.56 + pullBack), 0, -dirZ * (0.56 + pullBack));
      this.curlerYaw = faceYaw(dirX, dirZ);

      rig.root.position.set(this.curlerPos.x, 0, this.curlerPos.z);
      rig.root.rotation.set(0, this.curlerYaw, 0);

      rig.pelvis.position.set(0, 0.56 - chargeAmt * 0.13 + breath * 0.011 * (1 - chargeAmt * 0.7) + quiver, 0);
      rig.torsoPivot.rotation.set(0, 0, -0.58 - chargeAmt * 0.18 - breath * 0.020 * (1 - chargeAmt * 0.6));
      rig.headGroup.rotation.set(0, 0, 0.44 + chargeAmt * 0.14);

      rig.leftLeg.hip.rotation.set(0.08, 0, 1.18 + chargeAmt * 0.22);
      rig.leftLeg.knee.rotation.set(0, 0, -1.55 - chargeAmt * 0.22);
      rig.leftLeg.ankle.rotation.set(0, 0, 0.37 + chargeAmt * 0.05);

      rig.rightLeg.hip.rotation.set(-0.08, 0, 0.42 - chargeAmt * 0.52);
      rig.rightLeg.knee.rotation.set(0, 0, -1.38 + chargeAmt * 0.25);
      rig.rightLeg.ankle.rotation.set(0, 0, 0.85 - chargeAmt * 0.20);

      rig.root.updateMatrixWorld(true);

      // Right gloved hand stays locked onto the granite stone's gooseneck handle at (hackX, 0.185, 0)!
      _vB.set(hackX, 0.185, 0);
      _vPole.set(-0.35, 0.35, 0.85);
      solveArmWorld(rig, rig.rightArm, _vB, _vPole);

      const padWorld = new THREE.Vector3(this.curlerPos.x + 0.16, 0.024, this.curlerPos.z - 0.62);
      const topWorld = new THREE.Vector3(this.curlerPos.x + 0.34, 0.62 - chargeAmt * 0.08, this.curlerPos.z - 0.28);
      placeBroom(this.curlerBroom, padWorld, topWorld);
      const gripWorld = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.72);
      _vPole.set(-0.4, 0.45, -0.85);
      solveArmWorld(rig, rig.leftArm, gripWorld, _vPole);
      return;
    }

    // Settling beat (all stones stopped) OR after delivery follow-through (t >= 2.25s):
    // HARD-LOCKED off-lane at (2.15, -1.78) with ZERO position drift!
    const LUNGE_END = 1.40; // Graceful sliding lunge out of hack tuned for 0.52 m/s^2 pace
    const STEP_END = 2.25;  // Smooth athletic walk onto far flank, then hard-locked!
    const sideX = 2.15;
    const sideZ = -1.78;

    if (phase === 'settling' || this.deliveryElapsed >= STEP_END || !activeStone) {
      if (snap || this.deliveryElapsed >= STEP_END) {
        this.curlerPos.set(sideX, 0, sideZ);
      }
      // Freeze curler position 100% during settling (zero drift!).
      const lookX = activeStone ? activeStone.x - this.curlerPos.x : SHEET.teeX - this.curlerPos.x;
      const lookZ = activeStone ? activeStone.z - this.curlerPos.z : -this.curlerPos.z;
      const targetYaw = faceYaw(lookX, lookZ);
      this.curlerYaw = phase === 'settling' ? this.curlerYaw : (snap ? targetYaw : moveTowardAngle(this.curlerYaw, targetYaw, dt * 4.5));
      this.poseStandingWatch(rig, this.curlerBroom, this.curlerPos, this.curlerYaw, 0.0, false, 0);
      return;
    }

    const dirX = Math.cos(this.deliveryAngle);
    const dirZ = Math.sin(this.deliveryAngle);
    const lungeMaxX = SHEET.hackX - 0.34 + dirX * 2.15;
    const lungeMaxZ = dirZ * 2.15;

    if (this.deliveryElapsed < LUNGE_END) {
      // Phase A: Athletic Olympic sliding lunge out of the hack!
      const u = clamp(this.deliveryElapsed / LUNGE_END, 0, 1);
      // Ease-out glide (fast launch decelerating smoothly as curler releases stone).
      const glide = 1 - Math.pow(1 - u, 2.2);
      const tx = SHEET.hackX - 0.34 + dirX * (glide * 2.15);
      const tz = dirZ * (glide * 2.15);
      this.curlerPos.set(tx, 0, tz);
      this.curlerYaw = faceYaw(dirX, dirZ);

      const riseBlend = smoothstep((u - 0.72) / 0.28);

      rig.root.position.set(this.curlerPos.x, 0, this.curlerPos.z);
      rig.root.rotation.set(0, this.curlerYaw, 0);

      rig.pelvis.position.set(0, lerp(0.41, 0.66, riseBlend), 0);
      rig.torsoPivot.rotation.set(0, 0, lerp(-0.68, -0.34, riseBlend));
      rig.headGroup.rotation.set(0, 0, lerp(0.56, 0.26, riseBlend));

      rig.leftLeg.hip.rotation.set(0.05, 0, lerp(1.42, 0.68, riseBlend));
      rig.leftLeg.knee.rotation.set(0, 0, lerp(-1.82, -0.92, riseBlend));
      rig.leftLeg.ankle.rotation.set(0, 0, lerp(0.42, 0.24, riseBlend));

      rig.rightLeg.hip.rotation.set(-0.04, 0, lerp(-1.18, -0.45, riseBlend));
      rig.rightLeg.knee.rotation.set(0, 0, lerp(-0.18, -0.15, riseBlend));
      rig.rightLeg.ankle.rotation.set(0, 0, lerp(-0.55, -0.15, riseBlend));

      rig.root.updateMatrixWorld(true);

      // Delivery arm extends smoothly forward along release vector.
      const followTarget = new THREE.Vector3(
        this.curlerPos.x + dirX * 0.74,
        lerp(0.24 + u * 0.16, 0.56, riseBlend),
        this.curlerPos.z + dirZ * 0.74 + 0.12,
      );
      _vPole.set(-0.3, 0.25, 0.85);
      solveArmWorld(rig, rig.rightArm, followTarget, _vPole);

      // Stabilizer broom gliding cleanly alongside left hip.
      const padWorld = new THREE.Vector3(
        this.curlerPos.x - dirZ * 0.36 - dirX * 0.16,
        0.024,
        this.curlerPos.z + dirX * 0.36 - 0.84 * (1 - riseBlend) - 0.35 * riseBlend,
      );
      const topWorld = new THREE.Vector3(
        this.curlerPos.x + dirX * 0.16,
        lerp(0.48, 1.08, riseBlend),
        this.curlerPos.z - 0.42,
      );
      placeBroom(this.curlerBroom, padWorld, topWorld);
      const gripWorld = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.68);
      _vPole.set(-0.35, 0.45, -0.85);
      solveArmWorld(rig, rig.leftArm, gripWorld, _vPole);
      return;
    }

    // Phase B (LUNGE_END..STEP_END): Stand smoothly and walk neatly off-lane with real foot steps!
    const w = clamp((this.deliveryElapsed - LUNGE_END) / (STEP_END - LUNGE_END), 0, 1);
    const e = smoothstep(w);
    this.curlerPos.set(lerp(lungeMaxX, sideX, e), 0, lerp(lungeMaxZ, sideZ, e));
    const walkYaw = faceYaw(sideX - lungeMaxX, sideZ - lungeMaxZ);
    const watchYaw = faceYaw(activeStone.x - sideX, activeStone.z - sideZ);
    this.curlerYaw = w < 0.75 ? walkYaw : lerp(walkYaw, watchYaw, (w - 0.75) / 0.25);
    const walkStride = Math.sin(w * Math.PI * 3) * (1 - Math.abs(w * 2 - 1));
    this.poseStandingWatch(rig, this.curlerBroom, this.curlerPos, this.curlerYaw, 0.0, false, walkStride * 0.45);
  }

  updateDualSweepers(state, activeStone, dt, snap, sweepAmt) {
    const phase = state.phase || 'aim';
    const brushPhase = state.brushPhase || 0;

    // End Summary / Match Over: snap cleanly off-lane on far apron (zero drift!).
    if (phase === 'endSummary' || phase === 'matchOver') {
      this.sweeperLPos.set(6.25, 0, -2.08);
      this.sweeperLYaw = faceYaw(SHEET.teeX - 6.25, 2.08);
      this.sweeperRPos.set(7.1, 0, -2.08);
      this.sweeperRYaw = faceYaw(SHEET.teeX - 7.1, 2.08);

      this.poseStandingWatch(this.sweeperL, this.sweeperLBroom, this.sweeperLPos, this.sweeperLYaw, 0.5, true, 0);
      this.poseStandingWatch(this.sweeperR, this.sweeperRBroom, this.sweeperRPos, this.sweeperRYaw, 1.1, true, 0);
      return;
    }

    // Aim / Power / Title: parked cleanly on near-hog flanks (zero drift!).
    if (phase === 'aim' || phase === 'power' || phase === 'title') {
      this.sweeperLPos.set(3.15, 0, -1.68);
      this.sweeperLYaw = faceYaw(0.75, 0.65);
      this.sweeperRPos.set(3.45, 0, 1.68);
      this.sweeperRYaw = faceYaw(0.75, -0.65);

      this.poseSweeperReady(this.sweeperL, this.sweeperLBroom, this.sweeperLPos, -1, 0);
      this.poseSweeperReady(this.sweeperR, this.sweeperRBroom, this.sweeperRPos, +1, 1.3);
      return;
    }

    // Settling beat OR stone completely stopped/removed:
    // PLANT BOTH SWEEPERS 100.000% AT THEIR CURRENT (x, z) — LITERALLY 0.000m RESIDUAL DRIFT!
    const vx = activeStone ? (activeStone.vx ?? 0) : 0;
    const vz = activeStone ? (activeStone.vz ?? 0) : 0;
    const spd = Math.hypot(vx, vz);

    if (phase === 'settling' || !activeStone || spd <= 0.18) {
      // Zero position update, zero yaw drift, grounded planted watching stance!
      this.poseStandingWatch(this.sweeperL, this.sweeperLBroom, this.sweeperLPos, this.sweeperLYaw, 0.3, false, 0);
      this.poseStandingWatch(this.sweeperR, this.sweeperRBroom, this.sweeperRPos, this.sweeperRYaw, 0.9, false, 0);
      return;
    }

    // Active sliding stone (spd > 0.18 m/s): smooth velocity-coupled skating glide!
    const ux = vx / spd;
    const uz = vz / spd;
    const px = -uz;
    const pz = ux;

    // Smoothly brake sweeper movement speed to 0 as stone approaches 0.18 m/s!
    const brakeFactor = smoothstep((spd - 0.18) / 0.28);

    if (snap) {
      this.skatePhase = activeStone.x * 2.1;
    } else {
      this.skatePhase += spd * dt * 2.35;
    }

    const engage = clamp((activeStone.x - (SHEET.hackX + 0.9)) / 1.4, 0, 1);
    const lateralGap = lerp(0.84, 0.68, sweepAmt);

    const specs = [
      {
        rig: this.sweeperL,
        broom: this.sweeperLBroom,
        pos: this.sweeperLPos,
        yawKey: 'sweeperLYaw',
        side: -1,
        along: 0.34,
        padAhead: 0.28,
        phaseOffset: 0,
        waitX: 3.15,
        waitZ: -1.68,
      },
      {
        rig: this.sweeperR,
        broom: this.sweeperRBroom,
        pos: this.sweeperRPos,
        yawKey: 'sweeperRYaw',
        side: +1,
        along: 0.66,
        padAhead: 0.56,
        phaseOffset: Math.PI,
        waitX: 3.45,
        waitZ: 1.68,
      },
    ];

    for (const sp of specs) {
      let targetX = clamp(
        lerp(sp.waitX, activeStone.x + ux * sp.along + px * sp.side * lateralGap, engage),
        1.5,
        SHEET.backLineX - 0.15,
      );
      let targetZ = clamp(
        lerp(sp.waitZ, activeStone.z + uz * sp.along + pz * sp.side * lateralGap, engage),
        -(SHEET.halfWidth - 0.26),
        SHEET.halfWidth - 0.26,
      );

      // Soft avoidance away from resting granite stones.
      if (Array.isArray(state.stones)) {
        for (const st of state.stones) {
          if (!st || !st.active || st.id === activeStone.id) continue;
          const sz = st.z !== undefined ? st.z : (st.y ?? 0);
          const ddx = targetX - st.x;
          const ddz = targetZ - sz;
          const d = Math.hypot(ddx, ddz);
          if (d < 0.48 && d > 1e-4) {
            const push = (0.48 - d) / d;
            targetX = clamp(targetX + ddx * push, 1.4, SHEET.backLineX - 0.15);
            targetZ = clamp(targetZ + ddz * push, -(SHEET.halfWidth - 0.24), SHEET.halfWidth - 0.24);
          }
        }
      }

      let groundSpd = 0;
      if (snap) {
        sp.pos.set(targetX, 0, targetZ);
        groundSpd = spd;
      } else {
        const maxSweeperSpeed = Math.max(spd * 1.45, 2.6) * brakeFactor;
        groundSpd = moveTowardXZ(sp.pos, targetX, targetZ, maxSweeperSpeed, dt);
      }

      const faceDx = ux * 0.62 - px * sp.side * 0.78;
      const faceDz = uz * 0.62 - pz * sp.side * 0.78;
      const targetYaw = faceYaw(faceDx, faceDz);
      this[sp.yawKey] = snap ? targetYaw : moveTowardAngle(this[sp.yawKey], targetYaw, dt * 6.5 * brakeFactor);

      const scrubSin = Math.sin(brushPhase + sp.phaseOffset);
      const scrubCos = Math.cos(brushPhase + sp.phaseOffset);
      const strideAmp = clamp(groundSpd / 2.2, 0, 1) * brakeFactor;
      const stride = Math.sin(this.skatePhase + (sp.side > 0 ? 0.9 : 0)) * strideAmp;

      sp.rig.root.position.set(sp.pos.x, 0, sp.pos.z);
      sp.rig.root.rotation.set(0, this[sp.yawKey], 0);

      const crouchY = lerp(0.82, 0.68, sweepAmt * brakeFactor) + Math.abs(stride) * 0.022;
      const forwardLean = lerp(0.16, 0.62, sweepAmt * brakeFactor) + sweepAmt * brakeFactor * 0.08 * scrubCos;
      const torsoTwist = sweepAmt * brakeFactor * 0.24 * scrubSin * sp.side;

      sp.rig.pelvis.position.set(0, crouchY, 0);
      sp.rig.torsoPivot.rotation.set(0, torsoTwist, -forwardLean);
      sp.rig.headGroup.rotation.set(0, -torsoTwist * 0.5, forwardLean * 0.68);

      sp.rig.leftLeg.hip.rotation.set(0.06, 0, 0.14 + stride * 0.42 + sweepAmt * brakeFactor * 0.16);
      sp.rig.leftLeg.knee.rotation.set(0, 0, -0.24 - Math.max(0, stride) * 0.35 - sweepAmt * brakeFactor * 0.25);
      sp.rig.leftLeg.ankle.rotation.set(0, 0, 0.10);

      sp.rig.rightLeg.hip.rotation.set(-0.06, 0, 0.14 - stride * 0.42 + sweepAmt * brakeFactor * 0.16);
      sp.rig.rightLeg.knee.rotation.set(0, 0, -0.24 - Math.max(0, -stride) * 0.35 - sweepAmt * brakeFactor * 0.25);
      sp.rig.rightLeg.ankle.rotation.set(0, 0, 0.10);

      sp.rig.root.updateMatrixWorld(true);

      const effSweep = sweepAmt * brakeFactor;
      const strokeLateral = effSweep > 0.05 ? scrubSin * 0.28 * effSweep : sp.side * 0.22;
      const padHeight = effSweep > 0.05 ? 0.012 : 0.12;
      const padWorld = new THREE.Vector3(
        activeStone.x + ux * sp.padAhead + px * strokeLateral,
        padHeight,
        activeStone.z + uz * sp.padAhead + pz * strokeLateral,
      );

      const shaftTop = new THREE.Vector3(
        sp.pos.x - ux * 0.16 + px * sp.side * 0.18,
        lerp(1.34, 1.04, effSweep) + effSweep * 0.05 * scrubCos,
        sp.pos.z - uz * 0.16 + pz * sp.side * 0.18,
      );

      placeBroom(sp.broom, padWorld, shaftTop);

      const lowerGrip = new THREE.Vector3().lerpVectors(padWorld, shaftTop, 0.48);
      const upperGrip = new THREE.Vector3().lerpVectors(padWorld, shaftTop, 0.84);
      const leftTarget = sp.side < 0 ? upperGrip : lowerGrip;
      const rightTarget = sp.side < 0 ? lowerGrip : upperGrip;

      _vPole.set(-0.35, 0.35, -0.9);
      solveArmWorld(sp.rig, sp.rig.leftArm, leftTarget, _vPole);
      _vPole.set(-0.35, 0.35, 0.9);
      solveArmWorld(sp.rig, sp.rig.rightArm, rightTarget, _vPole);
    }
  }

  updateSkip(state, activeStone, dt, snap, sweepAmt) {
    const rig = this.skip;
    const phase = state.phase || 'aim';
    const t = this.animTime;

    const targetX = state.targetX ?? SHEET.teeX;
    const targetZ = state.targetZ ?? 0;
    const aiming = phase === 'aim' || phase === 'power';
    this.skipTargetRing.visible = aiming;

    if (aiming) {
      const sideBias = targetZ >= 0 ? 0.34 : -0.34;
      let desiredX = clamp(targetX + 0.68, SHEET.farHogX + 0.5, SHEET.length - 0.38);
      let desiredZ = clamp(targetZ + sideBias, -(SHEET.halfWidth - 0.32), SHEET.halfWidth - 0.32);

      if (Array.isArray(state.stones)) {
        for (const st of state.stones) {
          if (!st || !st.active) continue;
          const sz = st.z !== undefined ? st.z : (st.y ?? 0);
          const ddx = desiredX - st.x;
          const ddz = desiredZ - sz;
          const d = Math.hypot(ddx, ddz);
          if (d < 0.46 && d > 1e-4) {
            const push = (0.46 - d) / d;
            desiredX = clamp(desiredX + ddx * push, SHEET.farHogX + 0.45, SHEET.length - 0.34);
            desiredZ = clamp(desiredZ + ddz * push, -(SHEET.halfWidth - 0.28), SHEET.halfWidth - 0.28);
          }
        }
      }

      let walkSpd = 0;
      if (snap) {
        this.skipPos.set(desiredX, 0, desiredZ);
      } else {
        walkSpd = moveTowardXZ(this.skipPos, desiredX, desiredZ, 7.5, dt);
      }
      this.skipYaw = faceYaw(SHEET.hackX - this.skipPos.x, -this.skipPos.z);

      if (walkSpd > 0.1) {
        this.skipWalkPhase += walkSpd * dt * 3.0;
      }
      const stepSwing = walkSpd > 0.1 ? Math.sin(this.skipWalkPhase) * 0.28 : 0;

      rig.root.position.set(this.skipPos.x, 0, this.skipPos.z);
      rig.root.rotation.set(0, this.skipYaw, 0);

      const breath = Math.sin(t * 2.2);
      rig.pelvis.position.set(0, 0.80 + breath * 0.008, 0);
      rig.torsoPivot.rotation.set(0, 0, -0.18);
      rig.headGroup.rotation.set(0, 0, 0.14);

      rig.leftLeg.hip.rotation.set(0.09, 0, 0.16 + stepSwing);
      rig.leftLeg.knee.rotation.set(0, 0, -0.28 - Math.max(0, stepSwing) * 0.4);
      rig.leftLeg.ankle.rotation.set(0, 0, 0.12);

      rig.rightLeg.hip.rotation.set(-0.09, 0, -0.10 - stepSwing);
      rig.rightLeg.knee.rotation.set(0, 0, -0.24 - Math.max(0, -stepSwing) * 0.4);
      rig.rightLeg.ankle.rotation.set(0, 0, 0.18);

      rig.root.updateMatrixWorld(true);

      const padWorld = new THREE.Vector3(targetX, 0.015, targetZ);
      const topWorld = new THREE.Vector3(
        lerp(targetX, this.skipPos.x, 0.22),
        1.42,
        lerp(targetZ, this.skipPos.z, 0.22),
      );
      placeBroom(this.skipBroom, padWorld, topWorld);

      this.skipTargetRing.position.set(targetX, 0.011, targetZ);
      const pulse = 1 + 0.12 * Math.sin(t * 5.0);
      this.skipTargetRing.scale.set(pulse, pulse, 1);

      const gripWorld = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.72);
      const spinSign = (state.aimSpin ?? 1) >= 0 ? 1 : -1;
      const waveY = 1.24 + 0.05 * Math.sin(t * 3.8);
      const signalWorld = new THREE.Vector3(
        this.skipPos.x - 0.18,
        waveY,
        this.skipPos.z + spinSign * 0.48,
      );

      if (sideBias >= 0) {
        _vPole.set(-0.2, 0.3, 0.9);
        solveArmWorld(rig, rig.rightArm, gripWorld, _vPole);
        _vPole.set(-0.2, 0.2, -0.9);
        solveArmWorld(rig, rig.leftArm, signalWorld, _vPole);
      } else {
        _vPole.set(-0.2, 0.3, -0.9);
        solveArmWorld(rig, rig.leftArm, gripWorld, _vPole);
        _vPole.set(-0.2, 0.2, 0.9);
        solveArmWorld(rig, rig.rightArm, signalWorld, _vPole);
      }
      return;
    }

    // End Summary / Match Over / Title: hard-snapped clean watch position behind back line (zero drift!).
    if (phase === 'endSummary' || phase === 'matchOver' || phase === 'title') {
      const desiredX = SHEET.length - 0.38;
      const desiredZ = phase === 'title' ? -1.42 : -1.68;
      this.skipPos.set(desiredX, 0, desiredZ);
      this.skipYaw = faceYaw(SHEET.teeX - desiredX, -desiredZ);
      this.poseSkipWatch(rig, this.skipPos, this.skipYaw, 0, 0, false);
      return;
    }

    // Sliding & Settling:
    // Move behind back line ONLY while stone is moving fast (spd > 0.45 m/s) with real walking legs;
    // HARD-LOCKED (0.000m drift!) whenever stone slows down (spd <= 0.45 m/s) or during 'settling'!
    const spd = activeStone ? Math.hypot(activeStone.vx ?? 0, activeStone.vz ?? 0) : 0;
    const desiredX = SHEET.backLineX + 0.56;
    const desiredZ = activeStone ? clamp(activeStone.z * 0.42, -1.35, 1.35) : this.skipPos.z;

    let walkSpd = 0;
    if (snap) {
      this.skipPos.set(desiredX, 0, desiredZ);
      this.skipYaw = faceYaw((activeStone?.x ?? SHEET.teeX) - desiredX, (activeStone?.z ?? 0) - desiredZ);
    } else if (phase === 'sliding' && spd > 0.45) {
      const distZ = Math.abs(desiredZ - this.skipPos.z);
      const distX = Math.abs(desiredX - this.skipPos.x);
      if (distX > 0.02 || distZ > 0.12) {
        walkSpd = moveTowardXZ(this.skipPos, desiredX, desiredZ, 2.2, dt);
      }
      const lookX = activeStone ? activeStone.x - this.skipPos.x : SHEET.teeX - this.skipPos.x;
      const lookZ = activeStone ? activeStone.z - this.skipPos.z : -this.skipPos.z;
      this.skipYaw = moveTowardAngle(this.skipYaw, faceYaw(lookX, lookZ), dt * 4.0);
    }
    // Note: when phase === 'settling' or spd <= 0.45, skipPos and skipYaw do NOT change at all (0.000m drift!).

    if (walkSpd > 0.1) {
      this.skipWalkPhase += walkSpd * dt * 3.2;
    }
    const stepSwing = walkSpd > 0.1 ? Math.sin(this.skipWalkPhase) * 0.25 : 0;
    this.poseSkipWatch(rig, this.skipPos, this.skipYaw, sweepAmt, stepSwing, phase === 'sliding' && sweepAmt > 0.05, state.brushPhase);
  }

  poseSkipWatch(rig, pos, yaw, sweepAmt, stepSwing, waveArm, brushPhase = 0) {
    const t = this.animTime;
    rig.root.position.set(pos.x, 0, pos.z);
    rig.root.rotation.set(0, yaw, 0);

    rig.pelvis.position.set(0, 0.84, 0);
    rig.torsoPivot.rotation.set(0, 0, -0.10 - sweepAmt * 0.14);
    rig.headGroup.rotation.set(0, 0, 0.08 + sweepAmt * 0.10);

    rig.leftLeg.hip.rotation.set(0.06, 0, 0.08 + stepSwing);
    rig.leftLeg.knee.rotation.set(0, 0, -0.14 - Math.max(0, stepSwing) * 0.3);
    rig.leftLeg.ankle.rotation.set(0, 0, 0.06);

    rig.rightLeg.hip.rotation.set(-0.06, 0, -0.06 - stepSwing);
    rig.rightLeg.knee.rotation.set(0, 0, -0.14 - Math.max(0, -stepSwing) * 0.3);
    rig.rightLeg.ankle.rotation.set(0, 0, 0.08);

    rig.root.updateMatrixWorld(true);

    const padWorld = new THREE.Vector3(pos.x - 0.14, 0.015, pos.z + 0.34);
    const topWorld = new THREE.Vector3(pos.x - 0.06, 1.44, pos.z + 0.28);
    placeBroom(this.skipBroom, padWorld, topWorld);

    const gripWorld = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.72);
    _vPole.set(-0.25, 0.3, -0.9);
    solveArmWorld(rig, rig.leftArm, gripWorld, _vPole);

    if (waveArm) {
      const wave = Math.sin((brushPhase || t * 14) * 0.55);
      const waveTarget = new THREE.Vector3(
        pos.x - 0.14,
        1.64 + 0.14 * Math.abs(wave),
        pos.z - 0.26 + wave * 0.22,
      );
      _vPole.set(-0.1, 0.2, 0.9);
      solveArmWorld(rig, rig.rightArm, waveTarget, _vPole);
    } else {
      const restTarget = new THREE.Vector3(
        pos.x - 0.22,
        1.08 + 0.025 * Math.sin(t * 2.1),
        pos.z - 0.24,
      );
      _vPole.set(-0.25, 0.2, 0.9);
      solveArmWorld(rig, rig.rightArm, restTarget, _vPole);
    }
  }

  poseSweeperReady(rig, broom, pos, side, phaseOffset) {
    const t = this.animTime + phaseOffset;
    const sway = Math.sin(t * 2.1) * 0.02;
    const yaw = faceYaw(0.75, -side * 0.65);

    rig.root.position.set(pos.x, 0, pos.z);
    rig.root.rotation.set(0, yaw, 0);

    rig.pelvis.position.set(0, 0.80 + sway * 0.3, 0);
    rig.torsoPivot.rotation.set(0, 0, -0.20);
    rig.headGroup.rotation.set(0, 0, 0.15);

    rig.leftLeg.hip.rotation.set(0.08, 0, 0.18);
    rig.leftLeg.knee.rotation.set(0, 0, -0.32);
    rig.leftLeg.ankle.rotation.set(0, 0, 0.14);

    rig.rightLeg.hip.rotation.set(-0.08, 0, -0.10);
    rig.rightLeg.knee.rotation.set(0, 0, -0.24);
    rig.rightLeg.ankle.rotation.set(0, 0, 0.16);

    rig.root.updateMatrixWorld(true);

    const padWorld = new THREE.Vector3(pos.x + 0.28, 0.015, pos.z - side * 0.24);
    const topWorld = new THREE.Vector3(pos.x - 0.02, 1.32, pos.z + side * 0.16);
    placeBroom(broom, padWorld, topWorld);

    const g1 = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.56);
    const g2 = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.82);
    _vPole.set(-0.3, 0.3, -0.9);
    solveArmWorld(rig, rig.leftArm, side < 0 ? g2 : g1, _vPole);
    _vPole.set(-0.3, 0.3, 0.9);
    solveArmWorld(rig, rig.rightArm, side < 0 ? g1 : g2, _vPole);
  }

  poseStandingWatch(rig, broom, pos, yaw, phaseOffset, cheer, stepSwing = 0) {
    const t = this.animTime + phaseOffset;
    rig.root.position.set(pos.x, 0, pos.z);
    rig.root.rotation.set(0, yaw, 0);

    rig.pelvis.position.set(0, 0.84, 0);
    rig.torsoPivot.rotation.set(0, 0, -0.06);
    rig.headGroup.rotation.set(0, 0, 0.05);

    rig.leftLeg.hip.rotation.set(0.05, 0, 0.05 + stepSwing);
    rig.leftLeg.knee.rotation.set(0, 0, -0.10 - Math.max(0, stepSwing) * 0.4);
    rig.leftLeg.ankle.rotation.set(0, 0, 0.05);

    rig.rightLeg.hip.rotation.set(-0.05, 0, -0.05 - stepSwing);
    rig.rightLeg.knee.rotation.set(0, 0, -0.10 - Math.max(0, -stepSwing) * 0.4);
    rig.rightLeg.ankle.rotation.set(0, 0, 0.05);

    rig.root.updateMatrixWorld(true);

    const fx = Math.cos(-yaw);
    const fz = Math.sin(-yaw);
    const rx = -fz;
    const rz = fx;

    const padWorld = new THREE.Vector3(pos.x + fx * 0.22 - rx * 0.24, 0.015, pos.z + fz * 0.22 - rz * 0.24);
    const topWorld = new THREE.Vector3(pos.x + fx * 0.14 - rx * 0.20, 1.44, pos.z + fz * 0.14 - rz * 0.20);
    placeBroom(broom, padWorld, topWorld);

    const gripWorld = new THREE.Vector3().lerpVectors(padWorld, topWorld, 0.72);
    _vPole.set(-0.2, 0.3, -0.9);
    solveArmWorld(rig, rig.leftArm, gripWorld, _vPole);

    const rightHandTarget = cheer
      ? new THREE.Vector3(
          pos.x + fx * 0.22 + rx * 0.26,
          1.46 + 0.08 * Math.sin(t * 4.5),
          pos.z + fz * 0.22 + rz * 0.26,
        )
      : new THREE.Vector3(pos.x + fx * 0.12 + rx * 0.26, 0.96, pos.z + fz * 0.12 + rz * 0.26);
    _vPole.set(-0.2, 0.25, 0.9);
    solveArmWorld(rig, rig.rightArm, rightHandTarget, _vPole);
  }
}
