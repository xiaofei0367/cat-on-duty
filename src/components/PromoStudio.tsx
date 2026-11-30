import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Moon,
  Play,
  Sparkles,
  Square,
  Sun,
} from 'lucide-react';
import { MenuBarTheme, ToyType, WinWidgetConfig } from '../types/catOnDuty';
import { loadSpriteBank, SpriteBank } from '../engine/catRenderer';
import {
  generateMenuBarGif,
  PromoSceneStyle,
  renderMenuBarPromoFrame,
  TOTAL_STORYBOARD_SEC,
} from '../engine/menuBarPromoRenderer';
import { generateMenuBarMp4 } from '../engine/mp4Exporter';

import xhsCoverImg from '../assets/images/xhs_promo_cover_1795849799607.jpg';
import wideBannerImg from '../assets/images/wide_promo_banner_1795849799542.jpg';
import squareCardImg from '../assets/images/square_icon_card_1795849798445.jpg';

interface PromoStudioProps {
  chaseToy: ToyType;
  theme: MenuBarTheme;
  winConfig: WinWidgetConfig;
}

type VideoAspect = '16:9' | '3:4';

interface CopyTemplate {
  id: string;
  platform: string;
  badge: string;
  title: string;
  body: string;
  tags: string;
}

const COPY_TEMPLATES: CopyTemplate[] = [
  {
    id: 'xhs',
    platform: '小红书 · 爆款种草版',
    badge: '图文 / 短视频',
    title: '给 Mac 菜单栏养了只打工猫！AI 写代码时它会追毛线球🐱',
    body: `作为一个编程小白，最头疼的就是让 AI Agent 写代码时——
切出去摸鱼怕它早写完了浪费时间，一直盯着终端又好枯燥🥲

于是我捣鼓了一个超可爱的 macOS 菜单栏小工具「Cat on Duty」✨
看一眼屏幕右上角就知道 AI 有没有在干活：

🧶 干活中：6 帧像素小猫迈开小短腿狂追毛线球（还能右键切换小鱼干！）
🟢 刚写完：快闪 3 下提醒“写完了快切回来”，然后乖乖坐下眨眼 + 亮绿灯
🟡 没启动：趴在菜单栏打盹睡觉，飘出小 zzz + 亮黄灯

✨ 小细节拉满：
- 不靠 CPU 占用误判！而是直接读 Agent 会话日志最后一行，大模型思考十几秒不说话也不会误停
- 纯黑/纯白原生模板风，深色和浅色菜单栏自动变色
- 零第三方依赖，Swift + C 写的极简小应用，常驻完全不卡电脑`,
    tags: '#Mac效率神器 #AI编程 #独立开发 #桌面美化 #程序员日常 #菜单栏工具',
  },
  {
    id: 'jike-x',
    platform: '即刻 / X (Twitter) · 极客分享版',
    badge: '短动态',
    title: '做了个极简 macOS 状态灯「Cat on Duty」',
    body: `AI coding agent 跑任务时，本地 CPU 几乎不怎么动，全在等云端 API 响应，经常不知道它到底是卡住了还是在干活。

顺手做了个菜单栏小猫状态灯（Swift + C 桥接，无第三方依赖）：
• 奔跑追毛线球 / 小鱼干 = Agent 正在调用工具或推理中
• 快闪 3 下 → 坐姿眨眼 + 绿灯 = 本轮结束，可以切回去验收
• 趴睡打盹 + 黄灯 = Agent 进程未启动

最关键的是判断逻辑：不看 CPU，直接用 libproc 探活 + 倒序扫会话 .jsonl 尾部 64KB，兼顾 4 秒自适应冷静窗口，不误报也不漏报。

自己用着每天心情都变好了，欢迎有需要的朋友拿去折腾适配 Claude Code / Cursor！`,
    tags: '#IndieHacker #macOS #AIAgent #CatOnDuty',
  },
  {
    id: 'v2ex-github',
    platform: 'V2EX / 掘金 · 技术原理版',
    badge: '技术安利',
    title: '我用 Swift + C 写了个 macOS 菜单栏 AI Agent 状态灯：Cat on Duty v5.0',
    body: `平时用 AI 编程助手经常切屏干别的，但现有监控很难判断云端 Agent 是否还在执行。于是用纯原生 Swift（NSStatusItem + CoreGraphics）+ C（libproc）写了一个极简菜单栏小猫：

1. 状态判定两层设计（不依赖易误判的 CPU 采样）：
   - 进程层：C 侧 proc_listallpids + proc_pidpath 探测目标主进程；
   - 会话层：只读最新 .jsonl 尾部 64KB，倒序匹配 function_call / function_call_result / message role，配合动态收敛的 calmAfter 冷静窗口，避免长推理静默期误停。
2. 渲染细节：
   - 11 张 @2x 单色抗锯齿精灵图，用 transparencyLayer + sourceIn 自动适配 Aqua / DarkAqua；
   - 60fps 定时器每帧重绘（避开 macOS 静态图缓存回收丢图标的坑），仅切换状态时修改 statusItem.length。

目前支持右键切换追逐物（毛线球 / 小鱼干），改两个函数就能轻松适配 Claude Code、Cursor 或 Codex。`,
    tags: '#macOS开发 #Swift #AIAgent #开源分享',
  },
  {
    id: 'wechat',
    platform: '微信朋友圈 · 小白成就感版',
    badge: '朋友圈',
    title: '今日小成就：我的第一只桌面电子打工猫上线了！',
    body: `作为一个技术小白，居然自己捣鼓出了一个超喜欢的 Mac 菜单栏小猫「Cat on Duty」🎉

以前让 AI 帮我写东西总要切回去看好了没，现在只要抬头看一眼右上角：
小猫追着毛线球跑 = 还在努力干活 🧶
小猫坐下眨眼亮绿灯 = 写好啦快去看 🟢
小猫趴着呼呼大睡 = 还没开机呢 🟡

看着它在屏幕顶上跑来跑去，感觉干活都没那么枯燥了哈哈，有 Mac 的朋友想要可以找我拿安装包～`,
    tags: '',
  },
  {
    id: 'win11-preview',
    platform: 'Windows 11 预告 · 桌面挂件版',
    badge: '双端种草',
    title: 'Windows 11 桌面也能养电子打工猫了！自由拖动置顶的小猫状态灯',
    body: `之前发了 Mac 菜单栏版「Cat on Duty」，好多 Windows 朋友问能不能也安排上！
因为 Windows 任务栏右下角托盘图标太小放不下奔跑动画，所以我们换了个更直观的形态——桌面自由拖动置顶小挂件：

- 半透明毛玻璃小胶囊（也可一键切纯透明无底），想拖到屏幕右上角还是任务栏上方都可以，靠近边缘自动贴边
- 完整保留四态联动：干活时追毛线球 / 小鱼干、刚写完快闪 3 下、待命坐姿绿灯、WorkBuddy 离线趴睡黄灯
- 底层同样不靠 CPU 误判，直接读 WorkBuddy 进程与 .jsonl 会话日志尾部

欢迎 Windows 党在评论区留言想要的功能，马上安排真机版！`,
    tags: '#Windows11 #桌面美化 #AI编程 #效率工具 #独立开发',
  },
];

const POSTER_ASSETS = [
  {
    id: 'xhs',
    title: '小红书 / 竖屏封面 (3:4)',
    subtitle: '适合小红书、抖音图文、朋友圈长图',
    src: xhsCoverImg,
    filename: 'cat-on-duty-poster-3x4.jpg',
    aspectClass: 'aspect-[3/4]',
  },
  {
    id: 'wide',
    title: '横版宣传头图 (16:9)',
    subtitle: '适合 B站封面、X/Twitter、GitHub README',
    src: wideBannerImg,
    filename: 'cat-on-duty-banner-16x9.jpg',
    aspectClass: 'aspect-[16/9]',
  },
  {
    id: 'square',
    title: '正方形产品卡片 (1:1)',
    subtitle: '适合即刻、微信头像/配图、Product Hunt 缩略图',
    src: squareCardImg,
    filename: 'cat-on-duty-square-1x1.jpg',
    aspectClass: 'aspect-square',
  },
];

export const PromoStudio: React.FC<PromoStudioProps> = ({
  chaseToy,
  theme,
  winConfig,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sceneStyle, setSceneStyle] = useState<PromoSceneStyle>('win11-widget');
  const [videoAspect, setVideoAspect] = useState<VideoAspect>('16:9');
  const [promoTheme, setPromoTheme] = useState<MenuBarTheme>(theme);
  const [videoToy, setVideoToy] = useState<ToyType>(chaseToy);
  const [promoGlass, setPromoGlass] = useState<boolean>(winConfig.glassBackdrop);
  const [isPlaying, setIsPlaying] = useState(true);

  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedExt, setRecordedExt] = useState<'mp4' | 'webm'>('mp4');

  const [isGeneratingGif, setIsGeneratingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);
  const [gifUrl, setGifUrl] = useState<string | null>(null);

  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0);
  const bankRef = useRef<SpriteBank | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    setVideoToy(chaseToy);
  }, [chaseToy]);

  useEffect(() => {
    setPromoTheme(theme);
  }, [theme]);

  useEffect(() => {
    setPromoGlass(winConfig.glassBackdrop);
  }, [winConfig.glassBackdrop]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (gifUrl) URL.revokeObjectURL(gifUrl);
    };
  }, [recordedUrl, gifUrl]);

  // Canvas dimensions based on scene style & aspect ratio
  const canvasW =
    sceneStyle === 'menubar-strip'
      ? 1120
      : videoAspect === '16:9'
      ? 1280
      : 900;
  const canvasH =
    sceneStyle === 'menubar-strip'
      ? 260
      : videoAspect === '16:9'
      ? 720
      : 1200;

  useEffect(() => {
    let rafId = 0;
    let cancelled = false;
    let lastTs = performance.now();

    loadSpriteBank().then((bank) => {
      if (!cancelled) bankRef.current = bank;
    });

    const drawScene = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlaying) {
        elapsedRef.current += dt;
        if (elapsedRef.current >= TOTAL_STORYBOARD_SEC) {
          elapsedRef.current = 0;
        }
      }

      const canvas = canvasRef.current;
      const bank = bankRef.current;
      if (canvas && bank) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderMenuBarPromoFrame(ctx, bank, canvasW, canvasH, elapsedRef.current, {
            style: sceneStyle,
            theme: promoTheme,
            toy: videoToy,
            winWidget: {
              xRatio: videoAspect === '3:4' ? 0.5 : winConfig.xRatio,
              yRatio: videoAspect === '3:4' ? 0.24 : winConfig.yRatio,
              scale: winConfig.scale,
              glassBackdrop: promoGlass,
            },
          });
        }
      }

      rafId = requestAnimationFrame(drawScene);
    };

    rafId = requestAnimationFrame(drawScene);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [
    canvasW,
    canvasH,
    sceneStyle,
    promoTheme,
    videoToy,
    videoAspect,
    promoGlass,
    winConfig.xRatio,
    winConfig.yRatio,
    winConfig.scale,
    isPlaying,
  ]);

  const handleCopy = async (tpl: CopyTemplate) => {
    const fullText = `${tpl.title}\n\n${tpl.body}${tpl.tags ? `\n\n${tpl.tags}` : ''}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedId(tpl.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleGenerateGif = async () => {
    setExportError(null);
    setIsGeneratingGif(true);
    setGifProgress(0);
    try {
      const bank = bankRef.current ?? (await loadSpriteBank());
      if (gifUrl) {
        URL.revokeObjectURL(gifUrl);
        setGifUrl(null);
      }
      const blob = await generateMenuBarGif(bank, {
        style: sceneStyle,
        theme: promoTheme,
        toy: videoToy,
        aspect: videoAspect,
        winWidget: {
          xRatio: videoAspect === '3:4' ? 0.5 : winConfig.xRatio,
          yRatio: videoAspect === '3:4' ? 0.24 : winConfig.yRatio,
          scale: winConfig.scale,
          glassBackdrop: promoGlass,
        },
        onProgress: setGifProgress,
      });
      const url = URL.createObjectURL(blob);
      setGifUrl(url);

      const a = document.createElement('a');
      a.href = url;
      a.download = `cat-on-duty-${sceneStyle}-${promoTheme}-${videoToy}.gif`;
      a.click();
    } catch {
      setExportError('GIF 生成失败，请重试。');
    } finally {
      setIsGeneratingGif(false);
    }
  };

  const handleStartRecording = async () => {
    setExportError(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    setIsRecording(true);
    setRecordProgress(0);

    // 1. Prefer instant universal H.264 MP4 via WebCodecs + mp4-muxer
    try {
      const bank = bankRef.current ?? (await loadSpriteBank());
      const mp4Blob = await generateMenuBarMp4(bank, {
        width: canvasW,
        height: canvasH,
        style: sceneStyle,
        theme: promoTheme,
        toy: videoToy,
        winWidget: {
          xRatio: videoAspect === '3:4' ? 0.5 : winConfig.xRatio,
          yRatio: videoAspect === '3:4' ? 0.24 : winConfig.yRatio,
          scale: winConfig.scale,
          glassBackdrop: promoGlass,
        },
        onProgress: setRecordProgress,
      });
      const url = URL.createObjectURL(mp4Blob);
      setRecordedExt('mp4');
      setRecordedUrl(url);
      setIsRecording(false);

      const a = document.createElement('a');
      a.href = url;
      a.download = `cat-on-duty-${sceneStyle}-${promoTheme}-${videoToy}.mp4`;
      a.click();
      return;
    } catch {
      // Fall through to MediaRecorder fallback if WebCodecs H.264 isn't available
    }

    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setExportError('当前浏览器不支持视频导出，请点击「一键导出动图 (.gif)」。');
      setIsRecording(false);
      return;
    }

    const mimeCandidates = [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm',
    ];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const ext: 'mp4' | 'webm' = mimeType.includes('mp4') ? 'mp4' : 'webm';

    try {
      const stream = canvas.captureStream(60);
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : undefined
      );
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: mimeType || (ext === 'mp4' ? 'video/mp4' : 'video/webm'),
        });
        const url = URL.createObjectURL(blob);
        setRecordedExt(ext);
        setRecordedUrl(url);
        setIsRecording(false);
        setRecordProgress(100);

        const a = document.createElement('a');
        a.href = url;
        a.download = `cat-on-duty-${sceneStyle}-${promoTheme}-${videoToy}.${ext}`;
        a.click();
      };

      elapsedRef.current = 0;
      setIsPlaying(true);
      recorderRef.current = recorder;
      recorder.start(200);

      const timer = window.setInterval(() => {
        setRecordProgress(
          Math.min(99, (elapsedRef.current / TOTAL_STORYBOARD_SEC) * 100)
        );
      }, 150);

      window.setTimeout(() => {
        window.clearInterval(timer);
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, TOTAL_STORYBOARD_SEC * 1000 + 120);
    } catch {
      setExportError('视频导出失败，建议直接使用「一键导出动图 (.gif)」。');
      setIsRecording(false);
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. macOS Menu Bar GIF & Video Studio */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Film className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                双端实机演示 · 动图 & 视频工坊
              </h2>
              <p className="text-xs text-zinc-400">
                支持 macOS 菜单栏条、macOS 桌面放大镜与 Windows 11 桌面悬浮挂件连播五段（追球工作 → 伸懒腰坐下 → 蹲坐守球 → 伸懒腰趴下 → 久闲趴睡），一键导出 .gif 与 .mp4。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scene Style */}
            <div className="inline-flex rounded-lg border border-zinc-700/80 bg-zinc-950 p-0.5 text-xs">
              <button
                type="button"
                disabled={isRecording || isGeneratingGif}
                onClick={() => setSceneStyle('win11-widget')}
                className={`rounded-md px-2.5 py-1 font-medium transition whitespace-nowrap shrink-0 ${
                  sceneStyle === 'win11-widget'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Win11 桌面挂件
              </button>
              <button
                type="button"
                disabled={isRecording || isGeneratingGif}
                onClick={() => setSceneStyle('menubar-strip')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition whitespace-nowrap shrink-0 ${
                  sceneStyle === 'menubar-strip'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Layers className="h-3 w-3" />
                <span>macOS 菜单栏</span>
              </button>
              <button
                type="button"
                disabled={isRecording || isGeneratingGif}
                onClick={() => setSceneStyle('menubar-desktop')}
                className={`rounded-md px-2.5 py-1 font-medium transition whitespace-nowrap shrink-0 ${
                  sceneStyle === 'menubar-desktop'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                macOS 放大镜
              </button>
            </div>

            {sceneStyle !== 'menubar-strip' && (
              <div className="inline-flex rounded-lg border border-zinc-700/80 bg-zinc-950 p-0.5 text-xs">
                <button
                  type="button"
                  disabled={isRecording || isGeneratingGif}
                  onClick={() => setVideoAspect('16:9')}
                  className={`rounded-md px-2 py-1 font-medium transition whitespace-nowrap shrink-0 ${
                    videoAspect === '16:9'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  16:9
                </button>
                <button
                  type="button"
                  disabled={isRecording || isGeneratingGif}
                  onClick={() => setVideoAspect('3:4')}
                  className={`rounded-md px-2 py-1 font-medium transition whitespace-nowrap shrink-0 ${
                    videoAspect === '3:4'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  3:4
                </button>
              </div>
            )}

            {sceneStyle === 'win11-widget' && (
              <button
                type="button"
                disabled={isRecording || isGeneratingGif}
                onClick={() => setPromoGlass((g) => !g)}
                className="rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                {promoGlass ? '毛玻璃胶囊' : '透明无底'}
              </button>
            )}

            {/* Theme toggle */}
            <button
              type="button"
              disabled={isRecording || isGeneratingGif}
              onClick={() => setPromoTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              {promoTheme === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-sky-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span>{promoTheme === 'dark' ? '深色主题' : '浅色主题'}</span>
            </button>

            {/* Toy toggle */}
            <div className="inline-flex rounded-lg border border-zinc-700/80 bg-zinc-950 p-0.5 text-xs">
              <button
                type="button"
                disabled={isRecording || isGeneratingGif}
                onClick={() => setVideoToy('yarn')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  videoToy === 'yarn'
                    ? 'bg-zinc-800 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                毛线球
              </button>
              <button
                type="button"
                disabled={isRecording || isGeneratingGif}
                onClick={() => setVideoToy('fish')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  videoToy === 'fish'
                    ? 'bg-zinc-800 text-emerald-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                小鱼干
              </button>
            </div>
          </div>
        </div>

        {/* Action Export Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>
              支持导出 <strong className="text-zinc-200">.gif 动图</strong> 和 <strong className="text-zinc-200">.mp4 视频</strong>（小红书 / 微信 / 手机相册可直接发送）
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGeneratingGif || isRecording}
              onClick={handleGenerateGif}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {isGeneratingGif ? `生成动图中 ${gifProgress}%...` : '一键导出动图 (.gif)'}
              </span>
            </button>

            {!isRecording ? (
              <button
                type="button"
                disabled={isGeneratingGif}
                onClick={handleStartRecording}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current text-sky-400" />
                <span>一键导出视频 (.mp4)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-400"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>生成视频中 {Math.round(recordProgress)}%</span>
              </button>
            )}
          </div>
        </div>

        {exportError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {exportError}
          </div>
        )}

        {/* Live Stage Preview */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-800 bg-[#0b0c0e] p-4">
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            className="max-h-[420px] w-full max-w-full rounded-lg border border-zinc-800 object-contain shadow-2xl"
          />

          <div className="mt-3 flex w-full flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700"
              >
                {isPlaying ? '暂停预览' : '继续预览'}
              </button>
              <button
                type="button"
                disabled={isRecording}
                onClick={() => {
                  elapsedRef.current = 0;
                }}
                className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
              >
                从头播放
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {gifUrl && (
                <a
                  href={gifUrl}
                  download={`cat-on-duty-${sceneStyle}-${promoTheme}-${videoToy}.gif`}
                  className="inline-flex items-center gap-1.5 font-medium text-emerald-400 hover:text-emerald-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>重新下载动图 (.gif)</span>
                </a>
              )}
              {recordedUrl && (
                <a
                  href={recordedUrl}
                  download={`cat-on-duty-${sceneStyle}-${promoTheme}-${videoToy}.${recordedExt}`}
                  className="inline-flex items-center gap-1.5 font-medium text-sky-400 hover:text-sky-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>重新下载视频 (.{recordedExt})</span>
                </a>
              )}
            </div>
          </div>

          {/* Generated GIF instant preview */}
          {gifUrl && (
            <div className="mt-4 w-full rounded-xl border border-emerald-500/30 bg-zinc-950/90 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-emerald-300">
                  GIF 动图已生成！（右键图片也可直接另存或复制）
                </span>
                <button
                  type="button"
                  onClick={() => setGifUrl(null)}
                  className="text-zinc-500 hover:text-zinc-300"
                >
                  关闭预览
                </button>
              </div>
              <div className="flex justify-center">
                <img
                  src={gifUrl}
                  alt="Cat on Duty macOS menu bar GIF"
                  className="max-h-60 rounded-lg border border-zinc-800 object-contain"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Ready-to-Download Promotional Images */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <ImageIcon className="h-4 w-4 text-sky-400" />
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              社交媒体高清配图 (一键下载)
            </h2>
            <p className="text-xs text-zinc-400">
              已按小红书 3:4 封面、横版 16:9 头图、1:1 正方形卡片尺寸生成，可直接配文案发布。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {POSTER_ASSETS.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/70"
            >
              <div className="flex items-center justify-center bg-zinc-950/70 p-3">
                <img
                  src={asset.src}
                  alt={asset.title}
                  referrerPolicy="no-referrer"
                  className={`max-h-72 w-full rounded-xl object-cover ${asset.aspectClass}`}
                />
              </div>
              <div className="space-y-3 p-4">
                <div>
                  <div className="text-sm font-medium text-zinc-100">{asset.title}</div>
                  <div className="mt-0.5 text-xs text-zinc-400">{asset.subtitle}</div>
                </div>
                <a
                  href={asset.src}
                  download={asset.filename}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 py-2 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5 text-sky-400" />
                  <span>下载图片</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Multi-Platform Copywriting Templates */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              多平台推荐文案模板 (点击一键复制)
            </h2>
            <p className="text-xs text-zinc-400">
              根据不同平台调性定制：小红书突出可爱治愈与小白体验，即刻/V2EX 突出精准判态黑科技。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {COPY_TEMPLATES.map((tpl) => {
            const isCopied = copiedId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-400">
                      {tpl.platform}
                    </span>
                    <span className="rounded border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-300">
                      {tpl.badge}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-white">{tpl.title}</div>

                  <pre className="whitespace-pre-wrap rounded-xl border border-zinc-800/90 bg-[#0d0e11] p-3 font-sans text-xs leading-relaxed text-zinc-300">
                    {tpl.body}
                    {tpl.tags ? `\n\n${tpl.tags}` : ''}
                  </pre>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(tpl)}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                    isCopied
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50'
                      : 'border border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>已复制到剪贴板</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>一键复制完整文案</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
