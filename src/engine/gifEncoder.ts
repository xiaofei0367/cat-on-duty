/**
 * Lightweight, zero-dependency GIF89a encoder with a UI-tuned 256-color palette
 * and fast RGB555 lookup quantization for crisp macOS menu bar animations.
 */

export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  delayCs: number; // Delay in centiseconds (1/100s), e.g. 5 = 50ms (20fps)
}

function buildPalette(): Uint8Array {
  const colors: Array<[number, number, number]> = [];

  // 1. Exact UI & brand colors first (indices 0..15)
  const pinned: Array<[number, number, number]> = [
    [17, 18, 21],     // #111215 app bg
    [30, 30, 30],     // #1e1e1e dark menu bar
    [24, 24, 26],     // #18181a dark card
    [245, 245, 245],  // #f5f5f5 light menu bar
    [233, 237, 242],  // #e9edf2 light surface
    [245, 247, 250],  // #f5f7fa dark-mode cat white
    [28, 28, 31],     // #1c1c1f light-mode cat black
    [48, 209, 89],    // #30d159 dark-mode green dot
    [33, 181, 69],    // #21b545 light-mode green dot
    [255, 214, 10],   // #ffd60a dark-mode yellow dot
    [237, 176, 0],    // #edb000 light-mode yellow dot
    [56, 189, 248],   // #38bdf8 sky accent
    [52, 211, 153],   // #34d399 emerald accent
    [255, 255, 255],  // pure white
    [0, 0, 0],        // pure black
    [161, 161, 170],  // zinc-400 text
  ];
  for (const c of pinned) colors.push(c);

  // 2. 6x6x6 RGB cube (216 colors -> indices 16..231)
  const steps = [0, 51, 102, 153, 204, 255];
  for (const r of steps) {
    for (const g of steps) {
      for (const b of steps) {
        colors.push([r, g, b]);
      }
    }
  }

  // 3. 24 fine grayscale levels (indices 232..255) for ultra-clean anti-aliased sprites
  for (let i = 0; i < 24; i++) {
    const v = Math.round(((i + 1) / 25) * 255);
    colors.push([v, v, v]);
  }

  const palette = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    palette[i * 3] = colors[i][0];
    palette[i * 3 + 1] = colors[i][1];
    palette[i * 3 + 2] = colors[i][2];
  }
  return palette;
}

let cachedPalette: Uint8Array | null = null;
let cachedLut555: Uint8Array | null = null;

function getPaletteAndLut(): { palette: Uint8Array; lut: Uint8Array } {
  if (cachedPalette && cachedLut555) {
    return { palette: cachedPalette, lut: cachedLut555 };
  }
  const palette = buildPalette();
  const lut = new Uint8Array(32768);

  for (let r5 = 0; r5 < 32; r5++) {
    const r = (r5 << 3) | (r5 >> 2);
    for (let g5 = 0; g5 < 32; g5++) {
      const g = (g5 << 3) | (g5 >> 2);
      for (let b5 = 0; b5 < 32; b5++) {
        const b = (b5 << 3) | (b5 >> 2);
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < 256; i++) {
          const dr = r - palette[i * 3];
          const dg = g - palette[i * 3 + 1];
          const db = b - palette[i * 3 + 2];
          const dist = dr * dr + dg * dg + db * db;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
            if (dist === 0) break;
          }
        }
        lut[(r5 << 10) | (g5 << 5) | b5] = bestIdx;
      }
    }
  }

  cachedPalette = palette;
  cachedLut555 = lut;
  return { palette, lut };
}

function quantizeFrame(rgba: Uint8ClampedArray, lut: Uint8Array): Uint8Array {
  const pixelCount = rgba.length >> 2;
  const indices = new Uint8Array(pixelCount);
  for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
    const key = ((rgba[p] >> 3) << 10) | ((rgba[p + 1] >> 3) << 5) | (rgba[p + 2] >> 3);
    indices[i] = lut[key];
  }
  return indices;
}

function lzwEncode(indices: Uint8Array): Uint8Array {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize; // 256
  const eoiCode = clearCode + 1;      // 257

  const out: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const writeBits = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  const HASH_SIZE = 8192;
  const hashKeys = new Int32Array(HASH_SIZE);
  const hashVals = new Uint16Array(HASH_SIZE);

  let codeSize = minCodeSize + 1; // 9
  let nextCode = eoiCode + 1;     // 258

  const resetTable = () => {
    hashKeys.fill(-1);
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  resetTable();
  writeBits(clearCode, codeSize);

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    let slot = ((prefix << 4) ^ k) & (HASH_SIZE - 1);
    let found = -1;

    while (hashKeys[slot] !== -1) {
      if (hashKeys[slot] === key) {
        found = hashVals[slot];
        break;
      }
      slot = (slot + 1) & (HASH_SIZE - 1);
    }

    if (found !== -1) {
      prefix = found;
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        hashKeys[slot] = key;
        hashVals[slot] = nextCode;
        nextCode++;
        if (nextCode === 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeBits(clearCode, codeSize);
        resetTable();
      }
      prefix = k;
    }
  }

  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);
  if (bitCount > 0) {
    out.push(bitBuf & 0xff);
  }

  return new Uint8Array(out);
}

export function encodeGif(
  width: number,
  height: number,
  frames: GifFrameInput[]
): Blob {
  const { palette, lut } = getPaletteAndLut();
  const bytes: number[] = [];

  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // Header
  pushStr('GIF89a');

  // Logical Screen Descriptor
  pushU16(width);
  pushU16(height);
  bytes.push(0xf7, 0x00, 0x00);

  // Global Color Table (256 * 3)
  for (let i = 0; i < palette.length; i++) {
    bytes.push(palette[i]);
  }

  // Netscape 2.0 infinite loop extension
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  for (const frame of frames) {
    const indices = quantizeFrame(frame.rgba, lut);
    const lzwData = lzwEncode(indices);

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(Math.max(2, Math.round(frame.delayCs)));
    bytes.push(0x00, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x00);

    // Image Data sub-blocks
    bytes.push(0x08); // minCodeSize = 8
    for (let offset = 0; offset < lzwData.length; offset += 255) {
      const len = Math.min(255, lzwData.length - offset);
      bytes.push(len);
      for (let j = 0; j < len; j++) {
        bytes.push(lzwData[offset + j]);
      }
    }
    bytes.push(0x00);
  }

  // GIF Trailer
  bytes.push(0x3b);

  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}
