import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CatState,
  DEFAULT_CALM_AFTER_SEC,
  DEFAULT_SLEEP_AFTER_SEC,
  DemoMode,
  MenuBarTheme,
  SleepAfterSec,
  STRETCH_DURATION_SEC,
  StretchMode,
  ToyType,
} from '../types/catOnDuty';
import { parseSessionTail, SAMPLE_JSONL_PRESETS } from '../engine/jsonlParser';

const STORAGE_TOY_KEY = 'cat_on_duty_chase_toy';
const STORAGE_THEME_KEY = 'cat_on_duty_theme';
const STORAGE_SLEEP_AFTER_KEY = 'cat_on_duty_sleep_after_sec';

function loadSleepAfterSec(): SleepAfterSec {
  const saved = Number(localStorage.getItem(STORAGE_SLEEP_AFTER_KEY));
  if (saved === 15 || saved === 60 || saved === 180 || saved === 300) {
    return saved;
  }
  return DEFAULT_SLEEP_AFTER_SEC;
}

export interface AnimationClock {
  chaseTime: number;
  chaseFrame: number;
  chaseTick: number;
  idleTime: number;
  stretchTime: number;
  sleepTime: number;
}

export function useCatStateMachine() {
  const [chaseToy, setChaseToyState] = useState<ToyType>(() => {
    const saved = localStorage.getItem(STORAGE_TOY_KEY);
    return saved === 'fish' ? 'fish' : 'yarn';
  });

  const [theme, setThemeState] = useState<MenuBarTheme>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [sleepAfterSec, setSleepAfterState] = useState<SleepAfterSec>(loadSleepAfterSec);
  const [demoMode, setDemoModeState] = useState<DemoMode>('auto');
  const [workBuddyRunning, setWorkBuddyRunning] = useState<boolean>(true);
  const [jsonlText, setJsonlText] = useState<string>(SAMPLE_JSONL_PRESETS.toolRunning.content);
  const [catState, setCatState] = useState<CatState>('busy');
  const [stretchMode, setStretchMode] = useState<StretchMode>('fromRun');
  const [sleepCountdown, setSleepCountdown] = useState<number | null>(null);
  const [calmCountdown, setCalmCountdown] = useState<number | null>(null);

  const lastSeenActivityRef = useRef<number | null>(Date.now());
  const everActiveRef = useRef<boolean>(true);
  const writeIntervalsRef = useRef<number[]>([]);
  const lastTailChangeRef = useRef<number | null>(null);
  const prevTailSigRef = useRef<string>('');
  const idleEnteredAtRef = useRef<number | null>(null);
  const stretchStartedAtRef = useRef<number | null>(null);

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

  const setChaseToy = useCallback((toy: ToyType) => {
    setChaseToyState(toy);
    localStorage.setItem(STORAGE_TOY_KEY, toy);
  }, []);

  const setTheme = useCallback((next: MenuBarTheme) => {
    setThemeState(next);
    localStorage.setItem(STORAGE_THEME_KEY, next);
  }, []);

  const setSleepAfterSec = useCallback((sec: SleepAfterSec) => {
    setSleepAfterState(sec);
    localStorage.setItem(STORAGE_SLEEP_AFTER_KEY, String(sec));
    idleEnteredAtRef.current = Date.now();
  }, []);

  const setDemoMode = useCallback((mode: DemoMode) => {
    setDemoModeState(mode);
    stretchStartedAtRef.current = null;
    if (mode !== 'auto') {
      setCalmCountdown(null);
      if (mode === 'idle') {
        idleEnteredAtRef.current = Date.now();
        clockRef.current.idleTime = 0;
      } else {
        idleEnteredAtRef.current = null;
        setSleepCountdown(null);
      }
      setCatState(mode);
    }
  }, []);

  const enterStretch = useCallback(
    (target: 'stretchToSit' | 'stretchToSleep', mode: StretchMode) => {
      clockRef.current.stretchTime = 0;
      stretchStartedAtRef.current = Date.now();
      setCalmCountdown(null);
      setSleepCountdown(null);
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
      setSleepCountdown(null);
      setCatState('sleep');
    }
  }, []);

  const parsedTail = useMemo(() => parseSessionTail(jsonlText), [jsonlText]);

  // Track intervals between JSONL log updates for adaptive calmAfter window
  useEffect(() => {
    const sig = `${parsedTail.totalLines}:${parsedTail.matchedLine ?? ''}`;
    if (prevTailSigRef.current && prevTailSigRef.current !== sig) {
      const now = Date.now();
      if (lastTailChangeRef.current !== null) {
        const dtSec = (now - lastTailChangeRef.current) / 1000;
        if (dtSec > 0.05 && dtSec < 30) {
          writeIntervalsRef.current = [...writeIntervalsRef.current.slice(-5), dtSec];
        }
      }
      lastTailChangeRef.current = now;
    } else if (!prevTailSigRef.current) {
      lastTailChangeRef.current = Date.now();
    }
    prevTailSigRef.current = sig;
  }, [parsedTail]);

  const effectiveCalmAfter = useMemo(() => {
    const intervals = writeIntervalsRef.current;
    if (intervals.length === 0) return DEFAULT_CALM_AFTER_SEC;
    const avg = intervals.reduce((sum, x) => sum + x, 0) / intervals.length;
    return Math.min(Math.max(avg * 1.5 + 1.0, 1.5), 8.0);
  }, [parsedTail]);

  // Unified lifecycle loop: busy -> stretchToSit -> idle -> stretchToSleep -> sleep
  const runSampleActivity = useCallback(() => {
    const now = Date.now();
    const current = stateRef.current;

    // Wall-clock fallback if browser tab was throttled during a stretch transition
    if (
      (current === 'stretchToSit' || current === 'stretchToSleep') &&
      stretchStartedAtRef.current !== null &&
      now - stretchStartedAtRef.current >= (STRETCH_DURATION_SEC + 0.15) * 1000
    ) {
      finishStretch(current);
      return;
    }

    if (demoMode !== 'auto') {
      setCalmCountdown(null);
      // Allow manual stretch previews to finish cleanly before holding demo state
      if (current === 'stretchToSit' || current === 'stretchToSleep') {
        return;
      }
      if (demoMode === 'idle') {
        if (idleEnteredAtRef.current === null) {
          idleEnteredAtRef.current = now;
        }
        const elapsedIdle = (now - idleEnteredAtRef.current) / 1000;
        setSleepCountdown(Math.max(0, sleepAfterSec - elapsedIdle));
        if (elapsedIdle >= sleepAfterSec) {
          setDemoModeState('sleep');
          enterStretch('stretchToSleep', 'sleep');
          return;
        }
      } else {
        setSleepCountdown(null);
      }
      if (current !== demoMode) {
        setCatState(demoMode);
      }
      return;
    }

    // Long inactive / process not running -> peacefully resting in sleep beside toy
    if (!workBuddyRunning) {
      stretchStartedAtRef.current = null;
      idleEnteredAtRef.current = null;
      everActiveRef.current = false;
      lastSeenActivityRef.current = null;
      setCalmCountdown(null);
      setSleepCountdown(null);
      if (current !== 'sleep') {
        setCatState('sleep');
      }
      return;
    }

    const running =
      parsedTail.tailType === 'toolRunning' || parsedTail.tailType === 'justSent';

    // Zero-latency wake-up from any non-busy state when a new task arrives
    if (running) {
      lastSeenActivityRef.current = now;
      everActiveRef.current = true;
      stretchStartedAtRef.current = null;
      idleEnteredAtRef.current = null;
      setCalmCountdown(null);
      setSleepCountdown(null);
      if (current !== 'busy') {
        setCatState('busy');
      }
      return;
    }

    switch (current) {
      case 'busy':
        if (everActiveRef.current && lastSeenActivityRef.current !== null) {
          const elapsed = (now - lastSeenActivityRef.current) / 1000;
          const remaining = Math.max(0, effectiveCalmAfter - elapsed);
          setCalmCountdown(remaining);
          if (elapsed > effectiveCalmAfter) {
            everActiveRef.current = false;
            enterStretch('stretchToSit', 'fromRun');
          }
        } else {
          enterStretch('stretchToSit', 'fromRun');
        }
        break;

      case 'stretchToSit':
      case 'stretchToSleep':
        // Driven smoothly at 60fps by CatLampCanvas -> finishStretch()
        break;

      case 'idle': {
        if (idleEnteredAtRef.current === null) {
          idleEnteredAtRef.current = now;
        }
        const elapsedIdle = (now - idleEnteredAtRef.current) / 1000;
        const remainingSleep = Math.max(0, sleepAfterSec - elapsedIdle);
        setSleepCountdown(remainingSleep);
        if (elapsedIdle >= sleepAfterSec) {
          enterStretch('stretchToSleep', 'sleep');
        }
        break;
      }

      case 'sleep':
        setCalmCountdown(null);
        setSleepCountdown(null);
        break;
    }
  }, [
    demoMode,
    workBuddyRunning,
    parsedTail.tailType,
    effectiveCalmAfter,
    sleepAfterSec,
    enterStretch,
    finishStretch,
  ]);

  useEffect(() => {
    runSampleActivity();
    const id = window.setInterval(runSampleActivity, 250);
    return () => window.clearInterval(id);
  }, [runSampleActivity]);

  const appendJsonlLine = useCallback((line: string) => {
    setJsonlText((prev) => (prev.trim() ? `${prev.trimEnd()}\n${line}` : line));
  }, []);

  const triggerStretchToSit = useCallback(() => {
    const tailActive =
      parsedTail.tailType === 'toolRunning' || parsedTail.tailType === 'justSent';
    const mode: StretchMode = stateRef.current === 'busy' ? 'fromRun' : 'sit';
    setDemoModeState(tailActive ? 'idle' : 'auto');
    setWorkBuddyRunning(true);
    everActiveRef.current = false;
    lastSeenActivityRef.current = null;
    enterStretch('stretchToSit', mode);
  }, [parsedTail.tailType, enterStretch]);

  const triggerStretchToSleep = useCallback(() => {
    const tailActive =
      parsedTail.tailType === 'toolRunning' || parsedTail.tailType === 'justSent';
    const mode: StretchMode = stateRef.current === 'sleep' ? 'fromSleep' : 'sleep';
    setDemoModeState(tailActive ? 'sleep' : 'auto');
    setWorkBuddyRunning(true);
    everActiveRef.current = false;
    lastSeenActivityRef.current = null;
    enterStretch('stretchToSleep', mode);
  }, [parsedTail.tailType, enterStretch]);

  return {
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
  };
}
