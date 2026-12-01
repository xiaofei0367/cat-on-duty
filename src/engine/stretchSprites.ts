import {
  StretchMode,
  StretchSpriteExport,
} from '../types/catOnDuty';

/**
 * Continuous 60fps procedural cat stretch rig rasterized at native @2x (56x36px)
 * so its soft, fluffy fur edge grain matches cat_sit_open@2x.png, cat_sleep@2x.png,
 * and cat_run_0@2x.png identically.
 *
 * Four anatomically natural, zero-jump paths:
 *   1. `fromRun`   (busy -> stretch -> idle):
 *        Exact cat_run_0@2x brake -> Direct right-facing deep bow stretch -> Pull back & sit up -> Exact cat_sit_open@2x
 *        (NO upright sitting flash between chasing and stretching!)
 *   2. `sit`       (idle -> stretch -> idle / standalone loop):
 *        Exact cat_sit_open@2x -> Right-facing deep bow stretch -> Exact cat_sit_open@2x
 *   3. `sleep`     (idle -> stretch -> sleep):
 *        Exact cat_sit_open@2x -> Left-facing deep bow stretch (head stays left, rump arches right — ZERO crossover!)
 *        -> Smoothly melt down & tuck paws -> Exact cat_sleep@2x
 *   4. `fromSleep` (sleep -> stretch -> sleep):
 *        Exact cat_sleep@2x -> Lift rump into left-facing bow stretch -> Curl back down -> Exact cat_sleep@2x
 */

export const STRETCH_SPRITE_W = 28; // logical pt -> 56px @2x
export const STRETCH_SPRITE_H = 18; // logical pt -> 36px @2x
export const STRETCH_CANVAS_OFFSET_X = 1.5; // offset inside 38x18pt resting canvas
export const NATIVE_SPRITE_LOCAL_X = 0.5; // 1.5 + 0.5 = 2.0pt (exact match with sit & sleep)

export const SIT_TOY_X = 21.0;
export const SIT_TOY_ROT = 0.14;
export const RUN_END_TOY_X = 29.0;
export const RUN_END_TOY_ROT = 0.14;
export const SLEEP_TOY_X = 25.4;
export const SLEEP_TOY_ROT = -0.18;
export const REST_TOY_CGY = 0.85;

// Horizontal mirror axis for left-facing sleep stretch (x_screen = SLEEP_MIRROR_SUM - x_local)
const SLEEP_MIRROR_SUM = 26.8;

export interface StretchNativeSprites {
  run0?: HTMLImageElement | null;
  sitOpen?: HTMLImageElement | null;
  sleep?: HTMLImageElement | null;
}

interface RigStop {
  t: number; // normalized [0..1]
  // Hindquarters / torso base
  rumpX: number;
  rumpY: number;
  rumpRx: number;
  rumpRy: number;
  // Fluffy arched tail
  tailStartOffX: number;
  tailStartOffY: number;
  tailCtrl1X: number;
  tailCtrl1Y: number;
  tailCtrl2X: number;
  tailCtrl2Y: number;
  tailTipX: number;
  tailTipY: number;
  tailTipR: number;
  // Swooping spine dip & belly
  spineDipX: number;
  spineDipY: number;
  bellyY: number;
  // Chibi head (matches native cat_sit_open & cat_sleep proportions)
  headX: number;
  headY: number;
  headRx: number;
  headRy: number;
  headTilt: number;
  // Smooth continuous blending channels (no hard branch thresholds!)
  frontFacing: number; // 1 = front-3/4 chibi face (2 eyes), 0 = side stretch profile (1 eye)
  sleepCurl: number;   // 0 = sitting/stretching, 1 = curled sleeping silhouette
  eyeOpen: number;     // 1 = big round open eyes, 0 = blissful closed crescents
  // Stretched front paws & hind foot
  pawReachX: number;
  pawLift: number;
  hindFootX: number;
  hindLegAlpha: number;
}

// --- RIGHT-FACING STOPS (`fromRun` and `sit`) ---

// Aligned to cat_run_0@2x.png drawn at localX = 0.0 inside 28x18pt (= screen x = 1.5)
const RUN_BRAKE_STOP: Omit<RigStop, 't'> = {
  rumpX: 9.0,
  rumpY: 10.6,
  rumpRx: 4.15,
  rumpRy: 3.35,
  tailStartOffX: -2.2,
  tailStartOffY: -1.6,
  tailCtrl1X: 5.1,
  tailCtrl1Y: 7.9,
  tailCtrl2X: 3.5,
  tailCtrl2Y: 7.1,
  tailTipX: 3.3,
  tailTipY: 7.4,
  tailTipR: 1.22,
  spineDipX: 13.0,
  spineDipY: 9.5,
  bellyY: 13.4,
  headX: 16.7,
  headY: 7.6,
  headRx: 4.1,
  headRy: 3.0,
  headTilt: 0.05,
  frontFacing: 0.0,
  sleepCurl: 0.0,
  eyeOpen: 0.92,
  pawReachX: 22.8,
  pawLift: 0.75,
  hindFootX: 7.1,
  hindLegAlpha: 1.0,
};

// Direct transition mid-stop from running brake into deep bow stretch (no upright sit!)
const RUN_TO_BOW_STOP: Omit<RigStop, 't'> = {
  rumpX: 7.9,
  rumpY: 9.6,
  rumpRx: 4.25,
  rumpRy: 3.95,
  tailStartOffX: -1.6,
  tailStartOffY: -2.2,
  tailCtrl1X: 5.5,
  tailCtrl1Y: 5.0,
  tailCtrl2X: 8.6,
  tailCtrl2Y: 2.4,
  tailTipX: 12.2,
  tailTipY: 2.9,
  tailTipR: 1.34,
  spineDipX: 13.1,
  spineDipY: 11.1,
  bellyY: 14.8,
  headX: 16.9,
  headY: 10.4,
  headRx: 4.12,
  headRy: 3.02,
  headTilt: 0.13,
  frontFacing: 0.0,
  sleepCurl: 0.0,
  eyeOpen: 0.45,
  pawReachX: 24.8,
  pawLift: 0.35,
  hindFootX: 6.2,
  hindLegAlpha: 1.0,
};

// Aligned pixel-for-pixel to cat_sit_open@2x.png drawn at localX = 0.5 (IoU = 0.884, zero drift!)
const SIT_STOP: Omit<RigStop, 't'> = {
  rumpX: 8.6,
  rumpY: 13.0,
  rumpRx: 4.5,
  rumpRy: 2.5,
  tailStartOffX: 3.6,
  tailStartOffY: 1.3,
  tailCtrl1X: 15.4,
  tailCtrl1Y: 14.4,
  tailCtrl2X: 16.2,
  tailCtrl2Y: 12.1,
  tailTipX: 15.7,
  tailTipY: 10.1,
  tailTipR: 1.12,
  spineDipX: 8.6,
  spineDipY: 10.1,
  bellyY: 15.2,
  headX: 8.6,
  headY: 6.0,
  headRx: 4.95,
  headRy: 3.15,
  headTilt: 0.0,
  frontFacing: 1.0,
  sleepCurl: 0.0,
  eyeOpen: 1.0,
  pawReachX: 10.6,
  pawLift: 0.0,
  hindFootX: 7.4,
  hindLegAlpha: 0.0,
};

// Gentle anticipation keyframe right out of sitting (constant head volume, smooth turn!)
const SIT_START_TILT_STOP: Omit<RigStop, 't'> = {
  rumpX: 8.4,
  rumpY: 12.2,
  rumpRx: 4.35,
  rumpRy: 3.0,
  tailStartOffX: 1.9,
  tailStartOffY: 0.5,
  tailCtrl1X: 12.4,
  tailCtrl1Y: 12.4,
  tailCtrl2X: 14.8,
  tailCtrl2Y: 9.5,
  tailTipX: 15.0,
  tailTipY: 7.8,
  tailTipR: 1.2,
  spineDipX: 9.6,
  spineDipY: 10.3,
  bellyY: 15.15,
  headX: 9.8,
  headY: 7.05,
  headRx: 4.88,
  headRy: 3.15,
  headTilt: 0.04,
  frontFacing: 0.82,
  sleepCurl: 0.0,
  eyeOpen: 0.94,
  pawReachX: 13.0,
  pawLift: 0.02,
  hindFootX: 6.8,
  hindLegAlpha: 0.35,
};

const LEAN_IN_STOP: Omit<RigStop, 't'> = {
  rumpX: 7.9,
  rumpY: 10.4,
  rumpRx: 4.25,
  rumpRy: 3.85,
  tailStartOffX: -0.7,
  tailStartOffY: -1.8,
  tailCtrl1X: 6.3,
  tailCtrl1Y: 6.0,
  tailCtrl2X: 9.8,
  tailCtrl2Y: 3.2,
  tailTipX: 13.4,
  tailTipY: 3.6,
  tailTipR: 1.32,
  spineDipX: 12.2,
  spineDipY: 10.9,
  bellyY: 15.1,
  headX: 14.1,
  headY: 9.9,
  headRx: 4.72,
  headRy: 3.15,
  headTilt: 0.11,
  frontFacing: 0.24,
  sleepCurl: 0.0,
  eyeOpen: 0.58,
  pawReachX: 20.6,
  pawLift: 0.12,
  hindFootX: 6.0,
  hindLegAlpha: 1.0,
};

const BOW_PEAK_STOP: Omit<RigStop, 't'> = {
  // Deep ink-painting bow stretch: high round rump, fluffy arched tail, swooping back, long front paws
  rumpX: 7.2,
  rumpY: 8.9,
  rumpRx: 4.35,
  rumpRy: 4.35,
  tailStartOffX: -1.2,
  tailStartOffY: -2.6,
  tailCtrl1X: 5.9,
  tailCtrl1Y: 3.8,
  tailCtrl2X: 10.8,
  tailCtrl2Y: 1.45,
  tailTipX: 16.0,
  tailTipY: 2.2,
  tailTipR: 1.42,
  spineDipX: 13.1,
  spineDipY: 12.1,
  bellyY: 15.4,
  headX: 17.0,
  headY: 12.0,
  headRx: 4.65,
  headRy: 3.15,
  headTilt: 0.17,
  frontFacing: 0.0,
  sleepCurl: 0.0,
  eyeOpen: 0.15,
  pawReachX: 26.1,
  pawLift: 0.3,
  hindFootX: 5.7,
  hindLegAlpha: 1.0,
};

const BLISS_HOLD_STOP: Omit<RigStop, 't'> = {
  rumpX: 7.05,
  rumpY: 8.75,
  rumpRx: 4.4,
  rumpRy: 4.42,
  tailStartOffX: -1.2,
  tailStartOffY: -2.7,
  tailCtrl1X: 6.0,
  tailCtrl1Y: 3.6,
  tailCtrl2X: 11.4,
  tailCtrl2Y: 1.35,
  tailTipX: 16.6,
  tailTipY: 2.45,
  tailTipR: 1.44,
  spineDipX: 13.25,
  spineDipY: 12.35,
  bellyY: 15.5,
  headX: 17.25,
  headY: 12.25,
  headRx: 4.65,
  headRy: 3.15,
  headTilt: 0.2,
  frontFacing: 0.0,
  sleepCurl: 0.0,
  eyeOpen: 0.0,
  pawReachX: 26.65,
  pawLift: 0.38,
  hindFootX: 5.6,
  hindLegAlpha: 1.0,
};

const RECOVER_MID_STOP: Omit<RigStop, 't'> = {
  rumpX: 8.1,
  rumpY: 10.6,
  rumpRx: 4.25,
  rumpRy: 3.7,
  tailStartOffX: 0.5,
  tailStartOffY: -1.1,
  tailCtrl1X: 10.4,
  tailCtrl1Y: 7.8,
  tailCtrl2X: 14.4,
  tailCtrl2Y: 7.4,
  tailTipX: 15.4,
  tailTipY: 6.4,
  tailTipR: 1.28,
  spineDipX: 11.6,
  spineDipY: 10.7,
  bellyY: 15.1,
  headX: 12.9,
  headY: 9.05,
  headRx: 4.76,
  headRy: 3.15,
  headTilt: 0.075,
  frontFacing: 0.42,
  sleepCurl: 0.0,
  eyeOpen: 0.64,
  pawReachX: 17.6,
  pawLift: 0.06,
  hindFootX: 6.0,
  hindLegAlpha: 1.0,
};

// Gentle settle keyframe right before sitting upright (constant head volume, zero pop!)
const RECOVER_SETTLE_STOP: Omit<RigStop, 't'> = {
  rumpX: 8.5,
  rumpY: 12.25,
  rumpRx: 4.38,
  rumpRy: 2.95,
  tailStartOffX: 2.3,
  tailStartOffY: 0.75,
  tailCtrl1X: 13.8,
  tailCtrl1Y: 13.0,
  tailCtrl2X: 15.7,
  tailCtrl2Y: 11.0,
  tailTipX: 15.5,
  tailTipY: 9.1,
  tailTipR: 1.16,
  spineDipX: 9.4,
  spineDipY: 10.2,
  bellyY: 15.15,
  headX: 9.5,
  headY: 6.85,
  headRx: 4.9,
  headRy: 3.15,
  headTilt: 0.025,
  frontFacing: 0.85,
  sleepCurl: 0.0,
  eyeOpen: 0.94,
  pawReachX: 12.2,
  pawLift: 0.01,
  hindFootX: 6.9,
  hindLegAlpha: 0.3,
};

// --- MIRRORED LEFT-FACING STOPS (`sleep` and `fromSleep`) ---
// Rendered with x_screen = SLEEP_MIRROR_SUM - x_local (26.8 - x_local).
// Head stays naturally on the LEFT (x_screen 8.6 -> 7.8 -> 7.4),
// rump stays naturally on the RIGHT (x_screen 8.6 -> 16.2 -> 15.2),
// tail starts ALREADY on the right of cat_sit_open and sweeps cleanly down into cat_sleep!

const MIRROR_SIT_STOP: Omit<RigStop, 't'> = {
  // Exact mirror-space coordinates of cat_sit_open@2x.png (x_screen = 8.6, tail on right = 15.7)
  rumpX: 18.2,
  rumpY: 13.0,
  rumpRx: 4.5,
  rumpRy: 2.5,
  tailStartOffX: -3.6,
  tailStartOffY: 1.3,
  tailCtrl1X: 11.4,
  tailCtrl1Y: 14.4,
  tailCtrl2X: 10.6,
  tailCtrl2Y: 12.1,
  tailTipX: 11.1,
  tailTipY: 10.1,
  tailTipR: 1.12,
  spineDipX: 18.2,
  spineDipY: 10.1,
  bellyY: 15.2,
  headX: 18.2,
  headY: 6.0,
  headRx: 4.95,
  headRy: 3.15,
  headTilt: 0.0,
  frontFacing: 1.0,
  sleepCurl: 0.0,
  eyeOpen: 1.0,
  pawReachX: 20.4,
  pawLift: 0.0,
  hindFootX: 16.8,
  hindLegAlpha: 0.0,
};

const MIRROR_LEAN_IN_STOP: Omit<RigStop, 't'> = {
  // Sitting cat bows gently left-down while lifting hips right-up (tail sweeps smoothly up from right!)
  rumpX: 13.8,
  rumpY: 10.4,
  rumpRx: 4.25,
  rumpRy: 3.75,
  tailStartOffX: -1.8,
  tailStartOffY: -1.5,
  tailCtrl1X: 9.6,
  tailCtrl1Y: 7.4,
  tailCtrl2X: 10.6,
  tailCtrl2Y: 4.2,
  tailTipX: 13.8,
  tailTipY: 4.2,
  tailTipR: 1.32,
  spineDipX: 16.0,
  spineDipY: 10.5,
  bellyY: 15.0,
  headX: 18.5,
  headY: 9.6,
  headRx: 4.45,
  headRy: 3.2,
  headTilt: 0.1,
  frontFacing: 0.38,
  sleepCurl: 0.0,
  eyeOpen: 0.58,
  pawReachX: 22.8,
  pawLift: 0.1,
  hindFootX: 11.8,
  hindLegAlpha: 1.0,
};

const MIRROR_BOW_PEAK_STOP: Omit<RigStop, 't'> = {
  // Left-facing deep bow stretch: rump high right (x_screen=16.2), head low left (x_screen=8.0), paws reaching left (x_screen=1.4)
  rumpX: 10.6,
  rumpY: 8.9,
  rumpRx: 4.4,
  rumpRy: 4.35,
  tailStartOffX: -1.2,
  tailStartOffY: -2.6,
  tailCtrl1X: 8.8,
  tailCtrl1Y: 3.8,
  tailCtrl2X: 12.8,
  tailCtrl2Y: 1.5,
  tailTipX: 17.2,
  tailTipY: 2.3,
  tailTipR: 1.4,
  spineDipX: 15.0,
  spineDipY: 11.9,
  bellyY: 15.35,
  headX: 18.8,
  headY: 11.85,
  headRx: 4.3,
  headRy: 3.12,
  headTilt: 0.17,
  frontFacing: 0.05,
  sleepCurl: 0.0,
  eyeOpen: 0.1,
  pawReachX: 25.4,
  pawLift: 0.28,
  hindFootX: 9.2,
  hindLegAlpha: 1.0,
};

const MIRROR_BLISS_HOLD_STOP: Omit<RigStop, 't'> = {
  rumpX: 10.4,
  rumpY: 8.75,
  rumpRx: 4.45,
  rumpRy: 4.4,
  tailStartOffX: -1.2,
  tailStartOffY: -2.7,
  tailCtrl1X: 8.6,
  tailCtrl1Y: 3.6,
  tailCtrl2X: 13.3,
  tailCtrl2Y: 1.4,
  tailTipX: 17.8,
  tailTipY: 2.55,
  tailTipR: 1.42,
  spineDipX: 15.1,
  spineDipY: 12.15,
  bellyY: 15.45,
  headX: 19.0,
  headY: 12.05,
  headRx: 4.3,
  headRy: 3.12,
  headTilt: 0.2,
  frontFacing: 0.05,
  sleepCurl: 0.0,
  eyeOpen: 0.0,
  pawReachX: 25.7,
  pawLift: 0.35,
  hindFootX: 9.1,
  hindLegAlpha: 1.0,
};

const MIRROR_MELT_DOWN_STOP: Omit<RigStop, 't'> = {
  // Smoothly drops rump straight down into curled cushion & tucks front paws under chin (ZERO crossover!)
  rumpX: 11.1,
  rumpY: 10.1,
  rumpRx: 4.65,
  rumpRy: 3.85,
  tailStartOffX: -2.4,
  tailStartOffY: 0.3,
  tailCtrl1X: 6.4,
  tailCtrl1Y: 9.8,
  tailCtrl2X: 7.4,
  tailCtrl2Y: 14.5,
  tailTipX: 12.4,
  tailTipY: 14.8,
  tailTipR: 1.24,
  spineDipX: 14.8,
  spineDipY: 10.6,
  bellyY: 15.05,
  headX: 19.2,
  headY: 11.2,
  headRx: 4.5,
  headRy: 3.22,
  headTilt: 0.2,
  frontFacing: 0.52,
  sleepCurl: 0.56,
  eyeOpen: 0.0,
  pawReachX: 22.0,
  pawLift: 0.0,
  hindFootX: 10.8,
  hindLegAlpha: 0.35,
};

const MIRROR_SLEEP_CURL_STOP: Omit<RigStop, 't'> = {
  // Exact mirror-space match to cat_sleep@2x.png:
  // headX_screen = 26.8 - 19.4 = 7.4, rumpX_screen = 26.8 - 11.6 = 15.2, tail wraps bottom-right!
  rumpX: 11.6,
  rumpY: 10.7,
  rumpRx: 4.75,
  rumpRy: 3.55,
  tailStartOffX: -3.3,
  tailStartOffY: 1.3,
  tailCtrl1X: 6.2,
  tailCtrl1Y: 13.6,
  tailCtrl2X: 7.4,
  tailCtrl2Y: 15.8,
  tailTipX: 14.2,
  tailTipY: 15.3,
  tailTipR: 1.15,
  spineDipX: 14.2,
  spineDipY: 10.0,
  bellyY: 14.8,
  headX: 19.4,
  headY: 10.6,
  headRx: 4.6,
  headRy: 3.25,
  headTilt: 0.2,
  frontFacing: 0.92,
  sleepCurl: 1.0,
  eyeOpen: 0.0,
  pawReachX: 20.0,
  pawLift: 0.0,
  hindFootX: 12.2,
  hindLegAlpha: 0.0,
};

// Path 1 (`fromRun`): busy run brake -> DIRECT deep bow stretch -> pull back -> settle -> stationary sit seam
const FROM_RUN_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...RUN_BRAKE_STOP },
  { t: 0.14, ...RUN_TO_BOW_STOP },
  { t: 0.32, ...BOW_PEAK_STOP },
  { t: 0.54, ...BLISS_HOLD_STOP },
  { t: 0.66, ...BOW_PEAK_STOP, pawReachX: 23.8, pawLift: 0.14, eyeOpen: 0.28 },
  { t: 0.78, ...RECOVER_MID_STOP },
  { t: 0.88, ...RECOVER_SETTLE_STOP },
  { t: 0.945, ...SIT_STOP },
  { t: 1.0, ...SIT_STOP },
];

// Path 2 (`sit`): stationary sit seam (0..0.055) -> silky C1 stretch -> stationary sit seam (0.945..1.0)
const SIT_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...SIT_STOP },
  { t: 0.055, ...SIT_STOP },
  { t: 0.135, ...SIT_START_TILT_STOP },
  { t: 0.25, ...LEAN_IN_STOP },
  { t: 0.39, ...BOW_PEAK_STOP },
  { t: 0.57, ...BLISS_HOLD_STOP },
  { t: 0.69, ...BOW_PEAK_STOP, pawReachX: 24.0, pawLift: 0.16, eyeOpen: 0.25 },
  { t: 0.80, ...RECOVER_MID_STOP },
  { t: 0.885, ...RECOVER_SETTLE_STOP },
  { t: 0.945, ...SIT_STOP },
  { t: 1.0, ...SIT_STOP },
];

// Path 3 (`sleep`): stationary sit seam -> left-facing bow stretch -> melt straight down into sleep curl
const SLEEP_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...MIRROR_SIT_STOP },
  { t: 0.055, ...MIRROR_SIT_STOP },
  { t: 0.18, ...MIRROR_LEAN_IN_STOP },
  { t: 0.36, ...MIRROR_BOW_PEAK_STOP },
  { t: 0.55, ...MIRROR_BLISS_HOLD_STOP },
  { t: 0.76, ...MIRROR_MELT_DOWN_STOP },
  { t: 0.9, ...MIRROR_SLEEP_CURL_STOP, headY: 10.75, sleepCurl: 0.93 },
  { t: 1.0, ...MIRROR_SLEEP_CURL_STOP },
];

// Path 4 (`fromSleep`): sleep curl -> lift into left-facing bow stretch -> curl back into sleep
const FROM_SLEEP_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...MIRROR_SLEEP_CURL_STOP },
  { t: 0.18, ...MIRROR_MELT_DOWN_STOP },
  { t: 0.38, ...MIRROR_BOW_PEAK_STOP },
  { t: 0.58, ...MIRROR_BLISS_HOLD_STOP },
  { t: 0.78, ...MIRROR_MELT_DOWN_STOP },
  { t: 0.91, ...MIRROR_SLEEP_CURL_STOP, headY: 10.75, sleepCurl: 0.93 },
  { t: 1.0, ...MIRROR_SLEEP_CURL_STOP },
];

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

export function smoothstep(u: number): number {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
}

type RigNumericKey = Exclude<keyof RigStop, 't'>;

const RIG_NUMERIC_KEYS: readonly RigNumericKey[] = [
  'rumpX',
  'rumpY',
  'rumpRx',
  'rumpRy',
  'tailStartOffX',
  'tailStartOffY',
  'tailCtrl1X',
  'tailCtrl1Y',
  'tailCtrl2X',
  'tailCtrl2Y',
  'tailTipX',
  'tailTipY',
  'tailTipR',
  'spineDipX',
  'spineDipY',
  'bellyY',
  'headX',
  'headY',
  'headRx',
  'headRy',
  'headTilt',
  'frontFacing',
  'sleepCurl',
  'eyeOpen',
  'pawReachX',
  'pawLift',
  'hindFootX',
  'hindLegAlpha',
];

/**
 * Evaluates a C1-continuous Fritsch-Carlson Monotone Cubic Hermite spline for one channel.
 * Unlike piecewise smoothstep (which drops velocity to 0 at every keyframe!), this flows
 * smoothly through every intermediate keyframe with zero stutter AND zero overshoot!
 */
function evalMonotoneCubic(stops: RigStop[], idx: number, key: RigNumericKey, p: number): number {
  const n = stops.length;
  const a = stops[idx];
  const b = stops[idx + 1];
  const h = Math.max(0.0001, b.t - a.t);
  const d = (b[key] - a[key]) / h;

  // Tangent at knot k (zero at endpoints & local extrema; weighted harmonic mean at passing knots)
  const tangentAt = (k: number): number => {
    if (k <= 0 || k >= n - 1) return 0;
    const hPrev = Math.max(0.0001, stops[k].t - stops[k - 1].t);
    const hNext = Math.max(0.0001, stops[k + 1].t - stops[k].t);
    const dPrev = (stops[k][key] - stops[k - 1][key]) / hPrev;
    const dNext = (stops[k + 1][key] - stops[k][key]) / hNext;
    if (dPrev * dNext <= 0) return 0;
    const w1 = 2 * hNext + hPrev;
    const w2 = hNext + 2 * hPrev;
    return (w1 + w2) / (w1 / dPrev + w2 / dNext);
  };

  const m0 = tangentAt(idx);
  const m1 = tangentAt(idx + 1);
  if (Math.abs(d) < 1e-8 && Math.abs(m0) < 1e-8 && Math.abs(m1) < 1e-8) {
    return a[key];
  }

  const s = Math.max(0, Math.min(1, (p - a.t) / h));
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  return h00 * a[key] + h10 * h * m0 + h01 * b[key] + h11 * h * m1;
}

function interpolateStops(stops: RigStop[], progress: number): RigStop {
  const p = Math.max(0, Math.min(1, progress));
  let idx = stops.length - 2;
  for (let i = 0; i < stops.length - 1; i++) {
    if (p >= stops[i].t && p <= stops[i + 1].t) {
      idx = i;
      break;
    }
  }
  const out = { t: p } as RigStop;
  for (let k = 0; k < RIG_NUMERIC_KEYS.length; k++) {
    const key = RIG_NUMERIC_KEYS[k];
    out[key] = evalMonotoneCubic(stops, idx, key, p);
  }
  return out;
}

function drawContinuousEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  eyeOpen: number,
  visibilityAlpha: number,
  sitFace = 0
) {
  if (visibilityAlpha <= 0.01) return;

  const openAlpha = smoothstep((eyeOpen - 0.18) / 0.44);
  const crescentAlpha = 1 - smoothstep((eyeOpen - 0.14) / 0.42);

  if (openAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = visibilityAlpha * openAlpha;
    const baseRx = lerp(lerp(0.96, 1.08, eyeOpen), 0.86, sitFace);
    const baseRy = lerp(Math.max(0.32, baseRx * Math.max(0.28, eyeOpen)), Math.max(0.32, 0.78 * eyeOpen), sitFace);
    ctx.beginPath();
    ctx.ellipse(ex, ey, baseRx, baseRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (crescentAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = visibilityAlpha * crescentAlpha;
    ctx.beginPath();
    ctx.arc(ex, ey + 0.1, 1.04, Math.PI * 0.14, Math.PI * 0.86);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
}

function stopsForMode(mode: StretchMode): RigStop[] {
  switch (mode) {
    case 'fromRun':
      return FROM_RUN_PATH_STOPS;
    case 'sit':
      return SIT_PATH_STOPS;
    case 'sleep':
      return SLEEP_PATH_STOPS;
    case 'fromSleep':
      return FROM_SLEEP_PATH_STOPS;
  }
}

function isMirroredMode(mode: StretchMode): boolean {
  return mode === 'sleep' || mode === 'fromSleep';
}

export interface StretchRigSample {
  pose: RigStop;
  mirrored: boolean;
  mirrorSum: number;
  breathAmp: number;
}

/**
 * Samples the exact continuous stretch skeleton joints at `progress` (0..1)
 * so articulated multi-breed rendering stays 100% locked to the cat's anatomy.
 */
export function sampleStretchRig(progress: number, mode: StretchMode = 'sit'): StretchRigSample {
  const p = Math.max(0, Math.min(1, progress));
  const pose = interpolateStops(stopsForMode(mode), p);
  const breathAmp =
    p > 0.30 && p < 0.66
      ? Math.sin(((p - 0.30) / 0.36) * Math.PI) * 0.16
      : 0;
  return {
    pose,
    mirrored: isMirroredMode(mode),
    mirrorSum: SLEEP_MIRROR_SUM,
    breathAmp,
  };
}

/**
 * Draws a continuous interpolated stretch pose in logical 28x18 coordinates
 * using pure black silhouette + `destination-out` negative-space cutouts.
 */
export function drawStretchPoseAtProgress(
  ctx: CanvasRenderingContext2D,
  progress: number,
  mode: StretchMode = 'sit'
) {
  const stops = stopsForMode(mode);
  const pose = interpolateStops(stops, progress);
  const mirrored = isMirroredMode(mode);
  const groundY = 16.0;

  const breathAmp =
    progress > 0.30 && progress < 0.66
      ? Math.sin(((progress - 0.30) / 0.36) * Math.PI) * 0.16
      : 0;

  ctx.save();
  if (mirrored) {
    ctx.translate(SLEEP_MIRROR_SUM, 0);
    ctx.scale(-1, 1);
  }

  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Fluffy Tail (100% solid opaque; exact 2.24pt width at sitting to match cat_sit_open@2x.png)
  const tailStartX = pose.rumpX + pose.tailStartOffX;
  const tailStartY = pose.rumpY + pose.tailStartOffY - breathAmp * 0.6;
  ctx.beginPath();
  ctx.moveTo(tailStartX, tailStartY);
  ctx.bezierCurveTo(
    pose.tailCtrl1X,
    pose.tailCtrl1Y - breathAmp,
    pose.tailCtrl2X,
    pose.tailCtrl2Y - breathAmp,
    pose.tailTipX,
    pose.tailTipY - breathAmp * 0.5
  );
  const sitTailWeight = smoothstep((pose.frontFacing - 0.5) / 0.48) * (1 - smoothstep(pose.sleepCurl / 0.35));
  ctx.lineWidth = lerp(lerp(2.35, 2.05, pose.sleepCurl), 2.24, sitTailWeight);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pose.tailTipX, pose.tailTipY - breathAmp * 0.5, pose.tailTipR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Back-left hind leg (solid 100% opaque — smoothly tucks inside the rump when sitting instead of ghost-fading!)
  const hindExtend = smoothstep((pose.hindLegAlpha - 0.15) / 0.85);
  if (hindExtend > 0.02) {
    const legFootX = lerp(pose.rumpX - 1.2, pose.hindFootX, hindExtend);
    const legKneeX = lerp(pose.rumpX - 1.5, pose.hindFootX - 1.3, hindExtend);
    ctx.beginPath();
    ctx.moveTo(pose.rumpX - 2.0, pose.rumpY + 0.9);
    ctx.quadraticCurveTo(legKneeX, groundY - 2.2, legFootX - 0.9, groundY - 0.55);
    ctx.lineTo(legFootX + 0.65, groundY - 0.55);
    ctx.lineWidth = lerp(1.2, 1.95, hindExtend);
    ctx.stroke();
  }

  // 3. 100%-SOLID CONTINUOUS TORSO (ZERO semi-transparent alpha crossfading -> ZERO collar/ghost bands!)
  const shoulderX = pose.headX - lerp(0.7, -0.35, pose.sleepCurl);
  const shoulderY = pose.headY + lerp(1.35, 0.7, pose.sleepCurl);
  const rumpY = pose.rumpY - breathAmp * 0.45;
  const sitShapeWeight =
    smoothstep((pose.frontFacing - 0.18) / 0.8) * (1 - smoothstep(pose.sleepCurl / 0.35));
  const bowShapeWeight =
    (1 - smoothstep((pose.sleepCurl - 0.35) / 0.5)) * (1 - sitShapeWeight);
  const curlTorsoAlpha = smoothstep((pose.sleepCurl - 0.22) / 0.52);

  // Core solid rump mass (always 100% opaque!)
  ctx.beginPath();
  ctx.ellipse(
    pose.rumpX,
    rumpY + lerp(0.0, 0.25, pose.sleepCurl),
    pose.rumpRx,
    pose.rumpRy,
    lerp(0.0, -0.16, pose.sleepCurl),
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Solid 100%-opaque continuous neck/chest bridge connecting head to rump at ALL frames (never drops alpha!)
  ctx.beginPath();
  ctx.moveTo(pose.rumpX - pose.rumpRx * 0.82, rumpY + pose.rumpRy * 0.25);
  ctx.bezierCurveTo(
    pose.rumpX - pose.rumpRx * 0.95,
    rumpY - pose.rumpRy * 0.82,
    pose.rumpX + pose.rumpRx * 0.62,
    rumpY - pose.rumpRy * 1.0,
    pose.rumpX + pose.rumpRx * 0.86,
    rumpY - pose.rumpRy * 0.2
  );
  ctx.quadraticCurveTo(
    pose.spineDipX,
    pose.spineDipY - breathAmp * 0.3,
    lerp(shoulderX + 1.1, pose.headX + 3.5, sitShapeWeight),
    lerp(shoulderY - 0.65, pose.headY + 3.8, sitShapeWeight)
  );
  ctx.quadraticCurveTo(
    lerp(shoulderX + 2.0, pose.headX + 4.3, sitShapeWeight),
    lerp(groundY - 0.6, 13.6, sitShapeWeight),
    lerp(shoulderX - 0.3, pose.headX + 1.8, sitShapeWeight),
    pose.bellyY
  );
  ctx.quadraticCurveTo(
    lerp(pose.spineDipX - 1.1, pose.headX - 1.8, sitShapeWeight),
    pose.bellyY + 0.12,
    lerp(pose.rumpX + 1.4, pose.headX - 4.0, sitShapeWeight),
    lerp(rumpY + pose.rumpRy * 0.78, 13.8, sitShapeWeight)
  );
  ctx.closePath();
  ctx.fill();

  // Solid seated pear fullness (smoothly morphs geometry into body as cat leans into bow — NEVER alpha-faded!)
  if (sitShapeWeight > 0.01) {
    const neckRx = lerp(2.2, 3.65, sitShapeWeight);
    const neckRy = lerp(1.0, 1.55, sitShapeWeight);
    ctx.beginPath();
    ctx.ellipse(pose.headX, pose.headY + 4.1, neckRx, neckRy, 0, 0, Math.PI * 2);
    ctx.fill();

    const haunchW = lerp(2.8, 4.35, sitShapeWeight);
    const haunchH = lerp(1.3, 2.0, sitShapeWeight);
    const haunchR = Math.min(1.35, haunchW * 0.45, haunchH * 0.68);
    ctx.beginPath();
    ctx.roundRect(pose.headX - haunchW, 13.45 - haunchH, haunchW * 2, haunchH * 2, haunchR);
    ctx.fill();
  }

  // Solid hind thigh & grounded back paw for bow stretch (smoothly extends out from rump — NEVER semi-transparent!)
  if (bowShapeWeight > 0.02) {
    const footX = lerp(pose.rumpX - 0.4, pose.hindFootX, bowShapeWeight);
    ctx.beginPath();
    ctx.moveTo(pose.rumpX - pose.rumpRx * 0.8, rumpY + pose.rumpRy * 0.3);
    ctx.quadraticCurveTo(footX - 1.2, groundY - 2.1, footX - 0.45, groundY - 0.45);
    ctx.lineTo(footX + 1.6, groundY - 0.45);
    ctx.quadraticCurveTo(pose.rumpX + 0.5, groundY - 1.15, pose.rumpX + 1.5, rumpY + pose.rumpRy * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(
      footX + 1.05,
      groundY - 0.5,
      lerp(0.8, 1.48, bowShapeWeight),
      lerp(0.5, 0.8, bowShapeWeight),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  if (curlTorsoAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = curlTorsoAlpha;
    ctx.beginPath();
    ctx.ellipse(pose.headX - 1.35, groundY - 0.55, 1.65, 0.72, 0.08, 0, Math.PI * 2);
    ctx.ellipse(pose.headX + 1.45, groundY - 0.55, 1.5, 0.7, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Front Legs / Stretched Paws (100% solid continuous extension from seated paws -> stretched paws!)
  const sitLegWeight = smoothstep((pose.frontFacing - 0.35) / 0.65) * (1 - smoothstep(pose.sleepCurl / 0.35));
  if (sitLegWeight > 0.01) {
    const pawBotY = lerp(14.5, 15.55, sitLegWeight);
    ctx.lineWidth = lerp(1.1, 1.64, sitLegWeight);
    ctx.beginPath();
    ctx.moveTo(pose.headX - 1.15, pose.headY + 4.8);
    ctx.lineTo(pose.headX - 1.15, pawBotY);
    ctx.moveTo(pose.headX + 1.15, pose.headY + 4.8);
    ctx.lineTo(pose.headX + 1.15, pawBotY);
    ctx.stroke();
  }

  const pawExtension = Math.max(0, pose.pawReachX - (pose.headX + 2.0));
  const stretchPawWeight =
    smoothstep(pawExtension / 2.2) * (1 - smoothstep((pose.sleepCurl - 0.15) / 0.55));
  if (stretchPawWeight > 0.02) {
    const legOriginX = shoulderX - 0.1;
    const legOriginY = Math.min(groundY - 1.35, shoulderY + 1.55);
    const tipX = lerp(legOriginX + 1.8, pose.pawReachX, stretchPawWeight);

    ctx.beginPath();
    ctx.moveTo(legOriginX + 0.8, legOriginY - 0.2);
    ctx.quadraticCurveTo(
      (legOriginX + tipX) * 0.52,
      groundY - 1.28,
      tipX - 1.35,
      groundY - 1.05 - pose.pawLift * 0.5
    );
    ctx.lineWidth = lerp(1.2, 1.85, stretchPawWeight);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(legOriginX, legOriginY + 0.35);
    ctx.quadraticCurveTo(
      (legOriginX + tipX) * 0.55,
      groundY - 0.7,
      tipX - 0.55,
      groundY - 0.74 - pose.pawLift
    );
    ctx.lineWidth = lerp(1.3, 2.05, stretchPawWeight);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(
      tipX - 0.15,
      groundY - 0.78 - pose.pawLift,
      lerp(0.75, 1.24, stretchPawWeight),
      lerp(0.55, 0.88, stretchPawWeight),
      -0.24,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // 5. Chubby Chibi Cat Head & Crisp Triangular Ears (exact match to cat_sit_open@2x.png rows 3..18!)
  ctx.save();
  ctx.translate(pose.headX, pose.headY - breathAmp * 0.2);
  ctx.rotate(pose.headTilt);

  // Main cranium ellipse
  ctx.beginPath();
  ctx.ellipse(0, 0.2, pose.headRx, pose.headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft chubby cheek fullness (exact match to cat_sit_open@2x.png squared-off plush cheeks!)
  const cheekHw = pose.headRx * lerp(0.84, 0.99, pose.frontFacing);
  const cheekHh = pose.headRy * lerp(0.78, 0.96, pose.frontFacing);
  const cheekCy = lerp(0.32, 0.5, pose.frontFacing);
  const cheekR = lerp(2.1, 1.95, pose.frontFacing);
  ctx.beginPath();
  ctx.roundRect(-cheekHw, cheekCy - cheekHh, cheekHw * 2, cheekHh * 2, Math.min(cheekR, cheekHw, cheekHh));
  ctx.fill();

  const outerBase = lerp(0.84, 0.92, pose.frontFacing);
  const outerCtrl = lerp(0.88, 0.95, pose.frontFacing);
  const innerBase = lerp(0.12, 0.36, pose.frontFacing);
  const earTipY = lerp(-4.25, -4.5, pose.frontFacing);
  const earTipX = lerp(0.62, 0.79, pose.frontFacing);
  const earInnerCtrl = lerp(0.26, 0.50, pose.frontFacing);
  const innerBaseY = lerp(-2.25, -2.6, pose.frontFacing);

  // Left ear (exact cat_sit_open@2x.png shape & flat forehead gap)
  ctx.beginPath();
  ctx.moveTo(-pose.headRx * outerBase, -0.8);
  ctx.quadraticCurveTo(-pose.headRx * outerCtrl, earTipY + 0.4, -pose.headRx * earTipX, earTipY);
  ctx.quadraticCurveTo(-pose.headRx * earInnerCtrl, earTipY + 0.35, -pose.headRx * innerBase, innerBaseY);
  ctx.closePath();
  ctx.fill();

  // Right ear (exact cat_sit_open@2x.png shape & flat forehead gap)
  ctx.beginPath();
  ctx.moveTo(pose.headRx * innerBase, innerBaseY);
  ctx.quadraticCurveTo(pose.headRx * earInnerCtrl, earTipY + 0.35, pose.headRx * earTipX, earTipY);
  ctx.quadraticCurveTo(pose.headRx * outerCtrl, earTipY + 0.4, pose.headRx * outerBase, -0.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // 6. Negative-space cutouts (NO neck collar arc! Only sleep curl separation + sitting paw notches + eyes)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineCap = 'round';

  // Sleeping curved head-to-back & tail separation cutouts (ONLY when curled asleep, elliptical to hug head!)
  const sleepCutoutAlpha = smoothstep((pose.sleepCurl - 0.35) / 0.45);
  if (sleepCutoutAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = sleepCutoutAlpha;
    ctx.beginPath();
    ctx.ellipse(
      pose.headX - 0.35,
      pose.headY + 0.2,
      pose.headRx + 0.35,
      pose.headRy + 0.35,
      0,
      Math.PI * 0.65,
      Math.PI * 1.4
    );
    ctx.lineWidth = 0.82;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pose.rumpX + 1.2, pose.rumpY + 2.45);
    ctx.quadraticCurveTo(pose.rumpX - 2.7, pose.rumpY + 2.85, pose.rumpX - 4.3, pose.rumpY + 1.15);
    ctx.lineWidth = 0.78;
    ctx.stroke();
    ctx.restore();
  }

  // Subtle thigh fold notch strictly during deep side-profile bow (NO neck/collar cutout!)
  const thighFoldAlpha =
    (1 - sleepCutoutAlpha) * smoothstep((0.35 - pose.frontFacing) / 0.35);
  if (thighFoldAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = thighFoldAlpha;
    ctx.beginPath();
    ctx.moveTo(pose.rumpX + 1.4, rumpY + 2.1);
    ctx.quadraticCurveTo(pose.rumpX + 0.8, groundY - 2.15, pose.hindFootX + 1.4, groundY - 1.2);
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.restore();
  }

  // Sitting legs delicate 1px negative-space notches (exact cat_sit_open@2x.png positions!)
  const sitNotchAlpha = smoothstep((pose.frontFacing - 0.62) / 0.38) * (1 - smoothstep(pose.sleepCurl / 0.3));
  if (sitNotchAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = sitNotchAlpha;
    ctx.lineWidth = 0.52;
    ctx.beginPath();
    ctx.moveTo(pose.headX - 2.55, groundY - 2.15);
    ctx.lineTo(pose.headX - 2.55, groundY);
    ctx.moveTo(pose.headX - 0.1, groundY - 1.9);
    ctx.lineTo(pose.headX - 0.1, groundY);
    ctx.moveTo(pose.headX + 2.1, groundY - 2.15);
    ctx.lineTo(pose.headX + 2.1, groundY);
    ctx.stroke();
    ctx.restore();
  }

  // Expressive Eyes inside the chibi head (exact pixel alignment to cat_sit_open@2x.png!)
  ctx.save();
  ctx.translate(pose.headX, pose.headY - breathAmp * 0.2);
  ctx.rotate(pose.headTilt);

  const sitFace = pose.frontFacing * (1 - pose.sleepCurl);
  const eyeY = lerp(0.16, 0.67, sitFace) + 0.22 * pose.sleepCurl;
  const leftEyeVis = smoothstep((pose.frontFacing - 0.15) / 0.55);
  const leftEyeX = lerp(0.25, -2.35, pose.frontFacing);
  drawContinuousEye(ctx, leftEyeX, eyeY, pose.eyeOpen, leftEyeVis, sitFace);

  const rightEyeX = lerp(1.55, 2.2, pose.frontFacing);
  drawContinuousEye(ctx, rightEyeX, eyeY, pose.eyeOpen, 1.0, sitFace);

  ctx.restore();
  ctx.restore();
  ctx.restore();
}

// Reusable scratch canvas at native @2x (56x36px) for anti-ghosting endpoint blending
let blendScratch2x: HTMLCanvasElement | null = null;
function getBlendScratch2x(): HTMLCanvasElement {
  const w = STRETCH_SPRITE_W * 2;
  const h = STRETCH_SPRITE_H * 2;
  if (!blendScratch2x) {
    blendScratch2x = document.createElement('canvas');
    blendScratch2x.width = w;
    blendScratch2x.height = h;
  }
  return blendScratch2x;
}

/**
 * Renders the stretch cat onto a native @2x (56x36px) canvas with exact native sprite
 * endpoint blending and matching soft fur feathering:
 *   - `fromRun`:   exact cat_run_0@2x -> direct bow stretch -> exact cat_sit_open@2x
 *   - `sit`:       exact cat_sit_open@2x -> bow stretch -> exact cat_sit_open@2x
 *   - `sleep`:     exact cat_sit_open@2x -> left-facing bow stretch -> exact cat_sleep@2x
 *   - `fromSleep`: exact cat_sleep@2x -> left-facing bow stretch -> exact cat_sleep@2x
 */
export function renderStretchTo2xCanvas(
  outCanvas: HTMLCanvasElement,
  progress: number,
  mode: StretchMode = 'sit',
  nativeSprites?: StretchNativeSprites
) {
  const w = STRETCH_SPRITE_W * 2; // 56px
  const h = STRETCH_SPRITE_H * 2; // 36px
  if (outCanvas.width !== w || outCanvas.height !== h) {
    outCanvas.width = w;
    outCanvas.height = h;
  }

  const ctx = outCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const p = Math.max(0, Math.min(1, progress));
  const run0Img = nativeSprites?.run0 ?? null;
  const sitImg = nativeSprites?.sitOpen ?? null;
  const sleepImg = nativeSprites?.sleep ?? null;

  const START_BLEND = 0.055;
  const END_SIT_START = 0.945;
  const END_SLEEP_START = 0.92;

  // Helper: draw procedural rig onto scratch 56x36 at native @2x with delicate edge matching native PNGs
  const drawRigLayer = (targetCtx: CanvasRenderingContext2D, alpha: number) => {
    if (alpha <= 0.005) return;
    const scratch = getBlendScratch2x();
    const sctx = scratch.getContext('2d');
    if (!sctx) return;
    sctx.save();
    sctx.clearRect(0, 0, w, h);
    sctx.filter = 'blur(0.18px)';
    sctx.scale(2, 2);
    drawStretchPoseAtProgress(sctx, p, mode);
    sctx.filter = 'none';
    sctx.restore();

    targetCtx.save();
    targetCtx.globalAlpha = alpha;
    targetCtx.drawImage(scratch, 0, 0);
    targetCtx.restore();
  };

  // --- START SEAMS ---
  // Pure black masks composited with `lighter` satisfy A_out = min(1, u + (1 - u)) = 1.000 everywhere
  // they overlap — ZERO 75% transparency flash AND ZERO silhouette puffing!
  if (p < START_BLEND) {
    const u = smoothstep(p / START_BLEND);
    const nativeAlpha = 1 - u;
    const rigAlpha = u;

    if (mode === 'fromRun' && run0Img) {
      drawRigLayer(ctx, rigAlpha);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = nativeAlpha;
      ctx.scale(2, 2);
      ctx.translate(12.0, 16.0);
      ctx.rotate(u * 0.04);
      ctx.drawImage(run0Img, -12.0, -16.0 + u * 0.25, 24.0, 18.0);
      ctx.restore();
      return;
    }

    if ((mode === 'sit' || mode === 'sleep') && sitImg) {
      // Stationary dissolve: both sitImg and SIT_STOP rig stay 100% still at exact sit coordinates!
      drawRigLayer(ctx, rigAlpha);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = nativeAlpha;
      ctx.scale(2, 2);
      ctx.drawImage(sitImg, NATIVE_SPRITE_LOCAL_X, 0.0, 17.0, 18.0);
      ctx.restore();
      return;
    }

    if (mode === 'fromSleep' && sleepImg) {
      drawRigLayer(ctx, rigAlpha);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = nativeAlpha;
      ctx.scale(2, 2);
      ctx.drawImage(sleepImg, NATIVE_SPRITE_LOCAL_X, 0.0, 22.0, 18.0);
      ctx.restore();
      return;
    }
  }

  // --- END SEAMS (stationary `lighter` pure-mask dissolve -> ZERO opacity flash, ZERO jump!) ---
  if ((mode === 'fromRun' || mode === 'sit') && sitImg && p > END_SIT_START) {
    const u = smoothstep((p - END_SIT_START) / (1 - END_SIT_START));
    const rigAlpha = 1 - u;
    const nativeAlpha = u;

    drawRigLayer(ctx, rigAlpha);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = nativeAlpha;
    ctx.scale(2, 2);
    ctx.drawImage(sitImg, NATIVE_SPRITE_LOCAL_X, 0.0, 17.0, 18.0);
    ctx.restore();
    return;
  }

  if ((mode === 'sleep' || mode === 'fromSleep') && sleepImg && p > END_SLEEP_START) {
    const u = smoothstep((p - END_SLEEP_START) / (1 - END_SLEEP_START));
    const rigAlpha = 1 - u;
    const nativeAlpha = u;

    drawRigLayer(ctx, rigAlpha);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = nativeAlpha;
    ctx.scale(2, 2);
    ctx.drawImage(sleepImg, NATIVE_SPRITE_LOCAL_X, 0.0, 22.0, 18.0);
    ctx.restore();
    return;
  }

  // Pure continuous procedural stretch at native @2x
  drawRigLayer(ctx, 1.0);
}

/**
 * Physically continuous toy placement in 38x18pt coordinates across all 4 stretch modes:
 *   - `fromRun`:   starts at RUN_END_TOY_X (29.0) right in front of outstretched running paws,
 *                  gets gently nudged to 29.7 during bow stretch, then rolls back to SIT_TOY_X (21.0)
 *   - `sit`:       starts at SIT_TOY_X (21.0), rolls forward to 29.2..29.6, rolls back to 21.0
 *   - `sleep`:     starts at SIT_TOY_X (21.0), gently nudged rightward by arching rump to SLEEP_TOY_X (25.4)
 *   - `fromSleep`: stays cozily at SLEEP_TOY_X (25.4) with tiny gentle sway
 */
export function stretchToyPlacement(
  progress: number,
  mode: StretchMode = 'sit'
): { x: number; cgY: number; rot: number } {
  const p = Math.max(0, Math.min(1, progress));

  if (mode === 'fromRun') {
    const nudgePeakX = 29.75;
    let x = RUN_END_TOY_X;
    let rot = RUN_END_TOY_ROT;

    if (p < 0.36) {
      const u = smoothstep(p / 0.36);
      x = lerp(RUN_END_TOY_X, nudgePeakX, u);
      rot = RUN_END_TOY_ROT - (x - RUN_END_TOY_X) / 3.8;
    } else if (p < 0.56) {
      x = nudgePeakX;
      rot = RUN_END_TOY_ROT - (nudgePeakX - RUN_END_TOY_X) / 3.8;
    } else if (p < 0.94) {
      const u = smoothstep((p - 0.56) / 0.38);
      x = lerp(nudgePeakX, SIT_TOY_X, u);
      const peakRot = RUN_END_TOY_ROT - (nudgePeakX - RUN_END_TOY_X) / 3.8;
      rot = lerp(peakRot, SIT_TOY_ROT, u);
    } else {
      x = SIT_TOY_X;
      rot = SIT_TOY_ROT;
    }
    return { x, cgY: REST_TOY_CGY, rot };
  }

  if (mode === 'sleep') {
    // Left-facing stretch: arching rump nudges toy smoothly from 21.0 -> 25.4 (exact sleep rest!)
    if (p < 0.14) {
      return { x: SIT_TOY_X, cgY: REST_TOY_CGY, rot: SIT_TOY_ROT };
    }
    if (p < 0.58) {
      const u = smoothstep((p - 0.14) / 0.44);
      const x = lerp(SIT_TOY_X, SLEEP_TOY_X + 0.4, u);
      const rot = lerp(SIT_TOY_ROT, SLEEP_TOY_ROT - 0.1, u);
      return { x, cgY: REST_TOY_CGY, rot };
    }
    if (p < 0.90) {
      const u = smoothstep((p - 0.58) / 0.32);
      const x = lerp(SLEEP_TOY_X + 0.4, SLEEP_TOY_X, u);
      const rot = lerp(SLEEP_TOY_ROT - 0.1, SLEEP_TOY_ROT, u);
      return { x, cgY: REST_TOY_CGY, rot };
    }
    return { x: SLEEP_TOY_X, cgY: REST_TOY_CGY, rot: SLEEP_TOY_ROT };
  }

  if (mode === 'fromSleep') {
    const bell = Math.sin(p * Math.PI);
    return {
      x: SLEEP_TOY_X + bell * 0.35,
      cgY: REST_TOY_CGY,
      rot: SLEEP_TOY_ROT - bell * 0.08,
    };
  }

  // `sit`: seamless sit -> right bow stretch -> sit loop
  const peakX = 29.2;
  const holdPeakX = 29.55;
  let x = SIT_TOY_X;
  let rot = SIT_TOY_ROT;

  if (p < 0.12) {
    x = SIT_TOY_X;
    rot = SIT_TOY_ROT;
  } else if (p < 0.46) {
    const u = smoothstep((p - 0.12) / 0.34);
    x = lerp(SIT_TOY_X, peakX, u);
    rot = SIT_TOY_ROT - (x - SIT_TOY_X) / 3.8;
  } else if (p < 0.62) {
    const u = Math.sin(((p - 0.46) / 0.16) * Math.PI);
    x = peakX + u * (holdPeakX - peakX);
    rot = SIT_TOY_ROT - (x - SIT_TOY_X) / 3.8;
  } else if (p < 0.94) {
    const u = smoothstep((p - 0.62) / 0.32);
    x = lerp(peakX, SIT_TOY_X, u);
    const peakRot = SIT_TOY_ROT - (peakX - SIT_TOY_X) / 3.8;
    rot = lerp(peakRot, SIT_TOY_ROT, u);
  } else {
    x = SIT_TOY_X;
    rot = SIT_TOY_ROT;
  }

  return { x, cgY: REST_TOY_CGY, rot };
}

function bakeFrameDataUrl(
  progress: number,
  mode: StretchMode,
  nativeSprites?: StretchNativeSprites
): string {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = STRETCH_SPRITE_W * 2; // 56px @2x
  outCanvas.height = STRETCH_SPRITE_H * 2; // 36px @2x
  renderStretchTo2xCanvas(outCanvas, progress, mode, nativeSprites);
  return outCanvas.toDataURL('image/png');
}

const EXPORT_FRAME_SPECS: Array<{ progress: number; label: string; phase: string }> = [
  { progress: 0.0, label: '00 · 端坐起势', phase: '原图坐姿无缝起点' },
  { progress: 0.09, label: '01 · 侧身准备', phase: '轻转朝向玩具' },
  { progress: 0.18, label: '02 · 前爪轻探', phase: '伏低胸口起势' },
  { progress: 0.27, label: '03 · 弓背抬臀', phase: '蓬松尾巴上扬' },
  { progress: 0.36, label: '04 · 舒展拉满', phase: '经典水墨弓背态' },
  { progress: 0.47, label: '05 · 满足眯眼', phase: '深呼吸轻舒展' },
  { progress: 0.58, label: '06 · 尾尖轻卷', phase: '前爪轻推毛球' },
  { progress: 0.68, label: '07 · 缓吐收回', phase: '放松舒缓吐气' },
  { progress: 0.77, label: '08 · 轻收前爪', phase: '后臀缓缓回落' },
  { progress: 0.85, label: '09 · 抬头坐起', phase: '恢复端坐轮廓' },
  { progress: 0.93, label: '10 · 转回正面', phase: '睁眼回归守球' },
  { progress: 1.0, label: '11 · 端坐闭环', phase: '原图坐姿无缝闭环' },
];

let cachedExportsWithNative: StretchSpriteExport[] | null = null;
let cachedExportsProcedural: StretchSpriteExport[] | null = null;

export function getStretchSpriteExports(
  nativeSprites?: StretchNativeSprites
): StretchSpriteExport[] {
  const hasNative = Boolean(nativeSprites?.sitOpen);
  if (hasNative && cachedExportsWithNative) return cachedExportsWithNative;
  if (!hasNative && cachedExportsProcedural) return cachedExportsProcedural;

  const built = EXPORT_FRAME_SPECS.map((spec, idx) => ({
    filename: `cat_stretch_${String(idx).padStart(2, '0')}@2x.png`,
    label: spec.label,
    phase: spec.phase,
    dataUrl: bakeFrameDataUrl(spec.progress, 'sit', nativeSprites),
    width: STRETCH_SPRITE_W * 2,
    height: STRETCH_SPRITE_H * 2,
  }));

  if (hasNative) {
    cachedExportsWithNative = built;
  } else {
    cachedExportsProcedural = built;
  }
  return built;
}
