import React, { useCallback, useMemo, useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import {
  BAR_H,
  MenuBarTheme,
  PetBreedId,
  PetStage,
  TOY_CATALOG,
  ToyType,
} from '../types/catOnDuty';
import { PET_BREEDS } from '../engine/petGrowthEngine';
import {
  loadV6AtlasBank,
  renderV6AtlasFrame,
  v6CanvasWidth,
  V6PoseId,
} from '../engine/v6AtlasRenderer';
import { V6_ATLAS_PATHS, V6_COLOR_ATLAS_PATHS } from '../engine/v6AtlasMeta';
import { V6AtlasCanvas } from './V6AtlasCanvas';

interface PoseSpec {
  id: V6PoseId;
  label: string;
  note: string;
}

const REVIEW_POSES: readonly PoseSpec[] = [
  {
    id: 'idle',
    label: '蹲坐待命',
    note: '自动合成微笑眨眼 · 重点看三档头身比与胖瘦梯度',
  },
  {
    id: 'sleep',
    label: '趴睡打盹',
    note: '轻柔呼吸起伏 + 漂浮 Zzz · 重点看缩小到 1:1 的留白清晰度',
  },
  {
    id: 'busy',
    label: '追逐奔跑',
    note: '6 帧独立动作 · 小奶猫蹦跳 / 成年猫疾驰 / 大猫球短腿慢走',
  },
  {
    id: 'stretch',
    label: '伸懒腰',
    note: '6 帧全新瑜伽伸展 · 包含小奶猫眯眼笑与胖猫炸毛拱背',
  },
] as const;

interface StageColumnSpec {
  stage: PetStage;
  tag: string;
  title: string;
  atlasFile: string;
  cadenceLabel: string;
  anatomyNote: string;
}

const STAGE_COLUMNS: readonly StageColumnSpec[] = [
  {
    stage: 1,
    tag: 'Lv.1',
    title: '小奶猫',
    atlasFile: 'stage1_kitten@4x.png',
    cadenceLabel: '步频 1.18× · 轻盈蹦跳',
    anatomyNote: '大头圆眼短身躯，奔跑离地蹦跳，伸懒腰自带开心眯眼笑',
  },
  {
    stage: 2,
    tag: 'Lv.2',
    title: '标准成年猫',
    atlasFile: 'stage2_standard@4x.png',
    cadenceLabel: '步频 1.00× · 优雅疾驰',
    anatomyNote: '修长舒展的成年猫黄金比例，流畅六帧奔跑与标准瑜伽弓背',
  },
  {
    stage: 3,
    tag: 'Lv.3',
    title: '糯米大猫球',
    atlasFile: 'stage3_chubby@4x.png',
    cadenceLabel: '步频 0.62× · 短腿慢走',
    anatomyNote: '圆滚滚梨形大团子，短腿摇晃慢走，伸懒腰拱背炸毛成球',
  },
] as const;

interface StageArtStudioProps {
  initialBreed: PetBreedId;
  initialToy: ToyType;
  initialTheme: MenuBarTheme;
}

export const StageArtStudio: React.FC<StageArtStudioProps> = ({
  initialBreed: _initialBreed,
  initialToy,
  initialTheme,
}) => {
  const [poseId, setPoseId] = useState<V6PoseId>('busy');
  const [breed, setBreed] = useState<PetBreedId>('calico');
  const [toy, setToy] = useState<ToyType>(initialToy);
  const [theme, setTheme] = useState<MenuBarTheme>(initialTheme);
  const [exporting, setExporting] = useState<boolean>(false);

  const dark = theme === 'dark';
  const activePose = useMemo(
    () => REVIEW_POSES.find((p) => p.id === poseId) ?? REVIEW_POSES[0],
    [poseId]
  );

  const handleExportComparisonSheet = useCallback(async () => {
    setExporting(true);
    try {
      const bank = await loadV6AtlasBank();
      const sheetScale = 4;
      const cols: PetStage[] = [1, 2, 3];
      const rows: Array<{ label: string; pose: V6PoseId; time: number; runFrame: number }> = [
        { label: 'SIT · 蹲坐', pose: 'idle', time: 0.4, runFrame: 0 },
        { label: 'SLEEP · 趴睡', pose: 'sleep', time: 0.8, runFrame: 0 },
        { label: 'RUN · 追逐', pose: 'busy', time: 0.35, runFrame: 1 },
        { label: 'STRETCH · 伸懒腰', pose: 'stretch', time: 1.0, runFrame: 2 },
      ];

      const colW = 280;
      const rowH = 112;
      const leftPad = 136;
      const topPad = 76;
      const outW = leftPad + colW * 3 + 24;
      const outH = topPad + rowH * rows.length + 24;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = dark ? '#111215' : '#f4f5f7';
      ctx.fillRect(0, 0, outW, outH);

      const breedName = PET_BREEDS.find((b) => b.id === breed)?.name ?? breed;
      ctx.fillStyle = dark ? '#f4f4f5' : '#18181b';
      ctx.font = '600 16px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(
        `Cat on Duty v6 · 三形态新精灵图定妆对照 (${breedName} · ${dark ? '深色底' : '浅色底'})`,
        24,
        34
      );

      ctx.fillStyle = dark ? '#a1a1aa' : '#52525b';
      ctx.font = '500 12px ui-monospace, SFMono-Regular, monospace';
      STAGE_COLUMNS.forEach((col, ci) => {
        ctx.fillText(`${col.tag} ${col.title}`, leftPad + ci * colW + 16, 62);
      });

      const scratch = document.createElement('canvas');
      rows.forEach((row, ri) => {
        const y0 = topPad + ri * rowH;

        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        ctx.beginPath();
        ctx.moveTo(24, y0);
        ctx.lineTo(outW - 24, y0);
        ctx.stroke();

        ctx.fillStyle = dark ? '#a1a1aa' : '#52525b';
        ctx.font = '500 12px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(row.label, 24, y0 + rowH / 2 + 4);

        cols.forEach((stage, ci) => {
          const wPt = v6CanvasWidth(row.pose, stage);
          scratch.width = wPt * sheetScale;
          scratch.height = BAR_H * sheetScale;
          const sctx = scratch.getContext('2d');
          if (!sctx) return;

          renderV6AtlasFrame(sctx, bank, sheetScale, {
            stage,
            pose: row.pose,
            breed,
            toy,
            dark,
            time: row.time,
            runFrame: row.runFrame,
          });

          const cellX = leftPad + ci * colW + 12;
          const cellY = y0 + 12;
          const cellW = colW - 20;
          const cellH = rowH - 24;

          ctx.fillStyle = dark ? '#1a1c22' : '#e6e8ec';
          ctx.fillRect(cellX, cellY, cellW, cellH);

          const drawX = cellX + Math.round((cellW - scratch.width) / 2);
          const drawY = cellY + Math.round((cellH - scratch.height) / 2);
          ctx.drawImage(scratch, drawX, drawY);
        });
      });

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `cat-on-duty-v6-3stages-${breed}-${theme}.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  }, [breed, dark, theme, toy]);

  return (
    <div className="space-y-6">
      {/* Header & Single-Elevation Controls */}
      <section className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold tracking-tight text-white">
                三形态视觉定妆打样台
              </h2>
              <span className="font-mono text-xs text-zinc-500">
                经典剪影 + 奶牛猫 + 三花 + 新版 @4x 玩具已同步至 v5.3.1 实时主渲染
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              三套猫咪（小奶猫 / 标准猫 / 大猫球）与新版四合一 @4x 玩具（经典剪影自动匹配单色镂空、全彩猫自动匹配彩绘，并按真实参照物反比 1.15× / 0.95× / 0.76× 强化三档体型反差）均支持 4× 精检与 1:1 真实任务栏验收。
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportComparisonSheet}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? '正在生成...' : '导出三形态对照图 PNG'}</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* Pose */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">姿态</span>
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5">
              {REVIEW_POSES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPoseId(p.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    poseId === p.id
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Breed */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">花色</span>
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5">
              {PET_BREEDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBreed(b.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    breed === b.id
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-zinc-600/80"
                    style={{ backgroundColor: b.swatchPrimary }}
                  />
                  <span>{b.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">底色</span>
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  dark ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Moon className="h-3 w-3" />
                <span>深色</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                  !dark ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sun className="h-3 w-3" />
                <span>浅色</span>
              </button>
            </div>
          </div>

          {/* Toy */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-500 whitespace-nowrap">玩具</span>
            <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900/90 p-0.5">
              {TOY_CATALOG.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setToy(item.id)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    toy === item.id
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.shortName}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Primary Hero: 3-Column Side-by-Side 4x Inspection + 1:1 Taskbar Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <span className="font-semibold text-white">当前精检：{activePose.label}</span>
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-400">{activePose.note}</span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            上方 4× 超清放大 · 下方 1:1 真实任务栏比例
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STAGE_COLUMNS.map((col) => {
            const logicalW = v6CanvasWidth(poseId, col.stage);
            const isBaseline = col.stage === 2;

            return (
              <div
                key={col.stage}
                className={`flex flex-col rounded-xl border ${
                  isBaseline
                    ? 'border-zinc-700/90 bg-zinc-950/90'
                    : 'border-zinc-800/90 bg-zinc-950/60'
                }`}
              >
                <div className="flex items-baseline justify-between border-b border-zinc-800/70 px-4 py-3">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-xs font-semibold text-zinc-400">
                      {col.tag}
                    </span>
                    <h3 className="text-sm font-semibold text-white">{col.title}</h3>
                  </div>
                  <a
                    href={V6_COLOR_ATLAS_PATHS[breed]?.[col.stage] ?? V6_ATLAS_PATHS[col.stage]}
                    download={
                      V6_COLOR_ATLAS_PATHS[breed]
                        ? `${breed}_stage${col.stage}@4x.png`
                        : col.atlasFile
                    }
                    className="font-mono text-[11px] text-zinc-500 transition hover:text-zinc-200 tabular-nums"
                    title="下载这张合并后的 @4x 精灵图集"
                  >
                    {logicalW}×{BAR_H}pt · 图集 ↓
                  </a>
                </div>

                {/* 4x Magnified Animated Stage */}
                <div
                  className={`flex min-h-[126px] items-center justify-center px-3 py-5 transition-colors ${
                    dark ? 'bg-[#17191f]' : 'bg-[#e8eaef]'
                  }`}
                >
                  <V6AtlasCanvas
                    stage={col.stage}
                    pose={poseId}
                    breed={breed}
                    toy={toy}
                    dark={dark}
                    zoom={4}
                  />
                </div>

                {/* 1:1 Real Taskbar Strip */}
                <div className="border-t border-zinc-800/70 px-4 py-3 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>1:1 任务栏实景</span>
                    <span className="font-mono tabular-nums">{col.cadenceLabel}</span>
                  </div>

                  <div
                    className={`flex h-9 items-center justify-between rounded-lg border px-3 ${
                      dark
                        ? 'border-zinc-800 bg-[#1e2026] text-zinc-300'
                        : 'border-zinc-300 bg-[#eef0f4] text-zinc-700'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-55">WorkBuddy</span>
                    <div className="flex items-center gap-2.5">
                      <V6AtlasCanvas
                        stage={col.stage}
                        pose={poseId}
                        breed={breed}
                        toy={toy}
                        dark={dark}
                        zoom={1}
                      />
                      <span className="font-mono text-[11px] tabular-nums opacity-75">18:08</span>
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-zinc-400">
                    {col.anatomyNote}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Secondary Overview Matrix: All 4 Poses × 3 Stages Live */}
      <section className="rounded-xl border border-zinc-800/90 bg-zinc-950/60 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">全四态 × 三形态动态总览</h3>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            2.5× 同屏实时播放 · 点击任意行切到上方 4× 精检
          </span>
        </div>

        <div className="divide-y divide-zinc-800/70">
          <div className="grid grid-cols-[96px_1fr_1fr_1fr] bg-zinc-900/40 px-4 py-2 text-[11px] font-medium text-zinc-500">
            <span>姿态</span>
            <span className="text-center">Lv.1 小奶猫</span>
            <span className="text-center text-zinc-300">Lv.2 标准成年猫</span>
            <span className="text-center">Lv.3 糯米大猫球</span>
          </div>

          {REVIEW_POSES.map((p) => {
            const isSelected = p.id === poseId;
            return (
              <div
                key={p.id}
                onClick={() => setPoseId(p.id)}
                className={`grid cursor-pointer grid-cols-[96px_1fr_1fr_1fr] items-center px-4 py-3 transition-colors ${
                  isSelected ? 'bg-zinc-900/70' : 'hover:bg-zinc-900/35'
                }`}
              >
                <div className="pr-2">
                  <div
                    className={`text-xs font-medium ${
                      isSelected ? 'text-white' : 'text-zinc-300'
                    }`}
                  >
                    {p.label}
                  </div>
                </div>

                {STAGE_COLUMNS.map((col) => (
                  <div key={col.stage} className="flex justify-center px-2">
                    <div
                      className={`inline-flex items-center justify-center rounded-lg px-3 py-2 ${
                        dark ? 'bg-[#17191f]' : 'bg-[#e8eaef]'
                      }`}
                    >
                      <V6AtlasCanvas
                        stage={col.stage}
                        pose={p.id}
                        breed={breed}
                        toy={toy}
                        dark={dark}
                        zoom={2.5}
                      />
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
