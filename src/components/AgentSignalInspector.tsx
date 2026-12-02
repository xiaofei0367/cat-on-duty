import React from 'react';
import { Activity, Cpu, FileJson, Moon, Palette, Play, Power, Timer, Upload } from 'lucide-react';
import {
  CatState,
  DemoMode,
  ParsedTailResult,
  PetDerivedStatus,
  PetProfileState,
  SleepAfterSec,
  TOY_CATALOG,
  ToyType,
} from '../types/catOnDuty';
import { SAMPLE_JSONL_PRESETS } from '../engine/jsonlParser';
import { v6WidthForCatState } from '../engine/v6AtlasRenderer';
import { formatTokenCount } from '../engine/petGrowthEngine';

interface AgentSignalInspectorProps {
  catState: CatState;
  sleepAfterSec: SleepAfterSec;
  sleepCountdown: number | null;
  chaseToy: ToyType;
  demoMode: DemoMode;
  workBuddyRunning: boolean;
  jsonlText: string;
  parsedTail: ParsedTailResult;
  effectiveCalmAfter: number;
  calmCountdown: number | null;
  petProfile: PetProfileState;
  petDerived: PetDerivedStatus;
  onSetDemoMode: (mode: DemoMode) => void;
  onSetToy: (toy: ToyType) => void;
  onSetSleepAfter: (sec: SleepAfterSec) => void;
  onToggleWorkBuddy: (running: boolean) => void;
  onChangeJsonl: (text: string) => void;
  onAppendJsonl: (line: string) => void;
  onTriggerStretchToSit: () => void;
  onTriggerStretchToSleep: () => void;
  onFeedTokens: (deltaTokens: number) => void;
  onOpenGrowthTab: () => void;
}

const SLEEP_AFTER_OPTIONS: Array<{ value: SleepAfterSec; label: string }> = [
  { value: 15, label: '15s 预览' },
  { value: 60, label: '1 分钟' },
  { value: 180, label: '3 分钟' },
  { value: 300, label: '5 分钟' },
];

const DEMO_LABELS: Record<DemoMode, string> = {
  auto: '自动流转',
  busy: '追球工作',
  idle: '蹲坐守球',
  sleep: '久闲趴睡',
};

const STATE_INFO: Record<CatState, { label: string; desc: string }> = {
  busy: {
    label: 'busy',
    desc: '干活中 — 小猫奔跑追逐玩具，任务完成后平稳减速、无缝衔接到伸懒腰',
  },
  stretchToSit: {
    label: 'stretch → sit',
    desc: '任务刚完成 — 2.6s 同源 @2x 柔边补间弓背伸懒腰，首尾无缝接回蹲坐',
  },
  idle: {
    label: 'idle',
    desc: '蹲坐守玩具 — 玩具乖乖停在身旁，每 3.2s 眨眼，久闲后自动再伸懒腰入睡',
  },
  stretchToSleep: {
    label: 'stretch → sleep',
    desc: '久闲犯困 — 2.6s 丝滑伸懒腰后顺势蜷身，无缝融入趴睡姿态',
  },
  sleep: {
    label: 'sleep',
    desc: '长期空闲 — 趴睡守着玩具飘出轻柔 z，新任务一来瞬间唤醒',
  },
};

function formatCountdown(sec: number): string {
  const s = Math.ceil(sec);
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}m${String(r).padStart(2, '0')}s`;
  }
  return `${s}s`;
}

export const AgentSignalInspector: React.FC<AgentSignalInspectorProps> = ({
  catState,
  sleepAfterSec,
  sleepCountdown,
  chaseToy,
  demoMode,
  workBuddyRunning,
  jsonlText,
  parsedTail,
  effectiveCalmAfter,
  calmCountdown,
  petProfile,
  petDerived,
  onSetDemoMode,
  onSetToy,
  onSetSleepAfter,
  onToggleWorkBuddy,
  onChangeJsonl,
  onAppendJsonl,
  onTriggerStretchToSit,
  onTriggerStretchToSleep,
  onFeedTokens,
  onOpenGrowthTab,
}) => {
  const info = STATE_INFO[catState];
  const currentW = v6WidthForCatState(catState, petDerived.stage);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSetDemoMode('auto');
        onToggleWorkBuddy(true);
        onChangeJsonl(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left column: Lifecycle & Signal Controls */}
      <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-medium text-zinc-100">状态机与作息节奏</h3>
          </div>
          <span className="font-mono text-[11px] text-zinc-300 tabular-nums whitespace-nowrap">
            {info.label} ({currentW}×18pt)
          </span>
        </div>

        <p className="text-xs text-zinc-400">{info.desc}</p>

        {/* WorkBuddy Signal Source + Pet Growth Quick Card */}
        <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                <span>WorkBuddy 会话监听</span>
              </div>
              <div className="truncate font-mono text-[10px] text-zinc-500">
                ~/.workbuddy/projects/*/*.jsonl
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleWorkBuddy(!workBuddyRunning)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                workBuddyRunning
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/25'
                  : 'bg-zinc-800 text-zinc-400 ring-1 ring-zinc-700 hover:bg-zinc-700'
              }`}
            >
              {workBuddyRunning ? <Power className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
              <span>{workBuddyRunning ? '运行中' : '已离线'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-zinc-200">
                <Palette className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate font-medium">
                  {petProfile.petName} · {petDerived.breedMeta.name} · Lv.{petDerived.stage} {petDerived.stageMeta.title}
                </span>
              </div>
              <div className="truncate font-mono text-[11px] text-zinc-400 tabular-nums">
                今日投喂 {formatTokenCount(petDerived.activeTodayTokens)} · 20M / 100M 进化
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onFeedTokens(20_000_000)}
                className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 font-mono text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25 whitespace-nowrap"
              >
                +20M
              </button>
              <button
                type="button"
                onClick={onOpenGrowthTab}
                className="rounded-md border border-zinc-700 bg-zinc-800/90 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-700 whitespace-nowrap"
              >
                投喂 / 换装
              </button>
            </div>
          </div>
        </div>

        {/* Demo Mode, Toy & Stretch Preview Controls */}
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-xs font-medium text-zinc-300">
              形态预览模式
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['auto', 'busy', 'idle', 'sleep'] as DemoMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSetDemoMode(mode)}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                    demoMode === mode
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                      : 'border-zinc-800 bg-zinc-950/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {DEMO_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="mb-1.5 text-xs font-medium text-zinc-300">
                追逐玩具（5 款 · 奔跑与休息统一伴随）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TOY_CATALOG.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSetToy(item.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      chaseToy === item.id
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-zinc-800 bg-zinc-950/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                    }`}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-zinc-300">
                伸懒腰转场测试 (2.6s)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onTriggerStretchToSit}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                    catState === 'stretchToSit'
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  伸懒腰→坐
                </button>
                <button
                  type="button"
                  onClick={onTriggerStretchToSleep}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                    catState === 'stretchToSleep'
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                      : 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  伸懒腰→睡
                </button>
              </div>
            </div>
          </div>

          {/* Idle -> Sleep Duration Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
                <Timer className="h-3.5 w-3.5 text-emerald-400" />
                <span>蹲坐多久后伸懒腰入睡</span>
              </span>
              {catState === 'stretchToSleep' ? (
                <span className="font-mono text-[11px] text-amber-300 whitespace-nowrap">
                  正在伸懒腰趴下…
                </span>
              ) : catState === 'idle' && sleepCountdown !== null ? (
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums whitespace-nowrap">
                  {formatCountdown(sleepCountdown)} 后入睡
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {SLEEP_AFTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSetSleepAfter(opt.value)}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition whitespace-nowrap tabular-nums ${
                    sleepAfterSec === opt.value
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-950/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Telemetry Readout */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 font-mono text-[11px] tabular-nums">
          <div>
            <div className="text-zinc-500">tailType</div>
            <div className="mt-0.5 text-zinc-200">{parsedTail.tailType}</div>
          </div>
          <div>
            <div className="text-zinc-500">calmWindow</div>
            <div className="mt-0.5 text-zinc-200">
              {calmCountdown !== null
                ? `${calmCountdown.toFixed(1)}s / ${effectiveCalmAfter.toFixed(1)}s`
                : `${effectiveCalmAfter.toFixed(1)}s`}
            </div>
          </div>
          <div>
            <div className="text-zinc-500">canvasSize</div>
            <div className="mt-0.5 text-zinc-200">{currentW}×18pt</div>
          </div>
        </div>
      </div>

      {/* Right column: JSONL Tail Simulator */}
      <div className="flex flex-col space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileJson className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-medium text-zinc-100">
              会话日志尾部解析器 (latestSessionTail / .jsonl)
            </h3>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700">
            <Upload className="h-3.5 w-3.5 text-sky-400" />
            <span>导入真实 .jsonl</span>
            <input
              type="file"
              accept=".jsonl,.json,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Preset buttons */}
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(SAMPLE_JSONL_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                onSetDemoMode('auto');
                onToggleWorkBuddy(true);
                onChangeJsonl(preset.content);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
              title={preset.description}
            >
              <Play className="h-2.5 w-2.5 text-emerald-400" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        <textarea
          value={jsonlText}
          onChange={(e) => {
            onSetDemoMode('auto');
            onChangeJsonl(e.target.value);
          }}
          rows={6}
          spellCheck={false}
          className="w-full flex-1 rounded-xl border border-zinc-800 bg-[#0d0e11] p-3 font-mono text-xs leading-relaxed text-zinc-200 focus:border-sky-500/60 focus:outline-none"
          placeholder='{"type":"function_call","name":"bash","arguments":{"cmd":"npm test"}}'
        />

        {/* Quick append events */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onSetDemoMode('auto');
                onToggleWorkBuddy(true);
                onAppendJsonl('{"type":"message","role":"user","content":"Run unit tests"}');
              }}
              className="rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
            >
              + user message
            </button>
            <button
              type="button"
              onClick={() => {
                onSetDemoMode('auto');
                onToggleWorkBuddy(true);
                onAppendJsonl('{"type":"function_call","name":"run_tests","arguments":{}}');
              }}
              className="rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
            >
              + function_call
            </button>
            <button
              type="button"
              onClick={() => {
                onSetDemoMode('auto');
                onToggleWorkBuddy(true);
                onAppendJsonl('{"type":"function_call_result","name":"run_tests","ok":true}');
              }}
              className="rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
            >
              + function_call_result
            </button>
            <button
              type="button"
              onClick={() => {
                onSetDemoMode('auto');
                onToggleWorkBuddy(true);
                onAppendJsonl(
                  `{"id":"evt-${Date.now()}","type":"message","role":"assistant","content":"All tests passed!","usage":{"input_tokens":420000,"output_tokens":14500,"cache_read_input_tokens":4600000}}`
                );
              }}
              className="rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
            >
              + assistant (+5M usage)
            </button>
          </div>

          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            行数 {parsedTail.validJsonLines}/{parsedTail.totalLines} · 日志 Token {formatTokenCount(parsedTail.tokensInLog)}
          </span>
        </div>
      </div>
    </section>
  );
};
