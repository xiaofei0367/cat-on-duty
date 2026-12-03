import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Moon, Pencil, Sun, Wifi } from 'lucide-react';
import {
  APP_VERSION,
  CatState,
  getToyMeta,
  MenuBarTheme,
  PetBreedId,
  PetDerivedStatus,
  PetProfileState,
  StageModeSelection,
  StretchMode,
  TOY_CATALOG,
  ToyType,
} from '../types/catOnDuty';
import { AnimationClock } from '../hooks/useCatStateMachine';
import { loadV6AtlasBank } from '../engine/v6AtlasRenderer';
import { formatTokenCount, PET_BREEDS, PET_STAGES } from '../engine/petGrowthEngine';
import { generateMenuBarGif } from '../engine/menuBarPromoRenderer';
import { CatLampCanvas } from './CatLampCanvas';

interface MacMenuBarSimulatorProps {
  catState: CatState;
  stretchMode: StretchMode;
  chaseToy: ToyType;
  theme: MenuBarTheme;
  workBuddyRunning: boolean;
  calmCountdown: number | null;
  petProfile: PetProfileState;
  petDerived: PetDerivedStatus;
  sharedClockRef: React.MutableRefObject<AnimationClock>;
  onStretchFinish: (completed: 'stretchToSit' | 'stretchToSleep') => void;
  onTriggerStretchToSit: () => void;
  onTriggerStretchToSleep: () => void;
  onSelectToy: (toy: ToyType) => void;
  onSelectBreed: (breed: PetBreedId) => void;
  onSetPetName: (name: string) => void;
  onSetStageMode: (mode: StageModeSelection) => void;
  onToggleTheme: (theme: MenuBarTheme) => void;
  onToggleProcess: (running: boolean) => void;
}

export const MacMenuBarSimulator: React.FC<MacMenuBarSimulatorProps> = ({
  catState,
  stretchMode,
  chaseToy,
  theme,
  workBuddyRunning,
  calmCountdown,
  petProfile,
  petDerived,
  sharedClockRef,
  onStretchFinish,
  onTriggerStretchToSit,
  onTriggerStretchToSleep,
  onSelectToy,
  onSelectBreed,
  onSetPetName,
  onSetStageMode,
  onToggleTheme,
  onToggleProcess,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(petProfile.petName);
  const [exportingGif, setExportingGif] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  );
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      window.addEventListener('mousedown', handleOutside);
    }
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const isDark = theme === 'dark';
  const toyLabel = getToyMeta(chaseToy).name;
  const modeSuffix = petProfile.growthEnabled ? '' : '（手动档）';
  const tooltip = `${petProfile.petName} · ${petDerived.breedMeta.name} · Lv.${petDerived.stage} ${petDerived.stageMeta.title}${modeSuffix} — 奔跑追${toyLabel}=干活中`;

  const commitRename = () => {
    onSetPetName(draftName);
    setRenaming(false);
  };

  const handleExportCurrentBarGif = async () => {
    setExportingGif(true);
    try {
      const bank = await loadV6AtlasBank();
      const blob = await generateMenuBarGif(bank, {
        style: 'menubar-strip',
        theme,
        toy: chaseToy,
        forcedState: catState,
        morph: petDerived.morph,
        petName: petProfile.petName,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cat-on-duty-v${APP_VERSION}-menubar-${petProfile.breed}-${catState}-${theme}-${chaseToy}.gif`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setExportingGif(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-zinc-200">
            macOS 菜单栏实机模拟 (1:1 Menu Bar)
          </h2>
          <p className="text-xs text-zinc-400">
            点击菜单栏小猫图标可打开原生右键/左键菜单，切换追逐物偏好并持久化。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingGif}
            onClick={handleExportCurrentBarGif}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingGif ? '导出中...' : '导出当前状态动图 (.gif)'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
          >
            {isDark ? <Moon className="h-3.5 w-3.5 text-sky-300" /> : <Sun className="h-3.5 w-3.5 text-amber-300" />}
            <span>{isDark ? 'Dark Menu Bar (#1e1e1e)' : 'Light Menu Bar (#f5f5f5)'}</span>
          </button>
        </div>
      </div>

      {/* Simulated macOS Menu Bar */}
      <div
        className={`relative flex h-9 items-center justify-between rounded-xl border px-3.5 transition-colors ${
          isDark
            ? 'border-zinc-700/70 bg-[#1e1e1e] text-zinc-100 shadow-lg shadow-black/40'
            : 'border-zinc-300 bg-[#f5f5f5] text-zinc-900 shadow-sm'
        }`}
      >
        {/* Left side: Apple logo + active app name */}
        <div className="flex items-center gap-4 text-[12px] select-none">
          <span className="font-semibold tracking-tight"></span>
          <span className="font-semibold">
            {workBuddyRunning ? 'WorkBuddy' : 'Finder'}
          </span>
          <span className="hidden opacity-75 sm:inline">File</span>
          <span className="hidden opacity-75 sm:inline">Edit</span>
          <span className="hidden opacity-75 sm:inline">View</span>
          <span className="hidden opacity-75 md:inline">Window</span>
        </div>

        {/* Right side: NSStatusItem + system tray */}
        <div className="flex items-center gap-2.5" ref={menuContainerRef}>
          <div className="relative">
            <button
              type="button"
              title={tooltip}
              onClick={() => setMenuOpen((o) => !o)}
              className={`flex h-6 items-center justify-center rounded px-1 transition ${
                menuOpen
                  ? isDark
                    ? 'bg-white/15'
                    : 'bg-black/10'
                  : isDark
                  ? 'hover:bg-white/10'
                  : 'hover:bg-black/5'
              }`}
            >
              <CatLampCanvas
                state={catState}
                stretchMode={stretchMode}
                toy={chaseToy}
                dark={isDark}
                zoom={1}
                morph={petDerived.morph}
                calmCountdown={calmCountdown}
                sharedClockRef={sharedClockRef}
                onStretchFinish={onStretchFinish}
              />
            </button>

            {menuOpen && (
              <div
                className={`absolute right-0 top-8 z-30 w-56 rounded-lg border p-1.5 text-[13px] shadow-2xl backdrop-blur-md ${
                  isDark
                    ? 'border-zinc-700/80 bg-zinc-800/95 text-zinc-100'
                    : 'border-zinc-300 bg-white/95 text-zinc-900'
                }`}
              >
                <div className="px-2.5 py-1 text-xs font-medium opacity-80">
                  <div>Cat on Duty v{APP_VERSION}</div>
                  <div className="mt-0.5 text-[10px] opacity-90">
                    {petProfile.petName} · {petDerived.breedMeta.name} · Lv.{petDerived.stage} {petDerived.stageMeta.title}{modeSuffix}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] tabular-nums opacity-75">
                    {petProfile.growthEnabled
                      ? `今日投喂 ${formatTokenCount(petDerived.activeTodayTokens)} · 00:00 重置`
                      : `手动固定 · 今日已用 ${formatTokenCount(petDerived.activeTodayTokens)}`}
                  </div>
                </div>
                <div
                  className={`my-1 h-px ${isDark ? 'bg-zinc-700/80' : 'bg-zinc-200'}`}
                />

                {renaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                    className="flex items-center gap-1 px-1.5 py-1"
                  >
                    <input
                      type="text"
                      maxLength={12}
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setRenaming(false);
                      }}
                      placeholder="小煤球"
                      className={`min-w-0 flex-1 rounded border px-1.5 py-0.5 text-xs outline-none ${
                        isDark
                          ? 'border-zinc-600 bg-zinc-900 text-zinc-100 focus:border-blue-500'
                          : 'border-zinc-300 bg-white text-zinc-900 focus:border-blue-500'
                      }`}
                    />
                    <button
                      type="submit"
                      className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-500 shrink-0"
                    >
                      保存
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(petProfile.petName);
                      setRenaming(true);
                    }}
                    className={`flex w-full items-center justify-between rounded px-2.5 py-1 text-left text-xs transition ${
                      isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-blue-500 hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Pencil className="h-3 w-3 opacity-80" />
                      <span>给小猫取名…</span>
                    </span>
                    <span className="max-w-[76px] truncate text-[10px] opacity-75">
                      {petProfile.petName}
                    </span>
                  </button>
                )}

                <div className="px-2.5 py-1">
                  <div className="mb-1 text-[10px] opacity-60">体型形态（自动 / 手动档）</div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => onSetStageMode('auto')}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] transition ${
                        petProfile.growthEnabled
                          ? 'bg-blue-600 text-white'
                          : isDark
                            ? 'bg-white/10 text-zinc-200 hover:bg-white/20'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                      }`}
                    >
                      {petProfile.growthEnabled && <Check className="h-2.5 w-2.5" />}
                      <span>自动养成</span>
                    </button>
                    {PET_STAGES.map((st) => {
                      const active = !petProfile.growthEnabled && petProfile.manualStage === st.stage;
                      return (
                        <button
                          key={st.stage}
                          type="button"
                          onClick={() => onSetStageMode(st.stage)}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] transition ${
                            active
                              ? 'bg-blue-600 text-white'
                              : isDark
                                ? 'bg-white/10 text-zinc-200 hover:bg-white/20'
                                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                          }`}
                        >
                          {active && <Check className="h-2.5 w-2.5" />}
                          <span>Lv.{st.stage} {st.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div
                  className={`my-1 h-px ${isDark ? 'bg-zinc-700/80' : 'bg-zinc-200'}`}
                />

                <div className="px-2.5 py-1">
                  <div className="mb-1 text-[10px] opacity-60">品种花色（3 款）</div>
                  <div className="flex flex-wrap gap-1">
                    {PET_BREEDS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onSelectBreed(b.id)}
                        className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                          petProfile.breed === b.id
                            ? 'bg-blue-600 text-white'
                            : isDark
                              ? 'bg-white/10 text-zinc-200 hover:bg-white/20'
                              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  className={`my-1 h-px ${isDark ? 'bg-zinc-700/80' : 'bg-zinc-200'}`}
                />

                <div className="px-2.5 py-1">
                  <div className="mb-1 text-[10px] opacity-60">追逐玩具（5 款）</div>
                  <div className="flex flex-wrap gap-1">
                    {TOY_CATALOG.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onSelectToy(t.id);
                          setMenuOpen(false);
                        }}
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] transition ${
                          chaseToy === t.id
                            ? 'bg-blue-600 text-white'
                            : isDark
                              ? 'bg-white/10 text-zinc-200 hover:bg-white/20'
                              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                        }`}
                      >
                        {chaseToy === t.id && <Check className="h-2.5 w-2.5" />}
                        <span>{t.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={`my-1 h-px ${isDark ? 'bg-zinc-700/80' : 'bg-zinc-200'}`}
                />

                <button
                  type="button"
                  onClick={() => {
                    onTriggerStretchToSit();
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2 py-1 text-left transition ${
                    isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-blue-500 hover:text-white'
                  }`}
                >
                  <span className="pl-6">伸懒腰 → 蹲坐</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onTriggerStretchToSleep();
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2 py-1 text-left transition ${
                    isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-blue-500 hover:text-white'
                  }`}
                >
                  <span className="pl-6">伸懒腰 → 趴睡</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onToggleProcess(!workBuddyRunning);
                    setMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2 py-1 text-left transition ${
                    isDark ? 'hover:bg-blue-600 hover:text-white' : 'hover:bg-blue-500 hover:text-white'
                  }`}
                >
                  <span className="pl-6">
                    {workBuddyRunning ? '模拟长期无任务（趴睡）' : '恢复监听任务'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <Wifi className="h-3.5 w-3.5 opacity-80" />
          {/* Battery icon matching docs/states_preview.png */}
          <div className="flex items-center gap-0.5 opacity-85">
            <div
              className={`flex h-2.5 w-5 items-center rounded-[2px] border p-[1.5px] ${
                isDark ? 'border-zinc-200' : 'border-zinc-800'
              }`}
            >
              <div
                className={`h-full w-3.5 rounded-[1px] ${
                  isDark ? 'bg-zinc-200' : 'bg-zinc-800'
                }`}
              />
            </div>
            <div
              className={`h-1 w-[1.5px] rounded-r ${
                isDark ? 'bg-zinc-200' : 'bg-zinc-800'
              }`}
            />
          </div>
          <span className="text-[12px] font-medium tabular-nums">{clockText}</span>
        </div>
      </div>
    </div>
  );
};
