import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APP_VERSION,
  BAR_H,
  CatState,
  DEFAULT_CALM_AFTER_SEC,
  DEFAULT_SLEEP_AFTER_SEC,
  MenuBarTheme,
  normalizeToy,
  PetBreedId,
  PetProfileState,
  PetStage,
  SleepAfterSec,
  STRETCH_DURATION_SEC,
  StretchMode,
  TailType,
  ToyType,
  WinWidgetScale,
} from '../types/catOnDuty';
import { AnimationClock } from '../hooks/useCatStateMachine';
import { v6WidthForCatState } from '../engine/v6AtlasRenderer';
import {
  addFeedTokens,
  derivePetStatus,
  formatTokenCount,
  loadLocalPetProfile,
  normalizePetProfile,
  resetTodayFeeding,
  sanitizeBreed,
  sanitizePetName,
  sanitizeStage,
  saveLocalPetProfile,
  stageForTokens,
  stepPetActivityTick,
  syncHostTodayTokens,
} from '../engine/petGrowthEngine';
import { CatLampCanvas } from './CatLampCanvas';

export interface HostSignalPayload {
  workBuddyRunning?: boolean;
  isActive?: boolean;
  tailType?: TailType;
  tokenDelta?: number;
  totalTokens?: number;
  /** Authoritative sum of today's AI Agent tokens scanned by native host */
  todayTotalTokens?: number;
  /** Local natural-day YYYY-MM-DD reported by native host */
  todayDate?: string;
}

export interface HostConfigPayload {
  theme?: MenuBarTheme;
  toy?: ToyType;
  scale?: WinWidgetScale;
  glassBackdrop?: boolean;
  sleepAfterSec?: SleepAfterSec;
  breed?: PetBreedId;
}

export interface HostPetActionPayload {
  action:
    | 'setBreed'
    | 'setName'
    | 'setGrowthEnabled'
    | 'setStageMode'
    | 'resetTodayTokens'
    | 'resetWeight';
  value?: unknown;
}

export interface CatOnDutyBridge {
  version: string;
  pushSignal: (signal: HostSignalPayload) => void;
  setConfig: (config: HostConfigPayload) => void;
  setPetProfile: (profile: Partial<PetProfileState>) => void;
  dispatchPetAction: (cmd: HostPetActionPayload) => void;
  triggerStretch: (target: 'sit' | 'sleep') => void;
  getState: () => {
    version: string;
    state: CatState;
    stretchMode: StretchMode;
    theme: MenuBarTheme;
    toy: ToyType;
    scale: WinWidgetScale;
    glassBackdrop: boolean;
    sleepAfterSec: SleepAfterSec;
    petProfile: PetProfileState;
  };
}

interface WebView2Host {
  postMessage: (msg: unknown) => void;
  addEventListener: (type: 'message', listener: (ev: { data: unknown }) => void) => void;
  removeEventListener: (type: 'message', listener: (ev: { data: unknown }) => void) => void;
}

interface WebKitMessageHandler {
  postMessage: (msg: unknown) => void;
}

declare global {
  interface Window {
    __CAT_ON_DUTY__?: CatOnDutyBridge;
    chrome?: {
      webview?: WebView2Host;
    };
    webkit?: {
      messageHandlers?: {
        catOnDuty?: WebKitMessageHandler;
      };
    };
  }
}

function parseInitialParams(): {
  isMenuBar: boolean;
  theme: MenuBarTheme;
  toy: ToyType;
  scale: WinWidgetScale;
  glassBackdrop: boolean;
  sleepAfterSec: SleepAfterSec;
  breed: PetBreedId | null;
} {
  const sp = new URLSearchParams(window.location.search);
  const isMenuBar = sp.get('menubar') === '1';
  const theme: MenuBarTheme = sp.get('theme') === 'light' ? 'light' : 'dark';
  const toy: ToyType = normalizeToy(sp.get('toy'));
  const rawScale = Number(sp.get('scale'));
  const scale: WinWidgetScale = isMenuBar
    ? 1
    : rawScale === 1 || rawScale === 2
      ? rawScale
      : 1.5;
  const glassBackdrop = isMenuBar ? false : sp.get('glass') !== '0';
  const rawSleep = Number(sp.get('sleepAfter'));
  const sleepAfterSec: SleepAfterSec =
    rawSleep === 15 || rawSleep === 60 || rawSleep === 180 || rawSleep === 300
      ? rawSleep
      : DEFAULT_SLEEP_AFTER_SEC;
  const rawBreed = sp.get('breed');
  const breed = rawBreed ? sanitizeBreed(rawBreed) : null;
  return { isMenuBar, theme, toy, scale, glassBackdrop, sleepAfterSec, breed };
}

function postToHost(payload: Record<string, unknown>) {
  try {
    window.chrome?.webview?.postMessage(payload);
  } catch {
    // Ignore when not inside Windows WebView2
  }
  try {
    window.webkit?.messageHandlers?.catOnDuty?.postMessage(payload);
  } catch {
    // Ignore when not inside macOS WKWebView
  }
}

/**
 * Headless transparent desktop widget view (`?widget=1`) hosted directly inside
 * Windows 11 WebView2 or macOS WKWebView (`?widget=1&menubar=1`).
 *
 * v5.3.0: Renders finalized @4x 3-stage × 3-breed atlases & @4x toys, syncing
 * authoritative daily Token totals from the native host (20M / 100M thresholds + 00:00 reset).
 */
export const DesktopWidgetView: React.FC = () => {
  const initial = useRef(parseInitialParams()).current;

  const [theme, setTheme] = useState<MenuBarTheme>(initial.theme);
  const [toy, setToy] = useState<ToyType>(initial.toy);
  const [scale, setScale] = useState<WinWidgetScale>(initial.scale);
  const [glassBackdrop, setGlassBackdrop] = useState<boolean>(initial.glassBackdrop);
  const [sleepAfterSec, setSleepAfterSec] = useState<SleepAfterSec>(initial.sleepAfterSec);

  const [catState, setCatState] = useState<CatState>('idle');
  const [stretchMode, setStretchMode] = useState<StretchMode>('fromRun');
  const [calmCountdown, setCalmCountdown] = useState<number | null>(null);

  const [petProfile, setPetProfileState] = useState<PetProfileState>(() => {
    const loaded = loadLocalPetProfile();
    return initial.breed ? { ...loaded, breed: initial.breed } : loaded;
  });

  const clockRef = useRef<AnimationClock>({
    chaseTime: 0,
    chaseFrame: 0,
    chaseTick: 0,
    idleTime: 0,
    stretchTime: 0,
    sleepTime: 0,
  });

  const stateRef = useRef<CatState>(catState);
  stateRef.current = catState;
  const stretchModeRef = useRef<StretchMode>(stretchMode);
  stretchModeRef.current = stretchMode;
  const petProfileRef = useRef<PetProfileState>(petProfile);
  petProfileRef.current = petProfile;
  const lastHostSyncAtRef = useRef<number>(0);

  const workBuddyRunningRef = useRef<boolean>(true);
  const isActiveRef = useRef<boolean>(false);
  const everActiveRef = useRef<boolean>(false);
  const lastActiveAtRef = useRef<number | null>(null);
  const idleEnteredAtRef = useRef<number | null>(Date.now());
  const stretchStartedAtRef = useRef<number | null>(null);
  const sleepAfterRef = useRef<SleepAfterSec>(sleepAfterSec);
  sleepAfterRef.current = sleepAfterSec;
  const configSnapshotRef = useRef({ theme, toy, scale, glassBackdrop, sleepAfterSec });
  configSnapshotRef.current = { theme, toy, scale, glassBackdrop, sleepAfterSec };

  const syncProfileToHost = useCallback((profile: PetProfileState, force = false) => {
    const now = Date.now();
    if (!force && now - lastHostSyncAtRef.current < 15000) return;
    lastHostSyncAtRef.current = now;
    saveLocalPetProfile(profile);
    postToHost({ type: 'petProfileSync', payload: profile });
  }, []);

  const commitPetProfile = useCallback(
    (updater: (prev: PetProfileState) => PetProfileState, forceSync = false) => {
      setPetProfileState((prev) => {
        const next = updater(prev);
        if (next === prev && !forceSync) return prev;
        petProfileRef.current = next;
        const prevStage = prev.growthEnabled ? stageForTokens(prev.todayTokens) : prev.manualStage;
        const nextStage = next.growthEnabled ? stageForTokens(next.todayTokens) : next.manualStage;
        const stageChanged = prevStage !== nextStage;
        const dayChanged = prev.todayDate !== next.todayDate;
        const metaChanged =
          prev.breed !== next.breed ||
          prev.petName !== next.petName ||
          prev.growthEnabled !== next.growthEnabled ||
          prev.manualStage !== next.manualStage;
        syncProfileToHost(next, forceSync || stageChanged || dayChanged || metaChanged);
        return next;
      });
    },
    [syncProfileToHost]
  );

  // Enforce 100% transparent backdrop for native WebView2 / WKWebView composition
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.background;
    const prevBodyBg = body.style.background;
    const prevOverflow = body.style.overflow;

    html.style.background = 'transparent';
    body.style.background = 'transparent';
    body.style.overflow = 'hidden';
    body.classList.remove('bg-[#111215]');

    return () => {
      html.style.background = prevHtmlBg;
      body.style.background = prevBodyBg;
      body.style.overflow = prevOverflow;
    };
  }, []);

  const enterStretch = useCallback(
    (target: 'stretchToSit' | 'stretchToSleep', mode: StretchMode) => {
      clockRef.current.stretchTime = 0;
      stretchStartedAtRef.current = Date.now();
      setCalmCountdown(null);
      setStretchMode(mode);
      setCatState(target);
    },
    []
  );

  const finishStretch = useCallback((completed: 'stretchToSit' | 'stretchToSleep') => {
    stretchStartedAtRef.current = null;
    clockRef.current.stretchTime = 0;
    if (completed === 'stretchToSit') {
      clockRef.current.idleTime = 0;
      idleEnteredAtRef.current = Date.now();
      everActiveRef.current = false;
      setCatState('idle');
    } else {
      clockRef.current.sleepTime = 0;
      idleEnteredAtRef.current = null;
      setCatState('sleep');
    }
  }, []);

  const pushSignal = useCallback(
    (signal: HostSignalPayload) => {
      const now = Date.now();
      if (typeof signal.workBuddyRunning === 'boolean') {
        workBuddyRunningRef.current = signal.workBuddyRunning;
      }

      const tailActive =
        signal.tailType === 'toolRunning' || signal.tailType === 'justSent';
      const tokenDelta =
        typeof signal.tokenDelta === 'number' && signal.tokenDelta > 0 ? signal.tokenDelta : 0;
      const active = Boolean(signal.isActive || tailActive || tokenDelta > 0);
      isActiveRef.current = active;

      // Authoritative daily total from native log scanner takes precedence (crash/restart + 00:00 reset)
      if (typeof signal.todayTotalTokens === 'number' && Number.isFinite(signal.todayTotalTokens) && signal.todayTotalTokens >= 0) {
        commitPetProfile((prev) =>
          syncHostTodayTokens(prev, signal.todayTotalTokens!, signal.todayDate, now)
        );
      } else if (tokenDelta > 0) {
        commitPetProfile((prev) => addFeedTokens(prev, tokenDelta, 0, 0, now));
      }

      if (workBuddyRunningRef.current && active) {
        lastActiveAtRef.current = now;
        everActiveRef.current = true;
        stretchStartedAtRef.current = null;
        idleEnteredAtRef.current = null;
        setCalmCountdown(null);
        if (stateRef.current !== 'busy') {
          setCatState('busy');
        }
      }
    },
    [commitPetProfile]
  );

  const setConfig = useCallback(
    (cfg: HostConfigPayload) => {
      if (cfg.theme === 'dark' || cfg.theme === 'light') setTheme(cfg.theme);
      if (typeof cfg.toy === 'string') setToy(normalizeToy(cfg.toy));
      if (cfg.scale === 1 || cfg.scale === 1.5 || cfg.scale === 2) setScale(cfg.scale);
      if (typeof cfg.glassBackdrop === 'boolean') setGlassBackdrop(cfg.glassBackdrop);
      if (
        cfg.sleepAfterSec === 15 ||
        cfg.sleepAfterSec === 60 ||
        cfg.sleepAfterSec === 180 ||
        cfg.sleepAfterSec === 300
      ) {
        setSleepAfterSec(cfg.sleepAfterSec);
        idleEnteredAtRef.current = Date.now();
      }
      if (cfg.breed) {
        const nextBreed = sanitizeBreed(cfg.breed);
        commitPetProfile((prev) => ({ ...prev, breed: nextBreed }), true);
      }
    },
    [commitPetProfile]
  );

  const setPetProfile = useCallback(
    (rawProfile: Partial<PetProfileState>) => {
      const hydrated = normalizePetProfile(rawProfile);
      petProfileRef.current = hydrated;
      setPetProfileState(hydrated);
      syncProfileToHost(hydrated, true);
    },
    [syncProfileToHost]
  );

  const dispatchPetAction = useCallback(
    (cmd: HostPetActionPayload) => {
      const now = Date.now();
      if (cmd.action === 'setBreed') {
        const breed = sanitizeBreed(cmd.value);
        commitPetProfile((prev) => ({ ...prev, breed, lastUpdatedAt: now }), true);
      } else if (cmd.action === 'setName') {
        const petName = sanitizePetName(cmd.value);
        commitPetProfile((prev) => ({ ...prev, petName, lastUpdatedAt: now }), true);
      } else if (cmd.action === 'setGrowthEnabled') {
        const enabled = Boolean(cmd.value);
        commitPetProfile(
          (prev) => ({ ...prev, growthEnabled: enabled, lastUpdatedAt: now }),
          true
        );
      } else if (cmd.action === 'setStageMode') {
        if (cmd.value === 'auto') {
          commitPetProfile(
            (prev) => ({ ...prev, growthEnabled: true, lastUpdatedAt: now }),
            true
          );
        } else {
          const manualStage = sanitizeStage(cmd.value);
          commitPetProfile((prev) => {
            const unlocked = prev.unlockedStages.includes(manualStage)
              ? prev.unlockedStages
              : ([...prev.unlockedStages, manualStage].sort((a, b) => a - b) as PetStage[]);
            return {
              ...prev,
              growthEnabled: false,
              manualStage,
              unlockedStages: unlocked,
              lastUpdatedAt: now,
            };
          }, true);
        }
      } else if (cmd.action === 'resetTodayTokens' || cmd.action === 'resetWeight') {
        commitPetProfile((prev) => resetTodayFeeding(prev, now), true);
      }
    },
    [commitPetProfile]
  );

  const triggerStretch = useCallback(
    (target: 'sit' | 'sleep') => {
      if (target === 'sit') {
        const mode: StretchMode = stateRef.current === 'busy' ? 'fromRun' : 'sit';
        enterStretch('stretchToSit', mode);
      } else {
        const mode: StretchMode = stateRef.current === 'sleep' ? 'fromSleep' : 'sleep';
        enterStretch('stretchToSleep', mode);
      }
    },
    [enterStretch]
  );

  // 200ms WorkBuddy lifecycle clock matching main state machine identically
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      const current = stateRef.current;

      if (
        (current === 'stretchToSit' || current === 'stretchToSleep') &&
        stretchStartedAtRef.current !== null &&
        now - stretchStartedAtRef.current >= (STRETCH_DURATION_SEC + 0.15) * 1000
      ) {
        finishStretch(current);
        return;
      }

      if (!workBuddyRunningRef.current) {
        stretchStartedAtRef.current = null;
        idleEnteredAtRef.current = null;
        everActiveRef.current = false;
        lastActiveAtRef.current = null;
        setCalmCountdown(null);
        if (current !== 'sleep') {
          setCatState('sleep');
        }
        return;
      }

      if (isActiveRef.current) {
        lastActiveAtRef.current = now;
        everActiveRef.current = true;
        stretchStartedAtRef.current = null;
        idleEnteredAtRef.current = null;
        setCalmCountdown(null);
        if (current !== 'busy') {
          setCatState('busy');
        }
        return;
      }

      switch (current) {
        case 'busy':
          if (everActiveRef.current && lastActiveAtRef.current !== null) {
            const elapsed = (now - lastActiveAtRef.current) / 1000;
            const remaining = Math.max(0, DEFAULT_CALM_AFTER_SEC - elapsed);
            setCalmCountdown(remaining);
            if (elapsed > DEFAULT_CALM_AFTER_SEC) {
              everActiveRef.current = false;
              enterStretch('stretchToSit', 'fromRun');
            }
          } else {
            enterStretch('stretchToSit', 'fromRun');
          }
          break;
        case 'stretchToSit':
        case 'stretchToSleep':
          break;
        case 'idle': {
          if (idleEnteredAtRef.current === null) {
            idleEnteredAtRef.current = now;
          }
          const elapsedIdle = (now - idleEnteredAtRef.current) / 1000;
          if (elapsedIdle >= sleepAfterRef.current) {
            enterStretch('stretchToSleep', 'sleep');
          }
          break;
        }
        case 'sleep':
          setCalmCountdown(null);
          break;
      }
    }, 200);

    return () => window.clearInterval(id);
  }, [enterStretch, finishStretch]);

  // 1s activity counter + automatic local 00:00 midnight rollover check
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      commitPetProfile((prev) => stepPetActivityTick(prev, stateRef.current, 1.0, 0, now));
    }, 1000);
    return () => window.clearInterval(id);
  }, [commitPetProfile]);

  // Register window.__CAT_ON_DUTY__ bridge + native WebView message listener (once on mount)
  useEffect(() => {
    const bridge: CatOnDutyBridge = {
      version: APP_VERSION,
      pushSignal,
      setConfig,
      setPetProfile,
      dispatchPetAction,
      triggerStretch,
      getState: () => {
        const cfg = configSnapshotRef.current;
        return {
          version: APP_VERSION,
          state: stateRef.current,
          stretchMode: stretchModeRef.current,
          theme: cfg.theme,
          toy: cfg.toy,
          scale: cfg.scale,
          glassBackdrop: cfg.glassBackdrop,
          sleepAfterSec: cfg.sleepAfterSec,
          petProfile: petProfileRef.current,
        };
      },
    };
    window.__CAT_ON_DUTY__ = bridge;

    const handleHostMessage = (raw: unknown) => {
      let msg = raw;
      if (typeof raw === 'string') {
        try {
          msg = JSON.parse(raw);
        } catch {
          return;
        }
      }
      if (!msg || typeof msg !== 'object') return;
      const obj = msg as Record<string, unknown>;
      if (obj.type === 'signal' && obj.payload && typeof obj.payload === 'object') {
        pushSignal(obj.payload as HostSignalPayload);
      } else if (obj.type === 'config' && obj.payload && typeof obj.payload === 'object') {
        setConfig(obj.payload as HostConfigPayload);
      } else if (obj.type === 'petProfile' && obj.payload && typeof obj.payload === 'object') {
        setPetProfile(obj.payload as Partial<PetProfileState>);
      } else if (obj.type === 'petAction' && typeof obj.action === 'string') {
        dispatchPetAction({
          action: obj.action as HostPetActionPayload['action'],
          value: obj.value,
        });
      } else if (obj.type === 'triggerStretch') {
        triggerStretch(obj.target === 'sleep' ? 'sleep' : 'sit');
      }
    };

    const webViewListener = (ev: { data: unknown }) => handleHostMessage(ev.data);
    const windowListener = (ev: MessageEvent) => handleHostMessage(ev.data);

    window.chrome?.webview?.addEventListener('message', webViewListener);
    window.addEventListener('message', windowListener);
    postToHost({ type: 'ready', version: APP_VERSION });

    return () => {
      window.chrome?.webview?.removeEventListener('message', webViewListener);
      window.removeEventListener('message', windowListener);
    };
  }, [pushSignal, setConfig, setPetProfile, dispatchPetAction, triggerStretch]);

  const petDerived = useMemo(
    () => derivePetStatus(petProfile, catState),
    [petProfile, catState]
  );

  const isMenuBar = initial.isMenuBar;
  const effectiveGlass = isMenuBar ? false : glassBackdrop;
  const zoom = isMenuBar ? 1 : scale * 1.15;
  const logicalW = v6WidthForCatState(catState, petDerived.stage);
  const padX = isMenuBar ? 2 : effectiveGlass ? 12 : 4;
  const padY = isMenuBar ? 0 : effectiveGlass ? 8 : 4;
  const totalW = Math.ceil(logicalW * zoom + padX * 2);
  const totalH = Math.ceil(BAR_H * zoom + padY * 2);

  useEffect(() => {
    postToHost({
      type: 'state',
      state: catState,
      width: totalW,
      height: totalH,
    });
  }, [catState, totalW, totalH]);

  const isDark = theme === 'dark';
  const modeTag = petProfile.growthEnabled ? '' : '（手动档）';
  const widgetTooltip = `${petProfile.petName} · ${petDerived.breedMeta.name} · Lv.${petDerived.stage} ${petDerived.stageMeta.title}${modeTag} · 今日投喂 ${formatTokenCount(petDerived.activeTodayTokens)}`;

  return (
    <div
      title={isMenuBar ? undefined : widgetTooltip}
      onPointerDown={(e) => {
        if (!isMenuBar && e.button === 0) {
          postToHost({ type: 'dragStart' });
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        postToHost({
          type: 'contextMenu',
          clientX: Math.round(e.clientX),
          clientY: Math.round(e.clientY),
        });
      }}
      className={`flex h-screen w-screen items-center justify-center overflow-hidden bg-transparent select-none ${
        isMenuBar ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <div
        className={`inline-flex items-center justify-center transition-colors ${
          effectiveGlass
            ? isDark
              ? 'rounded-2xl border border-white/15 bg-[#202227]/84 px-3 py-2 shadow-xl shadow-black/45 backdrop-blur-xl'
              : 'rounded-2xl border border-slate-900/12 bg-white/88 px-3 py-2 shadow-lg shadow-slate-900/15 backdrop-blur-xl'
            : isMenuBar
              ? 'px-0.5'
              : 'p-1'
        }`}
      >
        <CatLampCanvas
          state={catState}
          stretchMode={stretchMode}
          toy={toy}
          dark={isDark}
          zoom={zoom}
          morph={petDerived.morph}
          calmCountdown={calmCountdown}
          sharedClockRef={clockRef}
          onStretchFinish={finishStretch}
        />
      </div>
    </div>
  );
};
