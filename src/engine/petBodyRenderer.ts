import {
  BAR_H,
  PetBodyMorph,
  StretchMode,
} from '../types/catOnDuty';
import {
  sampleStretchRig,
  smoothstep,
  STRETCH_SPRITE_H,
  STRETCH_SPRITE_W,
} from './stretchSprites';
import { warpCoatBufferForMorph } from './bodyMorphWarp';

export type SpritePoseKind = 'sit' | 'sleep' | 'run' | 'stretch';

// Exact per-frame anatomical anchors measured directly by flood-fill & pixel map
// from public/sprites/cat_run_0..5@2x.png (48x36px)
type PawTip = [number, number, number, number]; // cx, cy, rx, ry (dainty toe-tip sock only!)

interface RunFrameAnchor {
  eye: [number, number];
  chin: [number, number, number, number]; // cx, cy, rx, ry
  belly: [number, number, number, number, number]; // cx, cy, rx, ry, rot
  backCenter: [number, number, number]; // cx, cy, rot (for subtle tabby stripes)
  frontNearPaw: PawTip;
  frontFarPaw?: PawTip;
  hindNearPaw: PawTip;
  hindFarPaw?: PawTip;
  tailTip: [number, number, number]; // cx, cy, r
  tailMid: [number, number]; // cx, cy (for tabby tail band)
}

const RUN_FRAME_ANCHORS: readonly RunFrameAnchor[] = [
  // cat_run_0@2x.png (high leap, paws stretched forward)
  {
    eye: [36.5, 14.5],
    chin: [34.8, 17.6, 3.0, 1.6],
    belly: [25.6, 23.1, 6.2, 2.2, -0.22],
    backCenter: [23.0, 17.8, -0.22],
    frontNearPaw: [38.2, 24.4, 1.7, 1.25],
    frontFarPaw: [40.7, 20.6, 1.65, 1.2],
    hindNearPaw: [16.8, 31.2, 1.55, 1.35],
    hindFarPaw: [12.0, 31.4, 1.55, 1.35],
    tailTip: [7.2, 15.2, 3.4],
    tailMid: [11.8, 17.2],
  },
  // cat_run_1@2x.png (low lunge, head dropped)
  {
    eye: [37.5, 20.5],
    chin: [35.8, 23.6, 3.0, 1.6],
    belly: [24.6, 27.6, 6.6, 2.1, 0.04],
    backCenter: [22.5, 21.8, 0.04],
    frontNearPaw: [40.0, 31.5, 1.85, 1.25],
    frontFarPaw: [42.8, 27.7, 1.75, 1.2],
    hindNearPaw: [9.2, 31.0, 1.75, 1.4],
    tailTip: [6.5, 17.0, 3.5],
    tailMid: [11.5, 19.2],
  },
  // cat_run_2@2x.png (gathering stride)
  {
    eye: [36.5, 19.5],
    chin: [35.0, 22.4, 2.9, 1.55],
    belly: [25.4, 24.8, 5.2, 2.0, -0.05],
    backCenter: [22.0, 17.6, -0.04],
    frontNearPaw: [32.8, 31.2, 1.7, 1.3],
    frontFarPaw: [37.4, 30.3, 1.45, 1.2],
    hindNearPaw: [22.4, 31.2, 1.8, 1.35],
    tailTip: [7.2, 12.6, 3.4],
    tailMid: [11.2, 15.6],
  },
  // cat_run_3@2x.png (tightest tuck, arched back)
  {
    eye: [36.5, 17.5],
    chin: [34.8, 20.6, 2.9, 1.55],
    belly: [25.2, 24.4, 4.9, 2.0, -0.08],
    backCenter: [22.5, 17.6, -0.1],
    frontNearPaw: [29.8, 30.9, 1.5, 1.25],
    frontFarPaw: [32.3, 30.6, 1.35, 1.15],
    hindNearPaw: [22.6, 31.0, 1.9, 1.3],
    tailTip: [12.5, 10.6, 3.3],
    tailMid: [11.2, 15.8],
  },
  // cat_run_4@2x.png (pushing off, rising)
  {
    eye: [36.5, 16.5],
    chin: [34.8, 19.6, 2.9, 1.55],
    belly: [24.8, 24.0, 5.3, 2.05, -0.14],
    backCenter: [22.2, 18.2, -0.14],
    frontNearPaw: [30.2, 31.2, 1.6, 1.3],
    frontFarPaw: [35.3, 29.0, 1.35, 1.2],
    hindNearPaw: [21.5, 31.0, 1.65, 1.3],
    hindFarPaw: [15.2, 31.4, 1.55, 1.3],
    tailTip: [9.5, 13.0, 3.4],
    tailMid: [12.8, 16.8],
  },
  // cat_run_5@2x.png (launching upward, head high)
  {
    eye: [35.0, 13.5],
    chin: [33.8, 16.6, 2.9, 1.6],
    belly: [24.6, 22.8, 6.2, 2.2, -0.24],
    backCenter: [21.8, 17.4, -0.24],
    frontNearPaw: [37.4, 24.0, 1.55, 1.15],
    frontFarPaw: [39.8, 20.4, 1.65, 1.2],
    hindNearPaw: [16.0, 31.2, 1.55, 1.35],
    hindFarPaw: [11.8, 31.4, 1.55, 1.35],
    tailTip: [7.5, 14.0, 3.4],
    tailMid: [11.4, 17.0],
  },
];

// Reusable offscreen @2x buffers (zero per-frame GC allocations)
let maskBuf: HTMLCanvasElement | null = null;
let coatBuf: HTMLCanvasElement | null = null;
let rimBuf: HTMLCanvasElement | null = null;
let outBuf: HTMLCanvasElement | null = null;

function ensureBuf(existing: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = existing ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

export interface SpriteStyleOptions {
  pose: SpritePoseKind;
  /** Exact run frame index (0..5) when pose === 'run' */
  runFrame?: number;
  /** Exact stretch progress (0..1) and mode when pose === 'stretch' */
  stretchProgress?: number;
  stretchMode?: StretchMode;
  /** True when sit cat is blinking or sleeping */
  isEyesClosed?: boolean;
  /** Animation clock seconds */
  animTime?: number;
}

/**
 * Pure frame-exact recoloring on top of 100% untouched original @2x cat sprites
 * (sit / sleep / run / stretch) — zero silhouette distortion and zero clipping:
 *   - `classic`: original monochrome silhouette
 *   - `tuxedo` (奶牛猫): silky charcoal-black tuxedo coat + inverted-V white face/bib/belly/socks/tail-tip + luminous warm-gold eyes
 *   - `orange` (大橘): sunlit ginger-apricot tabby coat + soft cream face/bib/belly/socks/tail-tip + delicate caramel tabby stripes + expressive espresso eyes
 */
export function drawOriginalStyledSprite(
  sprite: CanvasImageSource | null,
  x: number,
  cgY: number,
  width: number,
  height: number,
  dark: boolean,
  alpha: number,
  ctx: CanvasRenderingContext2D,
  scale: number,
  morph: PetBodyMorph,
  opts: SpriteStyleOptions
): void {
  if (!sprite || alpha <= 0.005) return;

  // 1pt (2px @2x) safety padding strictly for subtle 0.5pt theme contrast rim
  const pad = 1;
  const totalW = width + pad * 2;
  const totalH = height;

  const bufW = Math.ceil(totalW * 2);
  const bufH = Math.ceil(totalH * 2);
  const ox = pad * 2;
  const sw = Math.round(width * 2);
  const sh = Math.round(height * 2);

  // 1. Copy the 100% original untouched sprite alpha mask
  maskBuf = ensureBuf(maskBuf, bufW, bufH);
  const mctx = maskBuf.getContext('2d');
  if (!mctx) return;

  mctx.clearRect(0, 0, bufW, bufH);
  mctx.imageSmoothingEnabled = true;
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(sprite, ox, 0, sw, sh);

  // 2. Colorize strictly inside the exact original sprite mask
  coatBuf = ensureBuf(coatBuf, bufW, bufH);
  const cctx = coatBuf.getContext('2d');
  if (!cctx) return;

  cctx.clearRect(0, 0, bufW, bufH);
  cctx.globalCompositeOperation = 'source-over';
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = 'high';

  if (morph.breed === 'tuxedo') {
    paintBreedOnOriginalMask(cctx, maskBuf, bufW, bufH, ox, dark, 'tuxedo', opts);
  } else if (morph.breed === 'calico') {
    paintBreedOnOriginalMask(cctx, maskBuf, bufW, bufH, ox, dark, 'calico', opts);
  } else {
    cctx.globalCompositeOperation = 'source-over';
    cctx.drawImage(maskBuf, 0, 0);
    cctx.globalCompositeOperation = 'source-in';
    cctx.fillStyle = dark ? 'rgb(245, 247, 250)' : 'rgb(28, 28, 31)';
    cctx.fillRect(0, 0, bufW, bufH);
    cctx.globalCompositeOperation = 'source-over';
  }

  // 2.5 Optional pose-aware @2x anatomical body sculpting (zero-warp fast path when chubFactor === 0)
  const warped =
    Math.abs(morph.chubFactor) >= 0.005
      ? warpCoatBufferForMorph(
          coatBuf,
          ox,
          width,
          height,
          morph,
          opts.pose,
          opts.animTime ?? 0
        )
      : null;

  const finalSrc = warped ? warped.canvas : coatBuf;
  const finalW = warped ? warped.logicalW : totalW;
  const finalH = warped ? warped.logicalH : totalH;

  // 3. Blit to display canvas at exact logical anchor position & size
  const drawX = x - pad - (warped ? warped.extraLeftPt : 0);
  const drawY = BAR_H - cgY - finalH;

  const pxW = Math.max(1, Math.ceil(finalW * scale));
  const pxH = Math.max(1, Math.ceil(finalH * scale));
  outBuf = ensureBuf(outBuf, pxW, pxH);
  const octx = outBuf.getContext('2d');
  if (!octx) return;

  octx.clearRect(0, 0, pxW, pxH);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(finalSrc, 0, 0, pxW, pxH);

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(outBuf, drawX, drawY, finalW, finalH);
  ctx.restore();
}

// ============================================================================
// FRAME-EXACT COAT PAINTER (奶牛猫 TUXEDO & 大橘 ORANGE TABBY)
// Compositing order guarantees ZERO rim bleed into eye cutouts and ZERO clipping:
//   Layer 1: Delicate 0.5pt outer contrast rim for dark/light taskbar readability
//   Layer 2: Crisp eye fill placed strictly behind measured eye cutout holes
//   Layer 3: Shaded fur base + markings clipped strictly inside `mask` (`source-atop`)
// ============================================================================

function paintBreedOnOriginalMask(
  cctx: CanvasRenderingContext2D,
  mask: HTMLCanvasElement,
  bufW: number,
  bufH: number,
  ox: number,
  dark: boolean,
  breed: 'tuxedo' | 'orange' | 'calico',
  opts: SpriteStyleOptions
) {
  const isTuxedo = breed === 'tuxedo';
  const isCalico = breed === 'calico';

  // --- Layer 1: Subtle theme-safe outer contrast rim (0.5pt = 1px @2x) ---
  rimBuf = ensureBuf(rimBuf, bufW, bufH);
  const rctx = rimBuf.getContext('2d');
  if (rctx) {
    rctx.clearRect(0, 0, bufW, bufH);
    rctx.globalCompositeOperation = 'source-over';
    rctx.drawImage(mask, 0, 0);
    rctx.globalCompositeOperation = 'source-in';
    if (isTuxedo) {
      rctx.fillStyle = dark ? 'rgba(226, 232, 240, 0.34)' : 'rgba(24, 27, 34, 0.22)';
    } else if (isCalico) {
      rctx.fillStyle = dark ? 'rgba(255, 250, 242, 0.22)' : 'rgba(58, 46, 38, 0.36)';
    } else {
      rctx.fillStyle = dark ? 'rgba(255, 244, 224, 0.18)' : 'rgba(130, 58, 18, 0.24)';
    }
    rctx.fillRect(0, 0, bufW, bufH);
    rctx.globalCompositeOperation = 'source-over';

    cctx.drawImage(rimBuf, -1, 0);
    cctx.drawImage(rimBuf, 1, 0);
    cctx.drawImage(rimBuf, 0, -1);
    cctx.drawImage(rimBuf, 0, 1);
  }

  // --- Layer 2: Crisp eyes strictly behind each frame's measured transparent eye cutout ---
  // Painted AFTER the rim so the rim NEVER muddies the eyes!
  paintExactEyesBehindMask(cctx, ox, breed, opts);

  // --- Layer 3: Fur base gradient + frame-exact coat markings clipped inside `mask` ---
  rimBuf = ensureBuf(rimBuf, bufW, bufH);
  const tctx = rimBuf.getContext('2d');
  if (!tctx) return;

  tctx.clearRect(0, 0, bufW, bufH);
  tctx.globalCompositeOperation = 'source-over';
  tctx.drawImage(mask, 0, 0);
  tctx.globalCompositeOperation = 'source-in';

  // Soft natural top-to-bottom fur lighting gradient (much more alive than flat single color!)
  const baseGrad = tctx.createLinearGradient(0, 4, 0, bufH - 2);
  if (isTuxedo) {
    baseGrad.addColorStop(0.0, '#2B303D'); // glossy charcoal crown highlight
    baseGrad.addColorStop(0.45, '#1D202A'); // rich tuxedo black
    baseGrad.addColorStop(1.0, '#14171F'); // deep velvet base
  } else if (isCalico) {
    baseGrad.addColorStop(0.0, '#FFFDF9'); // bright warm milky-white crown
    baseGrad.addColorStop(0.55, '#F7F2EA'); // soft porcelain cream fur
    baseGrad.addColorStop(1.0, '#EAE2D6'); // gentle warm underside shading
  } else {
    baseGrad.addColorStop(0.0, '#F7AD5E'); // warm sunlit ginger crown
    baseGrad.addColorStop(0.5, '#E98A37'); // classic warm marmalade orange
    baseGrad.addColorStop(1.0, '#D46E22'); // cozy rich tangerine lower flank
  }
  tctx.fillStyle = baseGrad;
  tctx.fillRect(0, 0, bufW, bufH);

  // Clip EVERY marking strictly inside the exact original sprite alpha!
  tctx.globalCompositeOperation = 'source-atop';

  if (isTuxedo) {
    paintTuxedoMarkings(tctx, ox, opts);
  } else if (isCalico) {
    paintCalicoMarkings(tctx, ox, opts);
  } else {
    paintOrangeTabbyMarkings(tctx, ox, opts);
  }

  tctx.globalCompositeOperation = 'source-over';
  cctx.drawImage(rimBuf, 0, 0);
}

function paintExactEyesBehindMask(
  cctx: CanvasRenderingContext2D,
  ox: number,
  breed: 'tuxedo' | 'orange' | 'calico',
  opts: SpriteStyleOptions
) {
  // Tuxedo: luminous honey-amber eyes (pop crisply against black face!)
  // Orange: expressive deep warm-espresso eyes
  // Calico: deep warm amber-espresso eyes (pop cleanly against milk-white face!)
  const openEyeColor =
    breed === 'tuxedo' ? '#FCE074' : breed === 'calico' ? '#362114' : '#2B180E';
  const closedEyeColor =
    breed === 'tuxedo' ? '#E5ECF5' : breed === 'calico' ? '#523424' : '#4E2611';

  cctx.save();
  if (opts.pose === 'sit' && !opts.isEyesClosed) {
    // Measured exact holes in cat_sit_open@2x.png: left (11.0, 13.8), right (20.5, 13.5)
    cctx.fillStyle = openEyeColor;
    cctx.beginPath();
    cctx.arc(ox + 11.2, 13.8, 1.95, 0, Math.PI * 2);
    cctx.arc(ox + 20.6, 13.6, 1.95, 0, Math.PI * 2);
    cctx.fill();
  } else if (opts.pose === 'sit' && opts.isEyesClosed) {
    // Measured exact holes in cat_sit_blink@2x.png: left x=9..13 y=12..14, right x=19..23 y=13..14
    cctx.fillStyle = closedEyeColor;
    cctx.fillRect(ox + 8.6, 11.8, 4.8, 2.8);
    cctx.fillRect(ox + 18.6, 12.2, 4.8, 2.6);
  } else if (opts.pose === 'sleep') {
    // Measured exact eye slits in cat_sleep@2x.png ONLY (never touching neck collar at x=23..25!):
    // left x=9..12 y=24..25, right x=17..21 y=22..23
    cctx.fillStyle = closedEyeColor;
    cctx.beginPath();
    cctx.ellipse(ox + 10.6, 24.7, 2.1, 1.15, 0.1, 0, Math.PI * 2);
    cctx.ellipse(ox + 19.0, 22.9, 2.3, 1.15, -0.12, 0, Math.PI * 2);
    cctx.fill();
  } else if (opts.pose === 'run') {
    // Exact flood-fill measured eye hole for each run frame 0..5 — ZERO drift!
    const frameIdx = (opts.runFrame ?? 0) % RUN_FRAME_ANCHORS.length;
    const [ex, ey] = RUN_FRAME_ANCHORS[frameIdx].eye;
    cctx.fillStyle = openEyeColor;
    cctx.beginPath();
    cctx.arc(ox + ex, ey, 1.55, 0, Math.PI * 2);
    cctx.fill();
  } else if (opts.pose === 'stretch') {
    const sample = sampleStretchRig(opts.stretchProgress ?? 0.5, opts.stretchMode ?? 'sit');
    const { pose: p } = sample;
    const sitEyeBlend =
      smoothstep((p.frontFacing - 0.72) / 0.28) * (1 - smoothstep(p.sleepCurl / 0.25));
    const sleepEyeBlend = smoothstep((p.sleepCurl - 0.72) / 0.28);

    // Rig-driven eye coordinates in screen @2x space
    const headScreenX = sample.mirrored ? (sample.mirrorSum - p.headX) * 2 : p.headX * 2;
    const headScreenY = (p.headY - sample.breathAmp * 0.2) * 2;
    const dir = sample.mirrored ? -1 : 1;
    const cosT = Math.cos(p.headTilt);
    const sinT = Math.sin(p.headTilt);
    const sitFace = p.frontFacing * (1 - p.sleepCurl);
    const eyeLocalY = (0.16 + (0.67 - 0.16) * sitFace + 0.22 * p.sleepCurl) * 2;
    const rightLocalX = (1.55 + (2.2 - 1.55) * p.frontFacing) * 2;
    const leftLocalX = (0.25 + (-2.35 - 0.25) * p.frontFacing) * 2;

    const toScreen = (lx: number, ly: number): [number, number] => {
      const rx = lx * cosT - ly * sinT;
      const ry = lx * sinT + ly * cosT;
      return [headScreenX + dir * rx, headScreenY + ry];
    };

    let [rEx, rEy] = toScreen(rightLocalX, eyeLocalY);
    let [lEx, lEy] = toScreen(leftLocalX, eyeLocalY);

    // Converge seamlessly to exact native cat_sit_open (+1.0px localX) or cat_sleep (+1.0px localX) eye holes!
    if (sitEyeBlend > 0.001) {
      const targetLeftX = sample.mirrored ? 21.6 : 12.2;
      const targetRightX = sample.mirrored ? 12.2 : 21.6;
      const targetLeftY = sample.mirrored ? 13.6 : 13.8;
      const targetRightY = sample.mirrored ? 13.8 : 13.6;
      lEx = lEx + (targetLeftX - lEx) * sitEyeBlend;
      lEy = lEy + (targetLeftY - lEy) * sitEyeBlend;
      rEx = rEx + (targetRightX - rEx) * sitEyeBlend;
      rEy = rEy + (targetRightY - rEy) * sitEyeBlend;
    } else if (sleepEyeBlend > 0.001) {
      // Exact cat_sleep@2x eye slits shifted by NATIVE_SPRITE_LOCAL_X * 2 = +1.0px
      cctx.fillStyle = closedEyeColor;
      cctx.beginPath();
      cctx.ellipse(ox + 11.6, 24.7, 2.1, 1.15, 0.1, 0, Math.PI * 2);
      cctx.ellipse(ox + 20.0, 22.9, 2.3, 1.15, -0.12, 0, Math.PI * 2);
      cctx.fill();
      cctx.restore();
      return;
    }

    cctx.fillStyle = p.eyeOpen > 0.35 ? openEyeColor : closedEyeColor;
    cctx.beginPath();
    cctx.arc(ox + rEx, rEy, 1.95, 0, Math.PI * 2);
    if (p.frontFacing > 0.25) {
      cctx.arc(ox + lEx, lEy, 1.95, 0, Math.PI * 2);
    }
    cctx.fill();
  }
  cctx.restore();
}

// ----------------------------------------------------------------------------
// 1. 奶牛猫 (TUXEDO) MARKINGS — Glossy Black Mask & Coat + Snow-White Bib/Mittens
// ----------------------------------------------------------------------------

function paintTuxedoMarkings(
  tctx: CanvasRenderingContext2D,
  ox: number,
  opts: SpriteStyleOptions
) {
  const SNOW_WHITE = '#F8FAFC';
  const NOSE_PINK = '#F4A3B4';

  tctx.fillStyle = SNOW_WHITE;

  if (opts.pose === 'sit') {
    // 1. Classic tuxedo "八字开脸" (inverted-V white bridge + lower cheeks/chin below eyes)
    tctx.beginPath();
    tctx.moveTo(ox + 15.8, 14.4);
    tctx.quadraticCurveTo(ox + 19.6, 16.4, ox + 21.0, 20.2);
    tctx.lineTo(ox + 10.6, 20.2);
    tctx.quadraticCurveTo(ox + 12.0, 16.4, ox + 15.8, 14.4);
    tctx.closePath();
    tctx.fill();

    // 2. Crisp white tuxedo chest bib & tummy
    tctx.beginPath();
    tctx.ellipse(ox + 16.0, 24.6, 4.7, 5.2, 0, 0, Math.PI * 2);
    tctx.fill();

    // 3. Cute snow-white front socks on paws (y=29..33.5)
    tctx.fillRect(ox + 10.8, 28.8, 10.6, 5.0);

    // 4. Cute white dipped tail tip
    tctx.beginPath();
    tctx.ellipse(ox + 30.2, 19.6, 2.7, 2.2, 0, 0, Math.PI * 2);
    tctx.fill();

    // 5. Tiny delicate pink nose dot centered on white muzzle
    tctx.fillStyle = NOSE_PINK;
    tctx.beginPath();
    tctx.ellipse(ox + 15.8, 16.5, 1.05, 0.72, 0, 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  if (opts.pose === 'sleep') {
    // 1. White lower chin & cheek fluff under sleeping eyes
    tctx.beginPath();
    tctx.ellipse(ox + 14.6, 27.2, 4.8, 2.0, -0.08, 0, Math.PI * 2);
    tctx.fill();

    // 2. White tucked front mittens under chin
    tctx.fillRect(ox + 7.6, 28.8, 14.6, 4.8);

    // 3. White tail tip tucked at front of curled tail
    tctx.beginPath();
    tctx.ellipse(ox + 24.2, 28.8, 3.0, 2.1, 0, 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  if (opts.pose === 'run') {
    const frameIdx = (opts.runFrame ?? 0) % RUN_FRAME_ANCHORS.length;
    const a = RUN_FRAME_ANCHORS[frameIdx];

    // White chin/chest front
    tctx.fillStyle = SNOW_WHITE;
    tctx.beginPath();
    tctx.ellipse(ox + a.chin[0], a.chin[1], a.chin[2], a.chin[3], 0, 0, Math.PI * 2);
    tctx.fill();

    // Sleek white tuxedo underside belly stripe
    tctx.beginPath();
    tctx.ellipse(ox + a.belly[0], a.belly[1], a.belly[2], a.belly[3], a.belly[4], 0, Math.PI * 2);
    tctx.fill();

    // Dainty individual toe-tip socks (keeping legs/arms solid black past the fork so paws never look like pincers!)
    paintRunPawTips(tctx, ox, a, SNOW_WHITE, '#C9D3E0');

    // White dipped tail tip
    tctx.fillStyle = SNOW_WHITE;
    tctx.beginPath();
    tctx.arc(ox + a.tailTip[0], a.tailTip[1], a.tailTip[2], 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  // Stretch pose: rig-locked tuxedo markings across right & left stretches
  paintStretchBellyAndSocks(tctx, ox, opts, SNOW_WHITE, false);
}

// ----------------------------------------------------------------------------
// 2. 大橘 (ORANGE TABBY) MARKINGS — Warm Cream Bib/Socks + Subtle Caramel Stripes
// ----------------------------------------------------------------------------

function paintOrangeTabbyMarkings(
  tctx: CanvasRenderingContext2D,
  ox: number,
  opts: SpriteStyleOptions
) {
  const CREAM_FUR = '#FFF4E2';
  const TABBY_STRIPE = 'rgba(176, 76, 18, 0.66)';
  const INNER_EAR = 'rgba(255, 214, 198, 0.56)';
  const NOSE_CORAL = '#DC736E';

  if (opts.pose === 'sit') {
    // 1. Soft inner-ear blush triangles tucked inside the exact ear silhouettes
    tctx.fillStyle = INNER_EAR;
    tctx.beginPath();
    tctx.ellipse(ox + 9.2, 6.4, 1.3, 1.7, -0.12, 0, Math.PI * 2);
    tctx.ellipse(ox + 22.8, 6.4, 1.3, 1.7, 0.12, 0, Math.PI * 2);
    tctx.fill();

    // 2. Classic tabby forehead 'M' stripes between the ears (rows 6.5..10.5)
    tctx.strokeStyle = TABBY_STRIPE;
    tctx.lineWidth = 1.25;
    tctx.lineCap = 'round';
    tctx.beginPath();
    tctx.moveTo(ox + 13.8, 7.2);
    tctx.lineTo(ox + 14.3, 10.0);
    tctx.moveTo(ox + 16.0, 6.8);
    tctx.lineTo(ox + 16.0, 10.2);
    tctx.moveTo(ox + 18.2, 7.2);
    tctx.lineTo(ox + 17.7, 10.0);
    tctx.stroke();

    // Subtle cheek whisker-stripes flanking the lower face
    tctx.lineWidth = 1.15;
    tctx.beginPath();
    tctx.moveTo(ox + 6.6, 14.6);
    tctx.lineTo(ox + 8.6, 15.2);
    tctx.moveTo(ox + 25.2, 14.6);
    tctx.lineTo(ox + 23.2, 15.2);
    tctx.stroke();

    // Subtle tabby rings along curled tail
    tctx.lineWidth = 1.5;
    tctx.beginPath();
    tctx.moveTo(ox + 26.8, 25.4);
    tctx.lineTo(ox + 30.8, 25.8);
    tctx.moveTo(ox + 27.8, 22.4);
    tctx.lineTo(ox + 32.2, 22.8);
    tctx.stroke();

    // 3. Soft warm cream lower muzzle & cheeks
    tctx.fillStyle = CREAM_FUR;
    tctx.beginPath();
    tctx.ellipse(ox + 15.8, 17.8, 4.8, 2.4, 0, 0, Math.PI * 2);
    tctx.fill();

    // 4. Cozy cream chest bib & belly
    tctx.beginPath();
    tctx.ellipse(ox + 16.0, 24.8, 4.9, 5.2, 0, 0, Math.PI * 2);
    tctx.fill();

    // 5. Creamy-white front mittens
    tctx.fillRect(ox + 10.8, 29.0, 10.6, 4.6);

    // 6. Cream tail tip
    tctx.beginPath();
    tctx.ellipse(ox + 30.2, 19.6, 2.5, 2.0, 0, 0, Math.PI * 2);
    tctx.fill();

    // 7. Tiny warm coral-pink nose dot
    tctx.fillStyle = NOSE_CORAL;
    tctx.beginPath();
    tctx.ellipse(ox + 15.8, 16.4, 1.05, 0.72, 0, 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  if (opts.pose === 'sleep') {
    // 1. Delicate tabby forehead ticks + 3 cozy saddle stripes across the curled back
    tctx.strokeStyle = TABBY_STRIPE;
    tctx.lineWidth = 1.3;
    tctx.lineCap = 'round';
    tctx.beginPath();
    // Forehead ticks on tilted sleeping head
    tctx.moveTo(ox + 11.4, 16.4);
    tctx.lineTo(ox + 12.2, 19.0);
    tctx.moveTo(ox + 14.0, 15.6);
    tctx.lineTo(ox + 14.6, 18.4);
    tctx.stroke();

    // Cozy tabby saddle stripes curving over the round sleeping back (x=28..38)
    tctx.lineWidth = 1.8;
    tctx.beginPath();
    tctx.moveTo(ox + 28.4, 13.4);
    tctx.quadraticCurveTo(ox + 29.6, 17.5, ox + 28.8, 21.4);
    tctx.moveTo(ox + 32.6, 13.4);
    tctx.quadraticCurveTo(ox + 34.0, 17.8, ox + 33.0, 22.0);
    tctx.moveTo(ox + 36.8, 15.2);
    tctx.quadraticCurveTo(ox + 38.2, 19.0, ox + 37.2, 23.0);
    tctx.stroke();

    // Tail ring
    tctx.lineWidth = 1.5;
    tctx.beginPath();
    tctx.moveTo(ox + 31.2, 28.4);
    tctx.lineTo(ox + 31.8, 32.2);
    tctx.stroke();

    // 2. Soft cream lower cheek/chin + tucked paws + tail tip
    tctx.fillStyle = CREAM_FUR;
    tctx.beginPath();
    tctx.ellipse(ox + 14.6, 27.3, 4.6, 1.9, -0.08, 0, Math.PI * 2);
    tctx.fill();
    tctx.fillRect(ox + 7.8, 29.0, 14.4, 4.6);
    tctx.beginPath();
    tctx.ellipse(ox + 24.2, 28.8, 2.8, 2.0, 0, 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  if (opts.pose === 'run') {
    const frameIdx = (opts.runFrame ?? 0) % RUN_FRAME_ANCHORS.length;
    const a = RUN_FRAME_ANCHORS[frameIdx];

    // 1. 3 soft caramel tabby saddle stripes across the spine + 1 tail band
    tctx.save();
    tctx.translate(ox + a.backCenter[0], a.backCenter[1]);
    tctx.rotate(a.backCenter[2]);
    tctx.strokeStyle = TABBY_STRIPE;
    tctx.lineWidth = 1.65;
    tctx.lineCap = 'round';
    tctx.beginPath();
    tctx.moveTo(-4.0, -2.6);
    tctx.lineTo(-4.4, 2.4);
    tctx.moveTo(0.0, -2.8);
    tctx.lineTo(-0.3, 2.5);
    tctx.moveTo(4.0, -2.6);
    tctx.lineTo(3.6, 2.3);
    tctx.stroke();
    tctx.restore();

    // Subtle tail ring
    tctx.strokeStyle = TABBY_STRIPE;
    tctx.lineWidth = 1.5;
    tctx.beginPath();
    tctx.moveTo(ox + a.tailMid[0] - 0.8, a.tailMid[1] - 2.0);
    tctx.lineTo(ox + a.tailMid[0] + 0.8, a.tailMid[1] + 2.0);
    tctx.stroke();

    // 2. Cream chin, underside belly, dainty toe-tip socks (near/far shaded), cream tail tip
    tctx.fillStyle = CREAM_FUR;
    tctx.beginPath();
    tctx.ellipse(ox + a.chin[0], a.chin[1], a.chin[2], a.chin[3], 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.beginPath();
    tctx.ellipse(ox + a.belly[0], a.belly[1], a.belly[2], a.belly[3], a.belly[4], 0, Math.PI * 2);
    tctx.fill();

    paintRunPawTips(tctx, ox, a, CREAM_FUR, '#EAD2B3');

    tctx.fillStyle = CREAM_FUR;
    tctx.beginPath();
    tctx.arc(ox + a.tailTip[0], a.tailTip[1], a.tailTip[2], 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  // Stretch pose: rig-locked tabby saddle stripes + warm cream belly/socks
  paintStretchBellyAndSocks(tctx, ox, opts, CREAM_FUR, true);
}

// ----------------------------------------------------------------------------
// 3. 三花 (CALICO) MARKINGS — Milky-White Coat + Asymmetric Ginger & Charcoal Patches
// ----------------------------------------------------------------------------

function paintCalicoMarkings(
  tctx: CanvasRenderingContext2D,
  ox: number,
  opts: SpriteStyleOptions
) {
  const GINGER = '#E58335';
  const GINGER_SOFT = '#EE964B';
  const CHARCOAL = '#252328';
  const NOSE_PINK = '#F299AA';

  if (opts.pose === 'sit') {
    // 1. Left ear & upper-left forehead ginger patch (stops cleanly above left eye!)
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(ox + 9.8, 7.6, 5.2, 4.4, -0.18, 0, Math.PI * 2);
    tctx.fill();

    // 2. Right ear & upper-right temple charcoal-black patch (classic asymmetric calico cap!)
    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + 22.8, 7.8, 5.1, 4.6, 0.2, 0, Math.PI * 2);
    tctx.fill();

    // 3. Left haunch warm ginger spot
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(ox + 9.2, 24.4, 3.8, 4.4, -0.1, 0, Math.PI * 2);
    tctx.fill();

    // 4. Right outer hip charcoal-black patch
    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + 23.2, 23.6, 3.6, 4.2, 0.12, 0, Math.PI * 2);
    tctx.fill();

    // 5. Classic banded calico curled tail (ginger lower curve + charcoal-black tip)
    tctx.fillStyle = GINGER_SOFT;
    tctx.beginPath();
    tctx.ellipse(ox + 29.8, 25.0, 3.2, 3.0, 0, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + 30.2, 19.8, 3.1, 2.8, 0, 0, Math.PI * 2);
    tctx.fill();

    // 6. Delicate sakura-pink nose dot centered on clean white muzzle
    tctx.fillStyle = NOSE_PINK;
    tctx.beginPath();
    tctx.ellipse(ox + 15.8, 16.5, 1.05, 0.72, 0, 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  if (opts.pose === 'sleep') {
    // 1. Left ear & upper-left head ginger patch
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(ox + 9.8, 16.8, 4.8, 4.1, -0.16, 0, Math.PI * 2);
    tctx.fill();

    // 2. Right ear & temple charcoal-black patch
    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + 19.6, 15.8, 4.5, 3.8, 0.14, 0, Math.PI * 2);
    tctx.fill();

    // 3. Curled back charcoal-black saddle patch
    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + 29.6, 16.8, 5.4, 5.2, -0.1, 0, Math.PI * 2);
    tctx.fill();

    // 4. Lower back / rump warm ginger patch
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(ox + 36.6, 20.6, 4.6, 5.2, 0.14, 0, Math.PI * 2);
    tctx.fill();

    // 5. Curled tail band (ginger mid + charcoal tucked tip)
    tctx.fillStyle = GINGER_SOFT;
    tctx.beginPath();
    tctx.ellipse(ox + 31.6, 30.2, 3.4, 2.2, 0, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + 25.0, 29.4, 3.1, 2.2, 0, 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  if (opts.pose === 'run') {
    const frameIdx = (opts.runFrame ?? 0) % RUN_FRAME_ANCHORS.length;
    const a = RUN_FRAME_ANCHORS[frameIdx];

    // 1. Ears / upper crown asymmetric calico cap (warm ginger crown + charcoal right ear accent)
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(ox + a.eye[0] - 5.2, a.eye[1] - 3.6, 3.8, 3.4, -0.18, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(ox + a.eye[0] - 1.6, a.eye[1] - 4.4, 2.8, 2.6, 0.12, 0, Math.PI * 2);
    tctx.fill();

    // 2. Shoulder / mid-back charcoal-black saddle patch (follows exact frame spine angle!)
    tctx.save();
    tctx.translate(ox + a.backCenter[0] + 2.4, a.backCenter[1]);
    tctx.rotate(a.backCenter[2]);
    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(0, 0, 4.8, 3.3, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    // 3. Hindquarter / rump warm ginger patch
    tctx.save();
    tctx.translate(ox + a.backCenter[0] - 4.8, a.backCenter[1] + 2.0);
    tctx.rotate(a.backCenter[2]);
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(0, 0, 4.5, 3.5, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    // 4. Banded calico tail (ginger mid + charcoal tail tip!)
    tctx.fillStyle = GINGER_SOFT;
    tctx.beginPath();
    tctx.arc(ox + a.tailMid[0], a.tailMid[1], 3.1, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.arc(ox + a.tailTip[0], a.tailTip[1], a.tailTip[2], 0, Math.PI * 2);
    tctx.fill();
    return;
  }

  // Stretch pose: pixel-exact `sit` / `sleep` calico patches at endpoints + smooth side-profile bow patches!
  const sample = sampleStretchRig(opts.stretchProgress ?? 0.5, opts.stretchMode ?? 'sit');
  const { pose: p } = sample;
  const sitWeight =
    smoothstep((p.frontFacing - 0.22) / 0.68) * (1 - smoothstep(p.sleepCurl / 0.42));
  const sleepWeight = smoothstep((p.sleepCurl - 0.38) / 0.58);
  const sideWeight = Math.max(0, 1 - sitWeight - sleepWeight);

  const toScreenX = (localPtX: number) =>
    sample.mirrored ? (sample.mirrorSum - localPtX) * 2 : localPtX * 2;
  const headScreenX = toScreenX(p.headX);
  const headScreenY = (p.headY - sample.breathAmp * 0.2) * 2;
  const nativeOx = ox + 1.0;

  // A. Front-facing sitting calico patches (100% pixel-identical to `sit`!)
  if (sitWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sitWeight;
    const dx = headScreenX - 17.2;
    const dy = headScreenY - 12.0;

    // Head cap + nose track the head smoothly
    tctx.save();
    tctx.translate(dx, dy);
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 9.8, 7.6, 5.2, 4.4, -0.18, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 22.8, 7.8, 5.1, 4.6, 0.2, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = NOSE_PINK;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 15.8, 16.5, 1.05, 0.72, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    // Haunches & curled tail match `sit` pixel-for-pixel!
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 9.2, 24.4, 3.8, 4.4, -0.1, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 23.2, 23.6, 3.6, 4.2, 0.12, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = GINGER_SOFT;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 29.8, 25.0, 3.2, 3.0, 0, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 30.2, 19.8, 3.1, 2.8, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();
  }

  // B. Side-profile stretching calico patches (consistent ginger crown/rump + charcoal saddle/tail-tip!)
  if (sideWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sideWeight;
    tctx.translate(ox, 0);
    if (sample.mirrored) {
      tctx.translate(sample.mirrorSum * 2, 0);
      tctx.scale(-1, 1);
    }

    // Crown/ears ginger + charcoal cap
    const hx = p.headX * 2;
    const hy = (p.headY - sample.breathAmp * 0.2) * 2;
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(hx - 3.6, hy - 4.4, 4.2, 3.8, -0.15, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(hx + 2.4, hy - 4.6, 3.6, 3.4, 0.15, 0, Math.PI * 2);
    tctx.fill();

    // Charcoal-black mid-back saddle
    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(p.spineDipX * 2, p.spineDipY * 2 + 1.0, 5.4, 3.6, 0.16, 0, Math.PI * 2);
    tctx.fill();

    // Warm ginger-orange arched rump patch
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(p.rumpX * 2 - 0.6, p.rumpY * 2 - 1.2, 5.2, 4.8, -0.12, 0, Math.PI * 2);
    tctx.fill();

    // Banded arched tail (ginger mid + charcoal tip)
    tctx.fillStyle = GINGER_SOFT;
    tctx.beginPath();
    tctx.arc(p.tailCtrl2X * 2, (p.tailCtrl2Y - sample.breathAmp) * 2, 3.1, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.arc(p.tailTipX * 2, (p.tailTipY - sample.breathAmp * 0.5) * 2, 3.2, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();
  }

  // C. Curled sleeping calico patches (100% pixel-identical to `sleep`!)
  if (sleepWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sleepWeight;
    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 9.8, 16.8, 4.8, 4.1, -0.16, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 19.6, 15.8, 4.5, 3.8, 0.14, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 29.6, 16.8, 5.4, 5.2, -0.1, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = GINGER;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 36.6, 20.6, 4.6, 5.2, 0.14, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = GINGER_SOFT;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 31.6, 30.2, 3.4, 2.2, 0, 0, Math.PI * 2);
    tctx.fill();

    tctx.fillStyle = CHARCOAL;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 25.0, 29.4, 3.1, 2.2, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();
  }
}

/**
 * Paints dainty individual toe-tip socks strictly on the very tips of each paw
 * with subtle depth shading on the far/back paw so parallel running paws always
 * read naturally as two soft feline feet rather than a single forked claw.
 */
function paintRunPawTips(
  tctx: CanvasRenderingContext2D,
  ox: number,
  a: RunFrameAnchor,
  nearColor: string,
  farColor: string
) {
  const drawTip = (tip: PawTip | undefined, color: string) => {
    if (!tip) return;
    tctx.fillStyle = color;
    tctx.beginPath();
    tctx.ellipse(ox + tip[0], tip[1], tip[2], tip[3], 0, 0, Math.PI * 2);
    tctx.fill();
  };

  drawTip(a.frontFarPaw, farColor);
  drawTip(a.hindFarPaw, farColor);
  drawTip(a.frontNearPaw, nearColor);
  drawTip(a.hindNearPaw, nearColor);
}

function lerpNum(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * Rig-synchronized stretch markings that match `sit` and `sleep` PIXEL-FOR-PIXEL
 * at the start and end frames (at exact NATIVE_SPRITE_LOCAL_X * 2 = +1.0px offset),
 * and smoothly morph into side-profile stretch markings in the middle of the bow!
 */
function paintStretchBellyAndSocks(
  tctx: CanvasRenderingContext2D,
  ox: number,
  opts: SpriteStyleOptions,
  lightColor: string,
  withTabbyStripes: boolean
) {
  const sample = sampleStretchRig(opts.stretchProgress ?? 0.5, opts.stretchMode ?? 'sit');
  const { pose: p } = sample;

  // Continuous posture blend weights:
  //   sitWeight   === 1.0 at SIT_STOP (start/end of sit stretch, end of fromRun, start of sleep)
  //   sleepWeight === 1.0 at SLEEP_CURL_STOP (end of sleep stretch, start/end of fromSleep)
  //   sideWeight  === 1.0 during deep side-profile bow stretch & fromRun start
  const sitWeight =
    smoothstep((p.frontFacing - 0.22) / 0.68) * (1 - smoothstep(p.sleepCurl / 0.42));
  const sleepWeight = smoothstep((p.sleepCurl - 0.38) / 0.58);
  const sideWeight = Math.max(0, 1 - sitWeight - sleepWeight);

  // Helper to convert rig-local pt X into screen @2x px X (handling left-facing sleep mirror cleanly)
  const toScreenX = (localPtX: number) =>
    sample.mirrored ? (sample.mirrorSum - localPtX) * 2 : localPtX * 2;

  const dir = sample.mirrored ? -1 : 1;
  // Exact head center in screen @2x px (at SIT_STOP: headX = 8.45 -> 16.9px, headY = 6.08 -> 12.16px)
  const headScreenX = toScreenX(p.headX);
  const headScreenY = (p.headY - sample.breathAmp * 0.2) * 2;

  // Native cat_sit_open@2x & cat_sleep@2x inside 56x36 stretch buffer sit at localX = +1.0px
  const nativeOx = ox + 1.0;

  // --- 1. ORANGE TABBY STRIPES (sit forehead/ears vs side spine vs sleep curled back) ---
  if (withTabbyStripes) {
    const TABBY_STRIPE = 'rgba(176, 76, 18, 0.66)';
    const INNER_EAR = 'rgba(255, 214, 198, 0.56)';

    // A. Front-facing sitting face details (identical to `sit`, fading cleanly as cat turns sideways)
    if (sitWeight > 0.02) {
      tctx.save();
      tctx.globalAlpha *= sitWeight;
      const dx = headScreenX - 17.2;
      const dy = headScreenY - 12.0;
      tctx.translate(dx, dy);

      // Inner-ear blush
      tctx.fillStyle = INNER_EAR;
      tctx.beginPath();
      tctx.ellipse(nativeOx + 9.2, 6.4, 1.3, 1.7, -0.12, 0, Math.PI * 2);
      tctx.ellipse(nativeOx + 22.8, 6.4, 1.3, 1.7, 0.12, 0, Math.PI * 2);
      tctx.fill();

      // Forehead 'M' stripes
      tctx.strokeStyle = TABBY_STRIPE;
      tctx.lineWidth = 1.25;
      tctx.lineCap = 'round';
      tctx.beginPath();
      tctx.moveTo(nativeOx + 13.8, 7.2);
      tctx.lineTo(nativeOx + 14.3, 10.0);
      tctx.moveTo(nativeOx + 16.0, 6.8);
      tctx.lineTo(nativeOx + 16.0, 10.2);
      tctx.moveTo(nativeOx + 18.2, 7.2);
      tctx.lineTo(nativeOx + 17.7, 10.0);
      tctx.stroke();

      // Cheek whisker stripes
      tctx.lineWidth = 1.15;
      tctx.beginPath();
      tctx.moveTo(nativeOx + 6.6, 14.6);
      tctx.lineTo(nativeOx + 8.6, 15.2);
      tctx.moveTo(nativeOx + 25.2, 14.6);
      tctx.lineTo(nativeOx + 23.2, 15.2);
      tctx.stroke();

      // Curled tail bands
      tctx.lineWidth = 1.5;
      tctx.beginPath();
      tctx.moveTo(nativeOx + 26.8, 25.4);
      tctx.lineTo(nativeOx + 30.8, 25.8);
      tctx.moveTo(nativeOx + 27.8, 22.4);
      tctx.lineTo(nativeOx + 32.2, 22.8);
      tctx.stroke();
      tctx.restore();
    }

    // B. Side-profile stretching spine saddle stripes (ONLY visible while stretched sideways!)
    if (sideWeight > 0.02) {
      tctx.save();
      tctx.globalAlpha *= sideWeight;
      tctx.translate(ox, 0);
      if (sample.mirrored) {
        tctx.translate(sample.mirrorSum * 2, 0);
        tctx.scale(-1, 1);
      }
      tctx.strokeStyle = 'rgba(176, 76, 18, 0.65)';
      tctx.lineWidth = 1.65;
      tctx.lineCap = 'round';
      const sx = p.spineDipX * 2;
      const sy = p.spineDipY * 2;
      tctx.beginPath();
      tctx.moveTo(sx - 5.2, sy - 4.0);
      tctx.lineTo(sx - 5.8, sy + 1.4);
      tctx.moveTo(sx - 1.2, sy - 2.8);
      tctx.lineTo(sx - 1.6, sy + 2.2);
      tctx.moveTo(sx + 2.8, sy - 2.4);
      tctx.lineTo(sx + 2.4, sy + 2.2);
      tctx.stroke();
      tctx.restore();
    }

    // C. Curled sleeping back saddle stripes (identical to `sleep`)
    if (sleepWeight > 0.02) {
      tctx.save();
      tctx.globalAlpha *= sleepWeight;
      tctx.strokeStyle = TABBY_STRIPE;
      tctx.lineWidth = 1.3;
      tctx.lineCap = 'round';
      tctx.beginPath();
      tctx.moveTo(nativeOx + 11.4, 16.4);
      tctx.lineTo(nativeOx + 12.2, 19.0);
      tctx.moveTo(nativeOx + 14.0, 15.6);
      tctx.lineTo(nativeOx + 14.6, 18.4);
      tctx.stroke();

      tctx.lineWidth = 1.8;
      tctx.beginPath();
      tctx.moveTo(nativeOx + 28.4, 13.4);
      tctx.quadraticCurveTo(nativeOx + 29.6, 17.5, nativeOx + 28.8, 21.4);
      tctx.moveTo(nativeOx + 32.6, 13.4);
      tctx.quadraticCurveTo(nativeOx + 34.0, 17.8, nativeOx + 33.0, 22.0);
      tctx.moveTo(nativeOx + 36.8, 15.2);
      tctx.quadraticCurveTo(nativeOx + 38.2, 19.0, nativeOx + 37.2, 23.0);
      tctx.stroke();
      tctx.restore();
    }
  }

  // --- 2. LIGHT FACE / MUZZLE / CHEEKS (exact `sit` 八字开脸 / cream cheeks <-> side chin <-> `sleep` chin) ---
  if (sitWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sitWeight;
    const dx = headScreenX - 17.2;
    const dy = headScreenY - 12.0;
    tctx.translate(dx, dy);
    tctx.fillStyle = lightColor;

    if (!withTabbyStripes) {
      // Exact tuxedo inverted-V "八字开脸" matching `sit` 100%!
      tctx.beginPath();
      tctx.moveTo(nativeOx + 15.8, 14.4);
      tctx.quadraticCurveTo(nativeOx + 19.6, 16.4, nativeOx + 21.0, 20.2);
      tctx.lineTo(nativeOx + 10.6, 20.2);
      tctx.quadraticCurveTo(nativeOx + 12.0, 16.4, nativeOx + 15.8, 14.4);
      tctx.closePath();
      tctx.fill();

      // Exact tiny pink nose dot matching `sit`!
      tctx.fillStyle = '#F4A3B4';
      tctx.beginPath();
      tctx.ellipse(nativeOx + 15.8, 16.5, 1.05, 0.72, 0, 0, Math.PI * 2);
      tctx.fill();
    } else {
      // Exact orange cream muzzle + coral nose matching `sit` 100%!
      tctx.beginPath();
      tctx.ellipse(nativeOx + 15.8, 17.8, 4.8, 2.4, 0, 0, Math.PI * 2);
      tctx.fill();

      tctx.fillStyle = '#DC736E';
      tctx.beginPath();
      tctx.ellipse(nativeOx + 15.8, 16.4, 1.05, 0.72, 0, 0, Math.PI * 2);
      tctx.fill();
    }
    tctx.restore();
  }

  if (sideWeight > 0.02) {
    // Sleek side-profile white/cream chin right under the stretched head
    tctx.save();
    tctx.globalAlpha *= sideWeight;
    tctx.fillStyle = lightColor;
    const chinScreenX = toScreenX(p.headX + 1.25);
    const chinScreenY = (p.headY + 1.65) * 2;
    tctx.beginPath();
    tctx.ellipse(ox + chinScreenX, chinScreenY, 3.2, 1.8, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();
  }

  if (sleepWeight > 0.02) {
    // Exact `sleep` lower chin & cheek fluff
    tctx.save();
    tctx.globalAlpha *= sleepWeight;
    tctx.fillStyle = lightColor;
    tctx.beginPath();
    tctx.ellipse(nativeOx + 14.6, 27.2, 4.8, 2.0, -0.08, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();
  }

  // --- 3. CHEST BIB <-> STRETCHED UNDERSIDE BELLY (continuous zero-pop morph!) ---
  // At sitWeight = 1.0: exact `sit` vertical chest bib (cx = ox + 17.0, cy = 24.6, rx = 4.7, ry = 5.2)!
  // At sideWeight = 1.0: sleek horizontal stretched belly underside (never spills onto sit flanks!)
  const torsoVis = 1 - sleepWeight;
  if (torsoVis > 0.02) {
    const u = sideWeight / Math.max(0.001, sitWeight + sideWeight);
    const sitBibX = nativeOx + 16.0; // ox + 17.0
    const sitBibY = 24.6;
    const sitBibRx = withTabbyStripes ? 4.9 : 4.7;
    const sitBibRy = 5.2;

    const sideBellyX = ox + toScreenX((p.rumpX + p.headX) * 0.5 + 0.6);
    const sideBellyY = (p.bellyY - 0.65) * 2;
    const sideBellyRx = 7.6;
    const sideBellyRy = 3.0;

    tctx.save();
    tctx.globalAlpha *= torsoVis;
    tctx.fillStyle = lightColor;
    tctx.beginPath();
    tctx.ellipse(
      lerpNum(sitBibX, sideBellyX, u),
      lerpNum(sitBibY, sideBellyY, u),
      lerpNum(sitBibRx, sideBellyRx, u),
      lerpNum(sitBibRy, sideBellyRy, u),
      0,
      0,
      Math.PI * 2
    );
    tctx.fill();
    tctx.restore();
  }

  // --- 4. PAW MITTENS / SOCKS (exact `sit` mittens <-> dainty stretched toe tips <-> `sleep` tucked mittens) ---
  if (sitWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sitWeight;
    tctx.fillStyle = lightColor;
    // Exact `sit` front mittens matching cat_sit_open 100%!
    tctx.fillRect(nativeOx + 10.8, 28.8, 10.6, 5.0);
    tctx.restore();
  }

  if (sideWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sideWeight;
    tctx.fillStyle = lightColor;
    // Dainty outstretched front paw tip sock (never a bulky white arm!)
    const frontTipX = ox + toScreenX(p.pawReachX - 0.1);
    const frontTipY = (15.25 - p.pawLift) * 2;
    tctx.beginPath();
    tctx.ellipse(frontTipX, frontTipY, 2.2, 1.5, 0, 0, Math.PI * 2);
    tctx.fill();

    // Dainty back hind paw tip sock (ONLY while stretched sideways, NEVER on sitting haunches!)
    if (p.hindLegAlpha > 0.2) {
      const hindTipX = ox + toScreenX(p.hindFootX + 0.9);
      tctx.beginPath();
      tctx.ellipse(hindTipX, 15.5 * 2, 2.1, 1.45, 0, 0, Math.PI * 2);
      tctx.fill();
    }
    tctx.restore();
  }

  if (sleepWeight > 0.02) {
    tctx.save();
    tctx.globalAlpha *= sleepWeight;
    tctx.fillStyle = lightColor;
    // Exact `sleep` tucked front mittens
    tctx.fillRect(nativeOx + 7.6, 28.8, 14.6, 4.8);
    tctx.restore();
  }

  // --- 5. DIPPED TAIL TIP (exact `sit` tail tip <-> rig tail tip <-> exact `sleep` tail tip) ---
  tctx.save();
  tctx.fillStyle = lightColor;
  const rigTailX = ox + toScreenX(p.tailTipX);
  const rigTailY = (p.tailTipY - sample.breathAmp * 0.5) * 2;
  const tailX =
    sitWeight > 0.001
      ? lerpNum(rigTailX, nativeOx + 30.2, sitWeight)
      : sleepWeight > 0.001
        ? lerpNum(rigTailX, nativeOx + 24.2, sleepWeight)
        : rigTailX;
  const tailY =
    sitWeight > 0.001
      ? lerpNum(rigTailY, 19.6, sitWeight)
      : sleepWeight > 0.001
        ? lerpNum(rigTailY, 28.8, sleepWeight)
        : rigTailY;
  const tailRx = lerpNum(2.7, withTabbyStripes ? 2.5 : 2.7, sitWeight);
  const tailRy = lerpNum(2.5, withTabbyStripes ? 2.0 : 2.2, sitWeight);
  tctx.beginPath();
  tctx.ellipse(tailX + (1 - sitWeight - sleepWeight) * 0.1 * dir, tailY, tailRx, tailRy, 0, 0, Math.PI * 2);
  tctx.fill();
  tctx.restore();
}

export const ORIGINAL_STRETCH_DIMS = { w: STRETCH_SPRITE_W, h: STRETCH_SPRITE_H } as const;
