import {
  BAR_H,
  CatState,
  PetBreedId,
  PetStage,
  ToyType,
} from '../types/catOnDuty';
import {
  V6_ATLAS_META,
  V6_ATLAS_PATHS,
  V6_CELL_H,
  V6_CELL_LOGICAL_H,
  V6_CELL_LOGICAL_W,
  V6_CELL_W,
  V6_COLOR_ATLAS_PATHS,
  V6_TOY_ATLAS_PATHS,
  V6_TOY_CELL_SIZE,
  V6_TOY_COL,
  V6FrameMeta,
} from './v6AtlasMeta';
import { drawChasingToy, drawRestingToy, loadSpriteBank, SpriteBank } from './catRenderer';
import { REST_TOY_CGY, SIT_TOY_ROT, SLEEP_TOY_ROT } from './stretchSprites';

export type V6PoseId = 'idle' | 'sleep' | 'busy' | 'stretch';

export interface V6AtlasBank {
  atlases: Record<PetStage, HTMLImageElement | null>;
  colorAtlases: Partial<Record<PetBreedId, Record<PetStage, HTMLImageElement | null>>>;
  toysColor: HTMLImageElement | null;
  toysMono: HTMLImageElement | null;
  toyBank: SpriteBank;
}

let cachedV6Promise: Promise<V6AtlasBank> | null = null;

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function loadV6AtlasBank(): Promise<V6AtlasBank> {
  if (cachedV6Promise) return cachedV6Promise;
  cachedV6Promise = (async () => {
    const colorEntries = Object.entries(V6_COLOR_ATLAS_PATHS) as Array<
      [PetBreedId, Record<PetStage, string>]
    >;

    const [s1, s2, s3, toysColor, toysMono, toyBank, loadedColorList] = await Promise.all([
      loadImg(V6_ATLAS_PATHS[1]),
      loadImg(V6_ATLAS_PATHS[2]),
      loadImg(V6_ATLAS_PATHS[3]),
      loadImg(V6_TOY_ATLAS_PATHS.color),
      loadImg(V6_TOY_ATLAS_PATHS.mono),
      loadSpriteBank(),
      Promise.all(
        colorEntries.map(async ([breedId, paths]) => {
          const [c1, c2, c3] = await Promise.all([
            loadImg(paths[1]),
            loadImg(paths[2]),
            loadImg(paths[3]),
          ]);
          return [breedId, { 1: c1, 2: c2, 3: c3 }] as const;
        })
      ),
    ]);

    const colorAtlases: Partial<Record<PetBreedId, Record<PetStage, HTMLImageElement | null>>> = {};
    for (const [breedId, rec] of loadedColorList) {
      colorAtlases[breedId] = rec;
    }

    return {
      atlases: { 1: s1, 2: s2, 3: s3 },
      colorAtlases,
      toysColor,
      toysMono,
      toyBank,
    };
  })();
  return cachedV6Promise;
}

export function v6CanvasWidth(pose: V6PoseId, stage: PetStage): number {
  if (pose === 'busy') {
    return stage === 3 ? 60 : 56;
  }
  if (pose === 'stretch') {
    return stage === 3 ? 42 : 40;
  }
  if (pose === 'sleep') {
    return stage === 3 ? 42 : 38;
  }
  return stage === 3 ? 40 : 38;
}

export function v6WidthForCatState(state: CatState, stage: PetStage): number {
  if (state === 'busy') return v6CanvasWidth('busy', stage);
  if (state === 'stretchToSit' || state === 'stretchToSleep') {
    return v6CanvasWidth('stretch', stage);
  }
  if (state === 'sleep') return v6CanvasWidth('sleep', stage);
  return v6CanvasWidth('idle', stage);
}

export function v6RunSpeedScale(stage: PetStage): number {
  if (stage === 1) return 1.18;
  if (stage === 3) return 0.74;
  return 1.0;
}

// Reusable @4x offscreen buffers (zero per-frame GC allocations)
let cellMaskBuf: HTMLCanvasElement | null = null;
let cellCoatBuf: HTMLCanvasElement | null = null;
let cellRimBuf: HTMLCanvasElement | null = null;
let toyTintBuf: HTMLCanvasElement | null = null;

function ensureBuf(existing: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = existing ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function fgColor(dark: boolean, alpha = 1.0): string {
  return dark ? `rgba(245, 247, 250, ${alpha})` : `rgba(28, 28, 31, ${alpha})`;
}

/**
 * Renders a direct full-color artist `@4x` atlas cell (e.g. Tuxedo / Orange / Calico)
 * with an ultra-subtle outer contrast halo on dark taskbars so dark charcoal fur stays
 * velvety and legible without distorting any artist-drawn linework.
 */
function renderDirectColorV6Cell(
  atlas: HTMLImageElement,
  col: number,
  row: number,
  breed: PetBreedId,
  dark: boolean
): HTMLCanvasElement {
  const pad = 4;
  const bw = V6_CELL_W + pad * 2;
  const bh = V6_CELL_H + pad * 2;

  cellCoatBuf = ensureBuf(cellCoatBuf, bw, bh);
  const cctx = cellCoatBuf.getContext('2d')!;
  cctx.clearRect(0, 0, bw, bh);
  cctx.globalCompositeOperation = 'source-over';
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';
  cctx.drawImage(
    atlas,
    col * V6_CELL_W,
    row * V6_CELL_H,
    V6_CELL_W,
    V6_CELL_H,
    pad,
    pad,
    V6_CELL_W,
    V6_CELL_H
  );

  // Subtle light-silver edge separation on dark taskbar for dark charcoal coats (tuxedo)
  if (dark && breed === 'tuxedo') {
    cellRimBuf = ensureBuf(cellRimBuf, bw, bh);
    const rctx = cellRimBuf.getContext('2d')!;
    rctx.clearRect(0, 0, bw, bh);
    rctx.globalCompositeOperation = 'source-over';
    rctx.drawImage(cellCoatBuf, 0, 0);
    rctx.globalCompositeOperation = 'source-in';
    rctx.fillStyle = 'rgba(226, 232, 240, 0.36)';
    rctx.fillRect(0, 0, bw, bh);
    rctx.globalCompositeOperation = 'source-over';

    cctx.globalCompositeOperation = 'destination-over';
    const rimPx = 1.6;
    cctx.drawImage(cellRimBuf, -rimPx, 0);
    cctx.drawImage(cellRimBuf, rimPx, 0);
    cctx.drawImage(cellRimBuf, 0, -rimPx);
    cctx.drawImage(cellRimBuf, 0, rimPx);
    cctx.globalCompositeOperation = 'source-over';
  }

  return cellCoatBuf;
}

/**
 * Extracts one `112×72` (@4x) cell from a stage atlas and paints it in the requested
 * breed (`classic` / `tuxedo` / `orange` / `calico`) using measured per-frame bounding
 * boxes and eye cutout anchors.
 */
function renderStyledV6Cell(
  atlas: HTMLImageElement,
  col: number,
  row: number,
  pose: V6PoseId,
  meta: V6FrameMeta,
  breed: PetBreedId,
  dark: boolean
): HTMLCanvasElement {
  const pad = 4; // 1pt (@4x) safety margin for subtle outer contrast rim
  const bw = V6_CELL_W + pad * 2;
  const bh = V6_CELL_H + pad * 2;

  cellMaskBuf = ensureBuf(cellMaskBuf, bw, bh);
  const mctx = cellMaskBuf.getContext('2d')!;
  mctx.clearRect(0, 0, bw, bh);
  mctx.imageSmoothingEnabled = true;
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(
    atlas,
    col * V6_CELL_W,
    row * V6_CELL_H,
    V6_CELL_W,
    V6_CELL_H,
    pad,
    pad,
    V6_CELL_W,
    V6_CELL_H
  );

  cellCoatBuf = ensureBuf(cellCoatBuf, bw, bh);
  const cctx = cellCoatBuf.getContext('2d')!;
  cctx.clearRect(0, 0, bw, bh);
  cctx.globalCompositeOperation = 'source-over';

  if (breed === 'classic') {
    cctx.drawImage(cellMaskBuf, 0, 0);
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = fgColor(dark);
    cctx.fillRect(0, 0, bw, bh);
    cctx.globalCompositeOperation = 'source-over';
    return cellCoatBuf;
  }

  const [bx0, by0, bx1, by1] = meta.bbox;
  const w = Math.max(1, bx1 - bx0);
  const h = Math.max(1, by1 - by0);
  const ox = pad + bx0;
  const oy = pad + by0;
  const isTux = breed === 'tuxedo';
  const isCalico = breed === 'calico';

  // --- Layer 1: Fur base gradient + breed markings strictly inside sprite alpha ---
  cctx.drawImage(cellMaskBuf, 0, 0);
  cctx.globalCompositeOperation = 'source-in';

  const grad = cctx.createLinearGradient(0, oy, 0, oy + h);
  if (isTux) {
    grad.addColorStop(0.0, '#2B303D');
    grad.addColorStop(0.45, '#1D202A');
    grad.addColorStop(1.0, '#13161E');
  } else if (isCalico) {
    grad.addColorStop(0.0, '#FFFDF9');
    grad.addColorStop(0.55, '#F7F2EA');
    grad.addColorStop(1.0, '#EAE2D6');
  } else {
    grad.addColorStop(0.0, '#F7AD5E');
    grad.addColorStop(0.5, '#E98A37');
    grad.addColorStop(1.0, '#D46E22');
  }
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, bw, bh);

  cctx.globalCompositeOperation = 'source-atop';
  paintAdaptiveBreedMarkings(cctx, ox, oy, w, h, pose, breed);

  // --- Layer 2: Crisp eyes strictly behind transparent eye cutouts (`destination-over`) ---
  cctx.globalCompositeOperation = 'destination-over';
  const eyeColor =
    isTux ? '#FCE074' : isCalico ? '#362114' : '#2B180E';
  const closedEyeColor =
    isTux ? '#E5ECF5' : isCalico ? '#523424' : '#4E2611';
  cctx.fillStyle = pose === 'sleep' ? closedEyeColor : eyeColor;

  if (meta.eyes.length > 0) {
    for (const eye of meta.eyes) {
      cctx.beginPath();
      cctx.ellipse(
        pad + eye.cx,
        pad + eye.cy,
        Math.max(2.6, eye.rx + 1.6),
        Math.max(2.2, eye.ry + 1.5),
        0,
        0,
        Math.PI * 2
      );
      cctx.fill();
    }
  } else if (pose === 'busy' || pose === 'stretch') {
    // Subtle fallback behind upper-right head zone when tiny profile eye slit wasn't closed
    cctx.beginPath();
    cctx.arc(ox + w * 0.82, oy + h * 0.35, 4.5, 0, Math.PI * 2);
    cctx.fill();
  }

  // --- Layer 3: Delicate 0.5pt outer contrast rim (`destination-over` AFTER eyes!) ---
  cellRimBuf = ensureBuf(cellRimBuf, bw, bh);
  const rctx = cellRimBuf.getContext('2d')!;
  rctx.clearRect(0, 0, bw, bh);
  rctx.globalCompositeOperation = 'source-over';
  rctx.drawImage(cellMaskBuf, 0, 0);
  rctx.globalCompositeOperation = 'source-in';
  if (isTux) {
    rctx.fillStyle = dark ? 'rgba(226, 232, 240, 0.36)' : 'rgba(24, 27, 34, 0.22)';
  } else if (isCalico) {
    rctx.fillStyle = dark ? 'rgba(255, 250, 242, 0.24)' : 'rgba(58, 46, 38, 0.36)';
  } else {
    rctx.fillStyle = dark ? 'rgba(255, 244, 224, 0.2)' : 'rgba(130, 58, 18, 0.24)';
  }
  rctx.fillRect(0, 0, bw, bh);
  rctx.globalCompositeOperation = 'source-over';

  const rimPx = 1.6; // ~0.4pt @4x
  cctx.drawImage(cellRimBuf, -rimPx, 0);
  cctx.drawImage(cellRimBuf, rimPx, 0);
  cctx.drawImage(cellRimBuf, 0, -rimPx);
  cctx.drawImage(cellRimBuf, 0, rimPx);
  cctx.globalCompositeOperation = 'source-over';

  return cellCoatBuf;
}

function paintAdaptiveBreedMarkings(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  h: number,
  pose: V6PoseId,
  breed: PetBreedId
) {
  const light = '#F8FAFC';
  const ginger = '#E58335';
  const charcoal = '#252328';
  const pinkNose = '#F4A3B4';

  if (breed === 'calico') {
    if (pose === 'idle') {
      // Asymmetric left ginger ear + right charcoal ear + flank spots
      ctx.fillStyle = ginger;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.26, oy + h * 0.16, w * 0.22, h * 0.17, -0.18, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.2, oy + h * 0.72, w * 0.18, h * 0.17, -0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = charcoal;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.68, oy + h * 0.16, w * 0.22, h * 0.17, 0.18, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.74, oy + h * 0.7, w * 0.17, h * 0.16, 0.1, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.9, oy + h * 0.72, w * 0.12, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pinkNose;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.45, oy + h * 0.43, w * 0.045, h * 0.025, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose === 'sleep') {
      ctx.fillStyle = ginger;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.18, oy + h * 0.34, w * 0.16, h * 0.24, -0.15, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.84, oy + h * 0.48, w * 0.16, h * 0.28, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = charcoal;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.38, oy + h * 0.26, w * 0.14, h * 0.22, 0.15, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.64, oy + h * 0.28, w * 0.18, h * 0.26, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Side profile (run / stretch) facing right
      ctx.fillStyle = ginger;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.74, oy + h * 0.22, w * 0.13, h * 0.18, -0.15, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.36, oy + h * 0.56, w * 0.16, h * 0.18, 0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = charcoal;
      ctx.beginPath();
      ctx.ellipse(ox + w * 0.56, oy + h * 0.42, w * 0.15, h * 0.18, -0.08, 0, Math.PI * 2);
      ctx.ellipse(ox + w * 0.12, oy + h * 0.42, w * 0.12, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  ctx.fillStyle = light;
  if (pose === 'idle') {
    // Muzzle/chin + chest bib + dainty mittens + tail tip
    ctx.beginPath();
    ctx.ellipse(ox + w * 0.46, oy + h * 0.5, w * 0.2, h * 0.09, 0, 0, Math.PI * 2);
    ctx.ellipse(ox + w * 0.46, oy + h * 0.74, w * 0.19, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(ox + w * 0.26, oy + h * 0.89, w * 0.42, h * 0.13);
    ctx.beginPath();
    ctx.ellipse(ox + w * 0.9, oy + h * 0.68, w * 0.11, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pinkNose;
    ctx.beginPath();
    ctx.ellipse(ox + w * 0.46, oy + h * 0.44, w * 0.045, h * 0.026, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (pose === 'sleep') {
    // Chin fluff + tucked front paws + tail tip
    ctx.beginPath();
    ctx.ellipse(ox + w * 0.28, oy + h * 0.78, w * 0.16, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(ox + w * 0.14, oy + h * 0.84, w * 0.34, h * 0.18);
  } else {
    // Side profile chin + underside belly + dainty toe-tip socks + tail tip
    ctx.beginPath();
    ctx.ellipse(ox + w * 0.82, oy + h * 0.55, w * 0.1, h * 0.08, 0, 0, Math.PI * 2);
    ctx.ellipse(ox + w * 0.54, oy + h * 0.72, w * 0.2, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(ox + w * 0.16, oy + h * 0.89, w * 0.74, h * 0.13);
    ctx.beginPath();
    ctx.arc(ox + w * 0.09, oy + h * 0.4, w * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

export interface V6RenderOptions {
  stage: PetStage;
  pose: V6PoseId;
  breed: PetBreedId;
  toy: ToyType;
  dark: boolean;
  time: number;
  runFrame: number;
  /** Optional 0..1 normalized progress for one-shot stretch transitions */
  stretchProgress?: number;
  /** Optional 0..1 smooth deceleration as busy approaches stretchToSit */
  settle?: number;
}

/**
 * Renders a crisp frame from the 3 Nano Banana 2.1 `@4x` Sprite Atlases.
 */
export function renderV6AtlasFrame(
  ctx: CanvasRenderingContext2D,
  bank: V6AtlasBank,
  scale: number,
  opts: V6RenderOptions
): void {
  const { stage, pose, breed, toy, dark, time, runFrame } = opts;
  const atlas = bank.atlases[stage];
  const stageMeta = V6_ATLAS_META[stage];
  const canvasW = v6CanvasWidth(pose, stage);
  const fg = fgColor(dark);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, canvasW, BAR_H);

  if (!atlas) {
    ctx.restore();
    return;
  }

  let col = 0;
  let row = 0;
  let frameMeta: V6FrameMeta = stageMeta.sit;
  let catDrawX = 0;
  let catDrawY = 0;
  let tiltRad = 0;

  if (pose === 'idle') {
    const blinkPhase = time % 3.2;
    const isBlink = blinkPhase > 2.98;
    row = 0;
    col = isBlink ? 1 : 0;
    frameMeta = stageMeta.sit;
    // Anchor left of toy cleanly
    catDrawX = -2.8;
  } else if (pose === 'sleep') {
    row = 0;
    col = 2;
    frameMeta = stageMeta.sleep;
    catDrawX = -0.6;
  } else if (pose === 'busy') {
    const settle = Math.min(1, Math.max(0, opts.settle ?? 0));
    row = 1;
    col = ((runFrame % 6) + 6) % 6;
    frameMeta = stageMeta.run[col];

    // Speed lines strictly for Lv.2 sleek galloping cat (Lv.1 hops & Lv.3 waddles stay clean)
    if (stage === 2 && settle < 0.92) {
      ctx.save();
      ctx.strokeStyle = fgColor(dark, 0.34 * (1 - settle));
      ctx.lineWidth = 0.95;
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const offset = (time * 18.0 + i * 3.5) % 6.0;
        const lx = 5.5 - offset;
        const ly = BAR_H - (4.8 + i * 2.1);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + 2.4, ly);
        ctx.stroke();
      }
      ctx.restore();
    }

    const sway = Math.sin(time * 2.2) * (stage === 3 ? 0.65 : 1.05) * (1 - settle * 0.7);
    catDrawX = 2.8 + sway;
    if (stage === 3) {
      // Gentle phase-locked grounded waddle sway for fat cat (1 cycle = 0.50 chaseTime)
      tiltRad = Math.sin(time * Math.PI * 4) * 0.022 * (1 - settle * 0.65);
    } else if (stage === 1) {
      // Tiny extra playful spring on kitten
      catDrawY = -Math.abs(Math.sin((col * Math.PI) / 3.0)) * 0.35 * (1 - settle * 0.7);
    }
  } else {
    // Stretch 6-frame smooth cycle with cozy pause on the deep bow (frames 2 & 3)
    const stretchCycle =
      typeof opts.stretchProgress === 'number'
        ? Math.min(0.9999, Math.max(0, opts.stretchProgress))
        : (time % 2.8) / 2.8;
    const frameMap = [0, 1, 2, 2, 3, 3, 4, 5, 5];
    const idx = frameMap[Math.min(frameMap.length - 1, Math.floor(stretchCycle * frameMap.length))];
    row = 2;
    col = idx;
    frameMeta = stageMeta.stretch[col];
    catDrawX = -0.2;
  }

  const colorAtlas = bank.colorAtlases[breed]?.[stage] ?? null;
  const styledCell = colorAtlas
    ? renderDirectColorV6Cell(colorAtlas, col, row, breed, dark)
    : renderStyledV6Cell(atlas, col, row, pose, frameMeta, breed, dark);
  const padPt = 1.0; // 4px @4x

  // Draw cat sprite with optional gentle sleeping breathing or waddle tilt
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (pose === 'sleep') {
    const breathAmp = stage === 3 ? 0.042 : stage === 1 ? 0.022 : 0.03;
    const breathScaleY = 1 + Math.sin(time * 2.2) * breathAmp;
    const groundPt = 16.75;
    ctx.translate(0, groundPt);
    ctx.scale(1, breathScaleY);
    ctx.translate(0, -groundPt);
  } else if (Math.abs(tiltRad) > 0.001) {
    const pivotX = catDrawX + V6_CELL_LOGICAL_W * 0.5;
    const pivotY = 16.2;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(tiltRad);
    ctx.translate(-pivotX, -pivotY);
  }

  ctx.drawImage(
    styledCell,
    catDrawX - padPt,
    catDrawY - padPt,
    V6_CELL_LOGICAL_W + padPt * 2,
    V6_CELL_LOGICAL_H + padPt * 2
  );
  ctx.restore();

  // Stage-specific charming micro-details & proportioned @4x toys
  if (pose === 'idle') {
    const toyCx = stage === 1 ? 26.2 : stage === 3 ? 28.4 : 25.8;
    drawV6RestingToy(bank, toy, breed, stage, toyCx, fg, dark, SIT_TOY_ROT, time, ctx, scale);
  } else if (pose === 'sleep') {
    // Minimal floating 'z'
    const zLift = Math.sin(time * 2.0) * 0.9;
    const zAlpha = 0.72 + 0.25 * (0.5 + 0.5 * Math.sin(time * 2.0));
    const zx = stage === 1 ? 18.8 : stage === 3 ? 23.4 : 21.6;
    const zy = (stage === 1 ? 9.8 : stage === 3 ? 11.8 : 10.6) + zLift;
    ctx.save();
    ctx.strokeStyle = fgColor(dark, zAlpha);
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(zx, BAR_H - (zy + 2.4));
    ctx.lineTo(zx + 2.3, BAR_H - (zy + 2.4));
    ctx.lineTo(zx, BAR_H - zy);
    ctx.lineTo(zx + 2.3, BAR_H - zy);
    ctx.stroke();
    ctx.restore();

    const toyCx = stage === 1 ? 29.2 : stage === 3 ? 32.6 : 30.6;
    drawV6RestingToy(bank, toy, breed, stage, toyCx, fg, dark, SLEEP_TOY_ROT, time, ctx, scale);
  } else if (pose === 'busy') {
    const gap = 4.0 + 3.4 * (0.5 + 0.5 * Math.sin(time * 1.3));
    const leadOffset = stage === 1 ? 27.6 : stage === 3 ? 31.4 : 30.2;
    const rightMargin = stage === 1 ? 6.4 : stage === 3 ? 4.8 : 5.6;
    const chaseToyCx = Math.min(canvasW - rightMargin, catDrawX + leadOffset + gap);
    drawV6ChasingToy(bank, toy, breed, stage, chaseToyCx, canvasW, fg, dark, time, ctx, scale);
  } else {
    const toyCx = stage === 1 ? 30.2 : stage === 3 ? 32.2 : 31.6;
    drawV6RestingToy(bank, toy, breed, stage, toyCx, fg, dark, SIT_TOY_ROT, time, ctx, scale);
  }

  ctx.restore();
}

/**
 * Real-world scale-reference progression across the 3 growth stages:
 * Because all 3 cats share the fixed 18pt taskbar height, the toy acts as the
 * visual scale ruler — the same real-world toy looks chunky beside a tiny kitten
 * and dainty beside a huge chubby cat:
 * - Lv.1 Kitten (1.15x): chunky toy accentuates how tiny the kitten is
 * - Lv.2 Standard Adult (0.95x): balanced everyday proportion
 * - Lv.3 Chubby Mochi (0.76x): dainty toy amplifies the giant chubby volume
 */
function v6ToyScale(stage: PetStage): number {
  if (stage === 1) return 1.15;
  if (stage === 3) return 0.76;
  return 0.95;
}

function v6ToyBaseSize(toy: ToyType): number {
  switch (toy) {
    case 'yarn':
      return 9.0;
    case 'fish':
      return 10.2;
    case 'butterfly':
      return 9.6;
    case 'paperplane':
      return 10.4;
    default:
      return 9.0;
  }
}

function drawV6ToyAtlasCell(
  bank: V6AtlasBank,
  toy: ToyType,
  breed: PetBreedId,
  cx: number,
  cy: number,
  sizePt: number,
  rotationRad: number,
  scaleX: number,
  scaleY: number,
  fg: string,
  ctx: CanvasRenderingContext2D
): boolean {
  const col = V6_TOY_COL[toy];
  if (col === undefined) return false;

  const isClassic = breed === 'classic';
  const atlas = isClassic ? bank.toysMono : bank.toysColor;
  if (!atlas) return false;

  const sx = col * V6_TOY_CELL_SIZE;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(cx, cy);
  if (rotationRad !== 0) {
    ctx.rotate(rotationRad);
  }
  if (scaleX !== 1 || scaleY !== 1) {
    ctx.scale(scaleX, scaleY);
  }

  if (isClassic) {
    toyTintBuf = ensureBuf(toyTintBuf, V6_TOY_CELL_SIZE, V6_TOY_CELL_SIZE);
    const tctx = toyTintBuf.getContext('2d')!;
    tctx.clearRect(0, 0, V6_TOY_CELL_SIZE, V6_TOY_CELL_SIZE);
    tctx.globalCompositeOperation = 'source-over';
    tctx.drawImage(
      atlas,
      sx,
      0,
      V6_TOY_CELL_SIZE,
      V6_TOY_CELL_SIZE,
      0,
      0,
      V6_TOY_CELL_SIZE,
      V6_TOY_CELL_SIZE
    );
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = fg;
    tctx.fillRect(0, 0, V6_TOY_CELL_SIZE, V6_TOY_CELL_SIZE);
    tctx.globalCompositeOperation = 'source-over';

    ctx.drawImage(toyTintBuf, -sizePt * 0.5, -sizePt * 0.5, sizePt, sizePt);
  } else {
    ctx.drawImage(
      atlas,
      sx,
      0,
      V6_TOY_CELL_SIZE,
      V6_TOY_CELL_SIZE,
      -sizePt * 0.5,
      -sizePt * 0.5,
      sizePt,
      sizePt
    );
  }

  ctx.restore();
  return true;
}

function drawV6RestingToy(
  bank: V6AtlasBank,
  toy: ToyType,
  breed: PetBreedId,
  stage: PetStage,
  cx: number,
  fg: string,
  dark: boolean,
  restRot: number,
  time: number,
  ctx: CanvasRenderingContext2D,
  scale: number
): void {
  if (toy === 'laser') {
    // Scale green laser dot cleanly around its resting center using the same stage ratio
    const s = v6ToyScale(stage);
    const cy = BAR_H - (REST_TOY_CGY + 3.4);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.translate(-cx, -cy);
    drawRestingToy(bank.toyBank, 'laser', cx - 3.9, REST_TOY_CGY, fg, dark, restRot, time, ctx, scale);
    ctx.restore();
    return;
  }

  const sizePt = v6ToyBaseSize(toy) * v6ToyScale(stage);
  const groundBaseline = 16.5;

  if (toy === 'butterfly') {
    const flapX = 0.86 + 0.14 * Math.sin(time * 3.0);
    const hoverY = groundBaseline - sizePt * 0.44 - Math.sin(time * 2.4) * 0.45;
    drawV6ToyAtlasCell(bank, toy, breed, cx, hoverY, sizePt, -0.1, flapX, 1.0, fg, ctx);
  } else if (toy === 'paperplane') {
    const cy = groundBaseline - sizePt * 0.36;
    drawV6ToyAtlasCell(bank, toy, breed, cx, cy, sizePt, 0.14, 1.0, 1.0, fg, ctx);
  } else if (toy === 'fish') {
    const cy = groundBaseline - sizePt * 0.32;
    drawV6ToyAtlasCell(bank, toy, breed, cx, cy, sizePt, 0.06, 1.0, 1.0, fg, ctx);
  } else {
    // yarn ball resting snugly on floor
    const cy = groundBaseline - sizePt * 0.39;
    drawV6ToyAtlasCell(bank, toy, breed, cx, cy, sizePt, -restRot * 0.5, 1.0, 1.0, fg, ctx);
  }
}

function drawV6ChasingToy(
  bank: V6AtlasBank,
  toy: ToyType,
  breed: PetBreedId,
  stage: PetStage,
  cx: number,
  canvasW: number,
  fg: string,
  dark: boolean,
  time: number,
  ctx: CanvasRenderingContext2D,
  scale: number
): void {
  if (toy === 'laser') {
    const s = v6ToyScale(stage);
    const pivotY = BAR_H * 0.5;
    ctx.save();
    ctx.translate(cx, pivotY);
    ctx.scale(s, s);
    ctx.translate(-cx, -pivotY);
    drawChasingToy(bank.toyBank, 'laser', cx - 3.6, canvasW, fg, dark, time, 0, ctx, scale);
    ctx.restore();
    return;
  }

  const sizePt = v6ToyBaseSize(toy) * v6ToyScale(stage);
  const groundBaseline = 16.2;

  if (toy === 'yarn') {
    const bounce = Math.abs(Math.sin(time * 5.6)) * 2.1;
    const cy = groundBaseline - sizePt * 0.38 - bounce;
    const rollRot = time * 5.8;
    drawV6ToyAtlasCell(bank, toy, breed, cx, cy, sizePt, rollRot, 1.0, 1.0, fg, ctx);
  } else if (toy === 'fish') {
    const flop = Math.sin(time * 6.8) * 1.9;
    const cy = groundBaseline - sizePt * 0.38 - Math.max(0, flop) - 0.5;
    const pitch = Math.cos(time * 6.8) * 0.22;
    drawV6ToyAtlasCell(bank, toy, breed, cx, cy, sizePt, pitch, 1.0, 1.0, fg, ctx);
  } else if (toy === 'butterfly') {
    const flutterX = 0.56 + 0.44 * Math.abs(Math.sin(time * 13.0));
    const flightY = 8.4 + Math.sin(time * 4.8) * 2.4;
    const tilt = Math.sin(time * 4.8) * 0.2;
    drawV6ToyAtlasCell(bank, toy, breed, cx, flightY, sizePt, tilt, flutterX, 1.0, fg, ctx);
  } else {
    // paperplane sleek swoop + delicate airflow trail
    const swoopY = 9.0 + Math.sin(time * 3.6) * 2.2;
    const bankAngle = Math.cos(time * 3.6) * 0.18;

    ctx.save();
    ctx.strokeStyle = fgColor(dark, 0.32);
    ctx.lineWidth = 0.85;
    ctx.lineCap = 'round';
    const slip = (time * 14.0) % 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - sizePt * 0.55 - slip * 0.4, swoopY - 0.8);
    ctx.lineTo(cx - sizePt * 0.55 - 2.2 - slip * 0.4, swoopY - 0.8);
    ctx.moveTo(cx - sizePt * 0.5 - ((slip + 1.3) % 2.6) * 0.4, swoopY + 1.1);
    ctx.lineTo(cx - sizePt * 0.5 - 1.8 - ((slip + 1.3) % 2.6) * 0.4, swoopY + 1.1);
    ctx.stroke();
    ctx.restore();

    drawV6ToyAtlasCell(bank, toy, breed, cx, swoopY, sizePt, bankAngle, 1.0, 1.0, fg, ctx);
  }
}
