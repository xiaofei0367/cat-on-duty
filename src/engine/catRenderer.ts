import {
  BAR_H,
  BUSY_W,
  CatState,
  IDLE_W,
  PET_DEFAULT_WEIGHT_KG,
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

export const DEFAULT_BODY_MORPH: PetBodyMorph = computeBodyMorph(
  PET_DEFAULT_WEIGHT_KG,
  true,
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

export function widthForState(state: CatState, _morph?: PetBodyMorph): number {
  switch (state) {
    case 'busy':
      return BUSY_W;
    case 'stretchToSit':
    case 'stretchToSleep':
      return STRETCH_W;
    case 'idle':
      return IDLE_W;
    case 'sleep':
      return SLEEP_W;
  }
}

function isPlainClassicMorph(morph?: PetBodyMorph): boolean {
  return !morph || morph.breed === 'classic';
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

/**
 * Draws the caught toy (yarn ball or fish) resting peacefully beside the cat,
 * replacing the old colored status dots for a unified monochrome narrative.
 */
function drawRestingToy(
  bank: SpriteBank,
  toy: ToyType,
  x: number,
  cgY: number,
  color: string,
  rotation: number,
  ctx: CanvasRenderingContext2D,
  scale: number
) {
  if (toy === 'yarn') {
    drawTemplateSprite(bank.yarn, x, cgY, 7.6, 7.6, color, rotation, ctx, scale);
  } else {
    drawTemplateSprite(bank.fish, x - 0.6, cgY + 0.1, 8.8, 7.2, color, rotation - 0.06, ctx, scale);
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

  // 100% original lively bouncy chase motion
  const sway = Math.sin(time * 2.2) * 1.1;
  const chaseCatX = 5.0 + sway;
  const activeFrameIdx = bank.run.length > 0 ? frame % bank.run.length : 0;
  const chaseCatBob = Math.abs(Math.sin((frame * Math.PI) / 3.0)) * 0.75;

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

  // Toy (100% original playful bounce & roll)
  const gap = 5.0 + 4.0 * (0.5 + 0.5 * Math.sin(time * 1.3));
  const chaseToyX = chaseCatX + 24.0 + gap - 2.0;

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
  } else {
    const chaseToyY = 2.5 + Math.sin(time * 5.0) * 1.25;
    const chaseRot = Math.sin(time * 5.0) * 0.18;
    const toyX = lerp(chaseToyX, RUN_END_TOY_X - 0.6, s);
    const toyY = lerp(chaseToyY, REST_TOY_CGY + 0.1, s);
    const toyW = lerp(11.0, 8.8, s);
    const toyH = lerp(9.0, 7.2, s);
    const rot = lerp(chaseRot, RUN_END_TOY_ROT - 0.06, s);
    drawTemplateSprite(bank.fish, toyX, toyY, toyW, toyH, fg, rot, ctx, scale);
  }

  ctx.restore();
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

  drawRestingToy(bank, toy, SIT_TOY_X, REST_TOY_CGY, fg, SIT_TOY_ROT, ctx, scale);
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
  drawRestingToy(bank, toy, toyPose.x, toyPose.cgY, fg, toyPose.rot, ctx, scale);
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
  const zIntro = smoothstep(time / 0.55);
  const zLift = Math.sin(time * 2.0) * 1.0;
  const zAlpha = zIntro * (0.72 + 0.26 * (0.5 + 0.5 * Math.sin(time * 2.0)));
  const zx = 20.8;
  const zy = 10.6 + zLift;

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

  drawRestingToy(bank, toy, SLEEP_TOY_X, REST_TOY_CGY, fg, SLEEP_TOY_ROT, ctx, scale);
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
