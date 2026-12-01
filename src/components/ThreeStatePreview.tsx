import React, { useState } from 'react';
import { Download, Image as ImageIcon, Layers } from 'lucide-react';
import {
  CatState,
  PetBodyMorph,
  StretchMode,
  StretchSpriteExport,
  ToyType,
  VerificationSample,
} from '../types/catOnDuty';
import { generateVerificationPNGs, loadSpriteBank } from '../engine/catRenderer';
import { getStretchSpriteExports } from '../engine/stretchSprites';
import { CatLampCanvas } from './CatLampCanvas';

interface ThreeStatePreviewProps {
  chaseToy: ToyType;
  morph?: PetBodyMorph;
}

const STATE_CARDS: Array<{
  id: string;
  state: CatState;
  loopStretchMode?: StretchMode;
  title: string;
  subtitle: string;
  sizeLabel: string;
}> = [
  {
    id: 'busy',
    state: 'busy',
    title: '工作 · 追球奔跑',
    subtitle: 'Agent 正在干活，追逐玩具',
    sizeLabel: '3.4x (56×18pt)',
  },
  {
    id: 'stretch',
    state: 'stretchToSit',
    loopStretchMode: 'sit',
    title: '完成 · 丝滑伸懒腰',
    subtitle: '60fps @2x 柔边补间，首尾无缝闭环',
    sizeLabel: '3.8x (38×18pt)',
  },
  {
    id: 'idle',
    state: 'idle',
    title: '待命 · 蹲坐守球',
    subtitle: '玩具停在身旁，每 3.2s 眨眼',
    sizeLabel: '3.8x (38×18pt)',
  },
  {
    id: 'sleep',
    state: 'sleep',
    title: '久闲 · 趴睡守球',
    subtitle: '长期无任务，蜷卧打盹飘 z',
    sizeLabel: '3.8x (38×18pt)',
  },
];

export const ThreeStatePreview: React.FC<ThreeStatePreviewProps> = ({ chaseToy, morph }) => {
  const [samples, setSamples] = useState<VerificationSample[] | null>(null);
  const [stretchSprites, setStretchSprites] = useState<StretchSpriteExport[] | null>(null);
  const [spritePreviewDark, setSpritePreviewDark] = useState(true);
  const [exporting, setExporting] = useState(false);

  const handleDumpPNGs = async () => {
    setExporting(true);
    try {
      const rendered = await generateVerificationPNGs();
      setSamples(rendered);
    } finally {
      setExporting(false);
    }
  };

  const handleShowStretchSprites = async () => {
    const bank = await loadSpriteBank();
    setStretchSprites(getStretchSpriteExports({ sitOpen: bank.sitOpen, sleep: bank.sleep }));
  };

  const handleDownloadAllStretchSprites = async () => {
    let list = stretchSprites;
    if (!list) {
      const bank = await loadSpriteBank();
      list = getStretchSpriteExports({ sitOpen: bank.sitOpen, sleep: bank.sleep });
      setStretchSprites(list);
    }
    list.forEach((sprite, idx) => {
      window.setTimeout(() => {
        const a = document.createElement('a');
        a.href = sprite.dataUrl;
        a.download = sprite.filename;
        a.click();
      }, idx * 140);
    });
  };

  const renderSurfaceBlock = (dark: boolean) => (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        dark
          ? 'border-zinc-700/70 bg-[#1e1e1e] text-zinc-100'
          : 'border-zinc-300 bg-[#e9edf2] text-zinc-900'
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide">
          {dark
            ? '深色菜单栏 (Dark Menu Bar · #1e1e1e)'
            : '浅色菜单栏 (Light Menu Bar · #f5f5f5)'}
        </span>
        <span className="text-[11px] opacity-60">1:1 实寸 & 放大细节</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STATE_CARDS.map((card) => (
          <div key={`${dark ? 'd' : 'l'}-${card.id}`} className="space-y-2">
            <div>
              <div className="text-xs font-medium">{card.title}</div>
              <div className="text-[11px] opacity-60">{card.subtitle}</div>
            </div>

            {/* 1:1 Menu Bar Pill */}
            <div
              className={`flex h-9 items-center justify-between rounded-lg border px-2.5 ${
                dark
                  ? 'border-zinc-700/60 bg-[#18181a]'
                  : 'border-zinc-300/90 bg-[#f5f5f5]'
              }`}
            >
              <span className="text-[11px] opacity-45">1:1</span>
              <CatLampCanvas
                state={card.state}
                loopStretchMode={card.loopStretchMode}
                toy={chaseToy}
                dark={dark}
                zoom={1}
                morph={morph}
              />
              <span className="text-[11px] tabular-nums opacity-55">21:55</span>
            </div>

            {/* Magnified Box */}
            <div
              className={`relative flex h-28 items-center justify-center overflow-hidden rounded-xl border ${
                dark
                  ? 'border-zinc-700/60 bg-[#18181a]'
                  : 'border-zinc-300/90 bg-[#f5f5f5]'
              }`}
            >
              <CatLampCanvas
                state={card.state}
                loopStretchMode={card.loopStretchMode}
                toy={chaseToy}
                dark={dark}
                zoom={card.id === 'busy' ? 3.4 : 3.8}
                morph={morph}
              />
              <span className="absolute bottom-2 left-2.5 font-mono text-[10px] opacity-45 tabular-nums">
                {card.sizeLabel}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium text-zinc-200">
            四态实渲染矩阵与 12 帧 @2x 精灵图导出
          </h2>
          <p className="text-xs text-zinc-400">
            统一单色剪影风格：工作追玩具、停下守玩具、60fps 丝滑伸懒腰，自动适配深浅主题。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShowStretchSprites}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>导出 12 帧伸懒腰 @2x 精灵图 (PNG)</span>
          </button>

          <button
            type="button"
            onClick={handleDumpPNGs}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/90 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ImageIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>{exporting ? '生成中...' : '导出 @2x 自检 PNG (12张)'}</span>
          </button>
        </div>
      </div>

      {/* Downloadable 12-frame @2x smooth stretch sprite pack */}
      {stretchSprites && (
        <div className="rounded-2xl border border-emerald-500/30 bg-zinc-900/85 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-emerald-300">
                伸懒腰 12 帧丝滑闭环 @2x 单色模板精灵图（56×36px · 坐姿起势→弓背舒展→坐姿闭环）
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                纯黑 + 抗锯齿 Alpha 通道，可直接放入仓库 <code className="text-zinc-300">sprites/</code> 目录供 macOS / Windows 客户端复用。
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSpritePreviewDark((d) => !d)}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 transition hover:bg-zinc-700 whitespace-nowrap"
              >
                {spritePreviewDark ? '深色预览底' : '浅色预览底'}
              </button>
              <button
                type="button"
                onClick={handleDownloadAllStretchSprites}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>一键下载全部 12 张</span>
              </button>
              <button
                type="button"
                onClick={() => setStretchSprites(null)}
                className="text-xs text-zinc-400 hover:text-zinc-200 whitespace-nowrap"
              >
                收起
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {stretchSprites.map((sp) => (
              <a
                key={sp.filename}
                href={sp.dataUrl}
                download={sp.filename}
                className={`group flex flex-col items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                  spritePreviewDark
                    ? 'border-zinc-700/80 bg-[#18181a] text-zinc-200 hover:border-emerald-400/60'
                    : 'border-zinc-300 bg-[#f5f5f5] text-zinc-800 hover:border-emerald-600/60'
                }`}
              >
                <div className="flex h-12 items-center justify-center">
                  <img
                    src={sp.dataUrl}
                    alt={sp.label}
                    className={`pixel-crisp h-11 w-auto object-contain ${
                      spritePreviewDark ? 'invert' : ''
                    }`}
                  />
                </div>
                <div className="w-full space-y-0.5 text-center">
                  <div className="text-[11px] font-medium truncate">{sp.label}</div>
                  <div className="flex items-center justify-center gap-1 font-mono text-[10px] opacity-65">
                    <span className="truncate">{sp.filename}</span>
                    <Download className="h-2.5 w-2.5 shrink-0 opacity-60 group-hover:opacity-100" />
                  </div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {renderSurfaceBlock(true)}
        {renderSurfaceBlock(false)}
      </div>

      {samples && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200">
              已生成 {samples.length} 张 @2x Retina 自检截图（点击下载）
            </span>
            <button
              type="button"
              onClick={() => setSamples(null)}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              收起
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {samples.map((s) => (
              <a
                key={s.filename}
                href={s.dataUrl}
                download={s.filename}
                className={`group flex flex-col items-center justify-between gap-2 rounded-lg border p-2.5 transition ${
                  s.dark
                    ? 'border-zinc-700 bg-[#1e1e1e] text-zinc-200 hover:border-zinc-500'
                    : 'border-zinc-300 bg-[#f5f5f5] text-zinc-800 hover:border-zinc-500'
                }`}
              >
                <img
                  src={s.dataUrl}
                  alt={s.label}
                  className="pixel-crisp h-9 object-contain"
                />
                <div className="flex w-full items-center justify-between gap-1 text-[10px] opacity-75">
                  <span className="truncate">{s.filename}</span>
                  <Download className="h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" />
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
