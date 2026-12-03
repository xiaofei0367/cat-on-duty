import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CatState,
  DEFAULT_CALM_AFTER_SEC,
  DEFAULT_SLEEP_AFTER_SEC,
  DemoMode,
  MenuBarTheme,
  normalizeToy,
  PetBreedId,
  PetProfileState,
  PetStage,
  SleepAfterSec,
  StageModeSelection,
  STRETCH_DURATION_SEC,
  StretchMode,
  ToyType,
} from '../types/catOnDuty';
import { parseSessionTail, SAMPLE_JSONL_PRESETS } from '../engine/jsonlParser';
import {
  addFeedTokens,
  derivePetStatus,
  loadLocalPetProfile,
  normalizePetProfile,
  resetTodayFeeding,
  sanitizeBreed,
  sanitizePetName,
  sanitizeStage,
  saveLocalPetProfile,
  setTodayTokensDirect,
  stepPetActivityTick,
} from '../engine/petGrowthEngine';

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
  const [chaseToy, setChaseToyState] = useState<ToyType>(() =>
    normalizeToy(localStorage.getItem(STORAGE_TOY_KEY))
  );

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

  const [petProfile, setPetProfileState] = useState<PetProfileState>(() => loadLocalPetProfile());
  const [previewTokens, setPreviewTokens] = useState<number | null>(null);

  const lastSeenActivityRef = useRef<number | null>(Date.now());
  const everActiveRef = useRef<boolean>(true);
  const writeIntervalsRef = useRef<number[]>([]);
  const lastTailChangeRef = useRef<number | null>(null);
  const prevTailSigRef = useRef<string>('');
  const prevLogTokensRef = useRef<number>(0);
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

  const updatePetProfile = useCallback((updater: (prev: PetProfileState) => PetProfileState) => {
    setPetProfileState((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        saveLocalPetProfile(next);
      }
      return next;
    });
  }, []);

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

  // Track intervals between JSONL log updates + feed newly extracted tokens into today's tally
  useEffect(() => {
    const sig = `${parsedTail.totalLines}:${parsedTail.matchedLine ?? ''}:${parsedTail.tokensInLog}`;
    if (prevTailSigRef.current && prevTailSigRef.current !== sig) {
      const now = Date.now();
      if (lastTailChangeRef.current !== null) {
        const dtSec = (now - lastTailChangeRef.current) / 1000;
        if (dtSec > 0.05 && dtSec < 30) {
          writeIntervalsRef.current = [...writeIntervalsRef.current.slice(-5), dtSec];
        }
      }
      lastTailChangeRef.current = now;

      const tokenDelta =
        parsedTail.tokensInLog > prevLogTokensRef.current
          ? parsedTail.tokensInLog - prevLogTokensRef.current
          : parsedTail.tokensInLog > 0
            ? parsedTail.tokensInLog
            : parsedTail.tailType === 'toolRunning' || parsedTail.tailType === 'justSent'
              ? 125_000
              : 0;

      if (tokenDelta > 0) {
        updatePetProfile((prev) => addFeedTokens(prev, tokenDelta, 0, 0, now));
      }
    } else if (!prevTailSigRef.current) {
      lastTailChangeRef.current = Date.now();
    }
    prevTailSigRef.current = sig;
    prevLogTokensRef.current = parsedTail.tokensInLog;
  }, [parsedTail, updatePetProfile]);

  const effectiveCalmAfter = useMemo(() => {
    const intervals = writeIntervalsRef.current;
    if (intervals.length === 0) return DEFAULT_CALM_AFTER_SEC;
    const avg = intervals.reduce((sum, x) => sum + x, 0) / intervals.length;
    return Math.min(Math.max(avg * 1.5 + 1.0, 1.5), 8.0);
  }, [parsedTail]);

  // Unified WorkBuddy lifecycle loop: busy -> stretchToSit -> idle -> stretchToSleep -> sleep
  const runSampleActivity = useCallback(() => {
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

    if (demoMode !== 'auto') {
      setCalmCountdown(null);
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

    const running = parsedTail.tailType === 'toolRunning' || parsedTail.tailType === 'justSent';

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

  // 1s activity duration & automatic local 00:00 midnight rollover check
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      updatePetProfile((prev) => stepPetActivityTick(prev, stateRef.current, 1.0, 0, now));
    }, 1000);
    return () => window.clearInterval(id);
  }, [updatePetProfile]);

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

  // Daily Feeding & Electronic Pet Actions
  const setPetName = useCallback(
    (name: string) => {
      updatePetProfile((prev) => ({
        ...prev,
        petName: sanitizePetName(name),
        lastUpdatedAt: Date.now(),
      }));
    },
    [updatePetProfile]
  );

  const setPetBreed = useCallback(
    (breed: PetBreedId) => {
      updatePetProfile((prev) => ({
        ...prev,
        breed: sanitizeBreed(breed),
        lastUpdatedAt: Date.now(),
      }));
    },
    [updatePetProfile]
  );

  const setGrowthEnabled = useCallback(
    (enabled: boolean) => {
      setPreviewTokens(null);
      updatePetProfile((prev) => ({
        ...prev,
        growthEnabled: enabled,
        lastUpdatedAt: Date.now(),
      }));
    },
    [updatePetProfile]
  );

  const setStageMode = useCallback(
    (mode: StageModeSelection) => {
      setPreviewTokens(null);
      const now = Date.now();
      if (mode === 'auto') {
        updatePetProfile((prev) => ({
          ...prev,
          growthEnabled: true,
          lastUpdatedAt: now,
        }));
        return;
      }
      const stage = sanitizeStage(mode);
      updatePetProfile((prev) => {
        const unlocked = prev.unlockedStages.includes(stage)
          ? prev.unlockedStages
          : ([...prev.unlockedStages, stage].sort((a, b) => a - b) as PetStage[]);
        return {
          ...prev,
          growthEnabled: false,
          manualStage: stage,
          unlockedStages: unlocked,
          lastUpdatedAt: now,
        };
      });
    },
    [updatePetProfile]
  );

  const setTodayTokens = useCallback(
    (tokens: number) => {
      setPreviewTokens(null);
      updatePetProfile((prev) =>
        setTodayTokensDirect({ ...prev, growthEnabled: true }, tokens, Date.now())
      );
    },
    [updatePetProfile]
  );

  const feedTokens = useCallback(
    (deltaTokens: number) => {
      setPreviewTokens(null);
      updatePetProfile((prev) =>
        addFeedTokens({ ...prev, growthEnabled: true }, deltaTokens, 0, 0, Date.now())
      );
    },
    [updatePetProfile]
  );

  const resetTodayMidnight = useCallback(() => {
    setPreviewTokens(null);
    updatePetProfile((prev) => resetTodayFeeding(prev, Date.now()));
  }, [updatePetProfile]);

  const importPetProfileJson = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText);
      const normalized = normalizePetProfile(parsed);
      setPreviewTokens(null);
      setPetProfileState(normalized);
      saveLocalPetProfile(normalized);
      return true;
    } catch {
      return false;
    }
  }, []);

  const petDerived = useMemo(
    () => derivePetStatus(petProfile, catState, previewTokens),
    [petProfile, catState, previewTokens]
  );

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
    petProfile,
    petDerived,
    previewTokens,
    setPreviewTokens,
    setPetName,
    setPetBreed,
    setGrowthEnabled,
    setStageMode,
    setTodayTokens,
    feedTokens,
    resetTodayMidnight,
    importPetProfileJson,
  };
}
