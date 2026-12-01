import React, { useMemo, useState } from 'react';
import {
  Check,
  Moon,
  Pencil,
  Sun,
} from 'lucide-react';
import {
  CatState,
  MenuBarTheme,
  PetBreedId,
  PetDerivedStatus,
  PetProfileState,
  StretchMode,
  ToyType,
} from '../types/catOnDuty';
import {
  computeBodyMorph,
  PET_BREEDS,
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
  onSetGrowthEnabled: (enabled: boolean) => void;
  onSetWeightDirect: (kg: number) => void;
  onSimulateWorkBurn: () => void;
  onSimulateSlacking: () => void;
  onSimulateOfflineNight: () => void;
  onResetWeight: () => void;
  onImportJson: (jsonText: string) => boolean;
}

const POSE_TABS: Array<{ id: GalleryPose; label: string }> = [
  { id: 'idle', label: '蹲坐' },
  { id: 'sleep', label: '趴睡' },
  { id: 'busy', label: '追球奔跑' },
  { id: 'stretch', label: '伸懒腰' },
];

export const PetGrowthPanel: React.FC<PetGrowthPanelProps> = ({
  petProfile,
  petDerived,
  chaseToy,
  theme,
  onToggleTheme,
  onSetPetName,
  onSetPetBreed,
}) => {
  const [galleryPose, setGalleryPose] = useState<GalleryPose>('idle');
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
        morph: computeBodyMorph(petProfile.weightKg, false, b.id),
      })),
    [petProfile.weightKg]
  );

  return (
    <div className="space-y-6">
      {/* 1. Focused Step-1 Header & Controls (Pet Name + Pose Switcher + Theme Contrast Toggle) */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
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
                    {petProfile.petName} · 品种花色与四态预览
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(petProfile.petName);
                      setEditingName(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>改名</span>
                  </button>
                </>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              100% 保留原版经典神态与活泼追球节奏，提供经典剪影、奶牛猫、大橘、三花 4 款逐帧精修花色与深浅任务栏实时对比。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              {POSE_TABS.map((pose) => (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => setGalleryPose(pose.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition whitespace-nowrap ${
                    galleryPose === pose.id
                      ? 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/40'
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700 whitespace-nowrap"
            >
              {isDark ? (
                <Moon className="h-3.5 w-3.5 text-sky-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>{isDark ? '深色任务栏底' : '浅色任务栏底'}</span>
            </button>
          </div>
        </div>

        {/* 2. Side-by-Side Comparison: Classic vs Tuxedo vs Orange Tabby vs Calico */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
                    : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900/90'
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

                {/* Magnified 4x Inspection Stage */}
                <div
                  className={`relative my-3 flex h-36 items-center justify-center rounded-xl border transition-colors ${
                    isDark
                      ? 'border-zinc-800 bg-[#17181d]'
                      : 'border-zinc-300 bg-[#eef2f6]'
                  }`}
                >
                  <CatLampCanvas
                    state={previewState}
                    loopStretchMode={previewLoopStretch}
                    toy={chaseToy}
                    dark={isDark}
                    zoom={galleryPose === 'busy' ? 2.9 : 3.8}
                    morph={morph}
                  />
                  <span
                    className={`absolute bottom-2 right-2.5 font-mono text-[10px] ${
                      isDark ? 'text-zinc-500' : 'text-slate-500'
                    }`}
                  >
                    放大细节检视
                  </span>
                </div>

                {/* 1:1 Real Taskbar / Menu Bar Size Strip */}
                <div
                  className={`mb-3 flex h-9 items-center justify-between rounded-lg border px-3 transition-colors ${
                    isDark
                      ? 'border-zinc-800/90 bg-[#131418]'
                      : 'border-zinc-300/90 bg-[#f6f8fa]'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] ${
                      isDark ? 'text-zinc-500' : 'text-slate-500'
                    }`}
                  >
                    1:1 真实尺寸
                  </span>
                  <CatLampCanvas
                    state={previewState}
                    loopStretchMode={previewLoopStretch}
                    toy={chaseToy}
                    dark={isDark}
                    zoom={1}
                    morph={morph}
                  />
                </div>

                <p className="text-xs leading-relaxed text-zinc-400">{breed.tagline}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Full 4-Pose Sheet for Currently Selected Breed (All 4 states at once!) */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-zinc-100">
              「{petDerived.breedMeta.name}」全四态同步检验（蹲坐 · 趴睡 · 追球奔跑 · 伸懒腰）
            </h3>
            <p className="text-xs text-zinc-400">
              同屏查看当前花色在蹲坐、趴睡、追球奔跑、伸懒腰四个动作下的表情、花纹衔接与深浅底色观感。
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
                className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">{pose.label}</span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {petDerived.breedMeta.name}
                  </span>
                </div>
                <div
                  className={`flex h-28 items-center justify-center rounded-lg border transition-colors ${
                    isDark
                      ? 'border-zinc-800 bg-[#17181d]'
                      : 'border-zinc-300 bg-[#eef2f6]'
                  }`}
                >
                  <CatLampCanvas
                    state={pState}
                    loopStretchMode={pStretch}
                    toy={chaseToy}
                    dark={isDark}
                    zoom={pose.id === 'busy' ? 2.3 : 3.2}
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
