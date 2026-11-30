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

// Aligned to cat_sit_open@2x.png drawn at localX = 0.5 (bounds x: 3.5..16.5, y: 2.0..16.0)
const SIT_STOP: Omit<RigStop, 't'> = {
  rumpX: 8.7,
  rumpY: 12.4,
  rumpRx: 4.15,
  rumpRy: 3.1,
  tailStartOffX: 2.8,
  tailStartOffY: 1.9,
  tailCtrl1X: 14.3,
  tailCtrl1Y: 14.9,
  tailCtrl2X: 16.0,
  tailCtrl2Y: 12.3,
  tailTipX: 15.1,
  tailTipY: 9.8,
  tailTipR: 1.25,
  spineDipX: 8.9,
  spineDipY: 9.8,
  bellyY: 15.1,
  headX: 8.7,
  headY: 6.4,
  headRx: 4.75,
  headRy: 3.3,
  headTilt: 0.0,
  frontFacing: 1.0,
  sleepCurl: 0.0,
  eyeOpen: 1.0,
  pawReachX: 11.4,
  pawLift: 0.0,
  hindFootX: 6.4,
  hindLegAlpha: 1.0,
};

const LEAN_IN_STOP: Omit<RigStop, 't'> = {
  rumpX: 8.0,
  rumpY: 10.7,
  rumpRx: 4.1,
  rumpRy: 3.7,
  tailStartOffX: -0.6,
  tailStartOffY: -1.7,
  tailCtrl1X: 6.2,
  tailCtrl1Y: 6.4,
  tailCtrl2X: 9.6,
  tailCtrl2Y: 3.5,
  tailTipX: 13.0,
  tailTipY: 4.0,
  tailTipR: 1.3,
  spineDipX: 12.0,
  spineDipY: 10.6,
  bellyY: 15.0,
  headX: 13.8,
  headY: 9.7,
  headRx: 4.35,
  headRy: 3.15,
  headTilt: 0.11,
  frontFacing: 0.28,
  sleepCurl: 0.0,
  eyeOpen: 0.68,
  pawReachX: 19.6,
  pawLift: 0.08,
  hindFootX: 6.1,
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
  headRx: 4.15,
  headRy: 3.05,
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
  headRx: 4.15,
  headRy: 3.05,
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
  rumpX: 8.2,
  rumpY: 10.9,
  rumpRx: 4.1,
  rumpRy: 3.6,
  tailStartOffX: 0.8,
  tailStartOffY: -0.9,
  tailCtrl1X: 11.6,
  tailCtrl1Y: 8.6,
  tailCtrl2X: 15.0,
  tailCtrl2Y: 8.6,
  tailTipX: 15.4,
  tailTipY: 7.4,
  tailTipR: 1.3,
  spineDipX: 11.2,
  spineDipY: 10.4,
  bellyY: 15.05,
  headX: 12.2,
  headY: 8.7,
  headRx: 4.45,
  headRy: 3.2,
  headTilt: 0.06,
  frontFacing: 0.52,
  sleepCurl: 0.0,
  eyeOpen: 0.72,
  pawReachX: 16.0,
  pawLift: 0.04,
  hindFootX: 6.1,
  hindLegAlpha: 1.0,
};

// --- MIRRORED LEFT-FACING STOPS (`sleep` and `fromSleep`) ---
// Rendered with x_screen = SLEEP_MIRROR_SUM - x_local (26.8 - x_local).
// Head stays naturally on the LEFT (x_screen 8.7 -> 7.8 -> 7.4),
// rump stays naturally on the RIGHT (x_screen 8.7 -> 16.2 -> 15.2),
// tail starts ALREADY on the right of cat_sit_open and sweeps cleanly down into cat_sleep!

const MIRROR_SIT_STOP: Omit<RigStop, 't'> = {
  // Exact mirror-space coordinates of cat_sit_open@2x.png (x_screen = 8.7, tail on right = 15.1)
  rumpX: 18.1,
  rumpY: 12.4,
  rumpRx: 4.15,
  rumpRy: 3.1,
  tailStartOffX: -2.8,
  tailStartOffY: 1.9,
  tailCtrl1X: 12.5,
  tailCtrl1Y: 14.9,
  tailCtrl2X: 10.8,
  tailCtrl2Y: 12.3,
  tailTipX: 11.7,
  tailTipY: 9.8,
  tailTipR: 1.25,
  spineDipX: 17.9,
  spineDipY: 9.8,
  bellyY: 15.1,
  headX: 18.1,
  headY: 6.4,
  headRx: 4.75,
  headRy: 3.3,
  headTilt: 0.0,
  frontFacing: 1.0,
  sleepCurl: 0.0,
  eyeOpen: 1.0,
  pawReachX: 20.6,
  pawLift: 0.0,
  hindFootX: 16.0,
  hindLegAlpha: 1.0,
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

// Path 1 (`fromRun`): busy run brake -> DIRECT deep bow stretch -> pull back -> sit upright
const FROM_RUN_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...RUN_BRAKE_STOP },
  { t: 0.16, ...RUN_TO_BOW_STOP },
  { t: 0.34, ...BOW_PEAK_STOP },
  { t: 0.56, ...BLISS_HOLD_STOP },
  { t: 0.70, ...BOW_PEAK_STOP, pawReachX: 24.0, pawLift: 0.14, eyeOpen: 0.28 },
  { t: 0.85, ...RECOVER_MID_STOP },
  { t: 1.0, ...SIT_STOP },
];

// Path 2 (`sit`): sit upright -> bow stretch -> sit upright (seamless loop)
const SIT_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...SIT_STOP },
  { t: 0.16, ...LEAN_IN_STOP },
  { t: 0.36, ...BOW_PEAK_STOP },
  { t: 0.58, ...BLISS_HOLD_STOP },
  { t: 0.72, ...BOW_PEAK_STOP, pawReachX: 24.2, pawLift: 0.16, eyeOpen: 0.25 },
  { t: 0.86, ...RECOVER_MID_STOP },
  { t: 1.0, ...SIT_STOP },
];

// Path 3 (`sleep`): sit upright -> left-facing bow stretch -> melt straight down into sleep curl
const SLEEP_PATH_STOPS: RigStop[] = [
  { t: 0.0, ...MIRROR_SIT_STOP },
  { t: 0.16, ...MIRROR_LEAN_IN_STOP },
  { t: 0.35, ...MIRROR_BOW_PEAK_STOP },
  { t: 0.55, ...MIRROR_BLISS_HOLD_STOP },
  { t: 0.76, ...MIRROR_MELT_DOWN_STOP },
  { t: 0.90, ...MIRROR_SLEEP_CURL_STOP, headY: 10.75, sleepCurl: 0.93 },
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

function interpolateStops(stops: RigStop[], progress: number): RigStop {
  const p = Math.max(0, Math.min(1, progress));
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (p >= a.t && p <= b.t) {
      const span = Math.max(0.0001, b.t - a.t);
      const u = smoothstep((p - a.t) / span);
      return {
        t: p,
        rumpX: lerp(a.rumpX, b.rumpX, u),
        rumpY: lerp(a.rumpY, b.rumpY, u),
        rumpRx: lerp(a.rumpRx, b.rumpRx, u),
        rumpRy: lerp(a.rumpRy, b.rumpRy, u),
        tailStartOffX: lerp(a.tailStartOffX, b.tailStartOffX, u),
        tailStartOffY: lerp(a.tailStartOffY, b.tailStartOffY, u),
        tailCtrl1X: lerp(a.tailCtrl1X, b.tailCtrl1X, u),
        tailCtrl1Y: lerp(a.tailCtrl1Y, b.tailCtrl1Y, u),
        tailCtrl2X: lerp(a.tailCtrl2X, b.tailCtrl2X, u),
        tailCtrl2Y: lerp(a.tailCtrl2Y, b.tailCtrl2Y, u),
        tailTipX: lerp(a.tailTipX, b.tailTipX, u),
        tailTipY: lerp(a.tailTipY, b.tailTipY, u),
        tailTipR: lerp(a.tailTipR, b.tailTipR, u),
        spineDipX: lerp(a.spineDipX, b.spineDipX, u),
        spineDipY: lerp(a.spineDipY, b.spineDipY, u),
        bellyY: lerp(a.bellyY, b.bellyY, u),
        headX: lerp(a.headX, b.headX, u),
        headY: lerp(a.headY, b.headY, u),
        headRx: lerp(a.headRx, b.headRx, u),
        headRy: lerp(a.headRy, b.headRy, u),
        headTilt: lerp(a.headTilt, b.headTilt, u),
        frontFacing: lerp(a.frontFacing, b.frontFacing, u),
        sleepCurl: lerp(a.sleepCurl, b.sleepCurl, u),
        eyeOpen: lerp(a.eyeOpen, b.eyeOpen, u),
        pawReachX: lerp(a.pawReachX, b.pawReachX, u),
        pawLift: lerp(a.pawLift, b.pawLift, u),
        hindFootX: lerp(a.hindFootX, b.hindFootX, u),
        hindLegAlpha: lerp(a.hindLegAlpha, b.hindLegAlpha, u),
      };
    }
  }
  return stops[stops.length - 1];
}

function drawContinuousEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  eyeOpen: number,
  visibilityAlpha: number
) {
  if (visibilityAlpha <= 0.01) return;

  const openAlpha = smoothstep((eyeOpen - 0.18) / 0.44);
  const crescentAlpha = 1 - smoothstep((eyeOpen - 0.14) / 0.42);

  if (openAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = visibilityAlpha * openAlpha;
    const rx = lerp(1.02, 1.18, eyeOpen);
    const ry = Math.max(0.32, rx * Math.max(0.28, eyeOpen));
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (crescentAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = visibilityAlpha * crescentAlpha;
    ctx.beginPath();
    ctx.arc(ex, ey + 0.1, 1.08, Math.PI * 0.14, Math.PI * 0.86);
    ctx.lineWidth = 0.82;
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

  // 1. Fluffy Tail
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
  ctx.lineWidth = lerp(2.35, 2.05, pose.sleepCurl);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pose.tailTipX, pose.tailTipY - breathAmp * 0.5, pose.tailTipR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Back-left hind leg
  if (pose.hindLegAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = pose.hindLegAlpha;
    ctx.beginPath();
    ctx.moveTo(pose.rumpX - 2.1, pose.rumpY + 0.9);
    ctx.quadraticCurveTo(
      pose.hindFootX - 1.3,
      groundY - 2.2,
      pose.hindFootX - 0.9,
      groundY - 0.55
    );
    ctx.lineTo(pose.hindFootX + 0.65, groundY - 0.55);
    ctx.lineWidth = 1.95;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Continuous Main Torso (smooth morph with zero branch swap)
  const shoulderX = pose.headX - lerp(0.7, -0.35, pose.sleepCurl);
  const shoulderY = pose.headY + lerp(1.35, 0.7, pose.sleepCurl);
  const rumpY = pose.rumpY - breathAmp * 0.45;
  const stretchTorsoAlpha = 1 - smoothstep((pose.sleepCurl - 0.42) / 0.48);
  const curlTorsoAlpha = smoothstep((pose.sleepCurl - 0.22) / 0.52);

  // Core rounded rump mass
  ctx.beginPath();
  ctx.ellipse(
    pose.rumpX,
    rumpY + lerp(0.0, 0.25, pose.sleepCurl),
    pose.rumpRx * lerp(0.88, 1.0, pose.sleepCurl),
    pose.rumpRy * lerp(0.88, 1.0, pose.sleepCurl),
    lerp(0.0, -0.16, pose.sleepCurl),
    0,
    Math.PI * 2
  );
  ctx.fill();

  if (stretchTorsoAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = stretchTorsoAlpha;
    ctx.beginPath();
    ctx.moveTo(pose.rumpX - pose.rumpRx * 0.85, rumpY + pose.rumpRy * 0.35);
    ctx.bezierCurveTo(
      pose.rumpX - pose.rumpRx * 1.02,
      rumpY - pose.rumpRy * 0.84,
      pose.rumpX + pose.rumpRx * 0.65,
      rumpY - pose.rumpRy * 1.06,
      pose.rumpX + pose.rumpRx * 0.92,
      rumpY - pose.rumpRy * 0.22
    );
    ctx.quadraticCurveTo(
      pose.spineDipX,
      pose.spineDipY - breathAmp * 0.3,
      shoulderX + 1.1,
      shoulderY - 0.65
    );
    ctx.quadraticCurveTo(shoulderX + 2.0, groundY - 0.6, shoulderX - 0.3, pose.bellyY);
    ctx.quadraticCurveTo(
      pose.spineDipX - 1.1,
      pose.bellyY + 0.15,
      pose.rumpX + 1.5,
      rumpY + pose.rumpRy * 0.8
    );
    ctx.quadraticCurveTo(pose.rumpX + 0.5, groundY - 1.15, pose.hindFootX + 1.6, groundY - 0.45);
    ctx.lineTo(pose.hindFootX - 0.45, groundY - 0.45);
    ctx.quadraticCurveTo(
      pose.hindFootX - 1.25,
      groundY - 2.1,
      pose.rumpX - pose.rumpRx * 0.85,
      rumpY + pose.rumpRy * 0.35
    );
    ctx.closePath();
    ctx.fill();

    // Rounded hind paw
    ctx.beginPath();
    ctx.ellipse(pose.hindFootX + 1.05, groundY - 0.5, 1.48, 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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

  // 4. Front Legs / Stretched Paws
  const sitLegAlpha = smoothstep((pose.frontFacing - 0.55) / 0.45) * (1 - smoothstep(pose.sleepCurl / 0.35));
  if (sitLegAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = sitLegAlpha;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(pose.headX - 1.35, pose.headY + 3.0);
    ctx.lineTo(pose.headX - 1.35, groundY - 0.45);
    ctx.moveTo(pose.headX + 1.35, pose.headY + 3.0);
    ctx.lineTo(pose.headX + 1.35, groundY - 0.45);
    ctx.stroke();
    ctx.restore();
  }

  const pawExtension = Math.max(0, pose.pawReachX - (pose.headX + 1.8));
  const stretchPawAlpha =
    smoothstep(pawExtension / 2.4) * (1 - smoothstep((pose.sleepCurl - 0.15) / 0.55));
  if (stretchPawAlpha > 0.02) {
    const legOriginX = shoulderX - 0.1;
    const legOriginY = Math.min(groundY - 1.35, shoulderY + 1.55);

    ctx.save();
    ctx.globalAlpha = stretchPawAlpha;

    ctx.beginPath();
    ctx.moveTo(legOriginX + 0.8, legOriginY - 0.2);
    ctx.quadraticCurveTo(
      (legOriginX + pose.pawReachX) * 0.52,
      groundY - 1.28,
      pose.pawReachX - 1.35,
      groundY - 1.05 - pose.pawLift * 0.5
    );
    ctx.lineWidth = 1.85;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(legOriginX, legOriginY + 0.35);
    ctx.quadraticCurveTo(
      (legOriginX + pose.pawReachX) * 0.55,
      groundY - 0.7,
      pose.pawReachX - 0.55,
      groundY - 0.74 - pose.pawLift
    );
    ctx.lineWidth = 2.05;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(
      pose.pawReachX - 0.15,
      groundY - 0.78 - pose.pawLift,
      1.24,
      0.88,
      -0.24,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  // 5. Chibi Cat Head & Rounded Ears
  ctx.save();
  ctx.translate(pose.headX, pose.headY - breathAmp * 0.2);
  ctx.rotate(pose.headTilt);

  ctx.beginPath();
  ctx.ellipse(0, 0.2, pose.headRx, pose.headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-pose.headRx * 0.80, -1.0);
  ctx.quadraticCurveTo(-pose.headRx * 0.92, -4.45, -pose.headRx * 0.55, -4.55);
  ctx.quadraticCurveTo(-pose.headRx * 0.18, -4.2, -pose.headRx * 0.08, -2.15);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(pose.headRx * 0.08, -2.2);
  ctx.quadraticCurveTo(pose.headRx * 0.36, -4.5, pose.headRx * 0.66, -4.25);
  ctx.quadraticCurveTo(pose.headRx * 0.88, -3.45, pose.headRx * 0.80, -0.95);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // 6. Negative-space cutouts (smooth alpha-blended, ZERO hard swaps)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineCap = 'round';

  // Sleeping curved head-to-back & tail separation cutouts (note: head is on +X side in mirrored space)
  const sleepCutoutAlpha = smoothstep((pose.sleepCurl - 0.30) / 0.45);
  if (sleepCutoutAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = sleepCutoutAlpha;
    ctx.beginPath();
    ctx.arc(pose.headX - 0.4, pose.headY + 0.15, pose.headRx + 0.55, Math.PI * 0.62, Math.PI * 1.42);
    ctx.lineWidth = 0.88;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pose.rumpX + 1.2, pose.rumpY + 2.45);
    ctx.quadraticCurveTo(pose.rumpX - 2.7, pose.rumpY + 2.85, pose.rumpX - 4.3, pose.rumpY + 1.15);
    ctx.lineWidth = 0.78;
    ctx.stroke();
    ctx.restore();
  }

  // Stretch cheek/neck & thigh-fold cutouts
  const stretchCutoutAlpha =
    (1 - sleepCutoutAlpha) * smoothstep((0.88 - pose.frontFacing) / 0.55);
  if (stretchCutoutAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = stretchCutoutAlpha;
    ctx.beginPath();
    ctx.arc(pose.headX - 0.15, pose.headY + 0.2, pose.headRx + 0.15, Math.PI * 0.52, Math.PI * 1.08);
    ctx.lineWidth = 0.76;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pose.rumpX + 1.4, rumpY + 2.1);
    ctx.quadraticCurveTo(pose.rumpX + 0.8, groundY - 2.15, pose.hindFootX + 1.4, groundY - 1.2);
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }

  // Sitting legs negative-space notches
  if (sitLegAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = sitLegAlpha;
    ctx.lineWidth = 0.78;
    ctx.beginPath();
    ctx.moveTo(pose.headX - 2.45, groundY - 2.2);
    ctx.lineTo(pose.headX - 2.45, groundY - 0.15);
    ctx.moveTo(pose.headX, groundY - 2.05);
    ctx.lineTo(pose.headX, groundY - 0.15);
    ctx.moveTo(pose.headX + 2.45, groundY - 2.2);
    ctx.lineTo(pose.headX + 2.45, groundY - 0.15);
    ctx.stroke();
    ctx.restore();
  }

  // Expressive Eyes inside the chibi head
  ctx.save();
  ctx.translate(pose.headX, pose.headY - breathAmp * 0.2);
  ctx.rotate(pose.headTilt);

  const eyeY = lerp(0.12, 0.35, pose.sleepCurl);
  const leftEyeVis = smoothstep((pose.frontFacing - 0.15) / 0.55);
  const leftEyeX = lerp(0.25, -2.1, pose.frontFacing);
  drawContinuousEye(ctx, leftEyeX, eyeY, pose.eyeOpen, leftEyeVis);

  const rightEyeX = lerp(1.55, 2.1, pose.frontFacing);
  drawContinuousEye(ctx, rightEyeX, eyeY, pose.eyeOpen, 1.0);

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

  const START_BLEND = 0.14;
  const END_SIT_START = 0.86;
  const END_SLEEP_START = 0.84;

  // Helper: draw procedural rig onto scratch 56x36 at native @2x with matching soft fur feathering
  const drawRigLayer = (targetCtx: CanvasRenderingContext2D, alpha: number) => {
    if (alpha <= 0.005) return;
    const scratch = getBlendScratch2x();
    const sctx = scratch.getContext('2d');
    if (!sctx) return;
    sctx.save();
    sctx.clearRect(0, 0, w, h);
    sctx.filter = 'blur(0.35px)';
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
  if (p < START_BLEND) {
    const u = smoothstep(p / START_BLEND);
    const nativeAlpha = 1 - u * u;
    const rigAlpha = 1 - (1 - u) * (1 - u);

    if (mode === 'fromRun' && run0Img) {
      // Seamless handoff straight from running cat_run_0@2x into bow stretch (NO sitting!)
      drawRigLayer(ctx, rigAlpha);
      ctx.save();
      ctx.globalAlpha = nativeAlpha;
      ctx.scale(2, 2);
      ctx.translate(12.0, 16.0);
      ctx.rotate(u * 0.07);
      ctx.drawImage(run0Img, -12.0, -16.0 + u * 0.45, 24.0, 18.0);
      ctx.restore();
      return;
    }

    if ((mode === 'sit' || mode === 'sleep') && sitImg) {
      drawRigLayer(ctx, rigAlpha);
      ctx.save();
      ctx.globalAlpha = nativeAlpha;
      ctx.scale(2, 2);
      const leanDir = mode === 'sleep' ? -1 : 1;
      ctx.translate(NATIVE_SPRITE_LOCAL_X + 8.5 + u * 0.65 * leanDir, 16.0);
      ctx.rotate(u * 0.055 * leanDir);
      ctx.drawImage(sitImg, -8.5, -16.0, 17.0, 18.0);
      ctx.restore();
      return;
    }

    if (mode === 'fromSleep' && sleepImg) {
      drawRigLayer(ctx, rigAlpha);
      ctx.save();
      ctx.globalAlpha = nativeAlpha;
      ctx.scale(2, 2);
      ctx.translate(NATIVE_SPRITE_LOCAL_X + 11.0, 16.0);
      ctx.drawImage(sleepImg, -11.0, -16.0 - u * 0.35, 22.0, 18.0);
      ctx.restore();
      return;
    }
  }

  // --- END SEAMS ---
  if ((mode === 'fromRun' || mode === 'sit') && sitImg && p > END_SIT_START) {
    const u = smoothstep((p - END_SIT_START) / (1 - END_SIT_START));
    const rigAlpha = 1 - u * u;
    const nativeAlpha = 1 - (1 - u) * (1 - u);

    drawRigLayer(ctx, rigAlpha);

    ctx.save();
    ctx.globalAlpha = nativeAlpha;
    ctx.scale(2, 2);
    const inv = 1 - u;
    ctx.translate(NATIVE_SPRITE_LOCAL_X + 8.5 + inv * 0.6, 16.0);
    ctx.rotate(inv * 0.045);
    ctx.drawImage(sitImg, -8.5, -16.0, 17.0, 18.0);
    ctx.restore();
    return;
  }

  if ((mode === 'sleep' || mode === 'fromSleep') && sleepImg && p > END_SLEEP_START) {
    const u = smoothstep((p - END_SLEEP_START) / (1 - END_SLEEP_START));
    const rigAlpha = 1 - u * u;
    const nativeAlpha = 1 - (1 - u) * (1 - u);

    drawRigLayer(ctx, rigAlpha);

    ctx.save();
    ctx.globalAlpha = nativeAlpha;
    ctx.scale(2, 2);
    const inv = 1 - u;
    ctx.translate(NATIVE_SPRITE_LOCAL_X + 11.0 + inv * 0.35, 16.0);
    ctx.drawImage(sleepImg, -11.0, -16.0, 22.0, 18.0);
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
