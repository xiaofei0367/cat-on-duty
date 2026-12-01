import {
  CatState,
  PET_DEFAULT_NAME,
  PET_DEFAULT_WEIGHT_KG,
  PET_MAX_WEIGHT_KG,
  PET_MIN_WEIGHT_KG,
  PetBodyMorph,
  PetBreedId,
  PetBreedMeta,
  PetDerivedStatus,
  PetProfileState,
  PetStage,
  PetStageMeta,
  PetWeightTrend,
} from '../types/catOnDuty';

export const STORAGE_PET_PROFILE_KEY = 'cat_on_duty_pet_profile_v6';

/** Burn ~0.12 kg per 10,000 tokens consumed while agent is working */
const KG_LOSS_PER_10K_TOKENS = 0.12;
/** Additional gentle cardio burn while actively running even between token reports */
const ACTIVE_CARDIO_KG_PER_HOUR = 0.06;
/** Gentle weight gain while sitting idle watching the toy */
const IDLE_GAIN_KG_PER_HOUR = 0.03;
/** Faster weight gain while curled up napping */
const SLEEP_GAIN_KG_PER_HOUR = 0.08;
/** Offline catch-up rate when app was closed */
const OFFLINE_GAIN_KG_PER_HOUR = 0.04;
/** Cap single offline gap gain so returning after a vacation stays playful */
const MAX_OFFLINE_GAIN_KG = 1.2;

export const PET_BREEDS: readonly PetBreedMeta[] = [
  {
    id: 'classic',
    name: '经典剪影',
    tagline: '100% 原版手绘单色剪影，用作配色打磨的基准对照',
    swatchPrimary: '#F5F7FA',
    swatchSecondary: '#1C1C1F',
    swatchAccent: '#94A3B8',
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    tagline: '黑丝绒礼服 + 八字白开脸、白围兜、小白袜与暖金眼睛',
    swatchPrimary: '#1D202A',
    swatchSecondary: '#F8FAFC',
    swatchAccent: '#FCE074',
  },
  {
    id: 'orange',
    name: '大橘',
    tagline: '暖阳橘金毛色 + 奶油白围兜白袜、淡焦糖虎斑与深棕眼睛',
    swatchPrimary: '#E98A37',
    swatchSecondary: '#FFF4E2',
    swatchAccent: '#B04C12',
  },
  {
    id: 'calico',
    name: '三花',
    tagline: '奶白底毛 + 橘金与墨黑不对称双耳花斑、樱花粉鼻与琥珀深眸',
    swatchPrimary: '#FFFDF9',
    swatchSecondary: '#E58335',
    swatchAccent: '#252328',
  },
] as const;

export const PET_STAGES: readonly PetStageMeta[] = [
  {
    stage: 1,
    title: '小奶猫',
    minKg: 3.0,
    maxKg: 3.99,
    sampleKg: 3.35,
    summary: '高强度燃脂练出的轻盈小奶猫，追球时活力满满蹦蹦跳跳',
    quirk: '步频 1.22× · 娇小身形 + 蹦蹦跳跳',
  },
  {
    stage: 2,
    title: '标准形态',
    minKg: 4.0,
    maxKg: 5.79,
    sampleKg: 4.5,
    summary: '100% 还原经典原版的黄金比例与活泼奔跑节奏',
    quirk: '原版黄金比例 · 活泼奔跑追球',
  },
  {
    stage: 3,
    title: '糯米大猫球',
    minKg: 5.8,
    maxKg: 9.0,
    sampleKg: 7.6,
    summary: '摸鱼发福成软糯大团子，已经跑不动了只能迈着小短腿慢慢走',
    quirk: '步频 0.42× · 慢吞吞走路 + 努力冒汗',
  },
] as const;

export function getLocalDateString(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function clampWeightKg(kg: number): number {
  if (!Number.isFinite(kg)) return PET_DEFAULT_WEIGHT_KG;
  return Math.round(Math.min(PET_MAX_WEIGHT_KG, Math.max(PET_MIN_WEIGHT_KG, kg)) * 1000) / 1000;
}

export function sanitizePetName(raw: unknown): string {
  if (typeof raw !== 'string') return PET_DEFAULT_NAME;
  const trimmed = raw.trim().slice(0, 12);
  return trimmed.length > 0 ? trimmed : PET_DEFAULT_NAME;
}

export function sanitizeBreed(raw: unknown): PetBreedId {
  if (raw === 'tuxedo' || raw === 'orange' || raw === 'calico') {
    return raw;
  }
  return 'classic';
}

export function getBreedMeta(breed: PetBreedId): PetBreedMeta {
  return PET_BREEDS.find((b) => b.id === breed) ?? PET_BREEDS[0];
}

export function stageForWeight(weightKg: number): PetStage {
  if (weightKg < 4.0) return 1;
  if (weightKg < 5.8) return 2;
  return 3;
}

export function getStageMeta(stage: PetStage): PetStageMeta {
  return PET_STAGES.find((s) => s.stage === stage) ?? PET_STAGES[1];
}

export function createDefaultPetProfile(nowMs = Date.now()): PetProfileState {
  return {
    schemaVersion: 1,
    petName: PET_DEFAULT_NAME,
    breed: 'classic',
    weightKg: PET_DEFAULT_WEIGHT_KG,
    growthEnabled: true,
    totalTokensBurned: 0,
    todayTokensBurned: 0,
    todayDate: getLocalDateString(nowMs),
    totalActiveSec: 0,
    totalIdleSec: 0,
    minWeightKg: PET_DEFAULT_WEIGHT_KG,
    maxWeightKg: PET_DEFAULT_WEIGHT_KG,
    unlockedStages: [2],
    lastUpdatedAt: nowMs,
  };
}

export function normalizePetProfile(raw: unknown, nowMs = Date.now()): PetProfileState {
  const base = createDefaultPetProfile(nowMs);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const weightKg = clampWeightKg(typeof obj.weightKg === 'number' ? obj.weightKg : base.weightKg);
  const currentStage = stageForWeight(weightKg);

  const rawStages = Array.isArray(obj.unlockedStages) ? obj.unlockedStages : [];
  const stageSet = new Set<PetStage>([currentStage]);
  for (const s of rawStages) {
    if (s === 1) stageSet.add(1);
    else if (s === 2) stageSet.add(2);
    else if (s === 3 || s === 4 || s === 5) stageSet.add(3);
  }

  const today = getLocalDateString(nowMs);
  const savedDate = typeof obj.todayDate === 'string' ? obj.todayDate : today;
  const sameDay = savedDate === today;

  const totalTokensBurned =
    typeof obj.totalTokensBurned === 'number' && Number.isFinite(obj.totalTokensBurned)
      ? Math.max(0, Math.round(obj.totalTokensBurned))
      : 0;
  const todayTokensBurned =
    sameDay && typeof obj.todayTokensBurned === 'number' && Number.isFinite(obj.todayTokensBurned)
      ? Math.max(0, Math.round(obj.todayTokensBurned))
      : 0;

  const minWeightKg = clampWeightKg(
    typeof obj.minWeightKg === 'number' ? Math.min(obj.minWeightKg, weightKg) : weightKg
  );
  const maxWeightKg = clampWeightKg(
    typeof obj.maxWeightKg === 'number' ? Math.max(obj.maxWeightKg, weightKg) : weightKg
  );

  return {
    schemaVersion: 1,
    petName: sanitizePetName(obj.petName),
    breed: sanitizeBreed(obj.breed),
    weightKg,
    growthEnabled: typeof obj.growthEnabled === 'boolean' ? obj.growthEnabled : true,
    totalTokensBurned,
    todayTokensBurned,
    todayDate: today,
    totalActiveSec:
      typeof obj.totalActiveSec === 'number' && Number.isFinite(obj.totalActiveSec)
        ? Math.max(0, obj.totalActiveSec)
        : 0,
    totalIdleSec:
      typeof obj.totalIdleSec === 'number' && Number.isFinite(obj.totalIdleSec)
        ? Math.max(0, obj.totalIdleSec)
        : 0,
    minWeightKg,
    maxWeightKg,
    unlockedStages: Array.from(stageSet).sort((a, b) => a - b) as PetStage[],
    lastUpdatedAt:
      typeof obj.lastUpdatedAt === 'number' && Number.isFinite(obj.lastUpdatedAt)
        ? obj.lastUpdatedAt
        : nowMs,
  };
}

export function applyOfflineCatchUp(profile: PetProfileState, nowMs = Date.now()): PetProfileState {
  const normalized = normalizePetProfile(profile, nowMs);
  if (!normalized.growthEnabled) {
    return { ...normalized, lastUpdatedAt: nowMs };
  }

  const gapSec = Math.max(0, (nowMs - normalized.lastUpdatedAt) / 1000);
  if (gapSec < 600) {
    return { ...normalized, lastUpdatedAt: nowMs };
  }

  const rawGain = (gapSec / 3600) * OFFLINE_GAIN_KG_PER_HOUR;
  const gainKg = Math.min(MAX_OFFLINE_GAIN_KG, rawGain);
  return applyWeightDelta(normalized, gainKg, 0, 0, Math.min(gapSec, 72 * 3600), nowMs);
}

export function applyWeightDelta(
  profile: PetProfileState,
  deltaKg: number,
  tokenDelta = 0,
  activeSecDelta = 0,
  idleSecDelta = 0,
  nowMs = Date.now()
): PetProfileState {
  const today = getLocalDateString(nowMs);
  const rolledTodayTokens = profile.todayDate === today ? profile.todayTokensBurned : 0;
  const nextWeight = profile.growthEnabled
    ? clampWeightKg(profile.weightKg + deltaKg)
    : profile.weightKg;
  const nextStage = stageForWeight(nextWeight);

  const stages = profile.unlockedStages.includes(nextStage)
    ? profile.unlockedStages
    : ([...profile.unlockedStages, nextStage].sort((a, b) => a - b) as PetStage[]);

  return {
    ...profile,
    weightKg: nextWeight,
    totalTokensBurned: profile.totalTokensBurned + Math.max(0, Math.round(tokenDelta)),
    todayTokensBurned: rolledTodayTokens + Math.max(0, Math.round(tokenDelta)),
    todayDate: today,
    totalActiveSec: profile.totalActiveSec + Math.max(0, activeSecDelta),
    totalIdleSec: profile.totalIdleSec + Math.max(0, idleSecDelta),
    minWeightKg: Math.min(profile.minWeightKg, nextWeight),
    maxWeightKg: Math.max(profile.maxWeightKg, nextWeight),
    unlockedStages: stages,
    lastUpdatedAt: nowMs,
  };
}

export function stepPetGrowth(
  profile: PetProfileState,
  catState: CatState,
  dtSec: number,
  tokenDelta = 0,
  nowMs = Date.now()
): PetProfileState {
  const safeDt = Math.max(0, Math.min(10, dtSec));
  const safeTokens = Math.max(0, tokenDelta);
  if (safeDt <= 0 && safeTokens <= 0) return profile;

  let deltaKg = 0;
  let activeSec = 0;
  let idleSec = 0;

  if (safeTokens > 0) {
    deltaKg -= (safeTokens / 10000) * KG_LOSS_PER_10K_TOKENS;
  }

  if (catState === 'busy') {
    activeSec = safeDt;
    deltaKg -= (safeDt / 3600) * ACTIVE_CARDIO_KG_PER_HOUR;
  } else if (catState === 'idle' || catState === 'stretchToSit') {
    idleSec = safeDt;
    deltaKg += (safeDt / 3600) * IDLE_GAIN_KG_PER_HOUR;
  } else if (catState === 'sleep' || catState === 'stretchToSleep') {
    idleSec = safeDt;
    deltaKg += (safeDt / 3600) * SLEEP_GAIN_KG_PER_HOUR;
  }

  return applyWeightDelta(profile, deltaKg, safeTokens, activeSec, idleSec, nowMs);
}

/**
 * Step 1: Lock body morph strictly to the 100% original standard silhouette
 * while we perfect breed recoloring (奶牛猫 / 大橘) frame by frame.
 */
export function computeBodyMorph(
  _weightKg: number,
  _growthEnabled: boolean,
  breed: PetBreedId
): PetBodyMorph {
  return {
    chubFactor: 0,
    stage: 2,
    breed,
    runSpeedScale: 1.0,
    showSweatDrop: false,
    breathAmplitude: 0.25,
    extraWidthPt: 0,
  };
}

export function derivePetStatus(
  profile: PetProfileState,
  catState: CatState,
  overrideWeightKg?: number | null
): PetDerivedStatus {
  const activeWeight =
    typeof overrideWeightKg === 'number' ? clampWeightKg(overrideWeightKg) : profile.weightKg;
  const morph = computeBodyMorph(activeWeight, profile.growthEnabled, profile.breed);
  const stageMeta = getStageMeta(morph.stage);
  const breedMeta = getBreedMeta(profile.breed);

  const trend: PetWeightTrend =
    !profile.growthEnabled
      ? 'steady'
      : catState === 'busy'
        ? 'slimming'
        : catState === 'sleep' || catState === 'idle'
          ? 'gaining'
          : 'steady';

  const moodLine = buildMoodLine(profile.petName, morph.stage, catState, profile.growthEnabled);

  const nextSlimKg =
    morph.stage > 1 ? Math.max(0, Math.round((activeWeight - stageMeta.minKg) * 100) / 100) : null;
  const nextGainKg =
    morph.stage < 3
      ? Math.max(0, Math.round((PET_STAGES[morph.stage].minKg - activeWeight) * 100) / 100)
      : null;

  const progressInRange =
    (activeWeight - PET_MIN_WEIGHT_KG) / (PET_MAX_WEIGHT_KG - PET_MIN_WEIGHT_KG);

  return {
    stage: morph.stage,
    stageMeta,
    breedMeta,
    trend,
    morph,
    moodLine,
    nextSlimKg,
    nextGainKg,
    progressInRange: Math.min(1, Math.max(0, progressInRange)),
  };
}

function buildMoodLine(
  name: string,
  stage: PetStage,
  catState: CatState,
  growthEnabled: boolean
): string {
  if (!growthEnabled) {
    return `${name}已锁定标准形态，专心值班亮灯`;
  }
  if (catState === 'busy') {
    if (stage === 3) return `${name}迈着圆滚滚小短腿冒汗猛追，正在努力甩肉…`;
    if (stage === 1) return `${name}化身元气小奶猫蹦蹦跳跳追球，步频拉满！`;
    return `${name}全力打工追球中，正在稳步燃脂`;
  }
  if (catState === 'sleep') {
    if (stage === 3) return `${name}缩成一颗厚实糯米大猫球，呼呼大睡长肉肉中`;
    if (stage === 1) return `${name}蜷成小小一团奶猫毛球，睡得正香`;
    return `${name}窝在玩具旁安心打盹，体脂悄悄上升`;
  }
  if (stage === 3) return `${name}坐成一颗圆润软糯的大福团子，等你派活减肥`;
  if (stage === 1) return `${name}歪着大脑袋眨巴星星眼，随时准备扑向玩具`;
  return `${name}端坐守在玩具旁待命，姿态优雅状态在线`;
}

export function loadLocalPetProfile(): PetProfileState {
  try {
    const raw = localStorage.getItem(STORAGE_PET_PROFILE_KEY);
    if (!raw) return createDefaultPetProfile();
    const parsed = JSON.parse(raw);
    return applyOfflineCatchUp(normalizePetProfile(parsed));
  } catch {
    return createDefaultPetProfile();
  }
}

export function saveLocalPetProfile(profile: PetProfileState): void {
  try {
    localStorage.setItem(STORAGE_PET_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return String(Math.round(tokens));
}

export function formatDurationShort(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}
