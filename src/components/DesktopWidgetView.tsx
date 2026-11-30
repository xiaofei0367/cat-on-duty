import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APP_VERSION,
  BAR_H,
  CatState,
  DEFAULT_CALM_AFTER_SEC,
  DEFAULT_SLEEP_AFTER_SEC,
  MenuBarTheme,
  SleepAfterSec,
  STRETCH_DURATION_SEC,
  StretchMode,
  TailType,
  ToyType,
  WinWidgetScale,
} from '../types/catOnDuty';
import { AnimationClock } from '../hooks/useCatStateMachine';
import { widthForState } from '../engine/catRenderer';
import { CatLampCanvas } from './CatLampCanvas';

export interface HostSignalPayload {
  workBuddyRunning?: boolean;
  isActive?: boolean;
  tailType?: TailType;
  tokenDelta?: number;
  totalTokens?: number;
  effectiveCalmAfterSec?: number;
}

export interface HostConfigPayload {
  theme?: MenuBarTheme;
  toy?: ToyType;
  scale?: WinWidgetScale;
  glassBackdrop?: boolean;
  sleepAfterSec?: SleepAfterSec;
}

export interface CatOnDutyBridge {
  version: string;
  pushSignal: (signal: HostSignalPayload) => void;
  setConfig: (config: HostConfigPayload) => void;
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
} {
  const sp = new URLSearchParams(window.location.search);
  const isMenuBar = sp.get('menubar') === '1';
  const theme: MenuBarTheme = sp.get('theme') === 'light' ? 'light' : 'dark';
  const toy: ToyType = sp.get('toy') === 'fish' ? 'fish' : 'yarn';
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
  return { isMenuBar, theme, toy, scale, glassBackdrop, sleepAfterSec };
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
 * Headless transparent desktop widget view (`?widget=1`) designed to be hosted
 * directly inside a Windows 11 WebView2 (or macOS WKWebView) borderless window.
 *
 * Uses the exact v5.1 60fps @2x canvas renderer & 5-stage state machine while
 * accepting live WorkBuddy process / JSONL / token-delta signals from the native host.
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

  const workBuddyRunningRef = useRef<boolean>(true);
  const isActiveRef = useRef<boolean>(false);
  const everActiveRef = useRef<boolean>(false);
  const lastActiveAtRef = useRef<number | null>(null);
  const calmAfterSecRef = useRef<number>(DEFAULT_CALM_AFTER_SEC);
  const idleEnteredAtRef = useRef<number | null>(Date.now());
  const stretchStartedAtRef = useRef<number | null>(null);
  const sleepAfterRef = useRef<SleepAfterSec>(sleepAfterSec);
  sleepAfterRef.current = sleepAfterSec;

  // Enforce 100% transparent backdrop for native WebView2 window composition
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

  const pushSignal = useCallback((signal: HostSignalPayload) => {
    const now = Date.now();
    if (typeof signal.workBuddyRunning === 'boolean') {
      workBuddyRunningRef.current = signal.workBuddyRunning;
    }
    if (
      typeof signal.effectiveCalmAfterSec === 'number' &&
      signal.effectiveCalmAfterSec >= 1.0 &&
      signal.effectiveCalmAfterSec <= 15.0
    ) {
      calmAfterSecRef.current = signal.effectiveCalmAfterSec;
    }

    const tailActive =
      signal.tailType === 'toolRunning' || signal.tailType === 'justSent';
    const tokenBurst = typeof signal.tokenDelta === 'number' && signal.tokenDelta > 0;
    const active = Boolean(signal.isActive || tailActive || tokenBurst);
    isActiveRef.current = active;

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
  }, []);

  const setConfig = useCallback((cfg: HostConfigPayload) => {
    if (cfg.theme === 'dark' || cfg.theme === 'light') setTheme(cfg.theme);
    if (cfg.toy === 'yarn' || cfg.toy === 'fish') setToy(cfg.toy);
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
  }, []);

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

  // 200ms lifecycle clock matching main state machine identically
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
            const remaining = Math.max(0, calmAfterSecRef.current - elapsed);
            setCalmCountdown(remaining);
            if (elapsed > calmAfterSecRef.current) {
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

  // Register window.__CAT_ON_DUTY__ bridge + WebView2 PostWebMessage listener
  useEffect(() => {
    const bridge: CatOnDutyBridge = {
      version: APP_VERSION,
      pushSignal,
      setConfig,
      triggerStretch,
      getState: () => ({
        version: APP_VERSION,
        state: stateRef.current,
        stretchMode: stretchModeRef.current,
        theme,
        toy,
        scale,
        glassBackdrop,
        sleepAfterSec,
      }),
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
  }, [pushSignal, setConfig, triggerStretch, theme, toy, scale, glassBackdrop, sleepAfterSec]);

  const isMenuBar = initial.isMenuBar;
  const effectiveGlass = isMenuBar ? false : glassBackdrop;
  const zoom = isMenuBar ? 1 : scale * 1.15;
  const logicalW = widthForState(catState);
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

  return (
    <div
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
          calmCountdown={calmCountdown}
          sharedClockRef={clockRef}
          onStretchFinish={finishStretch}
        />
      </div>
    </div>
  );
};
