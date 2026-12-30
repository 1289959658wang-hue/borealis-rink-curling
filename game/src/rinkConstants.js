// Authentic curling sheet dimensions (Right-handed 3D Y-up: +X hack -> house, Z sheet width, Y up),
// physics parameters, weight zones, and Borealis Rink palette.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const TEAM_CRIMSON = 0;
export const TEAM_AMBER = 1;

export const TEAMS = [
  {
    id: TEAM_CRIMSON,
    name: 'CRIMSON',
    club: 'Oslo Red',
    primary: '#d63342',
    dark: '#881825',
    light: '#ff7d87',
    glow: 'rgba(214, 51, 66, 0.45)',
    badgeBg: '#46151c',
    hexPrimary: 0xd63342,
    hexDark: 0x881825,
    hexLight: 0xff7d87,
  },
  {
    id: TEAM_AMBER,
    name: 'AMBER',
    club: 'Bergen Gold',
    primary: '#f2a724',
    dark: '#9b6008',
    light: '#ffe08a',
    glow: 'rgba(242, 167, 36, 0.45)',
    badgeBg: '#47300d',
    hexPrimary: 0xf2a724,
    hexDark: 0x9b6008,
    hexLight: 0xffe08a,
  },
];

// Right-handed 3D Y-up world coordinates in meters:
// - X: sheet length from x = 0 (back of hack) to x = 14.4m (backboard)
// - Z: sheet width from z = -2.375m (top/far sideboard) to z = +2.375m (bottom/near sideboard); center line z = 0
// - Y: vertical up (ice surface y = 0)
export const SHEET = {
  length: 14.4,
  width: 4.75,
  halfWidth: 2.375,
  hackX: 0.72,
  nearHogX: 2.55,
  farHogX: 7.35,
  teeX: 11.45,
  backLineX: 13.28,
  centerZ: 0,
  iceY: 0,
  stoneRadius: 0.178,
  stoneHeight: 0.125,
  houseOuterRadius: 1.83, // 12-foot ring
  houseMidRadius: 1.22,   // 8-foot ring
  houseInnerRadius: 0.61, // 4-foot ring
  buttonRadius: 0.165,    // Button pin
};

// Viewport regions in logical 1280x720 pixels (used by 2D HUD overlay).
export const LAYOUT = {
  topBarHeight: 92,
  bottomDockY: 604,
  bottomDockHeight: 116,
  sheetMarginX: 34,
  sheetTopY: 110,
  sheetBottomY: 590,
};

// Physics simulation constants tuned for graceful, weighty curling glide, sweep response, and granite collisions.
export const PHYSICS = {
  fixedDt: 1 / 120,
  baseDecel: 0.52,           // m/s^2 longitudinal deceleration (~6.4s tee draw glide on pebbled ice)
  sweepDecelReduction: 0.26, // Sweeping reduces deceleration by 26% (adds ~2.2-2.7m carry)
  curlStrength: 0.0835,      // Angular curl coefficient (~0.915m bend on a tee draw, ~0.27m on takeout)
  curlSpeedOffset: 0.78,     // Finite low-speed denominator so late finish hooks smoothly without looping
  curlSpeedQuad: 0.235,      // High-speed damping scaled for 0.52 decel so fast take-outs run straighter
  sweepCurlReduction: 0.52,  // Sweeping straightens lateral curl by 52%
  restitution: 0.89,         // Granite-on-granite elastic restitution
  spinTransfer: 0.32,        // Tangential spin coupling during stone collisions
  stopSpeed: 0.019,          // Threshold below which a stone comes to full rest (m/s)
  minPowerSpeed: 2.25,       // Lightest release speed (m/s, stops short of far hog for hog-rule realism)
  maxPowerSpeed: 4.90,       // Heavy peel / take-out speed (m/s)
  maxAimAngle: 0.40,         // +/- radians (~22.9 deg) to reach far-hog corner targets with curl compensation
  sweeperStaminaDrain: 0.26,
  sweeperStaminaRegen: 0.16,
};

// Named curling shot weights mapped onto normalized [0, 1] power scale.
export const WEIGHT_ZONES = [
  { id: 'guard', label: 'GUARD', min: 0.0, max: 0.29, targetSpeed: 2.90, color: '#58b4e3' },
  { id: 'draw', label: 'DRAW', min: 0.29, max: 0.40, targetSpeed: 3.21, color: '#45cfa0' },
  { id: 'tee', label: 'TEE', min: 0.40, max: 0.48, targetSpeed: 3.36, color: '#f2c14e' },
  { id: 'hack', label: 'HACK', min: 0.48, max: 0.68, targetSpeed: 3.78, color: '#f28b3c' },
  { id: 'takeout', label: 'TAKE-OUT', min: 0.68, max: 1.0, targetSpeed: 4.48, color: '#e64c58' },
];

export const MATCH_DEFAULTS = {
  stonesPerTeam: 6, // 6 stones per team (12 per end) for brisk, deep tactical ends
  defaultEnds: 4,
  fgzProtectedStones: 5, // Authentic 5-Rock Free Guard Zone rule
};

export const COLORS = {
  woodOuter: '#2d1c12',
  woodMid: '#4c301e',
  woodTrim: '#7c5132',
  brass: '#d9a752',
  brassBright: '#f6d285',
  iceBase: '#e4f3fb',
  iceEdgeShadow: '#b7d4e6',
  houseBlue: '#1f6ea8',
  houseWhite: '#f5fbff',
  houseRed: '#c93842',
  lineBlue: 'rgba(30, 102, 160, 0.55)',
  lineRed: 'rgba(195, 48, 60, 0.68)',
  lineCenter: 'rgba(26, 56, 84, 0.35)',
  slatePanel: '#101b27',
  slateCard: '#172638',
  slateBorder: 'rgba(162, 206, 238, 0.24)',
};
