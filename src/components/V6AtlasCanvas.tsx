import React, { useEffect, useRef } from 'react';
import { BAR_H, PetBreedId, PetStage, ToyType } from '../types/catOnDuty';
import {
  loadV6AtlasBank,
  renderV6AtlasFrame,
  V6AtlasBank,
  v6CanvasWidth,
  V6PoseId,
  v6RunSpeedScale,
} from '../engine/v6AtlasRenderer';

interface V6AtlasCanvasProps {
  stage: PetStage;
  pose: V6PoseId;
  breed: PetBreedId;
  toy: ToyType;
  dark: boolean;
  zoom?: number;
  className?: string;
}

export const V6AtlasCanvas: React.FC<V6AtlasCanvasProps> = ({
  stage,
  pose,
  breed,
  toy,
  dark,
  zoom = 1,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logicalW = v6CanvasWidth(pose, stage);
  // Backing scale >= 4 so @4x artist sprites stay razor sharp at both 1:1 and 4x magnification
  const backingScale = Math.max(4, Math.ceil(zoom * 2));

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let bank: V6AtlasBank | null = null;
    let lastTs = performance.now();
    let accumulator = 0;
    let elapsed = 0;
    let runTick = 0;
    let runFrame = 0;
    const stepMs = 1000 / 60;
    const speedScale = v6RunSpeedScale(stage);

    loadV6AtlasBank().then((loaded) => {
      if (!cancelled) bank = loaded;
    });

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      accumulator += dt;

      while (accumulator >= stepMs) {
        accumulator -= stepMs;
        if (pose === 'busy') {
          elapsed += (1 / 60) * speedScale;
          runTick += speedScale;
          if (runTick >= 5.5) {
            runTick -= 5.5;
            runFrame = (runFrame + 1) % 6;
          }
        } else {
          elapsed += 1 / 60;
        }
      }

      const canvas = canvasRef.current;
      if (canvas && bank) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderV6AtlasFrame(ctx, bank, backingScale, {
            stage,
            pose,
            breed,
            toy,
            dark,
            time: elapsed,
            runFrame,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [stage, pose, breed, toy, dark, backingScale]);

  return (
    <canvas
      ref={canvasRef}
      width={logicalW * backingScale}
      height={BAR_H * backingScale}
      style={{
        width: `${logicalW * zoom}px`,
        height: `${BAR_H * zoom}px`,
      }}
      className={`block select-none ${className}`}
    />
  );
};
