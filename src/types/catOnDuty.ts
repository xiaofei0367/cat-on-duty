export const APP_VERSION = '5.3.1';

export type ToyType =
  | 'yarn'
  | 'fish'
  | 'butterfly'
  | 'laser'
  | 'paperplane';

export interface ToyMeta {
  id: ToyType;
  name: string;
  shortName: string;
  englishName: string;
}

export const TOY_CATALOG: readonly ToyMeta[] = [
  { id: 'yarn', name: '毛线球', shortName: '毛线球', englishName: 'Yarn' },
  { id: 'fish', name: '小鱼干', shortName: '小鱼干', englishName: 'Fish' },
  { id: 'butterfly', name: '蝴蝶', shortName: '蝴蝶', englishName: 'Butterfly' },
  { id: 'laser', name: '激光绿点', shortName: '激光绿点', englishName: 'Green Laser' },
  { id: 'paperplane', name: '纸飞机', shortName: '纸飞机', englishName: 'Paper Plane' },
] as const;

export function normalizeToy(raw: unknown): ToyType {
  if (typeof raw === 'string') {
    const found = TOY_CATALOG.find((item) => item.id === raw);
    if (found) return found.id;
  }
  return 'yarn';
}

export function getToyMeta(toy: ToyType): ToyMeta {
  return TOY_CATALOG.find((item) => item.id === toy) ?? TOY_CATALOG[0];
}

export type CatState = 'busy' | 'stretchToSit' | 'idle' | 'stretchToSleep' | 'sleep';
export type StretchMode = 'fromRun' | 'sit' | 'sleep' | 'fromSleep';
export type TailType = 'toolRunning' | 'justSent' | 'msgDone' | 'none';
export type DemoMode = 'auto' | 'busy' | 'idle' | 'sleep';
export type MenuBarTheme = 'dark' | 'light';
export type PlatformPreview = 'macos' | 'windows';
export type WinWidgetScale = 1 | 1.5 | 2;
export type SleepAfterSec = 15 | 60 | 180 | 300;

export type PetStage = 1 | 2 | 3;
export type StageModeSelection = 'auto' | PetStage;
export type PetBreedId = 'classic' | 'tuxedo' | 'calico';

export interface PetBreedMeta {
  id: PetBreedId;
  name: string;
  tagline: string;
  swatchPrimary: string;
  swatchSecondary: string;
  swatchAccent: string;
}

export interface PetStageMeta {
  stage: PetStage;
  title: string;
  minTokens: number;
  maxTokens: number | null;
  sampleTokens: number;
  rangeLabel: string;
  summary: string;
  quirk: string;
}

export interface PetProfileState {
  schemaVersion: 2;
  petName: string;
  breed: PetBreedId;
  growthEnabled: boolean;
  manualStage: PetStage;
  todayTokens: number;
  totalTokensAllTime: number;
  todayDate: string;
  totalActiveSec: number;
  totalIdleSec: number;
  unlockedStages: PetStage[];
  lastUpdatedAt: number;
}

export interface PetBodyMorph {
  /** Normalized body curve: -1 (Lv.1 小奶猫), 0 (Lv.2 标准成年猫), 1 (Lv.3 糯米大猫球) */
  chubFactor: number;
  stage: PetStage;
  breed: PetBreedId;
  /** Running animation cadence multiplier (Lv.1 1.18x, Lv.2 1.0x, Lv.3 0.62x) */
  runSpeedScale: number;
  /** Sweat drop disabled in finalized v5.3.0 art */
  showSweatDrop: boolean;
  /** Gentle tummy/back breathing pulse amplitude */
  breathAmplitude: number;
  /** Extra horizontal canvas width (pt) needed for Lv.3 round silhouette */
  extraWidthPt: number;
}

export interface PetDerivedStatus {
  stage: PetStage;
  stageMeta: PetStageMeta;
  breedMeta: PetBreedMeta;
  morph: PetBodyMorph;
  moodLine: string;
  activeTodayTokens: number;
  nextStageTokens: number | null;
  tokensToNextStage: number | null;
  progressToNext: number;
  overallProgress: number;
}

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
export const STRETCH_DURATION_SEC = 3.0;
export const DEFAULT_SLEEP_AFTER_SEC: SleepAfterSec = 180;

/** Daily Token-as-Cat-Food evolution thresholds (local 00:00 natural-day reset) */
export const PET_STAGE2_TOKENS = 20_000_000;
export const PET_STAGE3_TOKENS = 100_000_000;
export const PET_SLIDER_MAX_TOKENS = 140_000_000;
export const PET_DEFAULT_NAME = '小煤球';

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
  tokensInLog: number;
}

export interface VerificationSample {
  filename: string;
  label: string;
  dark: boolean;
  dataUrl: string;
  width: number;
  height: number;
}
