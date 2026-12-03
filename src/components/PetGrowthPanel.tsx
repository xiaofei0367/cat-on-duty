import React, { useMemo, useState } from 'react';
import {
  Check,
  Flame,
  Moon,
  Pencil,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  CatState,
  MenuBarTheme,
  PET_SLIDER_MAX_TOKENS,
  PET_STAGE2_TOKENS,
  PET_STAGE3_TOKENS,
  PetBreedId,
  PetDerivedStatus,
  PetProfileState,
  StageModeSelection,
  StretchMode,
  ToyType,
} from '../types/catOnDuty';
import {
  computeBodyMorph,
  formatTokenCount,
  PET_BREEDS,
  PET_STAGES,
} from '../engine/petGrowthEngine';
import { CatLampCanvas } from './CatLampCanvas';

type GalleryPose = 'idle' | 'sleep' | 'busy' | 'stretch';

interface PetGrowthPanelProps {
  petProfile: PetProfileState;
  petDerived: PetDerivedStatus;
  catState: CatState;
  chaseToy: ToyType;
  theme: MenuBarTheme;
  onToggleTheme: (theme: MenuBarTheme) => void;
  onSetPetName: (name: string) => void;
  onSetPetBreed: (breed: PetBreedId) => void;
  onSetStageMode: (mode: StageModeSelection) => void;
  onSetTodayTokens: (tokens: number) => void;
  onFeedTokens: (deltaTokens: number) => void;
  onResetTodayMidnight: () => void;
}

const POSE_TABS: Array<{ id: GalleryPose; label: string }> = [
  { id: 'busy', label: '追球奔跑' },
  { id: 'idle', label: '蹲坐' },
  { id: 'stretch', label: '伸懒腰' },
  { id: 'sleep', label: '趴睡' },
];

export const PetGrowthPanel: React.FC<PetGrowthPanelProps> = ({
  petProfile,
  petDerived,
  chaseToy,
  theme,
  onToggleTheme,
  onSetPetName,
  onSetPetBreed,
  onSetStageMode,
  onSetTodayTokens,
  onFeedTokens,
  onResetTodayMidnight,
}) => {
  const [galleryPose, setGalleryPose] = useState<GalleryPose>('busy');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(petProfile.petName);

  const isDark = theme === 'dark';

  const commitName = () => {
    onSetPetName(draftName);
    setEditingName(false);
  };

  const previewState: CatState =
    galleryPose === 'stretch' ? 'stretchToSit' : galleryPose;
  const previewLoopStretch: StretchMode | undefined =
    galleryPose === 'stretch' ? 'sit' : undefined;

  const breedMorphs = useMemo(
    () =>
      PET_BREEDS.map((b) => ({
        breed: b,
        morph: computeBodyMorph(
          petDerived.activeTodayTokens,
          petProfile.growthEnabled,
          b.id,
          petProfile.manualStage
        ),
      })),
    [petDerived.activeTodayTokens, petProfile.growthEnabled, petProfile.manualStage]
  );

  const todayM = Math.round(petDerived.activeTodayTokens / 1_000_000);
  const nextGoalText = !petProfile.growthEnabled
    ? `手动档：固定 Lv.${petDerived.stage} ${petDerived.stageMeta.title}（点「自动养成」恢复按 Token 长胖）`
    : petDerived.stage === 1 && petDerived.tokensToNextStage !== null
      ? `再吃 ${formatTokenCount(petDerived.tokensToNextStage)} 进化为成年猫`
      : petDerived.stage === 2 && petDerived.tokensToNextStage !== null
        ? `再吃 ${formatTokenCount(petDerived.tokensToNextStage)} 变身糯米大猫球`
        : '今日已达成满级糯米大猫球 · 明日 00:00 重置';

  return (
    <div className="space-y-6">
      {/* 1. Daily Token-as-Cat-Food Control Deck */}
      <section className="rounded-2xl border border-zinc-800 bg-[#17191F] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/90 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitName();
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={draftName}
                    maxLength={12}
                    autoFocus
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={commitName}
                    className="w-40 rounded-lg border border-emerald-500/60 bg-zinc-950 px-2.5 py-1 text-base font-semibold text-white focus:outline-none"
                    placeholder="给小猫起个名"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                    aria-label="保存名字"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <h2 className="text-lg font-semibold tracking-tight text-white">
                    {petProfile.petName}
                  </h2>
                  <span className="font-mono text-xs text-zinc-400 tabular-nums">
                    Lv.{petDerived.stage} {petDerived.stageMeta.title}
                    {petProfile.growthEnabled ? '' : '（手动档）'} · {petDerived.breedMeta.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(petProfile.petName);
                      setEditingName(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200 whitespace-nowrap"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>改名</span>
                  </button>
                </>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              {petDerived.moodLine}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Auto Growth vs Manual Stage Mode Switcher */}
            <div
              role="group"
              aria-label="体型形态模式"
              className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5"
            >
              <button
                type="button"
                onClick={() => onSetStageMode('auto')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  petProfile.growthEnabled
                    ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Flame className="h-3 w-3" />
                <span>自动养成</span>
              </button>
              {PET_STAGES.map((st) => {
                const isManualActive =
                  !petProfile.growthEnabled && petProfile.manualStage === st.stage;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    onClick={() => onSetStageMode(st.stage)}
                    title={`手动固定为 Lv.${st.stage} ${st.title}`}
                    className={`rounded-md px-2 py-1 font-mono text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      isManualActive
                        ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Lv.{st.stage}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
              {POSE_TABS.map((pose) => (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => setGalleryPose(pose.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    galleryPose === pose.id
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {pose.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              {isDark ? (
                <Moon className="h-3.5 w-3.5 text-sky-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>{isDark ? '深色底' : '浅色底'}</span>
            </button>
          </div>
        </div>

        {/* Live Feeding Readout + Calibrated 0 / 20M / 100M Bar */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Active Stage Live Canvas */}
          <div className="flex flex-col justify-between gap-3 lg:col-span-4">
            <div
              className={`relative flex h-36 items-center justify-center rounded-xl border transition-colors ${
                isDark
                  ? 'border-zinc-800 bg-[#121318]'
                  : 'border-zinc-300 bg-[#eef2f6]'
              }`}
            >
              <CatLampCanvas
                state={previewState}
                loopStretchMode={previewLoopStretch}
                toy={chaseToy}
                dark={isDark}
                zoom={galleryPose === 'busy' ? 3.2 : 4.0}
                morph={petDerived.morph}
              />
              <span
                className={`absolute bottom-2 left-3 font-mono text-[10px] tabular-nums ${
                  isDark ? 'text-zinc-500' : 'text-slate-500'
                }`}
              >
                Lv.{petDerived.stage} · {petDerived.stageMeta.quirk}
              </span>
            </div>

            <div
              className={`flex h-9 items-center justify-between rounded-lg border px-3 transition-colors ${
                isDark
                  ? 'border-zinc-800 bg-[#121318]'
                  : 'border-zinc-300 bg-[#f6f8fa]'
              }`}
            >
              <span
                className={`font-mono text-[10px] ${
                  isDark ? 'text-zinc-500' : 'text-slate-500'
                }`}
              >
                1:1 任务栏实寸
              </span>
              <CatLampCanvas
                state={previewState}
                loopStretchMode={previewLoopStretch}
                toy={chaseToy}
                dark={isDark}
                zoom={1}
                morph={petDerived.morph}
              />
            </div>
          </div>

          {/* Right: Daily Token Gauge + Simulator Feeding Controls */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-xs text-zinc-400">
                  今日已投喂 Token（输入 + 输出 + 缓存）
                </div>
                <div className="mt-1 flex items-baseline gap-3">
                  <span className="font-mono text-3xl font-semibold tracking-tight text-white tabular-nums">
                    {formatTokenCount(petDerived.activeTodayTokens)}
                  </span>
                  <span className="font-mono text-xs text-emerald-400 tabular-nums">
                    {nextGoalText}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-zinc-400 tabular-nums">
                <span>日期 {petProfile.todayDate}</span>
                <span aria-hidden="true">·</span>
                <span>历史累计 {formatTokenCount(petProfile.totalTokensAllTime)}</span>
                <span aria-hidden="true">·</span>
                <span>每日 00:00 重置</span>
              </div>
            </div>

            {/* Calibrated 3-Stage Threshold Track (0 -> 20M -> 100M -> 140M) */}
            <div className="space-y-2">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-zinc-900 border border-zinc-800">
                {/* Threshold tick markers at 35% (20M) and 85% (100M) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-[35%] z-10 w-px bg-zinc-600/90"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-[85%] z-10 w-px bg-zinc-600/90"
                />
                <div
                  className={`h-full transition-all duration-200 ${
                    petDerived.stage === 3
                      ? 'bg-amber-400'
                      : petDerived.stage === 2
                        ? 'bg-emerald-400'
                        : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.max(2, Math.round(petDerived.overallProgress * 100))}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {PET_STAGES.map((st) => {
                  const active = petDerived.stage === st.stage;
                  return (
                    <button
                      key={st.stage}
                      type="button"
                      onClick={() =>
                        petProfile.growthEnabled
                          ? onSetTodayTokens(st.sampleTokens)
                          : onSetStageMode(st.stage)
                      }
                      className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition ${
                        active
                          ? petProfile.growthEnabled
                            ? 'border-zinc-600 bg-zinc-800/80 text-zinc-100'
                            : 'border-amber-500/50 bg-amber-500/15 text-amber-100'
                          : 'border-zinc-800/90 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <span className="font-medium whitespace-nowrap">
                        Lv.{st.stage} {st.title}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums opacity-75 whitespace-nowrap">
                        {petProfile.growthEnabled ? st.rangeLabel : active ? '手动当前' : '切此形态'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Token Slider & Quick Feed Actions */}
            <div className="space-y-2.5 border-t border-zinc-800/80 pt-3">
              <div className="flex items-center justify-between gap-3 text-xs">
                <label htmlFor="today-token-slider" className="text-zinc-400 whitespace-nowrap">
                  拖动模拟今日 Token 投喂量
                </label>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {todayM}M / {Math.round(PET_SLIDER_MAX_TOKENS / 1_000_000)}M
                </span>
              </div>
              <input
                id="today-token-slider"
                type="range"
                min={0}
                max={PET_SLIDER_MAX_TOKENS}
                step={1_000_000}
                value={Math.min(PET_SLIDER_MAX_TOKENS, petDerived.activeTodayTokens)}
                onChange={(e) => onSetTodayTokens(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-emerald-400"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onFeedTokens(5_000_000)}
                    className="rounded-lg border border-zinc-700/80 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-200 tabular-nums transition hover:border-zinc-500 hover:bg-zinc-800 whitespace-nowrap shrink-0"
                  >
                    +5M 投喂
                  </button>
                  <button
                    type="button"
                    onClick={() => onFeedTokens(PET_STAGE2_TOKENS)}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-xs text-emerald-200 tabular-nums transition hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
                  >
                    +20M 大餐
                  </button>
                  <button
                    type="button"
                    onClick={() => onFeedTokens(80_000_000)}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 font-mono text-xs text-amber-200 tabular-nums transition hover:bg-amber-500/25 whitespace-nowrap shrink-0"
                  >
                    +80M 狂炫
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onResetTodayMidnight}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>模拟凌晨 0:00 重置</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 3 Finalized @4x Breeds Selector (Reflecting Live Daily Stage) */}
      <section className="rounded-2xl border border-zinc-800 bg-[#17191F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-zinc-100">
              三款定稿 @4x 花色切换（实时同步当前 Lv.{petDerived.stage} 体型）
            </h3>
            <p className="text-xs text-zinc-400">
              经典剪影、奶牛猫、三花全系配备独立三形态 @4x 图集与反比参照玩具缩放（1.15× / 0.95× / 0.76×）。
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            阈值 0 · {PET_STAGE2_TOKENS / 1_000_000}M · {PET_STAGE3_TOKENS / 1_000_000}M
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {breedMorphs.map(({ breed, morph }) => {
            const active = petProfile.breed === breed.id;
            return (
              <button
                key={breed.id}
                type="button"
                onClick={() => onSetPetBreed(breed.id)}
                className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-emerald-500/70 bg-emerald-500/10'
                    : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700 hover:bg-zinc-900/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-100">{breed.name}</span>
                    {active && (
                      <span className="font-mono text-[10px] text-emerald-300">当前启用</span>
                    )}
                  </div>
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span
                      className="h-3 w-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: breed.swatchPrimary }}
                    />
                    <span
                      className="h-3 w-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: breed.swatchSecondary }}
                    />
                    <span
                      className="h-3 w-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: breed.swatchAccent }}
                    />
                  </span>
                </div>

                <div
                  className={`relative my-3 flex h-32 items-center justify-center rounded-xl border transition-colors ${
                    isDark
                      ? 'border-zinc-800 bg-[#121318]'
                      : 'border-zinc-300 bg-[#eef2f6]'
                  }`}
                >
                  <CatLampCanvas
                    state={previewState}
                    loopStretchMode={previewLoopStretch}
                    toy={chaseToy}
                    dark={isDark}
                    zoom={galleryPose === 'busy' ? 2.8 : 3.6}
                    morph={morph}
                  />
                </div>

                <p className="text-xs leading-relaxed text-zinc-400">{breed.tagline}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Full 4-Pose Strip for Active Breed + Active Stage */}
      <section className="rounded-2xl border border-zinc-800 bg-[#17191F] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-zinc-100">
              「{petDerived.breedMeta.name} · Lv.{petDerived.stage} {petDerived.stageMeta.title}」四态同步检验
            </h3>
            <p className="text-xs text-zinc-400">
              同屏查看当前花色与当前成长阶段在追球奔跑、蹲坐、伸懒腰、趴睡四个动作下的观感。
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-400">
            背景：{isDark ? '深色' : '浅色'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {POSE_TABS.map((pose) => {
            const pState: CatState = pose.id === 'stretch' ? 'stretchToSit' : pose.id;
            const pStretch: StretchMode | undefined = pose.id === 'stretch' ? 'sit' : undefined;
            return (
              <div
                key={pose.id}
                className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">{pose.label}</span>
                  <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                    Lv.{petDerived.stage}
                  </span>
                </div>
                <div
                  className={`flex h-28 items-center justify-center rounded-lg border transition-colors ${
                    isDark
                      ? 'border-zinc-800 bg-[#121318]'
                      : 'border-zinc-300 bg-[#eef2f6]'
                  }`}
                >
                  <CatLampCanvas
                    state={pState}
                    loopStretchMode={pStretch}
                    toy={chaseToy}
                    dark={isDark}
                    zoom={pose.id === 'busy' ? 2.4 : 3.2}
                    morph={petDerived.morph}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
