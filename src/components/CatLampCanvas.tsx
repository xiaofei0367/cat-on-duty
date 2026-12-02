import React, { useEffect, useRef } from 'react';
import {
  BAR_H,
  CatState,
  PetBodyMorph,
  PetBreedId,
  PetStage,
  STRETCH_DURATION_SEC,
  StretchMode,
  ToyType,
} from '../types/catOnDuty';
import {
  loadV6AtlasBank,
  renderV6AtlasFrame,
  V6AtlasBank,
  v6CanvasWidth,
  v6RunSpeedScale,
  v6WidthForCatState,
} from '../engine/v6AtlasRenderer';
import { AnimationClock } from '../hooks/useCatStateMachine';

interface CatLampCanvasProps {
  state: CatState;
  stretchMode?: StretchMode;
  toy: ToyType;
  dark: boolean;
  zoom?: number;
  morph?: PetBodyMorph;
  calmCountdown?: number | null;
  loopStretchMode?: StretchMode;
  sharedClockRef?: React.MutableRefObject<AnimationClock>;
  onStretchFinish?: (completed: 'stretchToSit' | 'stretchToSleep') => void;
  className?: string;
}

export const CatLampCanvas: React.FC<CatLampCanvasProps> = ({
  state,
  toy,
  dark,
  zoom = 1,
  morph,
  calmCountdown = null,
  loopStretchMode,
  sharedClockRef,
  onStretchFinish,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stretchFinishedRef = useRef<boolean>(false);
  const calmCountdownRef = useRef<number | null>(calmCountdown);
  calmCountdownRef.current = calmCountdown;
  const morphRef = useRef<PetBodyMorph | undefined>(morph);
  morphRef.current = morph;
  const busySettleRef = useRef<number>(0);

  const localClockRef = useRef<AnimationClock>({
    chaseTime: 0,
    chaseFrame: 0,
    chaseTick: 0,
    idleTime: 0,
    stretchTime: 0,
    sleepTime: 0,
  });

  const stage: PetStage = morph?.stage ?? 2;
  const logicalW = loopStretchMode
    ? v6CanvasWidth('stretch', stage)
    : v6WidthForCatState(state, stage);
  // Crisp @4x backing store even at 1:1 widget scale
  const backingScale = Math.max(4, Math.ceil(zoom * 2));

  useEffect(() => {
    stretchFinishedRef.current = false;
    if (state !== 'busy') {
      busySettleRef.current = 0;
    }
  }, [state, loopStretchMode]);

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let bank: V6AtlasBank | null = null;
    let lastTs = performance.now();
    let accumulator = 0;
    const stepMs = 1000 / 60;

    loadV6AtlasBank().then((loaded) => {
      if (!cancelled) bank = loaded;
    });

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      accumulator += dt;

      const clock = sharedClockRef ? sharedClockRef.current : localClockRef.current;
      const currentMorph = morphRef.current;
      const currentStage: PetStage = currentMorph?.stage ?? 2;
      const currentBreed: PetBreedId = currentMorph?.breed ?? 'classic';
      const cadenceScale = v6RunSpeedScale(currentStage);

      // Fixed 60fps step simulation
      while (accumulator >= stepMs) {
        accumulator -= stepMs;
        if (loopStretchMode) {
          clock.stretchTime = (clock.stretchTime + 1.0 / 60.0) % STRETCH_DURATION_SEC;
        } else {
          switch (state) {
            case 'busy': {
              const cc = calmCountdownRef.current;
              const settleWindow = 0.65;
              const targetSettle =
                cc !== null && cc <= settleWindow
                  ? Math.max(0, Math.min(1, (settleWindow - cc) / settleWindow))
                  : 0;
              busySettleRef.current += (targetSettle - busySettleRef.current) * 0.16;
              if (targetSettle === 0 && busySettleRef.current < 0.004) {
                busySettleRef.current = 0;
              }
              const speedFactor = (1 - busySettleRef.current * 0.72) * cadenceScale;
              clock.chaseTime += (1.0 / 60.0) * speedFactor;
              clock.chaseTick += speedFactor;
              if (clock.chaseTick >= 5) {
                clock.chaseTick -= 5;
                clock.chaseFrame = (clock.chaseFrame + 1) % 6;
              }
              break;
            }
            case 'stretchToSit':
            case 'stretchToSleep':
              clock.stretchTime += 1.0 / 60.0;
              if (clock.stretchTime >= STRETCH_DURATION_SEC && !stretchFinishedRef.current) {
                stretchFinishedRef.current = true;
                onStretchFinish?.(state);
              }
              break;
            case 'idle':
              clock.idleTime += 1.0 / 60.0;
              break;
            case 'sleep':
              clock.sleepTime += 1.0 / 60.0;
              break;
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas && bank) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          if (loopStretchMode) {
            renderV6AtlasFrame(ctx, bank, backingScale, {
              stage: currentStage,
              pose: 'stretch',
              breed: currentBreed,
              toy,
              dark,
              time: clock.stretchTime,
              runFrame: 0,
              stretchProgress: clock.stretchTime / STRETCH_DURATION_SEC,
            });
          } else {
            switch (state) {
              case 'busy':
                renderV6AtlasFrame(ctx, bank, backingScale, {
                  stage: currentStage,
                  pose: 'busy',
                  breed: currentBreed,
                  toy,
                  dark,
                  time: clock.chaseTime,
                  runFrame: clock.chaseFrame,
                  settle: busySettleRef.current,
                });
                break;
              case 'stretchToSit':
              case 'stretchToSleep': {
                const clampedT = Math.min(clock.stretchTime, STRETCH_DURATION_SEC);
                renderV6AtlasFrame(ctx, bank, backingScale, {
                  stage: currentStage,
                  pose: 'stretch',
                  breed: currentBreed,
                  toy,
                  dark,
                  time: clampedT,
                  runFrame: 0,
                  stretchProgress: clampedT / STRETCH_DURATION_SEC,
                });
                break;
              }
              case 'idle':
                renderV6AtlasFrame(ctx, bank, backingScale, {
                  stage: currentStage,
                  pose: 'idle',
                  breed: currentBreed,
                  toy,
                  dark,
                  time: clock.idleTime,
                  runFrame: 0,
                });
                break;
              case 'sleep':
                renderV6AtlasFrame(ctx, bank, backingScale, {
                  stage: currentStage,
                  pose: 'sleep',
                  breed: currentBreed,
                  toy,
                  dark,
                  time: clock.sleepTime,
                  runFrame: 0,
                });
                break;
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [
    state,
    toy,
    dark,
    backingScale,
    loopStretchMode,
    sharedClockRef,
    onStretchFinish,
  ]);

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
