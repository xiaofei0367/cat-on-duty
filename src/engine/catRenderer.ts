import {
  BAR_H,
  BUSY_W,
  CatState,
  IDLE_W,
  PET_STAGE2_TOKENS,
  PetBodyMorph,
  SLEEP_W,
  STRETCH_DURATION_SEC,
  STRETCH_W,
  StretchMode,
  ToyType,
  VerificationSample,
} from '../types/catOnDuty';
import {
  renderStretchTo2xCanvas,
  REST_TOY_CGY,
  RUN_END_TOY_ROT,
  RUN_END_TOY_X,
  SIT_TOY_ROT,
  SIT_TOY_X,
  SLEEP_TOY_ROT,
  SLEEP_TOY_X,
  smoothstep,
  STRETCH_CANVAS_OFFSET_X,
  STRETCH_SPRITE_H,
  STRETCH_SPRITE_W,
  stretchToyPlacement,
} from './stretchSprites';
import { computeBodyMorph } from './petGrowthEngine';
import { drawOriginalStyledSprite } from './petBodyRenderer';
import { drawSoftSweatDrop } from './bodyMorphWarp';

export const DEFAULT_BODY_MORPH: PetBodyMorph = computeBodyMorph(
  PET_STAGE2_TOKENS,
  false,
  'classic'
);

export interface SpriteBank {
  run: HTMLImageElement[];
  sitOpen: HTMLImageElement | null;
  sitBlink: HTMLImageElement | null;
  sleep: HTMLImageElement | null;
  yarn: HTMLImageElement | null;
  fish: HTMLImageElement | null;
}

const SPRITE_FILES = {
  run: [
    './sprites/cat_run_0@2x.png',
    './sprites/cat_run_1@2x.png',
    './sprites/cat_run_2@2x.png',
    './sprites/cat_run_3@2x.png',
    './sprites/cat_run_4@2x.png',
    './sprites/cat_run_5@2x.png',
  ],
  sitOpen: './sprites/cat_sit_open@2x.png',
  sitBlink: './sprites/cat_sit_blink@2x.png',
  sleep: './sprites/cat_sleep@2x.png',
  yarn: './sprites/toy_yarn@2x.png',
  fish: './sprites/toy_fish@2x.png',
};

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let cachedBankPromise: Promise<SpriteBank> | null = null;

export function loadSpriteBank(): Promise<SpriteBank> {
  if (cachedBankPromise) return cachedBankPromise;

  cachedBankPromise = (async () => {
    const [runImgs, sitOpen, sitBlink, sleep, yarn, fish] = await Promise.all([
      Promise.all(SPRITE_FILES.run.map(loadImage)),
      loadImage(SPRITE_FILES.sitOpen),
      loadImage(SPRITE_FILES.sitBlink),
      loadImage(SPRITE_FILES.sleep),
      loadImage(SPRITE_FILES.yarn),
      loadImage(SPRITE_FILES.fish),
    ]);

    return {
      run: runImgs.filter((img): img is HTMLImageElement => img !== null),
      sitOpen,
      sitBlink,
      sleep,
      yarn,
      fish,
    };
  })();

  return cachedBankPromise;
}

export function widthForState(state: CatState, morph?: PetBodyMorph): number {
  const extra = morph?.extraWidthPt ?? 0;
  switch (state) {
    case 'busy':
      return BUSY_W + extra;
    case 'stretchToSit':
    case 'stretchToSleep':
      return STRETCH_W + extra;
    case 'idle':
      return IDLE_W + extra;
    case 'sleep':
      return SLEEP_W + extra;
  }
}

function isPlainClassicMorph(morph?: PetBodyMorph): boolean {
  return !morph || (morph.breed === 'classic' && Math.abs(morph.chubFactor) < 0.005);
}

function foregroundColor(dark: boolean, alpha = 1.0): string {
  return dark
    ? `rgba(245, 247, 250, ${alpha})`
    : `rgba(28, 28, 31, ${alpha})`;
}

// Reusable scratch canvas for macOS template-style source-in sprite tinting
let scratchCanvas: HTMLCanvasElement | null = null;

function getScratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!scratchCanvas) {
    scratchCanvas = document.createElement('canvas');
  }
  if (scratchCanvas.width !== w || scratchCanvas.height !== h) {
    scratchCanvas.width = w;
    scratchCanvas.height = h;
  }
  return scratchCanvas;
}

// Reusable fixed @2x (56x36px) buffer so stretch sprite matches native @2x fluffy resolution identically
let stretch2xBuffer: HTMLCanvasElement | null = null;

function getStretch2xBuffer(): HTMLCanvasElement {
  if (!stretch2xBuffer) {
    stretch2xBuffer = document.createElement('canvas');
    stretch2xBuffer.width = STRETCH_SPRITE_W * 2;
    stretch2xBuffer.height = STRETCH_SPRITE_H * 2;
  }
  return stretch2xBuffer;
}

function drawTemplateSprite(
  sprite: CanvasImageSource | null,
  x: number,
  cgY: number,
  width: number,
  height: number,
  color: string,
  rotation: number,
  ctx: CanvasRenderingContext2D,
  scale: number,
  opacity = 1.0
) {
  if (!sprite || opacity <= 0.005) return;

  // Convert CoreGraphics bottom-left Y to Canvas top-left Y
  const canvasY = BAR_H - cgY - height;
  const midX = x + width / 2;
  const midY = canvasY + height / 2;

  const pxW = Math.max(1, Math.ceil(width * scale));
  const pxH = Math.max(1, Math.ceil(height * scale));
  const scratch = getScratchCanvas(pxW, pxH);
  const sctx = scratch.getContext('2d');
  if (!sctx) return;

  sctx.clearRect(0, 0, pxW, pxH);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(sprite, 0, 0, pxW, pxH);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = color;
  sctx.fillRect(0, 0, pxW, pxH);

  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(midX, midY);
  if (rotation !== 0) {
    // CoreGraphics rotates CCW for +rad, Canvas rotates CW for +rad
    ctx.rotate(-rotation);
  }
  ctx.drawImage(scratch, -width / 2, -height / 2, width, height);
  ctx.restore();
}

// Reusable fixed @2x offscreen buffers so custom toys share the EXACT soft, fuzzy @2x ink grain
// as toy_yarn@2x.png (18x18) and toy_fish@2x.png (22x18) instead of looking like crisp overlaid vectors.
let toy2xBuffer: HTMLCanvasElement | null = null;

function getToy2xBuffer(wPx: number, hPx: number): HTMLCanvasElement {
  if (!toy2xBuffer) {
    toy2xBuffer = document.createElement('canvas');
  }
  if (toy2xBuffer.width !== wPx || toy2xBuffer.height !== hPx) {
    toy2xBuffer.width = wPx;
    toy2xBuffer.height = hPx;
  }
  return toy2xBuffer;
}

/**
 * Renders a chubby, hand-inked butterfly onto a native @2x (22x18px) template buffer,
 * matching the exact soft fur/ink edge grain of toy_yarn@2x and toy_fish@2x.
 */
function renderButterflyTo2xBuffer(time: number, resting: boolean): HTMLCanvasElement {
  const buf = getToy2xBuffer(22, 18); // 11x9 pt @2x
  const tctx = buf.getContext('2d');
  if (!tctx) return buf;

  tctx.clearRect(0, 0, 22, 18);
  tctx.save();
  tctx.filter = 'blur(0.36px)';
  tctx.scale(2, 2);
  tctx.translate(5.5, 4.75);

  const flap = resting
    ? 0.78 + 0.08 * Math.sin(time * 2.2)
    : 0.34 + 0.66 * Math.abs(Math.sin(time * 13.0));
  const wingXScale = 0.44 + 0.56 * flap;

  tctx.fillStyle = '#000000';
  tctx.strokeStyle = '#000000';
  tctx.lineCap = 'round';
  tctx.lineJoin = 'round';

  // Plump, rounded chibi wings (matching the cat's soft hand-inked silhouette)
  for (const dir of [-1, 1] as const) {
    tctx.save();
    tctx.scale(dir * wingXScale, 1);

    // Chubby rounded upper forewing
    tctx.beginPath();
    tctx.ellipse(2.2, -1.05, 2.25, 1.85, -0.3, 0, Math.PI * 2);
    tctx.fill();

    // Cozy rounded lower hindwing
    tctx.beginPath();
    tctx.ellipse(1.5, 1.2, 1.55, 1.32, 0.24, 0, Math.PI * 2);
    tctx.fill();

    // Cute carved negative-space wing dot (just like toy_fish's eye cutout)
    if (wingXScale > 0.6) {
      tctx.save();
      tctx.globalCompositeOperation = 'destination-out';
      tctx.beginPath();
      tctx.arc(2.3, -1.1, 0.56, 0, Math.PI * 2);
      tctx.fill();
      tctx.restore();
    }

    tctx.restore();
  }

  // Plump soft torso
  tctx.beginPath();
  tctx.ellipse(0, 0.35, 0.88, 2.1, 0, 0, Math.PI * 2);
  tctx.fill();

  // Soft chunky antennae nubs (no skinny wire strokes)
  tctx.lineWidth = 0.95;
  tctx.beginPath();
  tctx.moveTo(-0.35, -1.55);
  tctx.quadraticCurveTo(-1.05, -2.7, -1.6, -2.85);
  tctx.moveTo(0.35, -1.55);
  tctx.quadraticCurveTo(1.05, -2.7, 1.6, -2.85);
  tctx.stroke();

  tctx.filter = 'none';
  tctx.restore();
  return buf;
}

/**
 * Renders a softly rounded, hand-inked origami paper plane onto a native @2x (26x18px)
 * template buffer with a true transparent fold crease (destination-out), so it blends
 * seamlessly with the fluffy cat sprites on both dark and light backgrounds.
 */
function renderPaperplaneTo2xBuffer(time: number, resting: boolean): HTMLCanvasElement {
  const buf = getToy2xBuffer(26, 18); // 13x9 pt @2x
  const tctx = buf.getContext('2d');
  if (!tctx) return buf;

  tctx.clearRect(0, 0, 26, 18);
  tctx.save();
  tctx.filter = 'blur(0.36px)';
  tctx.scale(2, 2);
  tctx.translate(7.5, 4.5);

  tctx.fillStyle = '#000000';
  tctx.strokeStyle = '#000000';
  tctx.lineCap = 'round';
  tctx.lineJoin = 'round';
  tctx.lineWidth = 1.15;

  // Main dart wing — filled + round-join stroked to soften needle-sharp vector corners
  tctx.beginPath();
  tctx.moveTo(3.8, -0.35);
  tctx.lineTo(-3.3, -2.4);
  tctx.lineTo(-1.85, 0.15);
  tctx.lineTo(-3.05, 2.15);
  tctx.closePath();
  tctx.fill();
  tctx.stroke();

  // Lower folded keel
  tctx.beginPath();
  tctx.moveTo(3.2, -0.25);
  tctx.lineTo(-1.85, 0.15);
  tctx.lineTo(-0.65, 2.2);
  tctx.closePath();
  tctx.fill();
  tctx.stroke();

  // Carved negative-space origami fold crease (matches toy_fish gill & toy_yarn grooves)
  tctx.save();
  tctx.globalCompositeOperation = 'destination-out';
  tctx.lineWidth = 0.95;
  tctx.lineCap = 'round';
  tctx.beginPath();
  tctx.moveTo(2.75, -0.2);
  tctx.lineTo(-2.1, 0.18);
  tctx.stroke();
  tctx.restore();

  // Gentle hand-inked airflow dashes behind tail during chase
  if (!resting) {
    const slip = (time * 12.0) % 2.0;
    tctx.globalAlpha = 0.46;
    tctx.lineWidth = 0.9;
    tctx.beginPath();
    tctx.moveTo(-4.4 - slip * 0.35, -0.95);
    tctx.lineTo(-5.8 - slip * 0.35, -0.95);
    tctx.moveTo(-4.1 - ((slip + 1.0) % 2.0) * 0.35, 0.95);
    tctx.lineTo(-5.3 - ((slip + 1.0) % 2.0) * 0.35, 0.95);
    tctx.stroke();
  }

  tctx.filter = 'none';
  tctx.restore();
  return buf;
}

/**
 * Draws a softly glowing green laser dot rasterized at native @2x (28x20px)
 * so its soft radial bloom feels organically cast alongside the @2x fluffy cat sprites.
 */
function drawSoftGreenLaser(
  cx: number,
  cy: number,
  sizeScale: number,
  dark: boolean,
  time: number,
  resting: boolean,
  ctx: CanvasRenderingContext2D,
  extraVelX = 0
) {
  const bufW = 28; // 14pt @2x
  const bufH = 20; // 10pt @2x
  const buf = getToy2xBuffer(bufW, bufH);
  const tctx = buf.getContext('2d');
  if (!tctx) return;

  tctx.clearRect(0, 0, bufW, bufH);
  tctx.save();
  tctx.filter = 'blur(0.42px)';
  tctx.scale(2, 2);
  tctx.translate(7.0, 5.0);

  const pulse = resting
    ? 0.8 + 0.2 * Math.sin(time * 3.0)
    : 0.88 + 0.12 * Math.sin(time * 22.0);

  // Subtle emerald zipping trail opposite velocity during chase
  if (!resting && Math.abs(extraVelX) > 0.15) {
    const trailLen = Math.min(4.8, Math.abs(extraVelX) * 2.1);
    const dir = extraVelX > 0 ? -1 : 1;
    const grad = tctx.createLinearGradient(0, 0, dir * trailLen, 0);
    grad.addColorStop(0, dark ? 'rgba(74, 222, 128, 0.56)' : 'rgba(22, 163, 74, 0.5)');
    grad.addColorStop(1, 'rgba(34, 197, 94, 0)');
    tctx.strokeStyle = grad;
    tctx.lineWidth = 1.9;
    tctx.lineCap = 'round';
    tctx.beginPath();
    tctx.moveTo(0, 0);
    tctx.lineTo(dir * trailLen, 0);
    tctx.stroke();
  }

  // Soft outer emerald halo
  const outerR = (resting ? 3.9 : 4.6) * pulse;
  const halo = tctx.createRadialGradient(0, 0, 0.3, 0, 0, outerR);
  halo.addColorStop(0, dark ? 'rgba(74, 222, 128, 0.72)' : 'rgba(22, 163, 74, 0.62)');
  halo.addColorStop(0.48, dark ? 'rgba(34, 197, 94, 0.3)' : 'rgba(22, 163, 74, 0.26)');
  halo.addColorStop(1, 'rgba(34, 197, 94, 0)');
  tctx.fillStyle = halo;
  tctx.beginPath();
  tctx.arc(0, 0, outerR, 0, Math.PI * 2);
  tctx.fill();

  // Feathered vivid green body (radial falloff so there is no hard geometric edge)
  const coreOuterR = resting ? 2.05 : 2.35;
  const body = tctx.createRadialGradient(0, 0, 0.25, 0, 0, coreOuterR);
  body.addColorStop(0, dark ? '#dcfce7' : '#bbf7d0');
  body.addColorStop(0.42, dark ? '#4ade80' : '#22c55e');
  body.addColorStop(0.82, dark ? 'rgba(34, 197, 94, 0.85)' : 'rgba(21, 128, 61, 0.9)');
  body.addColorStop(1, 'rgba(22, 163, 74, 0)');
  tctx.fillStyle = body;
  tctx.beginPath();
  tctx.arc(0, 0, coreOuterR, 0, Math.PI * 2);
  tctx.fill();

  // Warm luminous mint-white center
  tctx.fillStyle = 'rgba(240, 253, 244, 0.96)';
  tctx.beginPath();
  tctx.arc(0, 0, resting ? 0.78 : 0.92, 0, Math.PI * 2);
  tctx.fill();

  tctx.filter = 'none';
  tctx.restore();

  const drawW = 14.0 * sizeScale;
  const drawH = 10.0 * sizeScale;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(buf, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Draws the caught toy resting peacefully beside the cat,
 * replacing the old colored status dots for a unified narrative.
 */
export function drawRestingToy(
  bank: SpriteBank,
  toy: ToyType,
  x: number,
  cgY: number,
  color: string,
  dark: boolean,
  rotation: number,
  time: number,
  ctx: CanvasRenderingContext2D,
  scale: number
) {
  if (toy === 'yarn') {
    drawTemplateSprite(bank.yarn, x, cgY, 7.6, 7.6, color, rotation, ctx, scale);
  } else if (toy === 'fish') {
    drawTemplateSprite(bank.fish, x - 0.6, cgY + 0.1, 8.8, 7.2, color, rotation - 0.06, ctx, scale);
  } else if (toy === 'butterfly') {
    const buf = renderButterflyTo2xBuffer(time, true);
    drawTemplateSprite(buf, x - 0.4, cgY + 0.3, 8.4, 6.9, color, 0.08, ctx, scale);
  } else if (toy === 'paperplane') {
    const buf = renderPaperplaneTo2xBuffer(time, true);
    drawTemplateSprite(buf, x - 1.1, cgY + 0.3, 9.4, 6.5, color, -0.16, ctx, scale);
  } else {
    const cx = x + 3.9;
    const cy = BAR_H - (cgY + 3.4);
    drawSoftGreenLaser(cx, cy, 0.86, dark, time, true, ctx);
  }
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * Renders the running chase frame using 100% original lively gallop sprites & timing.
 */
export function renderChaseFrame(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  scale: number,
  dark: boolean,
  toy: ToyType,
  time: number,
  frame: number,
  settle = 0,
  morph?: PetBodyMorph
) {
  const s = smoothstep(settle);
  const canvasW = widthForState('busy', morph);
  const plain = isPlainClassicMorph(morph);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, canvasW, BAR_H);

  const fg = foregroundColor(dark);

  // Subtle speed lines behind feet (100% original feel)
  const lineAlpha = 0.37 * (1 - smoothstep(s / 0.55));
  if (lineAlpha > 0.01) {
    ctx.save();
    ctx.strokeStyle = foregroundColor(dark, lineAlpha);
    ctx.lineWidth = 1.0;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const offset = (time * 18.0 + i * 3.5) % 6.0;
      const lx = 6.0 - offset;
      const ly = BAR_H - (5.0 + i * 2.0);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + 2.5, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Stage-aware chase motion:
  //   - Lv.1 (chub < 0): nimble peppier bounce
  //   - Lv.2 (chub === 0): 100% original lively gallop
  //   - Lv.3 (chub > 0): grounded heavy waddle with gentle sway tilt & soft sweat drop
  const chub = morph?.chubFactor ?? 0;
  const extraW = morph?.extraWidthPt ?? 0;
  const sway = Math.sin(time * 2.2) * (chub > 0 ? 0.75 : 1.1);
  const chaseCatX = 5.0 + sway;
  const activeFrameIdx = bank.run.length > 0 ? frame % bank.run.length : 0;
  const baseBob = Math.abs(Math.sin((frame * Math.PI) / 3.0)) * 0.75;
  const chaseCatBob =
    chub < 0
      ? baseBob * (1 + 0.48 * -chub)
      : chub > 0
        ? baseBob * (1 - 0.52 * chub)
        : baseBob;
  const waddleTilt =
    chub > 0 && s < 0.85 ? Math.sin(time * 7.2) * 0.042 * chub * (1 - s) : 0;

  const catImg = bank.run.length > 0 ? bank.run[activeFrameIdx] : null;
  const run0Img = bank.run.length > 0 ? bank.run[0] : null;

  const drawRunSprite = (
    img: HTMLImageElement | null,
    idx: number,
    x: number,
    y: number,
    opacity: number
  ) => {
    if (plain || !morph) {
      drawTemplateSprite(img, x, y, 24.0, 18.0, fg, 0, ctx, scale, opacity);
    } else if (Math.abs(waddleTilt) > 0.001) {
      // Gentle grounded waddle rock around the cat's center-bottom paws
      const pivotX = x + 12.0;
      const pivotY = BAR_H - y - 2.0;
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(waddleTilt);
      ctx.translate(-pivotX, -pivotY);
      drawOriginalStyledSprite(img, x, y, 24.0, 18.0, dark, opacity, ctx, scale, morph, {
        pose: 'run',
        runFrame: idx,
        animTime: time,
      });
      ctx.restore();
    } else {
      drawOriginalStyledSprite(img, x, y, 24.0, 18.0, dark, opacity, ctx, scale, morph, {
        pose: 'run',
        runFrame: idx,
        animTime: time,
      });
    }
  };

  if (s <= 0.001) {
    drawRunSprite(catImg, activeFrameIdx, chaseCatX, chaseCatBob, 1.0);
  } else {
    const catX = lerp(chaseCatX, STRETCH_CANVAS_OFFSET_X, s);
    const catBob = chaseCatBob * (1 - s);
    const alignU = smoothstep((s - 0.25) / 0.7);
    const activeOpacity = 1 - alignU * alignU;
    const run0Opacity = 1 - (1 - alignU) * (1 - alignU);

    if (catImg === run0Img) {
      drawRunSprite(run0Img, 0, catX, catBob, 1.0);
    } else {
      drawRunSprite(catImg, activeFrameIdx, catX, catBob, activeOpacity);
      drawRunSprite(run0Img, 0, catX, catBob * 0.35, run0Opacity);
    }
  }

  // Optional soft @2x sweat drop behind Lv.3's ear while earnestly waddling after the toy
  if (morph?.showSweatDrop && s < 0.45) {
    drawSoftSweatDrop(ctx, chaseCatX + 14.2, 13.6 + chaseCatBob, dark, time);
  }

  // Toy (100% original playful bounce & roll + 5 distinctive new toy trajectories)
  const gap = 5.0 + 4.0 * (0.5 + 0.5 * Math.sin(time * 1.3));
  const chaseToyX = chaseCatX + 24.0 + gap - 2.0 + extraW * 0.65;
  drawChasingToy(bank, toy, chaseToyX, canvasW, fg, dark, time, s, ctx, scale);

  ctx.restore();
}

export function drawChasingToy(
  bank: SpriteBank,
  toy: ToyType,
  chaseToyX: number,
  canvasW: number,
  fg: string,
  dark: boolean,
  time: number,
  s: number,
  ctx: CanvasRenderingContext2D,
  scale: number
) {
  if (toy === 'yarn') {
    const chaseToyY = 2.0 + Math.abs(Math.sin(time * 3.8)) * 1.5;
    const chaseRot = -time * 4.5;
    const nearestCycle =
      RUN_END_TOY_ROT + Math.round((chaseRot - RUN_END_TOY_ROT) / (Math.PI * 2)) * (Math.PI * 2);
    const toyX = lerp(chaseToyX, RUN_END_TOY_X, s);
    const toyY = lerp(chaseToyY, REST_TOY_CGY, s);
    const toySize = lerp(9.0, 7.6, s);
    const rot = lerp(chaseRot, nearestCycle, s);
    drawTemplateSprite(bank.yarn, toyX, toyY, toySize, toySize, fg, rot, ctx, scale);
  } else if (toy === 'fish') {
    const chaseToyY = 2.5 + Math.sin(time * 5.0) * 1.25;
    const chaseRot = Math.sin(time * 5.0) * 0.18;
    const toyX = lerp(chaseToyX, RUN_END_TOY_X - 0.6, s);
    const toyY = lerp(chaseToyY, REST_TOY_CGY + 0.1, s);
    const toyW = lerp(11.0, 8.8, s);
    const toyH = lerp(9.0, 7.2, s);
    const rot = lerp(chaseRot, RUN_END_TOY_ROT - 0.06, s);
    drawTemplateSprite(bank.fish, toyX, toyY, toyW, toyH, fg, rot, ctx, scale);
  } else if (toy === 'butterfly') {
    const chaseX = chaseToyX - 0.4 + Math.sin(time * 3.1) * 1.5;
    const chaseY = 5.4 + Math.sin(time * 5.6) * 2.3 + Math.cos(time * 2.8) * 0.7;
    const chaseRot = Math.cos(time * 5.6) * 0.2;
    const buf = renderButterflyTo2xBuffer(time, s > 0.85);
    const drawX = lerp(chaseX, RUN_END_TOY_X - 0.4, s);
    const drawY = lerp(chaseY, REST_TOY_CGY + 0.3, s);
    const drawW = lerp(10.2, 8.4, s);
    const drawH = lerp(8.4, 6.9, s);
    const rot = lerp(chaseRot, 0.08, s);
    drawTemplateSprite(buf, drawX, drawY, drawW, drawH, fg, rot, ctx, scale);
  } else if (toy === 'paperplane') {
    const chaseX = chaseToyX - 1.2 + Math.sin(time * 2.4) * 1.4;
    const chaseY = 5.6 + Math.sin(time * 3.8) * 2.1;
    const chaseRot = Math.cos(time * 3.8) * 0.22;
    const buf = renderPaperplaneTo2xBuffer(time, s > 0.85);
    const drawX = lerp(chaseX, RUN_END_TOY_X - 1.1, s);
    const drawY = lerp(chaseY, REST_TOY_CGY + 0.3, s);
    const drawW = lerp(11.8, 9.4, s);
    const drawH = lerp(8.2, 6.5, s);
    const rot = lerp(chaseRot, -0.16, s);
    drawTemplateSprite(buf, drawX, drawY, drawW, drawH, fg, rot, ctx, scale);
  } else {
    // Soft @2x green laser dot darting low across the ground
    const restCx = RUN_END_TOY_X + 3.9;
    const restCy = BAR_H - (REST_TOY_CGY + 3.4);
    const baseCx = chaseToyX + 4.4;
    const jitterX = Math.sin(time * 12.5) * 2.3 + Math.sin(time * 21.0) * 0.9;
    const velX = Math.cos(time * 12.5) * 1.6 + Math.cos(time * 21.0) * 0.8;
    const chaseCx = Math.min(canvasW - 5.5, baseCx + 1.0 + jitterX);
    const chaseCy = BAR_H - (3.2 + Math.abs(Math.sin(time * 8.4)) * 2.0);
    drawSoftGreenLaser(
      lerp(chaseCx, restCx, s),
      lerp(chaseCy, restCy, s),
      lerp(1.0, 0.86, s),
      dark,
      time,
      s > 0.85,
      ctx,
      velX * (1 - s)
    );
  }
}

export function renderSittingFrame(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  scale: number,
  dark: boolean,
  toy: ToyType,
  blink: boolean,
  alpha = 1.0,
  morph?: PetBodyMorph,
  idleTime = 0
) {
  const canvasW = widthForState('idle', morph);
  const plain = isPlainClassicMorph(morph);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, canvasW, BAR_H);

  const fg = foregroundColor(dark, alpha);
  const sprite = blink ? bank.sitBlink : bank.sitOpen;
  if (plain || !morph) {
    drawTemplateSprite(sprite, 2.0, 0.0, 17.0, 18.0, fg, 0, ctx, scale);
  } else {
    drawOriginalStyledSprite(sprite, 2.0, 0.0, 17.0, 18.0, dark, alpha, ctx, scale, morph, {
      pose: 'sit',
      isEyesClosed: blink,
      animTime: idleTime,
    });
  }

  const toyOffset = (morph?.extraWidthPt ?? 0) * 0.75;
  drawRestingToy(
    bank,
    toy,
    SIT_TOY_X + toyOffset,
    REST_TOY_CGY,
    fg,
    dark,
    SIT_TOY_ROT,
    idleTime,
    ctx,
    scale
  );
  ctx.restore();
}

export function renderStretchingFrame(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  scale: number,
  dark: boolean,
  toy: ToyType,
  stretchTime: number,
  mode: StretchMode = 'sit',
  alpha = 1.0,
  morph?: PetBodyMorph
) {
  const canvasW = widthForState('stretchToSit', morph);
  const plain = isPlainClassicMorph(morph);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, canvasW, BAR_H);

  const progress = Math.max(0, Math.min(1, stretchTime / STRETCH_DURATION_SEC));
  const fg = foregroundColor(dark, alpha);

  const buf2x = getStretch2xBuffer();
  renderStretchTo2xCanvas(buf2x, progress, mode, {
    run0: bank.run[0] ?? null,
    sitOpen: bank.sitOpen,
    sleep: bank.sleep,
  });

  if (plain || !morph) {
    drawTemplateSprite(
      buf2x,
      STRETCH_CANVAS_OFFSET_X,
      0.0,
      STRETCH_SPRITE_W,
      STRETCH_SPRITE_H,
      fg,
      0,
      ctx,
      scale
    );
  } else {
    drawOriginalStyledSprite(
      buf2x,
      STRETCH_CANVAS_OFFSET_X,
      0.0,
      STRETCH_SPRITE_W,
      STRETCH_SPRITE_H,
      dark,
      alpha,
      ctx,
      scale,
      morph,
      {
        pose: 'stretch',
        stretchProgress: progress,
        stretchMode: mode,
        animTime: stretchTime,
      }
    );
  }

  const toyPose = stretchToyPlacement(progress, mode);
  const toyOffset = (morph?.extraWidthPt ?? 0) * 0.75;
  drawRestingToy(
    bank,
    toy,
    toyPose.x + toyOffset,
    toyPose.cgY,
    fg,
    dark,
    toyPose.rot,
    stretchTime,
    ctx,
    scale
  );
  ctx.restore();
}

export function renderSleepingFrame(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  scale: number,
  dark: boolean,
  toy: ToyType,
  time: number,
  morph?: PetBodyMorph
) {
  const canvasW = widthForState('sleep', morph);
  const plain = isPlainClassicMorph(morph);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, canvasW, BAR_H);

  const fg = foregroundColor(dark);
  if (plain || !morph) {
    drawTemplateSprite(bank.sleep, 2.0, 0.0, 22.0, 18.0, fg, 0, ctx, scale);
  } else {
    drawOriginalStyledSprite(bank.sleep, 2.0, 0.0, 22.0, 18.0, dark, 1.0, ctx, scale, morph, {
      pose: 'sleep',
      isEyesClosed: true,
      animTime: time,
    });
  }

  // Minimal floating 'z'
  const extraW = morph?.extraWidthPt ?? 0;
  const zIntro = smoothstep(time / 0.55);
  const zLift = Math.sin(time * 2.0) * 1.0;
  const zAlpha = zIntro * (0.72 + 0.26 * (0.5 + 0.5 * Math.sin(time * 2.0)));
  const zx = 20.8 + extraW * 0.45;
  const zy = (extraW > 0 ? 11.4 : 10.6) + zLift;

  if (zAlpha > 0.01) {
    ctx.save();
    ctx.strokeStyle = foregroundColor(dark, zAlpha);
    ctx.lineWidth = 1.0;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(zx, BAR_H - (zy + 2.5));
    ctx.lineTo(zx + 2.5, BAR_H - (zy + 2.5));
    ctx.lineTo(zx, BAR_H - zy);
    ctx.lineTo(zx + 2.5, BAR_H - zy);
    ctx.stroke();
    ctx.restore();
  }

  drawRestingToy(
    bank,
    toy,
    SLEEP_TOY_X + extraW * 0.85,
    REST_TOY_CGY,
    fg,
    dark,
    SLEEP_TOY_ROT,
    time,
    ctx,
    scale
  );
  ctx.restore();
}

/**
 * Renders @2x verification PNG snapshots in memory across all dark/light states.
 */
export async function generateVerificationPNGs(): Promise<VerificationSample[]> {
  const bank = await loadSpriteBank();
  const scale = 2;

  const specs: Array<{
    filename: string;
    label: string;
    dark: boolean;
    width: number;
    draw: (ctx: CanvasRenderingContext2D) => void;
  }> = [
    {
      filename: 'dark_busy_yarn.png',
      label: 'Dark · Busy (Yarn)',
      dark: true,
      width: BUSY_W,
      draw: (ctx) => renderChaseFrame(ctx, bank, scale, true, 'yarn', 0.4, 1),
    },
    {
      filename: 'light_busy_yarn.png',
      label: 'Light · Busy (Yarn)',
      dark: false,
      width: BUSY_W,
      draw: (ctx) => renderChaseFrame(ctx, bank, scale, false, 'yarn', 0.4, 1),
    },
    {
      filename: 'dark_busy_fish.png',
      label: 'Dark · Busy (Fish)',
      dark: true,
      width: BUSY_W,
      draw: (ctx) => renderChaseFrame(ctx, bank, scale, true, 'fish', 0.4, 1),
    },
    {
      filename: 'light_busy_fish.png',
      label: 'Light · Busy (Fish)',
      dark: false,
      width: BUSY_W,
      draw: (ctx) => renderChaseFrame(ctx, bank, scale, false, 'fish', 0.4, 1),
    },
    {
      filename: 'dark_stretch_yarn.png',
      label: 'Dark · Stretch (Yarn)',
      dark: true,
      width: STRETCH_W,
      draw: (ctx) => renderStretchingFrame(ctx, bank, scale, true, 'yarn', 1.25, 'sit', 1.0),
    },
    {
      filename: 'light_stretch_yarn.png',
      label: 'Light · Stretch (Yarn)',
      dark: false,
      width: STRETCH_W,
      draw: (ctx) => renderStretchingFrame(ctx, bank, scale, false, 'yarn', 1.25, 'sit', 1.0),
    },
    {
      filename: 'dark_sit_yarn.png',
      label: 'Dark · Sit (Yarn)',
      dark: true,
      width: IDLE_W,
      draw: (ctx) => renderSittingFrame(ctx, bank, scale, true, 'yarn', false, 1.0),
    },
    {
      filename: 'light_sit_yarn.png',
      label: 'Light · Sit (Yarn)',
      dark: false,
      width: IDLE_W,
      draw: (ctx) => renderSittingFrame(ctx, bank, scale, false, 'yarn', false, 1.0),
    },
    {
      filename: 'dark_sit_fish.png',
      label: 'Dark · Sit (Fish)',
      dark: true,
      width: IDLE_W,
      draw: (ctx) => renderSittingFrame(ctx, bank, scale, true, 'fish', false, 1.0),
    },
    {
      filename: 'light_sit_fish.png',
      label: 'Light · Sit (Fish)',
      dark: false,
      width: IDLE_W,
      draw: (ctx) => renderSittingFrame(ctx, bank, scale, false, 'fish', false, 1.0),
    },
    {
      filename: 'dark_sleep_yarn.png',
      label: 'Dark · Sleep (Yarn)',
      dark: true,
      width: SLEEP_W,
      draw: (ctx) => renderSleepingFrame(ctx, bank, scale, true, 'yarn', 0.8),
    },
    {
      filename: 'light_sleep_yarn.png',
      label: 'Light · Sleep (Yarn)',
      dark: false,
      width: SLEEP_W,
      draw: (ctx) => renderSleepingFrame(ctx, bank, scale, false, 'yarn', 0.8),
    },
  ];

  return specs.map((spec) => {
    const canvas = document.createElement('canvas');
    canvas.width = spec.width * scale;
    canvas.height = BAR_H * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) spec.draw(ctx);
    return {
      filename: spec.filename,
      label: spec.label,
      dark: spec.dark,
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    };
  });
}
