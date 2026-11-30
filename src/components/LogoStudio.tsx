import React, { useState } from 'react';
import { Check, Download, Moon, Sun } from 'lucide-react';

interface IconExportItem {
  label: string;
  desc: string;
  href: string;
  downloadName: string;
  primary?: boolean;
}

const ICON_EXPORTS: IconExportItem[] = [
  {
    label: 'Windows 图标 (.ico)',
    desc: '多分辨率打包（16 / 24 / 32 / 48 / 64 / 128 / 256px）',
    href: './icons/cat-on-duty.ico',
    downloadName: 'cat-on-duty.ico',
    primary: true,
  },
  {
    label: '1024px 高清 PNG',
    desc: 'macOS .icns 制作源图 / 商店展示',
    href: './icons/app-icon-1024.png',
    downloadName: 'cat-on-duty-icon-1024.png',
  },
  {
    label: '512px 标准 PNG',
    desc: '桌面快捷方式 / 文档预览',
    href: './icons/app-icon-512.png',
    downloadName: 'cat-on-duty-icon-512.png',
  },
  {
    label: '64px Favicon PNG',
    desc: '网页标签页与 WebView 图标',
    href: './icons/favicon-64.png',
    downloadName: 'cat-on-duty-favicon-64.png',
  },
];

export const LogoStudio: React.FC = () => {
  const [previewDark, setPreviewDark] = useState(true);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-white">
              Cat on Duty 正式版应用图标（已定稿）
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/35">
              <Check className="h-3 w-3" />
              暗夜极简纯白 · 正侧面伸懒腰
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            已自动替换网页 Favicon、顶部应用标识与项目文档图标，同时预生成 Windows 多尺寸 .ico 与全套透明圆角 PNG。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPreviewDark((d) => !d)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 whitespace-nowrap shrink-0"
        >
          {previewDark ? (
            <Moon className="h-3.5 w-3.5 text-sky-300" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-amber-300" />
          )}
          <span>{previewDark ? '深色桌面预览' : '浅色桌面预览'}</span>
        </button>
      </div>

      {/* Main Showcase + Download Matrix */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border p-8 transition-colors lg:col-span-5 ${
            previewDark
              ? 'border-zinc-800 bg-[#14161b]'
              : 'border-zinc-300 bg-[#eceff4]'
          }`}
        >
          <img
            src="./icons/app-icon-512.png"
            alt="Cat on Duty 正式版应用图标"
            referrerPolicy="no-referrer"
            className="h-56 w-56 object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.45)]"
          />
          <div
            className={`mt-5 text-center text-xs font-medium ${
              previewDark ? 'text-zinc-300' : 'text-zinc-700'
            }`}
          >
            暗夜极简纯白 · 原画身姿柔绒款
          </div>
          <div
            className={`mt-0.5 font-mono text-[11px] ${
              previewDark ? 'text-zinc-500' : 'text-zinc-500'
            }`}
          >
            public/icons/cat-on-duty.ico · app-icon-1024.png
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-5 lg:col-span-7">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-zinc-100">
              全平台图标包下载（即取即用）
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {ICON_EXPORTS.map((item) => (
                <a
                  key={item.downloadName}
                  href={item.href}
                  download={item.downloadName}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition ${
                    item.primary
                      ? 'border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20'
                      : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold ${
                        item.primary ? 'text-emerald-300' : 'text-zinc-100'
                      }`}
                    >
                      {item.label}
                    </div>
                    <div className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                      {item.desc}
                    </div>
                  </div>
                  <Download
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      item.primary ? 'text-emerald-300' : 'text-zinc-400'
                    }`}
                  />
                </a>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/60 px-3.5 py-2.5 text-[11px] leading-relaxed text-zinc-400">
            Windows 11 外壳集成路径：直接使用构建产物中的{' '}
            <code className="font-mono text-zinc-200">dist/icons/cat-on-duty.ico</code>{' '}
            作为 <code className="font-mono text-zinc-200">CatOnDuty.Win.csproj</code> 的{' '}
            <code className="font-mono text-zinc-200">&lt;ApplicationIcon&gt;</code> 与系统托盘图标即可。
          </div>
        </div>
      </div>

      {/* Real-world Multi-Size Dock / Taskbar Legibility Matrix */}
      <div
        className={`rounded-2xl border p-5 transition-colors ${
          previewDark
            ? 'border-zinc-800 bg-[#181a20] text-zinc-100'
            : 'border-zinc-300 bg-[#edf0f5] text-zinc-900'
        }`}
      >
        <div className="mb-4 text-xs font-semibold">
          多尺寸任务栏 / 程序坞实寸展示（128px — 16px）
        </div>
        <div className="flex flex-wrap items-end justify-around gap-6 py-2">
          {[128, 64, 48, 32, 24, 16].map((sz) => (
            <div key={sz} className="flex flex-col items-center gap-2">
              <img
                src="./icons/app-icon-256.png"
                alt={`${sz}px preview`}
                referrerPolicy="no-referrer"
                style={{ width: `${sz}px`, height: `${sz}px` }}
                className="object-contain drop-shadow-md"
              />
              <span className="font-mono text-[11px] opacity-60 tabular-nums">
                {sz}px
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
