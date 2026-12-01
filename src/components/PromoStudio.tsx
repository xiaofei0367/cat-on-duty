import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  APP_VERSION,
  MenuBarTheme,
  PetBreedId,
  PetProfileState,
  ToyType,
  WinWidgetConfig,
} from '../types/catOnDuty';
import { loadSpriteBank, SpriteBank } from '../engine/catRenderer';
import {
  generateMenuBarGif,
  PromoSceneStyle,
  renderMenuBarPromoFrame,
  TOTAL_STORYBOARD_SEC,
} from '../engine/menuBarPromoRenderer';
import { generateMenuBarMp4 } from '../engine/mp4Exporter';
import { computeBodyMorph, getBreedMeta, PET_BREEDS } from '../engine/petGrowthEngine';
import {
  POSTER_SPECS,
  PosterFormatId,
  renderPromoPosterDataUrl,
} from '../engine/promoPosterRenderer';

interface PromoStudioProps {
  chaseToy: ToyType;
  theme: MenuBarTheme;
  winConfig: WinWidgetConfig;
  petProfile: PetProfileState;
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

function buildCopyTemplates(petName: string, breedName: string): CopyTemplate[] {
  return [
    {
      id: 'xhs',
      platform: '小红书 · v5.2 爆款种草版',
      badge: '图文 / 短视频',
      title: `给电脑养了只电子打工猫！AI 写代码时它会追毛线球🐱（Mac & Win11 都能养）`,
      body: `让 AI Agent 帮我写代码时最纠结的事——
切出去摸鱼怕它早写完了浪费时间，一直干等屏幕又好枯燥🥲

于是我捣鼓了一个超治愈的桌面小猫状态灯「Cat on Duty v${APP_VERSION}」✨
macOS 住菜单栏、Windows 11 变身可拖动悬浮挂件，抬头看一眼就知道 WorkBuddy 有没有在干活：

🧶 正在干活：6 帧像素小猫迈开小短腿狂追毛线球（右键还能切小鱼干！）
🤸 刚写完啦：丝滑伸个大懒腰坐下来守球眨眼，提醒你“写完快切回来验收”
😴 摸鱼太久：再伸个懒腰蜷成一团趴睡打盹，飘出轻柔 zzz，新任务一来立刻惊醒！

🎨 v${APP_VERSION} 全新升级「四款精修花色」+「自定义起名」：
- 经典剪影 · 奶牛猫 · 大橘 · 三花 四款花色随心切（我家这只叫「${petName}」，现在是${breedName}！）
- 不靠 CPU 误判！直接读 WorkBuddy 会话日志尾部，AI 思考十几秒不输出也不会误停
- 深浅色桌面自动适配，轻量常驻完全不卡电脑`,
      tags: '#AI编程 #效率神器 #桌面美化 #独立开发 #Mac软件 #Windows11 #打工猫',
    },
    {
      id: 'jike-x',
      platform: '即刻 / X (Twitter) · 极客分享版',
      badge: '短动态',
      title: `Cat on Duty v${APP_VERSION} 发布：macOS + Windows 11 双端 AI 打工猫状态灯`,
      body: `AI coding agent 跑任务时本地 CPU 几乎不动，全在等云端 API 响应，经常分不清它是在干活还是已经结束。

刚刚把桌面小猫状态灯「Cat on Duty」升级到了 v${APP_VERSION}（macOS 原生菜单栏 + Windows 11 置顶悬浮挂件双端同步）：
• 干活中：6 帧奔跑追毛线球 / 小鱼干
• 刚完成：60fps 连续补间丝滑伸懒腰 → 蹲坐守球眨眼
• 久闲休息：伸懒腰 → 趴睡打盹飘 zzz
• 新增 4 款原画逐帧精修花色（经典剪影 / 奶牛猫 / 大橘 / 三花）与自定义起名

判定核心不看 CPU，直接结合进程探活与倒序扫描 WorkBuddy 最新 .jsonl 尾部 64KB + 动态冷静窗口，不误报也不漏报。每天看它在屏幕角落认真干活，写代码的心情都变好了。`,
      tags: '#IndieHacker #WorkBuddy #AIAgent #macOS #Windows11 #CatOnDuty',
    },
    {
      id: 'v2ex-github',
      platform: 'V2EX / 掘金 · 技术原理版',
      badge: '技术安利',
      title: `做了个 macOS + Windows 11 双端 AI Agent 状态灯：Cat on Duty v${APP_VERSION}`,
      body: `平时用 WorkBuddy 经常切屏处理别的事，但系统监控很难判断云端 Agent 是否还在执行。于是写了这个极简双端状态灯 Cat on Duty（最新已到 v${APP_VERSION}）：

1. 零 CPU 误判的两层状态机：
   - 进程层：macOS 侧基于 libproc，Windows 侧基于进程句柄探测 WorkBuddy 主进程；
   - 日志层：仅读取最新 .jsonl 尾部 64KB，倒序匹配 tool / function_call 与 assistant 消息，配合自适应 calmAfter 冷静窗口，大模型长思考静默期也不会误停。
2. v${APP_VERSION} 视觉与动画升级：
   - 保留 100% 原版 @2x 精灵轮廓，逐帧精修了 4 款花色（经典剪影 / 奶牛猫 / 大橘 / 三花），深浅色主题自动保底对比度；
   - 重写 60fps C¹ 连续补间伸懒腰动画，奔跑/蹲坐/趴睡首尾丝滑衔接无跳帧；
   - 支持自定义宠物名（本地持久化）与右键热切换毛线球 / 小鱼干。

双端轻量常驻：macOS 为纯原生 Swift + CoreGraphics，Windows 11 为置顶可拖动 WebView2 透明挂件（支持毛玻璃胶囊 / 透明无底与边缘磁吸）。`,
      tags: '#独立开发 #AIAgent #macOS #Windows11 #开源分享',
    },
    {
      id: 'wechat',
      platform: '微信朋友圈 · 轻松日常版',
      badge: '朋友圈',
      title: `今日快乐源泉：我的电子打工猫「${petName}」升级到 v${APP_VERSION} 啦！`,
      body: `给电脑养了只超听话的桌面小猫「Cat on Duty」🎉
这次升级完有经典黑猫、奶牛猫、大橘、三花四种花色可以换，还能自己给它起名字！

现在让 AI 帮我干活再也不用老切屏偷看了，抬头瞄一眼小猫就行：
🐾 迈着小短腿狂追毛线球 = AI 正在拼命干活
🤸 舒舒服服伸个大懒腰坐下 = 写好啦，快去验收
😴 团成一团呼呼大睡飘 zzz = 休息摸鱼中

Mac 菜单栏和 Windows 11 桌面都能装，有想要领养一只的朋友直接找我拿～`,
      tags: '',
    },
    {
      id: 'dual-platform',
      platform: 'Windows 11 & macOS · 双端安利版',
      badge: '双端同步',
      title: `Windows 11 悬浮挂件 + macOS 菜单栏！双端都能养的 AI 打工猫 v${APP_VERSION}`,
      body: `很多 Windows 和 Mac 双修的朋友一直在找同一套好用的 AI 状态提示工具，「Cat on Duty v${APP_VERSION}」现在两端体验已经完全拉齐啦：

🖥️ Windows 11 桌面置顶挂件：
- 自由拖动到屏幕任意角落，靠近边缘自动磁吸贴边，支持 1x / 1.5x / 2x 缩放
- 毛玻璃小胶囊 & 纯透明无底一键切换，不挡视线超精致

🍎 macOS 原生菜单栏常驻：
- 零第三方依赖，直接融进屏幕右上角菜单栏，随系统深浅色自动适配

🐱 双端共享 v${APP_VERSION} 核心体验：
- 经典剪影 / 奶牛猫 / 大橘 / 三花 四款精修花色 + 自定义宠物起名
- 追毛线球或小鱼干、完工丝滑伸懒腰、久闲趴睡打盹，全程无跳帧
- 直读 WorkBuddy 会话日志尾部，精准不误判`,
      tags: '#Windows11 #macOS #桌面美学 #AI工具 #效率神器 #CatOnDuty',
    },
  ];
}

export const PromoStudio: React.FC<PromoStudioProps> = ({
  chaseToy,
  theme,
  winConfig,
  petProfile,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sceneStyle, setSceneStyle] = useState<PromoSceneStyle>('win11-widget');
  const [videoAspect, setVideoAspect] = useState<VideoAspect>('16:9');
  const [promoTheme, setPromoTheme] = useState<MenuBarTheme>(theme);
  const [videoToy, setVideoToy] = useState<ToyType>(chaseToy);
  const [promoBreed, setPromoBreed] = useState<PetBreedId>(petProfile.breed);
  const [promoGlass, setPromoGlass] = useState<boolean>(winConfig.glassBackdrop);
  const [isPlaying, setIsPlaying] = useState(true);

  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedExt, setRecordedExt] = useState<'mp4' | 'webm'>('mp4');

  const [isGeneratingGif, setIsGeneratingGif] = useState(false);
  const [gifProgress, setGifProgress] = useState(0);
  const [gifUrl, setGifUrl] = useState<string | null>(null);

  const [posterUrls, setPosterUrls] = useState<Record<PosterFormatId, string>>({
    adopt: '',
    xhs: '',
    wide: '',
    square: '',
  });
  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0);
  const bankRef = useRef<SpriteBank | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const promoMorph = useMemo(() => computeBodyMorph(4.5, false, promoBreed), [promoBreed]);
  const activeBreedMeta = useMemo(() => getBreedMeta(promoBreed), [promoBreed]);
  const copyTemplates = useMemo(
    () => buildCopyTemplates(petProfile.petName, activeBreedMeta.name),
    [petProfile.petName, activeBreedMeta.name]
  );

  useEffect(() => {
    setVideoToy(chaseToy);
  }, [chaseToy]);

  useEffect(() => {
    setPromoTheme(theme);
  }, [theme]);

  useEffect(() => {
    setPromoBreed(petProfile.breed);
  }, [petProfile.breed]);

  useEffect(() => {
    setPromoGlass(winConfig.glassBackdrop);
  }, [winConfig.glassBackdrop]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (gifUrl) URL.revokeObjectURL(gifUrl);
    };
  }, [recordedUrl, gifUrl]);

  // Render crisp real-sprite v5.2 social media posters whenever theme / toy / breed / petName changes
  useEffect(() => {
    let cancelled = false;
    loadSpriteBank().then((bank) => {
      if (cancelled) return;
      bankRef.current = bank;
      const opts = {
        theme: promoTheme,
        toy: videoToy,
        featuredBreed: promoBreed,
        petName: petProfile.petName,
      };
      setPosterUrls({
        adopt: renderPromoPosterDataUrl(bank, 'adopt', opts),
        xhs: renderPromoPosterDataUrl(bank, 'xhs', opts),
        wide: renderPromoPosterDataUrl(bank, 'wide', opts),
        square: renderPromoPosterDataUrl(bank, 'square', opts),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [promoTheme, videoToy, promoBreed, petProfile.petName]);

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
            morph: promoMorph,
            petName: petProfile.petName,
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
    promoMorph,
    petProfile.petName,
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

  const baseExportName = `cat-on-duty-v${APP_VERSION}-${sceneStyle}-${promoBreed}-${promoTheme}-${videoToy}`;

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
        morph: promoMorph,
        petName: petProfile.petName,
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
      a.download = `${baseExportName}.gif`;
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
        morph: promoMorph,
        petName: petProfile.petName,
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
      a.download = `${baseExportName}.mp4`;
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
        a.download = `${baseExportName}.${ext}`;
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
      {/* 1. Dual-Platform v5.2 GIF & Video Studio */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Film className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                Cat on Duty v{APP_VERSION} 双端实机演示 · 动图 & 视频工坊
              </h2>
              <p className="text-xs text-zinc-400">
                已同步四款精修花色与丝滑伸懒腰：连播五段（追球干活 → 伸懒腰坐下 → 蹲坐守球 → 伸懒腰趴下 → 久闲趴睡），一键导出 .gif 与 .mp4。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Breed selector (v5.2 4 Breeds) */}
            <div className="inline-flex items-center rounded-lg border border-zinc-700/80 bg-zinc-950 p-0.5 text-xs">
              {PET_BREEDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  disabled={isRecording || isGeneratingGif}
                  onClick={() => setPromoBreed(b.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition whitespace-nowrap shrink-0 ${
                    promoBreed === b.id
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-white/25 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${b.swatchPrimary} 50%, ${b.swatchSecondary} 50%)`,
                    }}
                  />
                  <span>{b.name}</span>
                </button>
              ))}
            </div>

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
              当前素材：<strong className="text-zinc-200">{activeBreedMeta.name}「{petProfile.petName}」</strong> · 支持直接导出{' '}
              <strong className="text-zinc-200">.gif 动图</strong> 与{' '}
              <strong className="text-zinc-200">.mp4 视频</strong>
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
                  download={`${baseExportName}.gif`}
                  className="inline-flex items-center gap-1.5 font-medium text-emerald-400 hover:text-emerald-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>重新下载动图 (.gif)</span>
                </a>
              )}
              {recordedUrl && (
                <a
                  href={recordedUrl}
                  download={`${baseExportName}.${recordedExt}`}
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
                  alt="Cat on Duty promo GIF"
                  className="max-h-60 rounded-lg border border-zinc-800 object-contain"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Live-Rendered v5.2 Real-Sprite Social Media Posters */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-medium text-zinc-100">
                社交媒体高清配图 & 桌面打工猫推荐卡（四花色真机原画实时合成）
              </h2>
              <p className="text-xs text-zinc-400">
                含「桌面打工猫推荐卡」（附 WorkBuddy 口令与仓库地址）及三张社媒尺寸海报；切换上方花色 / 深浅主题 / 追逐物实时刷新。
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {POSTER_SPECS.map((spec) => {
            const src = posterUrls[spec.id];
            const filename =
              spec.id === 'adopt'
                ? `cat-on-duty-${spec.filenameSuffix}-${promoBreed}-${promoTheme}.png`
                : `cat-on-duty-v${APP_VERSION}-${spec.filenameSuffix}-${promoBreed}-${promoTheme}.png`;
            return (
              <div
                key={spec.id}
                className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-zinc-900/70 ${
                  spec.id === 'adopt'
                    ? 'border-emerald-500/45 ring-1 ring-emerald-500/20'
                    : 'border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-center bg-zinc-950/70 p-3">
                  {src ? (
                    <img
                      src={src}
                      alt={spec.title}
                      className={`max-h-[420px] w-full rounded-xl object-contain ${spec.aspectClass}`}
                    />
                  ) : (
                    <div
                      className={`flex max-h-[420px] w-full items-center justify-center rounded-xl bg-zinc-900 text-xs text-zinc-500 ${spec.aspectClass}`}
                    >
                      渲染高清海报中...
                    </div>
                  )}
                </div>
                <div className="space-y-3 p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-zinc-100">{spec.title}</span>
                      <span className="font-mono text-[10px] text-zinc-500 tabular-nums shrink-0">
                        {spec.width}×{spec.height}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-zinc-400">{spec.subtitle}</div>
                  </div>
                  <a
                    href={src || undefined}
                    download={filename}
                    aria-disabled={!src}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                      spec.id === 'adopt'
                        ? 'bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400'
                        : 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                    } ${!src ? 'pointer-events-none opacity-50' : ''}`}
                  >
                    <Download
                      className={`h-3.5 w-3.5 ${
                        spec.id === 'adopt' ? 'text-zinc-950' : 'text-sky-400'
                      }`}
                    />
                    <span>{spec.id === 'adopt' ? '下载推荐卡 (.png)' : '下载无损 PNG'}</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Multi-Platform v5.2 Copywriting Templates */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Megaphone className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-sm font-medium text-zinc-100">
              v{APP_VERSION} 多平台推荐文案模板（点击一键复制）
            </h2>
            <p className="text-xs text-zinc-400">
              已全面同步至 v{APP_VERSION}（四花色、丝滑伸懒腰、自定义起名「{petProfile.petName}」、macOS & Windows 11 双端上线）。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {copyTemplates.map((tpl) => {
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
