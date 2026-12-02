import { PetBodyMorph } from '../types/catOnDuty';
import { SpritePoseKind } from './petBodyRenderer';

/**
 * Pose-aware anatomical @2x pixel sculptor for Cat on Duty's 3 body stages:
 *   - Stage 2 (chubFactor === 0): 100% untouched original @2x sprite (zero warp).
 *   - Stage 1 (chubFactor < 0, 小奶猫): Keeps big round eyes & perky ears nearly full size
 *     while compacting torso, legs, and overall height into an adorable big-head kitten silhouette.
 *   - Stage 3 (chubFactor > 0, 糯米大猫球): Keeps ears & eyes crisp and un-squashed while
 *     sculpting cheeks, tummy, and haunches into a plush, rounded mochi-ball silhouette.
 *
 * Uses premultiplied-alpha bilinear sampling directly on the @2x painted coat buffer so:
 *   1. All 4 breeds (classic / tuxedo / orange / calico) keep exact markings, socks, and eye holes.
 *   2. Soft hand-inked fur edges stay 100% fringe-free on both dark and light taskbars.
 */

let warpOutBuf: HTMLCanvasElement | null = null;
let sweat2xBuf: HTMLCanvasElement | null = null;

function ensureCanvas(existing: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = existing ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Premultiplied-alpha bilinear sampler from straight-alpha Canvas ImageData.
 * Guarantees zero dark/light edge halos around soft hand-inked @2x sprites.
 */
function samplePremulBilinear(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  sx: number,
  sy: number,
  out: Uint8ClampedArray,
  dstIdx: number
): void {
  if (sx < -0.5 || sy < -0.5 || sx > sw - 0.5 || sy > sh - 0.5) {
    out[dstIdx] = 0;
    out[dstIdx + 1] = 0;
    out[dstIdx + 2] = 0;
    out[dstIdx + 3] = 0;
    return;
  }

  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;

  let pr = 0;
  let pg = 0;
  let pb = 0;
  let pa = 0;

  for (let dy = 0; dy <= 1; dy++) {
    const wy = dy === 0 ? 1 - fy : fy;
    const py = y0 + dy;
    if (py < 0 || py >= sh) continue;
    const rowOff = py * sw;
    for (let dx = 0; dx <= 1; dx++) {
      const wx = dx === 0 ? 1 - fx : fx;
      const px = x0 + dx;
      if (px < 0 || px >= sw) continue;
      const w = wx * wy;
      const idx = (rowOff + px) * 4;
      const a = src[idx + 3] / 255;
      if (a > 0) {
        const wa = w * a;
        pr += src[idx] * wa;
        pg += src[idx + 1] * wa;
        pb += src[idx + 2] * wa;
        pa += wa;
      }
    }
  }

  if (pa <= 0.002) {
    out[dstIdx] = 0;
    out[dstIdx + 1] = 0;
    out[dstIdx + 2] = 0;
    out[dstIdx + 3] = 0;
    return;
  }

  const invA = 1 / pa;
  out[dstIdx] = Math.min(255, Math.round(pr * invA));
  out[dstIdx + 1] = Math.min(255, Math.round(pg * invA));
  out[dstIdx + 2] = Math.min(255, Math.round(pb * invA));
  out[dstIdx + 3] = Math.min(255, Math.round(pa * 255));
}

export interface WarpedCoatResult {
  canvas: HTMLCanvasElement;
  /** Width of the returned @2x canvas in logical pt */
  logicalW: number;
  /** Height of the returned @2x canvas in logical pt */
  logicalH: number;
  /** Extra horizontal offset to shift drawX left so the cat stays visually anchored */
  extraLeftPt: number;
}

/**
 * Reshapes a painted @2x coat canvas (`srcBuf`) according to `morph.chubFactor` and `pose`.
 *
 * `srcBuf` layout: width = (origW + 2*pad)*2, height = origH*2, where `ox = pad*2` is the
 * x-offset of pixel 0 of the original native sprite.
 */
export function warpCoatBufferForMorph(
  srcBuf: HTMLCanvasElement,
  ox: number,
  origW: number,
  _origH: number,
  morph: PetBodyMorph,
  pose: SpritePoseKind,
  animTime = 0
): WarpedCoatResult | null {
  const chub = morph.chubFactor;
  if (Math.abs(chub) < 0.005) return null;

  const sctx = srcBuf.getContext('2d');
  if (!sctx) return null;

  const sw = srcBuf.width;
  const sh = srcBuf.height;
  const srcData = sctx.getImageData(0, 0, sw, sh).data;

  // Give extra horizontal breathing room when plumping Stage 3 so zero fur/tail pixels ever clip
  const extraLeftPx = chub > 0 ? Math.ceil(chub * 6) : 0; // up to +3pt left
  const extraRightPx = chub > 0 ? Math.ceil(chub * 8) : 0; // up to +4pt right
  const dw = sw + extraLeftPx + extraRightPx;
  const dh = sh;

  warpOutBuf = ensureCanvas(warpOutBuf, dw, dh);
  const dctx = warpOutBuf.getContext('2d');
  if (!dctx) return null;

  const outImg = dctx.createImageData(dw, dh);
  const dst = outImg.data;

  const kSlim = chub < 0 ? Math.min(1, -chub) : 0;
  const kFat = chub > 0 ? Math.min(1, chub) : 0;

  // Gentle breathing heave strictly for sleeping loaf (Lv.3 rises & falls visibly while napping)
  const sleepBreath =
    pose === 'sleep' && kFat > 0
      ? Math.sin(animTime * 2.15) * (0.65 * kFat)
      : 0;

  // Baseline foot row in native @2x coordinates (36px tall canvas, feet touch y = 32.5)
  const GROUND_Y = 32.5;

  for (let dy = 0; dy < dh; dy++) {
    const y = dy + 0.5;
    for (let dx = 0; dx < dw; dx++) {
      // Convert destination pixel into native sprite coordinate space (nx: 0..origW*2, ny: 0..36)
      const nx = dx + 0.5 - extraLeftPx - ox;
      const ny = y;

      let sx = nx;
      let sy = ny;

      if (pose === 'sit') {
        // Native cat_sit_open@2x.png (34x36):
        //   Ears: y=3..7, Head+eyes: y=7..17 (center x=16), Cheeks/neck: y=17..20
        //   Torso+legs: x=6..25, y=20..32.5 | Tail: x=25.5..33.5, y=18..29
        const bodyCenterX = 16.0;

        if (kSlim > 0) {
          // Lv.1 小奶猫: big cute head (nearly full size, lowered +3.4px),
          // compact slender baby body + shorter dainty legs!
          const headDrop = 3.4 * kSlim;
          const headMask = 1 - smoothstep(17.5 + headDrop * 0.4, 22.5 + headDrop * 0.4, ny);

          // Vertical mapping anchored to ground y=32.5:
          // - Below neck (ny > 21): compress torso/legs cleanly to ~74% height
          // - Head (ny <= 20): almost 1:1 vertical size (~95%), simply shifted lower
          const neckY = 20.5 + headDrop * 0.65;
          if (ny < neckY) {
            // Keep head/ears/eyes tall and cute (only 4% smaller vertically)
            const headScaleY = 1 - 0.04 * kSlim;
            sy = 19.5 + (ny - neckY) / headScaleY;
          } else {
            // Compact lower body & dainty short kitten legs anchored to GROUND_Y
            const tBody = (ny - neckY) / (GROUND_Y - neckY);
            sy = 19.5 + tBody * (GROUND_Y - 19.5);
          }

          // Horizontal mapping: keep head ~94% wide, slim body to ~81% wide, tuck tail neatly in
          const tailZone = smoothstep(23.0, 26.0, nx);
          const bodyWidthScale = 1 - 0.19 * kSlim * (1 - headMask * 0.72);
          if (tailZone > 0.001) {
            const tailPull = 2.4 * kSlim * tailZone;
            const tx = nx + tailPull;
            const bx = bodyCenterX + (nx - bodyCenterX) / bodyWidthScale;
            sx = bx * (1 - tailZone) + tx * tailZone;
          } else {
            sx = bodyCenterX + (nx - bodyCenterX) / bodyWidthScale;
          }
        } else if (kFat > 0) {
          // Lv.3 糯米大猫球: preserve crisp ears & round eyes; plump lower cheeks &
          // swell torso/haunches into a cozy pear-shaped mochi loaf, nudging tail cleanly right!
          const earHold = 1 - smoothstep(9.5, 14.5, ny); // 1 on ears/top crown -> zero horizontal warp
          const cheekPuff = smoothstep(13.5, 19.0, ny) * (1 - smoothstep(19.0, 22.5, ny));
          const bellyBell =
            smoothstep(16.5, 23.0, ny) * (1 - 0.36 * smoothstep(28.5, 32.5, ny));

          // Tail sits cleanly to the right of the widened mochi hip (original tail starts at x ~ 25.8)
          const tailShift = 3.8 * kFat;
          const tailMask = smoothstep(24.2 + tailShift * 0.55, 27.6 + tailShift * 0.65, nx)
            * smoothstep(16.0, 19.5, ny);

          // Horizontal swell: ears stay 1.0x, cheeks +10%, plush belly/rump up to +38%
          const hScale = 1 + kFat * (0.11 * cheekPuff + 0.38 * bellyBell) * (1 - earHold);
          const bodySx = bodyCenterX + (nx - bodyCenterX) / hScale;
          const tailSx = nx - tailShift;
          sx = bodySx * (1 - tailMask) + tailSx * tailMask;

          // Vertical plush settle: lower belly drapes softly over the thin upper leg gaps (y=24..29)
          // while keeping head/eyes untouched and short toe tips peeking out at y=31..32!
          const bellyDrape =
            smoothstep(21.0, 26.5, ny) * (1 - smoothstep(28.8, 32.2, ny)) * (1 - tailMask);
          const headSquishDown = (1 - smoothstep(16.0, 23.0, ny)) * 0.75 * kFat;
          sy = ny - headSquishDown - bellyDrape * 2.1 * kFat;
        }
      } else if (pose === 'sleep') {
        // Native cat_sleep@2x.png (44x36):
        //   Head + ears + crescent eyes: x=3..22.5, y=9..29
        //   Signature white neck breathing line: x=22.5..24.5
        //   Curled back & rump & tail: x=24.5..40.5, y=12..32.5
        const splitX = 23.2;

        if (kSlim > 0) {
          // Lv.1 小奶猫: compact cozy curled furball, head stays cute & recognizable
          const headScale = 1 - 0.08 * kSlim;
          const bodyScaleX = 1 - 0.22 * kSlim;
          const bodyScaleY = 1 - 0.16 * kSlim;
          const isBody = smoothstep(splitX - 2.0, splitX + 1.5, nx);

          const scaleX = headScale * (1 - isBody) + bodyScaleX * isBody;
          const scaleY = headScale * (1 - isBody) + bodyScaleY * isBody;
          sx = splitX + (nx - splitX) / scaleX;
          sy = GROUND_Y + (ny - GROUND_Y) / scaleY;
        } else if (kFat > 0) {
          // Lv.3 糯米大猫球: keep head/ears/eyes/white neck crease sharp,
          // puff the curled body & rump generously upward & rightward into a plush breathing loaf!
          const isBody = smoothstep(splitX - 1.2, splitX + 2.4, nx);
          const cheekPuff =
            (1 - isBody) * smoothstep(18.0, 26.0, ny) * (1 - smoothstep(28.0, 31.5, ny));

          // Body swells +30% wider to the right and +22% taller upward (plus gentle breathing!)
          const bodyScaleX = 1 + 0.30 * kFat;
          const headScaleX = 1 + 0.07 * kFat * cheekPuff;
          const scaleX = headScaleX * (1 - isBody) + bodyScaleX * isBody;
          sx = splitX + (nx - splitX) / scaleX;

          const archLift = isBody * (1 - smoothstep(25.0, 32.0, ny));
          const bodyScaleY = 1 + (0.21 * kFat + sleepBreath * 0.04) * archLift;
          sy = GROUND_Y + (ny - GROUND_Y) / bodyScaleY - sleepBreath * archLift * 0.8;
        }
      } else if (pose === 'run') {
        // Native cat_run_0..5@2x.png (48x36):
        //   Tail: x=3..14 | Torso/belly: x=14..32, y=14..27 | Head+eye+ears: x=28..42, y=6..21
        //   Legs/paws: y=24..32.5
        const headAnchorX = 34.5;

        if (kSlim > 0) {
          // Lv.1 小奶猫: big expressive head, shorter nimble torso & cute springy legs
          const headMask = smoothstep(26.5, 31.5, nx) * (1 - smoothstep(21.0, 26.0, ny));
          const bodyCompactX = 1 - 0.18 * kSlim * (1 - headMask * 0.72);
          sx = headAnchorX + (nx - headAnchorX) / bodyCompactX;

          // Keep head tall/cute while making overall height ~13% more petite (feet stay on ground)
          const petScaleY = 1 - 0.13 * kSlim * (1 - headMask * 0.45);
          sy = GROUND_Y + (ny - GROUND_Y) / petScaleY;
        } else if (kFat > 0) {
          // Lv.3 糯米大猫球: keep ears & face crisp (x >= 29, y <= 19);
          // plump the mid-torso into a round hanging chubby belly + slightly shorter stubby legs!
          const torsoXMask = smoothstep(11.5, 18.5, nx) * (1 - smoothstep(28.5, 34.5, nx));
          const tailMask = 1 - smoothstep(10.0, 15.0, nx);
          const headHold = smoothstep(28.0, 32.5, nx) * (1 - smoothstep(16.0, 21.5, ny));

          // Plump torso slightly wider and push tail back -2.5px so rump has breathing room
          const torsoWiden = 1 + 0.16 * kFat * torsoXMask * (1 - headHold);
          const midX = 24.5;
          let mappedX = midX + (nx - midX) / torsoWiden;
          if (tailMask > 0.001) {
            mappedX += 2.2 * kFat * tailMask;
          }
          sx = mappedX;

          // Belly bulge: pull lower-mid torso downward & upper back slightly higher (round torpedo!)
          // while compressing lower leg zone (y=26..32.5) into adorable stubby short legs!
          const backArch = torsoXMask * smoothstep(10.0, 17.0, ny) * (1 - smoothstep(18.0, 23.0, ny));
          const bellyDrop = torsoXMask * smoothstep(18.5, 25.5, ny) * (1 - smoothstep(28.5, 32.2, ny));
          sy = ny + backArch * 1.45 * kFat - bellyDrop * 3.1 * kFat;
        }
      } else {
        // Stretch pose (56x36): gentle ground-anchored sculpting so stretch matches sit & sleep
        const centerX = origW; // ~28 in @2x
        if (kSlim > 0) {
          sx = centerX + (nx - centerX) / (1 - 0.14 * kSlim);
          sy = GROUND_Y + (ny - GROUND_Y) / (1 - 0.12 * kSlim);
        } else if (kFat > 0) {
          const midBell = smoothstep(14.0, 24.0, ny) * (1 - 0.35 * smoothstep(28.5, 32.5, ny));
          const hScale = 1 + 0.22 * kFat * midBell;
          sx = centerX + (nx - centerX) / hScale;
          sy = ny - midBell * 1.35 * kFat;
        }
      }

      samplePremulBilinear(srcData, sw, sh, sx + ox, sy, dst, (dy * dw + dx) * 4);
    }
  }

  dctx.putImageData(outImg, 0, 0);

  return {
    canvas: warpOutBuf,
    logicalW: dw / 2,
    logicalH: dh / 2,
    extraLeftPt: extraLeftPx / 2,
  };
}

/**
 * Renders a soft @2x hand-inked translucent sweat drop for Lv.3 糯米大猫球
 * when earnestly waddling after the toy — matches the fuzzy @2x sprite grain.
 */
export function drawSoftSweatDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  cgY: number,
  dark: boolean,
  time: number
): void {
  const cycle = (time * 1.35) % 1.0;
  // Gentle appear -> slide slightly down -> fade out
  const alpha =
    cycle < 0.2
      ? cycle / 0.2
      : cycle > 0.72
        ? (1 - cycle) / 0.28
        : 1.0;
  if (alpha <= 0.02) return;

  const dropOffset = cycle * 2.1;
  const bufW = 12; // 6pt @2x
  const bufH = 14; // 7pt @2x
  sweat2xBuf = ensureCanvas(sweat2xBuf, bufW, bufH);
  const sctx = sweat2xBuf.getContext('2d');
  if (!sctx) return;

  sctx.clearRect(0, 0, bufW, bufH);
  sctx.save();
  sctx.filter = 'blur(0.32px)';
  sctx.scale(2, 2);
  sctx.translate(3.0, 3.5);

  // Cute teardrop silhouette
  sctx.fillStyle = dark ? '#7dd3fc' : '#0284c7';
  sctx.beginPath();
  sctx.moveTo(0, -2.1);
  sctx.bezierCurveTo(1.15, -0.35, 1.5, 0.75, 1.15, 1.55);
  sctx.arc(0, 1.1, 1.22, 0.25, Math.PI - 0.25, false);
  sctx.bezierCurveTo(-1.5, 0.75, -1.15, -0.35, 0, -2.1);
  sctx.closePath();
  sctx.fill();

  // Tiny soft highlight speck inside teardrop
  sctx.fillStyle = dark ? 'rgba(240, 249, 255, 0.9)' : 'rgba(224, 242, 254, 0.92)';
  sctx.beginPath();
  sctx.arc(-0.35, 0.85, 0.35, 0, Math.PI * 2);
  sctx.fill();

  sctx.filter = 'none';
  sctx.restore();

  const drawX = x - 3.0;
  const drawY = 18 - (cgY - dropOffset) - 3.5;

  ctx.save();
  ctx.globalAlpha *= alpha * 0.92;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sweat2xBuf, drawX, drawY, 6.0, 7.0);
  ctx.restore();
}
