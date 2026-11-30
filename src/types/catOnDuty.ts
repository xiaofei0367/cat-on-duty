export const APP_VERSION = '5.1';

export type ToyType = 'yarn' | 'fish';
export type CatState = 'busy' | 'stretchToSit' | 'idle' | 'stretchToSleep' | 'sleep';
export type StretchMode = 'fromRun' | 'sit' | 'sleep' | 'fromSleep';
export type TailType = 'toolRunning' | 'justSent' | 'msgDone' | 'none';
export type DemoMode = 'auto' | 'busy' | 'idle' | 'sleep';
export type MenuBarTheme = 'dark' | 'light';
export type PlatformPreview = 'macos' | 'windows';
export type WinWidgetScale = 1 | 1.5 | 2;
export type SleepAfterSec = 15 | 60 | 180 | 300;

export interface WinWidgetConfig {
  xRatio: number;
  yRatio: number;
  scale: WinWidgetScale;
  glassBackdrop: boolean;
  pinned: boolean;
}

export const BAR_H = 18;
export const BUSY_W = 56;
export const IDLE_W = 38;
export const STRETCH_W = 38;
export const SLEEP_W = 38;

export const DEFAULT_CALM_AFTER_SEC = 4.0;
export const STRETCH_DURATION_SEC = 2.6;
export const DEFAULT_SLEEP_AFTER_SEC: SleepAfterSec = 180;

export interface StretchSpriteExport {
  filename: string;
  label: string;
  phase: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface ParsedTailResult {
  tailType: TailType;
  matchedLine: string | null;
  matchedRecord: Record<string, unknown> | null;
  totalLines: number;
  validJsonLines: number;
}

export interface VerificationSample {
  filename: string;
  label: string;
  dark: boolean;
  dataUrl: string;
  width: number;
  height: number;
}
