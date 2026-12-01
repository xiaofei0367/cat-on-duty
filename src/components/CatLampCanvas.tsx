import React, { useEffect, useRef } from 'react';
import {
  BAR_H,
  CatState,
  PetBodyMorph,
  STRETCH_DURATION_SEC,
  STRETCH_W,
  StretchMode,
  ToyType,
} from '../types/catOnDuty';
import {
  loadSpriteBank,
  renderChaseFrame,
  renderSittingFrame,
  renderSleepingFrame,
  renderStretchingFrame,
  SpriteBank,
  widthForState,
} from '../engine/catRenderer';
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
  stretchMode,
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

  const logicalW = loopStretchMode
    ? STRETCH_W + (morph?.extraWidthPt ?? 0)
    : widthForState(state, morph);
  const backingScale = Math.max(2, zoom * 2);

  useEffect(() => {
    stretchFinishedRef.current = false;
    if (state !== 'busy') {
      busySettleRef.current = 0;
    }
  }, [state, loopStretchMode]);

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let bank: SpriteBank | null = null;
    let lastTs = performance.now();
    let accumulator = 0;
    const stepMs = 1000 / 60;

    loadSpriteBank().then((loaded) => {
      if (!cancelled) bank = loaded;
    });

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      accumulator += dt;

      const clock = sharedClockRef ? sharedClockRef.current : localClockRef.current;
      const currentMorph = morphRef.current;
      const cadenceScale = currentMorph?.runSpeedScale ?? 1.0;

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
              // Smoothly ramp settle at 60fps (never steps at 250ms poll rate)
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
            renderStretchingFrame(
              ctx,
              bank,
              backingScale,
              dark,
              toy,
              clock.stretchTime,
              loopStretchMode,
              1.0,
              currentMorph
            );
          } else {
            switch (state) {
              case 'busy':
                renderChaseFrame(
                  ctx,
                  bank,
                  backingScale,
                  dark,
                  toy,
                  clock.chaseTime,
                  clock.chaseFrame,
                  busySettleRef.current,
                  currentMorph
                );
                break;
              case 'stretchToSit':
              case 'stretchToSleep': {
                const mode: StretchMode =
                  stretchMode ?? (state === 'stretchToSleep' ? 'sleep' : 'fromRun');
                const clampedT = Math.min(clock.stretchTime, STRETCH_DURATION_SEC);
                renderStretchingFrame(
                  ctx,
                  bank,
                  backingScale,
                  dark,
                  toy,
                  clampedT,
                  mode,
                  1.0,
                  currentMorph
                );
                break;
              }
              case 'idle': {
                const blinkPhase = clock.idleTime % 3.2;
                const isBlinking = blinkPhase > 2.98;
                renderSittingFrame(
                  ctx,
                  bank,
                  backingScale,
                  dark,
                  toy,
                  isBlinking,
                  1.0,
                  currentMorph,
                  clock.idleTime
                );
                break;
              }
              case 'sleep':
                renderSleepingFrame(
                  ctx,
                  bank,
                  backingScale,
                  dark,
                  toy,
                  clock.sleepTime,
                  currentMorph
                );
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
    stretchMode,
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
      className={`block select-none ${zoom >= 3 ? 'pixel-crisp' : ''} ${className}`}
    />
  );
};
