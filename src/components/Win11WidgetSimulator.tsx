import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Lock,
  Moon,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Sun,
  Unlock,
  Volume2,
  Wifi,
} from 'lucide-react';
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
  WinWidgetConfig,
  WinWidgetScale,
} from '../types/catOnDuty';
import { AnimationClock } from '../hooks/useCatStateMachine';
import { loadV6AtlasBank } from '../engine/v6AtlasRenderer';
import { formatTokenCount, PET_BREEDS, PET_STAGES } from '../engine/petGrowthEngine';
import { generateMenuBarGif } from '../engine/menuBarPromoRenderer';
import { CatLampCanvas } from './CatLampCanvas';

interface Win11WidgetSimulatorProps {
  catState: CatState;
  stretchMode: StretchMode;
  chaseToy: ToyType;
  theme: MenuBarTheme;
  workBuddyRunning: boolean;
  calmCountdown: number | null;
  winConfig: WinWidgetConfig;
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
  onChangeConfig: (next: Partial<WinWidgetConfig>) => void;
  onResetPosition: () => void;
}

const TASKBAR_H = 44;
const EDGE_MARGIN = 12;
const SNAP_THRESHOLD = 18;

export const Win11WidgetSimulator: React.FC<Win11WidgetSimulatorProps> = ({
  catState,
  stretchMode,
  chaseToy,
  theme,
  workBuddyRunning,
  calmCountdown,
  winConfig,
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
  onChangeConfig,
  onResetPosition,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [stageSize, setStageSize] = useState({ w: 860, h: 360 });
  const [widgetSize, setWidgetSize] = useState({ w: 120, h: 46 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(petProfile.petName);
  const [exportingGif, setExportingGif] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  );
  const [dateText] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  });

  const dragStartRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  // Measure desktop stage and floating widget bounds
  useEffect(() => {
    const stageEl = stageRef.current;
    const widgetEl = widgetRef.current;
    if (!stageEl) return;

    const updateSizes = () => {
      const sRect = stageEl.getBoundingClientRect();
      if (sRect.width > 0 && sRect.height > 0) {
        setStageSize({ w: sRect.width, h: sRect.height });
      }
      if (widgetEl) {
        const wRect = widgetEl.getBoundingClientRect();
        if (wRect.width > 0 && wRect.height > 0) {
          setWidgetSize({ w: wRect.width, h: wRect.height });
        }
      }
    };

    updateSizes();
    const ro = new ResizeObserver(updateSizes);
    ro.observe(stageEl);
    if (widgetEl) ro.observe(widgetEl);
    return () => ro.disconnect();
  }, [catState, winConfig.scale, winConfig.glassBackdrop]);

  // Close context menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        widgetRef.current &&
        !widgetRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const desktopH = Math.max(120, stageSize.h - TASKBAR_H);

  const clampCoords = useCallback(
    (x: number, y: number) => {
      const maxX = Math.max(EDGE_MARGIN, stageSize.w - widgetSize.w - EDGE_MARGIN);
      const maxY = Math.max(EDGE_MARGIN, desktopH - widgetSize.h - EDGE_MARGIN);
      return {
        x: Math.max(EDGE_MARGIN, Math.min(maxX, x)),
        y: Math.max(EDGE_MARGIN, Math.min(maxY, y)),
      };
    },
    [stageSize.w, desktopH, widgetSize.w, widgetSize.h]
  );

  // Convert normalized ratio -> pixel top-left
  const computedPos = clampCoords(
    winConfig.xRatio * stageSize.w - widgetSize.w / 2,
    winConfig.yRatio * desktopH - widgetSize.h / 2
  );

  const activePos = dragPos ?? computedPos;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button[data-widget-menu-trigger="true"]')) {
      return;
    }
    if (winConfig.pinned) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setMenuOpen(false);
    setIsDragging(true);
    setDragPos(activePos);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: activePos.x,
      originY: activePos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    const dx = e.clientX - start.startClientX;
    const dy = e.clientY - start.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      start.moved = true;
    }

    const next = clampCoords(start.originX + dx, start.originY + dy);
    setDragPos(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    dragStartRef.current = null;
    setIsDragging(false);

    if (dragPos && start.moved) {
      // Gentle magnetic edge snapping
      let finalX = dragPos.x;
      let finalY = dragPos.y;
      const maxX = Math.max(EDGE_MARGIN, stageSize.w - widgetSize.w - EDGE_MARGIN);
      const maxY = Math.max(EDGE_MARGIN, desktopH - widgetSize.h - EDGE_MARGIN);

      if (finalX - EDGE_MARGIN < SNAP_THRESHOLD) finalX = EDGE_MARGIN;
      if (maxX - finalX < SNAP_THRESHOLD) finalX = maxX;
      if (finalY - EDGE_MARGIN < SNAP_THRESHOLD) finalY = EDGE_MARGIN;
      if (maxY - finalY < SNAP_THRESHOLD) finalY = maxY;

      const xRatio = Math.max(0.05, Math.min(0.95, (finalX + widgetSize.w / 2) / stageSize.w));
      const yRatio = Math.max(0.08, Math.min(0.92, (finalY + widgetSize.h / 2) / desktopH));
      onChangeConfig({ xRatio, yRatio });
    }
    setDragPos(null);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuOpen((prev) => !prev);
  };

  const handleExportCurrentWinGif = async () => {
    setExportingGif(true);
    try {
      const bank = await loadV6AtlasBank();
      const blob = await generateMenuBarGif(bank, {
        style: 'win11-widget',
        theme,
        toy: chaseToy,
        aspect: '16:9',
        forcedState: catState,
        morph: petDerived.morph,
        petName: petProfile.petName,
        winWidget: {
          xRatio: winConfig.xRatio,
          yRatio: winConfig.yRatio,
          scale: winConfig.scale,
          glassBackdrop: winConfig.glassBackdrop,
        },
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cat-on-duty-v${APP_VERSION}-win11-${petProfile.breed}-${catState}-${theme}-${chaseToy}.gif`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setExportingGif(false);
    }
  };

  const isDark = theme === 'dark';
  const menuAlignRight = activePos.x + widgetSize.w / 2 > stageSize.w * 0.58;
  const menuOpenUpward = activePos.y > desktopH * 0.55;
  const toyLabel = getToyMeta(chaseToy).name;
  const modeSuffix = petProfile.growthEnabled ? '' : '（手动档）';
  const tooltip = `${petProfile.petName} · ${petDerived.breedMeta.name} · Lv.${petDerived.stage} ${petDerived.stageMeta.title}${modeSuffix} — 奔跑追${toyLabel}=干活中`;

  const commitRename = () => {
    onSetPetName(draftName);
    setRenaming(false);
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-zinc-100">
            Windows 11 桌面置顶悬浮小挂件模拟
          </h2>
          <p className="text-xs text-zinc-400">
            按住小猫可自由拖到桌面任意位置并自动贴边，右键或点菜单按钮切换倍率、毛玻璃底与追逐物。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scale selector */}
          <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            {([1, 1.5, 2] as WinWidgetScale[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChangeConfig({ scale: s })}
                className={`rounded-md px-2 py-1 font-mono tabular-nums transition whitespace-nowrap shrink-0 ${
                  winConfig.scale === s
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          {/* Acrylic / Borderless toggle */}
          <button
            type="button"
            onClick={() => onChangeConfig({ glassBackdrop: !winConfig.glassBackdrop })}
            className="rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 whitespace-nowrap shrink-0"
          >
            {winConfig.glassBackdrop ? '毛玻璃胶囊' : '透明无底'}
          </button>

          {/* Export current Win11 state GIF */}
          <button
            type="button"
            disabled={exportingGif}
            onClick={handleExportCurrentWinGif}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingGif ? '导出中...' : '导出当前 Win11 动图 (.gif)'}</span>
          </button>

          {/* Dark / Light Win11 theme */}
          <button
            type="button"
            onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 whitespace-nowrap shrink-0"
          >
            {isDark ? (
              <Moon className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span>{isDark ? 'Win11 深色' : 'Win11 浅色'}</span>
          </button>
        </div>
      </div>

      {/* Simulated Windows 11 Desktop Canvas */}
      <div
        ref={stageRef}
        className={`relative h-[340px] w-full overflow-hidden rounded-2xl border select-none transition-colors sm:h-[380px] ${
          isDark
            ? 'border-zinc-700/70 bg-gradient-to-br from-[#101521] via-[#131a29] to-[#0e131d]'
            : 'border-zinc-300 bg-gradient-to-br from-[#e3edf9] via-[#ebf2fb] to-[#dfe8f5]'
        }`}
      >
        {/* Subtle Bloom ambient highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? 'radial-gradient(circle at 58% 42%, rgba(56,189,248,0.14), transparent 52%)'
              : 'radial-gradient(circle at 58% 42%, rgba(56,189,248,0.22), transparent 52%)',
          }}
        />

        {/* Background simulated WorkBuddy Window */}
        <div
          className={`pointer-events-none absolute left-5 top-5 bottom-[60px] w-[62%] max-w-[540px] rounded-xl border transition-colors ${
            isDark
              ? 'border-white/10 bg-[#181b22]/85'
              : 'border-slate-900/10 bg-white/85'
          }`}
        >
          {/* Win11 Window Title Bar */}
          <div
            className={`flex h-9 items-center justify-between border-b px-3.5 text-xs ${
              isDark
                ? 'border-white/10 text-zinc-200'
                : 'border-slate-900/10 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              <span
                className={`inline-flex h-4 w-4 items-center justify-center rounded text-[10px] font-bold text-white ${
                  workBuddyRunning ? 'bg-emerald-500' : 'bg-zinc-500'
                }`}
              >
                W
              </span>
              <span>
                {workBuddyRunning ? 'WorkBuddy — cat-on-duty' : 'Desktop · Windows 11'}
              </span>
            </div>
            <div className="flex items-center gap-3.5 opacity-60">
              <span>─</span>
              <span>□</span>
              <span>✕</span>
            </div>
          </div>

          {/* Subtle mock agent code workspace lines */}
          <div className="space-y-3 p-4">
            <div className="flex items-center gap-2 text-[11px] font-mono opacity-60">
              <span>%USERPROFILE%\.workbuddy\projects\cat-on-duty\session.jsonl</span>
            </div>
            <div className="space-y-2.5 pt-1">
              <div
                className={`h-2.5 w-[44%] rounded-full ${
                  isDark ? 'bg-sky-400/35' : 'bg-sky-600/30'
                }`}
              />
              <div
                className={`h-2.5 w-[72%] rounded-full ${
                  isDark ? 'bg-white/12' : 'bg-slate-900/12'
                }`}
              />
              <div
                className={`h-2.5 w-[58%] rounded-full ${
                  isDark ? 'bg-white/10' : 'bg-slate-900/10'
                }`}
              />
              <div
                className={`h-2.5 w-[78%] rounded-full ${
                  isDark ? 'bg-emerald-400/30' : 'bg-emerald-600/25'
                }`}
              />
              <div
                className={`h-2.5 w-[50%] rounded-full ${
                  isDark ? 'bg-white/10' : 'bg-slate-900/10'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Always-on-Top Freely Draggable Floating Cat Widget */}
        <div
          ref={widgetRef}
          title={tooltip}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onContextMenu={handleContextMenu}
          style={{
            transform: `translate3d(${Math.round(activePos.x)}px, ${Math.round(activePos.y)}px, 0)`,
          }}
          className={`group absolute left-0 top-0 z-20 flex items-center gap-1.5 touch-none ${
            winConfig.pinned
              ? 'cursor-default'
              : isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
          } ${
            isDragging ? '' : 'transition-transform duration-150 ease-out'
          } ${
            winConfig.glassBackdrop
              ? isDark
                ? 'rounded-2xl border border-white/15 bg-[#202227]/82 px-3 py-2 shadow-2xl shadow-black/50 backdrop-blur-xl'
                : 'rounded-2xl border border-slate-900/12 bg-white/88 px-3 py-2 shadow-xl shadow-slate-900/15 backdrop-blur-xl'
              : 'rounded-xl px-1.5 py-1 hover:ring-1 hover:ring-sky-400/40'
          }`}
        >
          <CatLampCanvas
            state={catState}
            stretchMode={stretchMode}
            toy={chaseToy}
            dark={isDark}
            zoom={winConfig.scale * 1.15}
            morph={petDerived.morph}
            calmCountdown={calmCountdown}
            sharedClockRef={sharedClockRef}
            onStretchFinish={onStretchFinish}
          />

          <button
            type="button"
            data-widget-menu-trigger="true"
            aria-label="打开挂件菜单"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
              menuOpen
                ? isDark
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-900/12 text-slate-900'
                : isDark
                ? 'text-zinc-400 opacity-50 group-hover:opacity-100 hover:bg-white/10 hover:text-white'
                : 'text-slate-500 opacity-50 group-hover:opacity-100 hover:bg-slate-900/10 hover:text-slate-900'
            }`}
          >
            {winConfig.pinned ? (
              <Lock className="h-3 w-3" />
            ) : (
              <MoreHorizontal className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Win11 Fluent Context Menu */}
          {menuOpen && (
            <div
              ref={menuRef}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute z-30 w-56 rounded-xl border p-1.5 text-xs shadow-2xl backdrop-blur-xl ${
                menuAlignRight ? 'right-0' : 'left-0'
              } ${menuOpenUpward ? 'bottom-full mb-2' : 'top-full mt-2'} ${
                isDark
                  ? 'border-white/12 bg-[#23262d]/95 text-zinc-100'
                  : 'border-slate-900/12 bg-white/95 text-slate-900'
              }`}
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium opacity-80">
                <div>Cat on Duty v{APP_VERSION} · Windows 11</div>
                <div className="mt-0.5 text-[10px] opacity-90">
                  {petProfile.petName} · {petDerived.breedMeta.name} · Lv.{petDerived.stage} {petDerived.stageMeta.title}{modeSuffix}
                </div>
                <div className="mt-0.5 font-mono text-[10px] tabular-nums opacity-75">
                  {petProfile.growthEnabled
                    ? `今日投喂 ${formatTokenCount(petDerived.activeTodayTokens)} · 00:00 重置`
                    : `手动固定 · 今日已用 ${formatTokenCount(petDerived.activeTodayTokens)}`}
                </div>
              </div>
              <div className={`my-1 h-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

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
                    className={`min-w-0 flex-1 rounded-md border px-2 py-1 text-xs outline-none ${
                      isDark
                        ? 'border-white/15 bg-zinc-900 text-zinc-100 focus:border-emerald-500'
                        : 'border-slate-300 bg-white text-slate-900 focus:border-emerald-500'
                    }`}
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-emerald-500 px-2 py-1 text-[11px] font-medium text-zinc-950 hover:bg-emerald-400 shrink-0"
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
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                    isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Pencil className="h-3 w-3 opacity-75" />
                    <span>给小猫取名…</span>
                  </span>
                  <span className="max-w-[78px] truncate text-[10px] opacity-70">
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
                        ? 'bg-emerald-500 text-white'
                        : isDark
                          ? 'bg-white/8 text-zinc-300 hover:bg-white/15'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
                            ? 'bg-emerald-500 text-white'
                            : isDark
                              ? 'bg-white/8 text-zinc-300 hover:bg-white/15'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {active && <Check className="h-2.5 w-2.5" />}
                        <span>Lv.{st.stage} {st.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className={`my-1 h-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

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
                          ? 'bg-emerald-500 text-white'
                          : isDark
                            ? 'bg-white/8 text-zinc-300 hover:bg-white/15'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className={`my-1 h-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

              <div className="px-2.5 py-1">
                <div className="mb-1 text-[10px] opacity-60">切换玩具（5 款）</div>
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
                          ? 'bg-emerald-500 text-white'
                          : isDark
                            ? 'bg-white/8 text-zinc-300 hover:bg-white/15'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {chaseToy === t.id && <Check className="h-2.5 w-2.5" />}
                      <span>{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={`my-1 h-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

              <div className="flex items-center justify-between px-2.5 py-1">
                <span className="opacity-70">挂件倍率</span>
                <div className="flex items-center gap-1">
                  {([1, 1.5, 2] as WinWidgetScale[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeConfig({ scale: s })}
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition ${
                        winConfig.scale === s
                          ? 'bg-sky-500 text-white'
                          : isDark
                          ? 'bg-white/8 text-zinc-300 hover:bg-white/15'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onChangeConfig({ glassBackdrop: !winConfig.glassBackdrop });
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                }`}
              >
                <span>背景样式</span>
                <span className="opacity-65">
                  {winConfig.glassBackdrop ? '毛玻璃胶囊' : '透明无底'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeConfig({ pinned: !winConfig.pinned });
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                }`}
              >
                <span className="flex w-4 items-center justify-center">
                  {winConfig.pinned ? (
                    <Unlock className="h-3.5 w-3.5 opacity-75" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 opacity-75" />
                  )}
                </span>
                <span>{winConfig.pinned ? '解除位置锁定' : '锁定挂件位置'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetPosition();
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                }`}
              >
                <span className="flex w-4 items-center justify-center">
                  <RotateCcw className="h-3.5 w-3.5 opacity-75" />
                </span>
                <span>重置回右上角</span>
              </button>

              <div className={`my-1 h-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

              <button
                type="button"
                onClick={() => {
                  onTriggerStretchToSit();
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                }`}
              >
                <span>伸懒腰 → 蹲坐 (2.6s)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onTriggerStretchToSleep();
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                }`}
              >
                <span>伸懒腰 → 趴睡 (2.6s)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleProcess(!workBuddyRunning);
                  setMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/6'
                }`}
              >
                <span>{workBuddyRunning ? '模拟长期无任务（趴睡）' : '恢复监听任务'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Windows 11 Centered Taskbar */}
        <div
          className={`absolute inset-x-0 bottom-0 flex h-11 items-center justify-between border-t px-4 backdrop-blur-xl ${
            isDark
              ? 'border-white/10 bg-[#1c1e24]/92 text-zinc-100'
              : 'border-slate-900/10 bg-[#f3f6fb]/92 text-slate-900'
          }`}
        >
          {/* Left spacer */}
          <div className="hidden w-28 text-[11px] opacity-60 sm:block">
            21°C 晴
          </div>

          {/* Centered Win11 App Icons */}
          <div className="flex items-center gap-3">
            {/* Win11 Start Icon */}
            <div className="grid h-5 w-5 grid-cols-2 gap-[2px] p-[1px]">
              <span className={isDark ? 'bg-sky-400' : 'bg-blue-600'} />
              <span className={isDark ? 'bg-sky-400' : 'bg-blue-600'} />
              <span className={isDark ? 'bg-sky-400' : 'bg-blue-600'} />
              <span className={isDark ? 'bg-sky-400' : 'bg-blue-600'} />
            </div>

            {/* Explorer */}
            <div className="h-4.5 w-5 rounded-[3px] bg-amber-400/90" />

            {/* Terminal */}
            <div className="flex h-5 w-5 items-center justify-center rounded bg-zinc-800 font-mono text-[9px] font-bold text-zinc-100">
              &gt;_
            </div>

            {/* WorkBuddy active taskbar icon */}
            <button
              type="button"
              onClick={() => onToggleProcess(!workBuddyRunning)}
              title="点击切换 WorkBuddy 运行/离线"
              className="relative flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-white/10"
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold text-white transition ${
                  workBuddyRunning ? 'bg-emerald-500' : 'bg-zinc-500/70'
                }`}
              >
                W
              </span>
              {workBuddyRunning && (
                <span className="absolute bottom-0.5 h-0.5 w-3 rounded-full bg-sky-400" />
              )}
            </button>
          </div>

          {/* Right System Tray */}
          <div className="flex items-center gap-2.5 text-[11px]">
            <button
              type="button"
              title="Cat on Duty 托盘图标（点击打开菜单）"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-slate-900/8'
              }`}
            >
              <img
                src="/sprites/cat_sit_open@2x.png"
                alt="Tray icon"
                className={`pixel-crisp h-4 w-4 ${isDark ? 'invert' : ''}`}
              />
            </button>
            <Wifi className="h-3.5 w-3.5 opacity-80" />
            <Volume2 className="hidden h-3.5 w-3.5 opacity-80 sm:block" />
            <div className="text-right leading-tight tabular-nums">
              <div className="font-medium">{clockText}</div>
              <div className="text-[10px] opacity-65">{dateText}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet unboxed metadata line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span>挂件坐标 X {Math.round(winConfig.xRatio * 100)}%</span>
          <span aria-hidden="true">·</span>
          <span>Y {Math.round(winConfig.yRatio * 100)}%</span>
          <span aria-hidden="true">·</span>
          <span>倍率 {winConfig.scale}x</span>
          <span aria-hidden="true">·</span>
          <span>{winConfig.pinned ? '位置已锁定' : '可自由拖动 & 边缘吸附'}</span>
        </div>

        <button
          type="button"
          onClick={onResetPosition}
          className="text-zinc-400 transition hover:text-zinc-200 whitespace-nowrap"
        >
          重置到右上角
        </button>
      </div>
    </div>
  );
};
