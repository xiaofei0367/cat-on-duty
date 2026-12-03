import {
  CatState,
  PET_DEFAULT_NAME,
  PET_STAGE2_TOKENS,
  PET_STAGE3_TOKENS,
  PetBodyMorph,
  PetBreedId,
  PetBreedMeta,
  PetDerivedStatus,
  PetProfileState,
  PetStage,
  PetStageMeta,
} from '../types/catOnDuty';

export const STORAGE_PET_PROFILE_KEY = 'cat_on_duty_pet_profile_v6';

export const PET_BREEDS: readonly PetBreedMeta[] = [
  {
    id: 'classic',
    name: '经典剪影',
    tagline: '单色高反差剪影，明暗菜单栏自适应，纯正极简味',
    swatchPrimary: '#F5F7FA',
    swatchSecondary: '#1C1C1F',
    swatchAccent: '#94A3B8',
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    tagline: '黑丝绒礼服配八字白开脸、白围兜与暖金眼眸',
    swatchPrimary: '#1D202A',
    swatchSecondary: '#F8FAFC',
    swatchAccent: '#FCE074',
  },
  {
    id: 'calico',
    name: '三花',
    tagline: '奶白底毛配橘金与墨黑双耳花斑、樱花粉鼻与琥珀深眸',
    swatchPrimary: '#FFFDF9',
    swatchSecondary: '#E58335',
    swatchAccent: '#252328',
  },
] as const;

export const PET_STAGES: readonly PetStageMeta[] = [
  {
    stage: 1,
    title: '小奶猫',
    minTokens: 0,
    maxTokens: PET_STAGE2_TOKENS,
    sampleTokens: 6_500_000,
    rangeLabel: '< 20M',
    summary: '清晨 0:00 醒来的轻盈小奶猫，吃满 20M Token 长成标准成年猫',
    quirk: '步频 1.18× · 蹦跳追逐 · 玩具 1.15×',
  },
  {
    stage: 2,
    title: '标准成年猫',
    minTokens: PET_STAGE2_TOKENS,
    maxTokens: PET_STAGE3_TOKENS,
    sampleTokens: 48_000_000,
    rangeLabel: '20M – 100M',
    summary: '吃饱干活进入黄金状态的成年猫，吃满 100M Token 变身糯米大猫球',
    quirk: '步频 1.00× · 疾驰带速度线 · 玩具 0.95×',
  },
  {
    stage: 3,
    title: '糯米大猫球',
    minTokens: PET_STAGE3_TOKENS,
    maxTokens: null,
    sampleTokens: 118_000_000,
    rangeLabel: '≥ 100M',
    summary: '今日狂炫过亿 Token 吃成的软糯大猫球，明天 0:00 重新变回小奶猫',
    quirk: '步频 0.74× · 软糯小碎步 · 玩具 0.76×',
  },
] as const;

export function getLocalDateString(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function clampTokens(tokens: number): number {
  if (!Number.isFinite(tokens)) return 0;
  return Math.max(0, Math.round(tokens));
}

export function sanitizePetName(raw: unknown): string {
  if (typeof raw !== 'string') return PET_DEFAULT_NAME;
  const trimmed = raw.trim().slice(0, 12);
  return trimmed.length > 0 ? trimmed : PET_DEFAULT_NAME;
}

/**
 * Only the 3 finalized v5.3.0 breeds are active (`classic`, `tuxedo`, `calico`).
 * Legacy saved `'orange'` or unknown values gracefully fall back to `'classic'`.
 */
export function sanitizeBreed(raw: unknown): PetBreedId {
  if (raw === 'tuxedo' || raw === 'calico') {
    return raw;
  }
  return 'classic';
}

export function sanitizeStage(raw: unknown): PetStage {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (n === 1 || n === 2 || n === 3) {
    return n;
  }
  return 2;
}

export function getBreedMeta(breed: PetBreedId): PetBreedMeta {
  return PET_BREEDS.find((b) => b.id === breed) ?? PET_BREEDS[0];
}

export function stageForTokens(todayTokens: number): PetStage {
  const safe = clampTokens(todayTokens);
  if (safe < PET_STAGE2_TOKENS) return 1;
  if (safe < PET_STAGE3_TOKENS) return 2;
  return 3;
}

export function getStageMeta(stage: PetStage): PetStageMeta {
  return PET_STAGES.find((s) => s.stage === stage) ?? PET_STAGES[0];
}

export function createDefaultPetProfile(nowMs = Date.now()): PetProfileState {
  return {
    schemaVersion: 2,
    petName: PET_DEFAULT_NAME,
    breed: 'classic',
    growthEnabled: true,
    manualStage: 2,
    todayTokens: 0,
    totalTokensAllTime: 0,
    todayDate: getLocalDateString(nowMs),
    totalActiveSec: 0,
    totalIdleSec: 0,
    unlockedStages: [1],
    lastUpdatedAt: nowMs,
  };
}

export function normalizePetProfile(raw: unknown, nowMs = Date.now()): PetProfileState {
  const base = createDefaultPetProfile(nowMs);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const today = getLocalDateString(nowMs);
  const savedDate = typeof obj.todayDate === 'string' ? obj.todayDate : today;
  const sameDay = savedDate === today;

  // Support both schemaVersion 2 (`todayTokens`, `totalTokensAllTime`)
  // and legacy schemaVersion 1 (`todayTokensBurned`, `totalTokensBurned`)
  const rawToday =
    typeof obj.todayTokens === 'number'
      ? obj.todayTokens
      : typeof obj.todayTokensBurned === 'number'
        ? obj.todayTokensBurned
        : 0;
  const rawTotal =
    typeof obj.totalTokensAllTime === 'number'
      ? obj.totalTokensAllTime
      : typeof obj.totalTokensBurned === 'number'
        ? obj.totalTokensBurned
        : rawToday;

  const todayTokens = sameDay ? clampTokens(rawToday) : 0;
  const totalTokensAllTime = Math.max(todayTokens, clampTokens(rawTotal));
  const growthEnabled = typeof obj.growthEnabled === 'boolean' ? obj.growthEnabled : true;
  const manualStage = sanitizeStage(obj.manualStage);
  const currentStage = growthEnabled ? stageForTokens(todayTokens) : manualStage;

  const rawStages = Array.isArray(obj.unlockedStages) ? obj.unlockedStages : [];
  const stageSet = new Set<PetStage>([currentStage]);
  for (const s of rawStages) {
    if (s === 1) stageSet.add(1);
    else if (s === 2) stageSet.add(2);
    else if (s === 3) stageSet.add(3);
  }

  return {
    schemaVersion: 2,
    petName: sanitizePetName(obj.petName),
    breed: sanitizeBreed(obj.breed),
    growthEnabled,
    manualStage,
    todayTokens,
    totalTokensAllTime,
    todayDate: today,
    totalActiveSec:
      typeof obj.totalActiveSec === 'number' && Number.isFinite(obj.totalActiveSec)
        ? Math.max(0, obj.totalActiveSec)
        : 0,
    totalIdleSec:
      typeof obj.totalIdleSec === 'number' && Number.isFinite(obj.totalIdleSec)
        ? Math.max(0, obj.totalIdleSec)
        : 0,
    unlockedStages: Array.from(stageSet).sort((a, b) => a - b) as PetStage[],
    lastUpdatedAt:
      typeof obj.lastUpdatedAt === 'number' && Number.isFinite(obj.lastUpdatedAt)
        ? obj.lastUpdatedAt
        : nowMs,
  };
}

function withUnlockedStage(unlocked: PetStage[], stage: PetStage): PetStage[] {
  if (unlocked.includes(stage)) return unlocked;
  return [...unlocked, stage].sort((a, b) => a - b) as PetStage[];
}

/**
 * Checks local natural-day boundary (00:00). If a new local date has begun,
 * resets `todayTokens = 0` so the cat starts fresh as Lv.1 小奶猫 while
 * preserving lifetime totals, pet name, breed, and unlocked stages.
 */
export function rolloverIfNewDay(profile: PetProfileState, nowMs = Date.now()): PetProfileState {
  const today = getLocalDateString(nowMs);
  if (profile.todayDate === today) return profile;
  const nextStage: PetStage = profile.growthEnabled ? 1 : profile.manualStage;
  return {
    ...profile,
    todayDate: today,
    todayTokens: 0,
    unlockedStages: withUnlockedStage(profile.unlockedStages, nextStage),
    lastUpdatedAt: nowMs,
  };
}

/**
 * Feeds additional tokens to today's tally (with automatic 00:00 rollover).
 */
export function addFeedTokens(
  profile: PetProfileState,
  deltaTokens: number,
  activeSecDelta = 0,
  idleSecDelta = 0,
  nowMs = Date.now()
): PetProfileState {
  const rolled = rolloverIfNewDay(profile, nowMs);
  const safeDelta = clampTokens(deltaTokens);
  const nextToday = rolled.todayTokens + safeDelta;
  const nextAllTime = Math.max(nextToday, rolled.totalTokensAllTime + safeDelta);
  const nextStage = rolled.growthEnabled ? stageForTokens(nextToday) : rolled.manualStage;

  return {
    ...rolled,
    todayTokens: nextToday,
    totalTokensAllTime: nextAllTime,
    totalActiveSec: rolled.totalActiveSec + Math.max(0, activeSecDelta),
    totalIdleSec: rolled.totalIdleSec + Math.max(0, idleSecDelta),
    unlockedStages: withUnlockedStage(rolled.unlockedStages, nextStage),
    lastUpdatedAt: nowMs,
  };
}

/**
 * Sets today's fed tokens directly (used by web simulator slider / quick presets).
 */
export function setTodayTokensDirect(
  profile: PetProfileState,
  targetTokens: number,
  nowMs = Date.now()
): PetProfileState {
  const rolled = rolloverIfNewDay(profile, nowMs);
  const nextToday = clampTokens(targetTokens);
  const delta = Math.max(0, nextToday - rolled.todayTokens);
  const nextAllTime = Math.max(nextToday, rolled.totalTokensAllTime + delta);
  const nextStage = rolled.growthEnabled ? stageForTokens(nextToday) : rolled.manualStage;

  return {
    ...rolled,
    todayTokens: nextToday,
    totalTokensAllTime: nextAllTime,
    unlockedStages: withUnlockedStage(rolled.unlockedStages, nextStage),
    lastUpdatedAt: nowMs,
  };
}

/**
 * Reconciles authoritative daily token count scanned from local AI Agent logs
 * by the macOS or Windows native host (handles crash/restart recovery + 00:00 reset).
 */
export function syncHostTodayTokens(
  profile: PetProfileState,
  hostTodayTokens: number,
  hostDate?: string,
  nowMs = Date.now()
): PetProfileState {
  const effectiveDate =
    typeof hostDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(hostDate)
      ? hostDate
      : getLocalDateString(nowMs);
  const nextToday = clampTokens(hostTodayTokens);
  const dateChanged = profile.todayDate !== effectiveDate;

  if (!dateChanged && nextToday === profile.todayTokens) {
    return profile;
  }

  const positiveDelta = dateChanged ? nextToday : Math.max(0, nextToday - profile.todayTokens);
  const nextAllTime = Math.max(nextToday, profile.totalTokensAllTime + positiveDelta);
  const nextStage = profile.growthEnabled ? stageForTokens(nextToday) : profile.manualStage;

  return {
    ...profile,
    todayDate: effectiveDate,
    todayTokens: nextToday,
    totalTokensAllTime: nextAllTime,
    unlockedStages: withUnlockedStage(profile.unlockedStages, nextStage),
    lastUpdatedAt: nowMs,
  };
}

/**
 * Simulates crossing local midnight (00:00) in the Web simulator or native reset action.
 */
export function resetTodayFeeding(profile: PetProfileState, nowMs = Date.now()): PetProfileState {
  const today = getLocalDateString(nowMs);
  const nextStage: PetStage = profile.growthEnabled ? 1 : profile.manualStage;
  return {
    ...profile,
    todayDate: today,
    todayTokens: 0,
    unlockedStages: withUnlockedStage(profile.unlockedStages, nextStage),
    lastUpdatedAt: nowMs,
  };
}

export function stepPetActivityTick(
  profile: PetProfileState,
  catState: CatState,
  dtSec: number,
  tokenDelta = 0,
  nowMs = Date.now()
): PetProfileState {
  const safeDt = Math.max(0, Math.min(10, dtSec));
  const safeTokens = clampTokens(tokenDelta);
  const rolled = rolloverIfNewDay(profile, nowMs);
  if (safeDt <= 0 && safeTokens <= 0) return rolled;

  const activeSec = catState === 'busy' ? safeDt : 0;
  const idleSec = catState !== 'busy' ? safeDt : 0;
  return addFeedTokens(rolled, safeTokens, activeSec, idleSec, nowMs);
}

/**
 * Live body morph driven by today's fed tokens (`<20M -> Lv.1`, `20M~100M -> Lv.2`, `>=100M -> Lv.3`).
 * When `growthEnabled` is false, renders the user-selected `manualStage` (1, 2, or 3).
 */
export function computeBodyMorph(
  todayTokens: number,
  growthEnabled: boolean,
  breed: PetBreedId,
  manualStage: PetStage = 2
): PetBodyMorph {
  const stage: PetStage = growthEnabled ? stageForTokens(todayTokens) : manualStage;
  return buildStagePreviewMorph(stage, breed);
}

export function buildStagePreviewMorph(
  stage: PetStage,
  breed: PetBreedId
): PetBodyMorph {
  if (stage === 1) {
    return {
      stage: 1,
      chubFactor: -1.0,
      breed,
      runSpeedScale: 1.18,
      showSweatDrop: false,
      breathAmplitude: 0.2,
      extraWidthPt: 0,
    };
  }
  if (stage === 3) {
    return {
      stage: 3,
      chubFactor: 1.0,
      breed,
      runSpeedScale: 0.74,
      showSweatDrop: false,
      breathAmplitude: 0.6,
      extraWidthPt: 4,
    };
  }
  return {
    stage: 2,
    chubFactor: 0,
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
  overrideTodayTokens?: number | null
): PetDerivedStatus {
  const activeTodayTokens =
    typeof overrideTodayTokens === 'number'
      ? clampTokens(overrideTodayTokens)
      : profile.todayTokens;

  const morph = computeBodyMorph(
    activeTodayTokens,
    profile.growthEnabled,
    profile.breed,
    profile.manualStage
  );
  const stageMeta = getStageMeta(morph.stage);
  const breedMeta = getBreedMeta(profile.breed);
  const moodLine = buildMoodLine(profile.petName, morph.stage, catState, profile.growthEnabled);

  let nextStageTokens: number | null = null;
  let tokensToNextStage: number | null = null;
  let progressToNext = 1;

  if (!profile.growthEnabled) {
    nextStageTokens = null;
    tokensToNextStage = null;
    progressToNext = 1;
  } else if (morph.stage === 1) {
    nextStageTokens = PET_STAGE2_TOKENS;
    tokensToNextStage = Math.max(0, PET_STAGE2_TOKENS - activeTodayTokens);
    progressToNext = Math.min(1, Math.max(0, activeTodayTokens / PET_STAGE2_TOKENS));
  } else if (morph.stage === 2) {
    nextStageTokens = PET_STAGE3_TOKENS;
    tokensToNextStage = Math.max(0, PET_STAGE3_TOKENS - activeTodayTokens);
    progressToNext = Math.min(
      1,
      Math.max(
        0,
        (activeTodayTokens - PET_STAGE2_TOKENS) / (PET_STAGE3_TOKENS - PET_STAGE2_TOKENS)
      )
    );
  }

  // Piecewise gauge progress: 0..20M occupies 0..0.35, 20M..100M occupies 0.35..0.85, 100M..140M occupies 0.85..1.0
  let overallProgress: number;
  if (activeTodayTokens <= PET_STAGE2_TOKENS) {
    overallProgress = (activeTodayTokens / PET_STAGE2_TOKENS) * 0.35;
  } else if (activeTodayTokens <= PET_STAGE3_TOKENS) {
    overallProgress =
      0.35 + ((activeTodayTokens - PET_STAGE2_TOKENS) / (PET_STAGE3_TOKENS - PET_STAGE2_TOKENS)) * 0.5;
  } else {
    overallProgress = 0.85 + Math.min(1, (activeTodayTokens - PET_STAGE3_TOKENS) / 40_000_000) * 0.15;
  }

  return {
    stage: morph.stage,
    stageMeta,
    breedMeta,
    morph,
    moodLine,
    activeTodayTokens,
    nextStageTokens,
    tokensToNextStage,
    progressToNext,
    overallProgress: Math.min(1, Math.max(0, overallProgress)),
  };
}

function buildMoodLine(
  name: string,
  stage: PetStage,
  catState: CatState,
  growthEnabled: boolean
): string {
  if (!growthEnabled) {
    return `${name}当前为手动档（Lv.${stage} ${getStageMeta(stage).title}），后台仍在记录今日 Token`;
  }
  if (catState === 'busy') {
    if (stage === 1) return `${name}还是蹦蹦跳跳的小奶猫，边追玩具边干饭攒 Token`;
    if (stage === 2) return `${name}已长成元气成年猫，全力疾驰吃进今日猫粮`;
    return `${name}今日已吃成软糯大猫球，迈着小短腿慢吞吞追球中`;
  }
  if (catState === 'sleep') {
    if (stage === 1) return `${name}蜷成小小一团奶猫毛球打盹，等你唤醒喂 Token`;
    if (stage === 2) return `${name}吃饱喝足安心打盹，随时准备冲刺 100M`;
    return `${name}吃撑缩成厚实糯米大猫球呼呼大睡，明日 0:00 重置`;
  }
  if (stage === 1) return `${name}歪着大脑袋守在玩具旁，喂满 20M 就会长大`;
  if (stage === 2) return `${name}端坐守在玩具旁待命，再吃满 100M 变身大猫球`;
  return `${name}坐成一颗圆润软糯的大福团子，今天已经吃得超满足`;
}

export function loadLocalPetProfile(): PetProfileState {
  try {
    const raw = localStorage.getItem(STORAGE_PET_PROFILE_KEY);
    if (!raw) return createDefaultPetProfile();
    const parsed = JSON.parse(raw);
    return normalizePetProfile(parsed);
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
  const safe = Math.max(0, tokens);
  if (safe >= 100_000_000) return `${(safe / 1_000_000).toFixed(1)}M`;
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(2)}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1)}K`;
  return String(Math.round(safe));
}

export function formatDurationShort(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}
