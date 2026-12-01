import React, { useCallback, useState } from 'react';
import { AppWindow, Heart, Monitor, Palette, RefreshCw, Sparkles } from 'lucide-react';
import {
  APP_VERSION,
  PlatformPreview,
  WinWidgetConfig,
} from './types/catOnDuty';
import { useCatStateMachine } from './hooks/useCatStateMachine';
import { MacMenuBarSimulator } from './components/MacMenuBarSimulator';
import { Win11WidgetSimulator } from './components/Win11WidgetSimulator';
import { AgentSignalInspector } from './components/AgentSignalInspector';
import { ThreeStatePreview } from './components/ThreeStatePreview';
import { PromoStudio } from './components/PromoStudio';
import { DesktopWidgetView } from './components/DesktopWidgetView';
import { LogoStudio } from './components/LogoStudio';
import { PetGrowthPanel } from './components/PetGrowthPanel';
import { UpdateCheckModal } from './components/UpdateCheckModal';

type AppTab = 'simulator' | 'growth' | 'promo' | 'logos';

const STORAGE_WIN_CONFIG_KEY = 'cat_on_duty_win_widget_v1';

const DEFAULT_WIN_CONFIG: WinWidgetConfig = {
  xRatio: 0.82,
  yRatio: 0.24,
  scale: 1.5,
  glassBackdrop: true,
  pinned: false,
};

function loadWinConfig(): WinWidgetConfig {
  try {
    const raw = localStorage.getItem(STORAGE_WIN_CONFIG_KEY);
    if (!raw) return DEFAULT_WIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WinWidgetConfig>;
    return {
      xRatio: typeof parsed.xRatio === 'number' ? parsed.xRatio : DEFAULT_WIN_CONFIG.xRatio,
      yRatio: typeof parsed.yRatio === 'number' ? parsed.yRatio : DEFAULT_WIN_CONFIG.yRatio,
      scale:
        parsed.scale === 1 || parsed.scale === 1.5 || parsed.scale === 2
          ? parsed.scale
          : DEFAULT_WIN_CONFIG.scale,
      glassBackdrop:
        typeof parsed.glassBackdrop === 'boolean'
          ? parsed.glassBackdrop
          : DEFAULT_WIN_CONFIG.glassBackdrop,
      pinned: typeof parsed.pinned === 'boolean' ? parsed.pinned : DEFAULT_WIN_CONFIG.pinned,
    };
  } catch {
    return DEFAULT_WIN_CONFIG;
  }
}

const IS_WIDGET_MODE =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('widget') === '1';

export const App: React.FC = () => {
  if (IS_WIDGET_MODE) {
    return <DesktopWidgetView />;
  }

  return <SimulatorApp />;
};

const SimulatorApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppTab>('simulator');
  const [platform, setPlatform] = useState<PlatformPreview>('windows');
  const [winConfig, setWinConfig] = useState<WinWidgetConfig>(loadWinConfig);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);

  const updateWinConfig = useCallback((patch: Partial<WinWidgetConfig>) => {
    setWinConfig((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_WIN_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const resetWinPosition = useCallback(() => {
    updateWinConfig({
      xRatio: DEFAULT_WIN_CONFIG.xRatio,
      yRatio: DEFAULT_WIN_CONFIG.yRatio,
    });
  }, [updateWinConfig]);

  const {
    chaseToy,
    setChaseToy,
    theme,
    setTheme,
    sleepAfterSec,
    setSleepAfterSec,
    demoMode,
    setDemoMode,
    workBuddyRunning,
    setWorkBuddyRunning,
    jsonlText,
    setJsonlText,
    appendJsonlLine,
    parsedTail,
    catState,
    stretchMode,
    sleepCountdown,
    effectiveCalmAfter,
    calmCountdown,
    clockRef,
    finishStretch,
    triggerStretchToSit,
    triggerStretchToSleep,
    petProfile,
    petDerived,
    setPetName,
    setPetBreed,
    setGrowthEnabled,
    setWeightDirect,
    simulateWorkBurn,
    simulateSlacking,
    simulateOfflineNight,
    resetPetWeight,
    importPetProfileJson,
  } = useCatStateMachine();

  return (
    <div className="min-h-screen bg-[#111215] text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-zinc-700/70 bg-[#111318] shadow-md shadow-black/40">
              <img
                src="./icons/app-icon-256.png"
                alt="Cat on Duty"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight text-white whitespace-nowrap">
                  Cat on Duty
                </h1>
                <span className="font-mono text-xs text-zinc-400 tabular-nums">
                  v{APP_VERSION}
                </span>
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300 transition hover:border-emerald-500/40 hover:bg-zinc-800 hover:text-emerald-300 whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>检查更新</span>
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                WorkBuddy 桌面小猫状态灯 — 经典剪影 · 奶牛猫 · 大橘 · 三花 4 款逐帧精修花色与丝滑伸懒腰
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap rounded-xl border border-zinc-800 bg-zinc-900/90 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('simulator')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                activeTab === 'simulator'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>实时状态模拟器</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('growth')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                activeTab === 'growth'
                  ? 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Heart className="h-3.5 w-3.5" />
              <span>花色精修台</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('promo')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                activeTab === 'promo'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>宣传素材工坊</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('logos')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                activeTab === 'logos'
                  ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>应用图标</span>
            </button>
          </div>
        </header>

        {activeTab === 'simulator' ? (
          <>
            {/* Platform Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPlatform('windows')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition whitespace-nowrap shrink-0 ${
                    platform === 'windows'
                      ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <AppWindow className="h-3.5 w-3.5" />
                  <span>Windows 11 桌面挂件</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlatform('macos')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition whitespace-nowrap shrink-0 ${
                    platform === 'macos'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span> macOS 菜单栏</span>
                </button>
              </div>

              <div className="font-mono text-xs text-zinc-400 tabular-nums">
                {petProfile.petName} · 当前花色：{petDerived.breedMeta.name}
              </div>
            </div>

            {/* 1. Interactive OS Simulator */}
            {platform === 'windows' ? (
              <Win11WidgetSimulator
                catState={catState}
                stretchMode={stretchMode}
                chaseToy={chaseToy}
                theme={theme}
                workBuddyRunning={workBuddyRunning}
                calmCountdown={calmCountdown}
                winConfig={winConfig}
                petProfile={petProfile}
                petDerived={petDerived}
                sharedClockRef={clockRef}
                onStretchFinish={finishStretch}
                onTriggerStretchToSit={triggerStretchToSit}
                onTriggerStretchToSleep={triggerStretchToSleep}
                onSelectToy={setChaseToy}
                onSelectBreed={setPetBreed}
                onToggleTheme={setTheme}
                onToggleProcess={setWorkBuddyRunning}
                onChangeConfig={updateWinConfig}
                onResetPosition={resetWinPosition}
              />
            ) : (
              <MacMenuBarSimulator
                catState={catState}
                stretchMode={stretchMode}
                chaseToy={chaseToy}
                theme={theme}
                workBuddyRunning={workBuddyRunning}
                calmCountdown={calmCountdown}
                petProfile={petProfile}
                petDerived={petDerived}
                sharedClockRef={clockRef}
                onStretchFinish={finishStretch}
                onTriggerStretchToSit={triggerStretchToSit}
                onTriggerStretchToSleep={triggerStretchToSleep}
                onSelectToy={setChaseToy}
                onSelectBreed={setPetBreed}
                onToggleTheme={setTheme}
                onToggleProcess={setWorkBuddyRunning}
              />
            )}

            {/* 2. Live State Machine & JSONL Tail Inspector */}
            <AgentSignalInspector
              catState={catState}
              sleepAfterSec={sleepAfterSec}
              sleepCountdown={sleepCountdown}
              chaseToy={chaseToy}
              demoMode={demoMode}
              workBuddyRunning={workBuddyRunning}
              jsonlText={jsonlText}
              parsedTail={parsedTail}
              effectiveCalmAfter={effectiveCalmAfter}
              calmCountdown={calmCountdown}
              petProfile={petProfile}
              petDerived={petDerived}
              onSetDemoMode={setDemoMode}
              onSetToy={setChaseToy}
              onSetSleepAfter={setSleepAfterSec}
              onToggleWorkBuddy={setWorkBuddyRunning}
              onChangeJsonl={setJsonlText}
              onAppendJsonl={appendJsonlLine}
              onTriggerStretchToSit={triggerStretchToSit}
              onTriggerStretchToSleep={triggerStretchToSleep}
              onOpenGrowthTab={() => setActiveTab('growth')}
            />

            {/* 3. Four-State Preview Matrix (1:1 & Magnified) + PNG Export */}
            <ThreeStatePreview chaseToy={chaseToy} morph={petDerived.morph} />
          </>
        ) : activeTab === 'growth' ? (
          <PetGrowthPanel
            petProfile={petProfile}
            petDerived={petDerived}
            catState={catState}
            chaseToy={chaseToy}
            theme={theme}
            onToggleTheme={setTheme}
            onSetPetName={setPetName}
            onSetPetBreed={setPetBreed}
            onSetGrowthEnabled={setGrowthEnabled}
            onSetWeightDirect={setWeightDirect}
            onSimulateWorkBurn={simulateWorkBurn}
            onSimulateSlacking={simulateSlacking}
            onSimulateOfflineNight={simulateOfflineNight}
            onResetWeight={resetPetWeight}
            onImportJson={importPetProfileJson}
          />
        ) : activeTab === 'promo' ? (
          <PromoStudio
            chaseToy={chaseToy}
            theme={theme}
            winConfig={winConfig}
            petProfile={petProfile}
          />
        ) : (
          <LogoStudio />
        )}
      </div>

      <UpdateCheckModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
      />
    </div>
  );
};

export default App;
