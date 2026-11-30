import React, { useCallback, useState } from 'react';
import { AppWindow, Monitor, Palette, Sparkles } from 'lucide-react';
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

type AppTab = 'simulator' | 'promo' | 'logos';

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
              </div>
              <p className="text-xs text-zinc-400">
                小猫状态灯 — 看一眼就知道 AI Agent 在不在干活
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/90 p-1">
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

              <div className="text-xs text-zinc-400">
                {platform === 'windows'
                  ? '支持自由拖动 · 边缘贴边吸附 · 右键 Fluent 菜单 · WorkBuddy 同源状态机'
                  : '1:1 原生菜单栏实寸 · 点击打开状态菜单'}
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
                sharedClockRef={clockRef}
                onStretchFinish={finishStretch}
                onTriggerStretchToSit={triggerStretchToSit}
                onTriggerStretchToSleep={triggerStretchToSleep}
                onSelectToy={setChaseToy}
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
                sharedClockRef={clockRef}
                onStretchFinish={finishStretch}
                onTriggerStretchToSit={triggerStretchToSit}
                onTriggerStretchToSleep={triggerStretchToSleep}
                onSelectToy={setChaseToy}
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
              onSetDemoMode={setDemoMode}
              onSetToy={setChaseToy}
              onSetSleepAfter={setSleepAfterSec}
              onToggleProcess={setWorkBuddyRunning}
              onChangeJsonl={setJsonlText}
              onAppendJsonl={appendJsonlLine}
              onTriggerStretchToSit={triggerStretchToSit}
              onTriggerStretchToSleep={triggerStretchToSleep}
            />

            {/* 3. Three-State Preview Matrix (1:1 & 4x) + PNG Export */}
            <ThreeStatePreview chaseToy={chaseToy} />
          </>
        ) : activeTab === 'promo' ? (
          <PromoStudio chaseToy={chaseToy} theme={theme} winConfig={winConfig} />
        ) : (
          <LogoStudio />
        )}
      </div>
    </div>
  );
};

export default App;
