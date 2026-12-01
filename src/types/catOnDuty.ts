export const APP_VERSION = '5.2.2';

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
export type PetBreedId = 'classic' | 'ragdoll' | 'tuxedo' | 'orange' | 'calico' | 'siamese';
export type PetWeightTrend = 'slimming' | 'gaining' | 'steady';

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
  minKg: number;
  maxKg: number;
  sampleKg: number;
  summary: string;
  quirk: string;
}

export interface PetProfileState {
  schemaVersion: 1;
  petName: string;
  breed: PetBreedId;
  weightKg: number;
  growthEnabled: boolean;
  totalTokensBurned: number;
  todayTokensBurned: number;
  todayDate: string;
  totalActiveSec: number;
  totalIdleSec: number;
  minWeightKg: number;
  maxWeightKg: number;
  unlockedStages: PetStage[];
  lastUpdatedAt: number;
}

export interface PetBodyMorph {
  /** Normalized body curve: -1..0 (Lv.1 小奶猫), 0 (Lv.2 标准形态), 0..1 (Lv.3 糯米大猫球) */
  chubFactor: number;
  stage: PetStage;
  breed: PetBreedId;
  /** Running animation cadence multiplier (Lv.1 brisk 1.12x, Lv.2 1.0x, Lv.3 0.85x) */
  runSpeedScale: number;
  /** Comical effort sweat drop when Lv.3 糯米大猫球 runs to burn calories */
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
  trend: PetWeightTrend;
  morph: PetBodyMorph;
  moodLine: string;
  nextSlimKg: number | null;
  nextGainKg: number | null;
  progressInRange: number;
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

export const PET_MIN_WEIGHT_KG = 3.0;
export const PET_DEFAULT_WEIGHT_KG = 4.2;
export const PET_MAX_WEIGHT_KG = 9.0;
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
}

export interface VerificationSample {
  filename: string;
  label: string;
  dark: boolean;
  dataUrl: string;
  width: number;
  height: number;
}
