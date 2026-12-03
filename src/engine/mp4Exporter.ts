import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { MenuBarTheme, PetBodyMorph, ToyType } from '../types/catOnDuty';
import { V6AtlasBank } from './v6AtlasRenderer';
import {
  PromoSceneStyle,
  renderMenuBarPromoFrame,
  TOTAL_STORYBOARD_SEC,
  WinWidgetRenderOptions,
} from './menuBarPromoRenderer';

const H264_CODEC_CANDIDATES = [
  'avc1.4d002a', // Main Profile Level 4.2
  'avc1.640028', // High Profile Level 4.0
  'avc1.420028', // Baseline Profile Level 4.0
  'avc1.42001f', // Baseline Profile Level 3.1
];

export async function isWebCodecsMp4Supported(
  width: number,
  height: number
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const evenW = width % 2 === 0 ? width : width + 1;
  const evenH = height % 2 === 0 ? height : height + 1;

  for (const codec of H264_CODEC_CANDIDATES) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width: evenW,
        height: evenH,
        bitrate: 4_500_000,
        framerate: 30,
      });
      if (support.supported) {
        return codec;
      }
    } catch {
      // Try next codec profile
    }
  }
  return null;
}

export async function generateMenuBarMp4(
  bank: V6AtlasBank,
  options: {
    width: number;
    height: number;
    style: PromoSceneStyle;
    theme: MenuBarTheme;
    toy: ToyType;
    winWidget?: WinWidgetRenderOptions;
    morph?: PetBodyMorph;
    petName?: string;
    onProgress?: (pct: number) => void;
  }
): Promise<Blob> {
  const width = options.width % 2 === 0 ? options.width : options.width + 1;
  const height = options.height % 2 === 0 ? options.height : options.height + 1;
  const codec = await isWebCodecsMp4Supported(width, height);
  if (!codec) {
    throw new Error('WEBCODECS_UNSUPPORTED');
  }

  const fps = 30;
  const totalFrames = Math.round(TOTAL_STORYBOARD_SEC * fps);
  const frameDurationUs = Math.round(1_000_000 / fps);

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec,
    width,
    height,
    bitrate: 4_500_000,
    framerate: fps,
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  for (let i = 0; i < totalFrames; i++) {
    if (encodeError) throw encodeError;

    const t = i / fps;
    renderMenuBarPromoFrame(ctx, bank, width, height, t, {
      style: options.style,
      theme: options.theme,
      toy: options.toy,
      winWidget: options.winWidget,
      morph: options.morph,
      petName: options.petName,
    });

    const timestampUs = i * frameDurationUs;
    const frame = new VideoFrame(canvas, {
      timestamp: timestampUs,
      duration: frameDurationUs,
    });

    encoder.encode(frame, { keyFrame: i % 30 === 0 });
    frame.close();

    // Yield periodically to keep UI responsive and prevent encoder queue saturation
    if (i % 8 === 0) {
      options.onProgress?.(Math.round(((i + 1) / totalFrames) * 90));
      if (encoder.encodeQueueSize > 12) {
        await encoder.flush();
      } else {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) throw encodeError;

  muxer.finalize();
  options.onProgress?.(100);

  return new Blob([target.buffer], { type: 'video/mp4' });
}
