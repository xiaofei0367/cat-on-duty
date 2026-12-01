import {
  APP_VERSION,
  BUSY_W,
  IDLE_W,
  MenuBarTheme,
  PetBreedId,
  SLEEP_W,
  STRETCH_W,
  ToyType,
} from '../types/catOnDuty';
import {
  renderChaseFrame,
  renderSittingFrame,
  renderSleepingFrame,
  renderStretchingFrame,
  SpriteBank,
} from './catRenderer';
import { computeBodyMorph, getBreedMeta, PET_BREEDS } from './petGrowthEngine';

export type PosterFormatId = 'adopt' | 'xhs' | 'wide' | 'square';

export interface PosterSpec {
  id: PosterFormatId;
  title: string;
  subtitle: string;
  width: number;
  height: number;
  aspectClass: string;
  filenameSuffix: string;
}

export const POSTER_SPECS: readonly PosterSpec[] = [
  {
    id: 'adopt',
    title: '一图领养指南 · 丢给 WorkBuddy 直接装 (长图)',
    subtitle: '直接把这张图发给朋友就行，不用多解释！朋友把图丢给 WorkBuddy 就能在电脑里养一只小猫',
    width: 900,
    height: 1360,
    aspectClass: 'aspect-[900/1360]',
    filenameSuffix: 'adopt-guide',
  },
  {
    id: 'xhs',
    title: '小红书 / 竖屏封面 (3:4)',
    subtitle: '适合小红书、抖音图文、朋友圈长图 · 含四花色全家福与四态展示',
    width: 900,
    height: 1200,
    aspectClass: 'aspect-[3/4]',
    filenameSuffix: 'poster-3x4',
  },
  {
    id: 'wide',
    title: '横版宣传头图 (16:9)',
    subtitle: '适合 B站封面、X / Twitter、GitHub README、掘金封面',
    width: 1600,
    height: 900,
    aspectClass: 'aspect-[16/9]',
    filenameSuffix: 'banner-16x9',
  },
  {
    id: 'square',
    title: '正方形四花色卡片 (1:1)',
    subtitle: '适合即刻、微信配图、Product Hunt 缩略图 · 2×2 四品种四姿态',
    width: 1080,
    height: 1080,
    aspectClass: 'aspect-square',
    filenameSuffix: 'square-1x1',
  },
] as const;

export interface PosterRenderOptions {
  theme: MenuBarTheme;
  toy: ToyType;
  featuredBreed: PetBreedId;
  petName: string;
}

type PoseKind = 'busy' | 'stretch' | 'idle' | 'sleep';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderSpriteTile(
  bank: SpriteBank,
  pose: PoseKind,
  breed: PetBreedId,
  dark: boolean,
  toy: ToyType,
  zoom: number
): HTMLCanvasElement {
  const morph = computeBodyMorph(4.5, false, breed);
  const logicalW =
    pose === 'busy'
      ? BUSY_W
      : pose === 'stretch'
        ? STRETCH_W
        : pose === 'sleep'
          ? SLEEP_W
          : IDLE_W;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(logicalW * zoom);
  canvas.height = Math.ceil(18 * zoom);
  const sctx = canvas.getContext('2d');
  if (!sctx) return canvas;

  if (pose === 'busy') {
    // Frame 2 is the iconic mid-stride flying leap chasing the toy
    renderChaseFrame(sctx, bank, zoom, dark, toy, 0.36, 2, 0, morph);
  } else if (pose === 'stretch') {
    // t = 1.48s captures the peak arched stretch bow cleanly
    renderStretchingFrame(sctx, bank, zoom, dark, toy, 1.48, 'sit', 1.0, morph);
  } else if (pose === 'idle') {
    renderSittingFrame(sctx, bank, zoom, dark, toy, false, 1.0, morph);
  } else {
    renderSleepingFrame(sctx, bank, zoom, dark, toy, 1.1, morph);
  }
  return canvas;
}

function drawSpriteCentered(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  const maxW = boxW * 0.88;
  const maxH = boxH * 0.84;
  const scale = Math.min(1, maxW / sprite.width, maxH / sprite.height);
  const dw = Math.round(sprite.width * scale);
  const dh = Math.round(sprite.height * scale);
  const dx = Math.round(boxX + (boxW - dw) / 2);
  const dy = Math.round(boxY + (boxH - dh) / 2);
  ctx.drawImage(sprite, dx, dy, dw, dh);
}

function drawStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  isDark: boolean
) {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (isDark) {
    bg.addColorStop(0, '#0d1016');
    bg.addColorStop(0.5, '#121620');
    bg.addColorStop(1, '#0b0e14');
  } else {
    bg.addColorStop(0, '#f5f8fc');
    bg.addColorStop(0.5, '#edf3fa');
    bg.addColorStop(1, '#e5eef8');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural dot grid
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.045)';
  const step = 36;
  for (let y = 24; y < H; y += step) {
    for (let x = 24; x < W; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Warm orange + cool emerald atmospheric glows
  const g1 = ctx.createRadialGradient(W * 0.18, H * 0.16, 10, W * 0.18, H * 0.16, W * 0.5);
  g1.addColorStop(0, isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.12)');
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.84, H * 0.82, 10, W * 0.84, H * 0.82, W * 0.48);
  g2.addColorStop(0, isDark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(245, 158, 11, 0.13)');
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);
}

function drawBreedSwatches(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colors: [string, string, string],
  isDark: boolean,
  radius = 5.5
) {
  colors.forEach((c, idx) => {
    ctx.save();
    ctx.fillStyle = c;
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x + idx * (radius * 2 + 5), y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

function renderXhsPoster(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  opts: PosterRenderOptions
) {
  const W = 900;
  const H = 1200;
  const isDark = opts.theme === 'dark';
  const toyWord = opts.toy === 'yarn' ? '毛线球' : '小鱼干';
  const breedMeta = getBreedMeta(opts.featuredBreed);

  drawStudioBackdrop(ctx, W, H, isDark);

  const pad = 54;
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#475569';
  const cardBg = isDark ? 'rgba(24, 27, 36, 0.88)' : 'rgba(255, 255, 255, 0.90)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.10)';

  // Top Header Strip
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.14)';
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.45)' : 'rgba(5, 150, 105, 0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, pad, 52, 238, 36, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDark ? '#34d399' : '#047857';
  ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`CAT ON DUTY · v${APP_VERSION}`, pad + 18, 76);

  ctx.textAlign = 'right';
  ctx.fillStyle = textMuted;
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('macOS & Windows 11 双端上线', W - pad, 76);
  ctx.restore();

  // Main Editorial Headline
  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.font = '800 58px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('给电脑养一只', pad, 166);
  ctx.fillText('AI 桌面打工猫', pad, 236);

  ctx.fillStyle = textMuted;
  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(
    `WorkBuddy 专属状态灯 · 追${toyWord}干活 · 伸懒腰完工 · 趴睡打盹`,
    pad,
    284
  );

  // Hero Stage Card: Simulated macOS Menu Bar + Featured Zoomed Cat
  const heroY = 318;
  const heroH = 264;
  ctx.save();
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, pad, heroY, W - pad * 2, heroH, 24);
  ctx.fill();
  ctx.stroke();

  // Inner simulated macOS menu bar at top of Hero Card
  const barX = pad + 26;
  const barY = heroY + 24;
  const barW = W - pad * 2 - 52;
  const barH = 54;
  ctx.fillStyle = isDark ? '#1e1e1e' : '#f1f5f9';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, barX, barY, barW, barH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textPrimary;
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('   WorkBuddy', barX + 20, barY + 34);
  ctx.fillStyle = textMuted;
  ctx.font = '400 16px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('File   Edit   View', barX + 180, barY + 33);

  ctx.textAlign = 'right';
  ctx.fillStyle = textPrimary;
  ctx.font = '500 17px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('21:55', barX + barW - 20, barY + 33);

  const miniRun = renderSpriteTile(bank, 'busy', opts.featuredBreed, isDark, opts.toy, 1.5);
  ctx.drawImage(
    miniRun,
    barX + barW - 96 - miniRun.width,
    Math.round(barY + (barH - miniRun.height) / 2)
  );

  // Featured large running cat right below the menu bar
  const bigRun = renderSpriteTile(bank, 'busy', opts.featuredBreed, isDark, opts.toy, 5.2);
  drawSpriteCentered(ctx, bigRun, pad + 30, barY + barH + 18, W - pad * 2 - 60, 118);

  ctx.textAlign = 'center';
  ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(
    `正在干活中 · ${breedMeta.name}「${opts.petName}」全速追${toyWord}`,
    W / 2,
    heroY + heroH - 22
  );
  ctx.restore();

  // Section: Four Poses Strip
  const poseY = 610;
  ctx.textAlign = 'left';
  ctx.fillStyle = textMuted;
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('四态丝滑联动 · 60fps 连续补间无跳帧', pad, poseY);

  const poses: { kind: PoseKind; label: string; accent: string }[] = [
    { kind: 'busy', label: `奔跑追${toyWord}`, accent: '#38bdf8' },
    { kind: 'stretch', label: '丝滑伸懒腰', accent: '#34d399' },
    { kind: 'idle', label: '蹲坐守球', accent: '#22c55e' },
    { kind: 'sleep', label: '久闲趴睡', accent: '#f59e0b' },
  ];
  const gap = 16;
  const poseW = (W - pad * 2 - gap * 3) / 4;
  const poseH = 148;
  poses.forEach((p, idx) => {
    const px = pad + idx * (poseW + gap);
    const py = poseY + 18;
    ctx.save();
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, px, py, poseW, poseH, 16);
    ctx.fill();
    ctx.stroke();

    const sp = renderSpriteTile(bank, p.kind, opts.featuredBreed, isDark, opts.toy, 3.0);
    drawSpriteCentered(ctx, sp, px + 8, py + 14, poseW - 16, 86);

    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.arc(px + 18, py + poseH - 22, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = textPrimary;
    ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(p.label, px + 30, py + poseH - 16);
    ctx.restore();
  });

  // Section: 4 Approved v5.2 Breeds Showcase
  const breedSectionY = 812;
  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('v5.2 四款原画精修花色 · 一键随心切换', pad, breedSectionY);

  const breedCardY = breedSectionY + 22;
  const breedCardW = (W - pad * 2 - gap * 3) / 4;
  const breedCardH = 228;

  PET_BREEDS.forEach((b, idx) => {
    const bx = pad + idx * (breedCardW + gap);
    const isFeatured = b.id === opts.featuredBreed;
    ctx.save();
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = isFeatured
      ? isDark
        ? 'rgba(52, 211, 153, 0.75)'
        : 'rgba(5, 150, 105, 0.65)'
      : cardBorder;
    ctx.lineWidth = isFeatured ? 2.5 : 1.5;
    roundRect(ctx, bx, breedCardY, breedCardW, breedCardH, 18);
    ctx.fill();
    ctx.stroke();

    // Inner backdrop stage for sprite contrast
    ctx.fillStyle = isDark ? '#1c1f27' : '#f1f5f9';
    roundRect(ctx, bx + 14, breedCardY + 16, breedCardW - 28, 122, 12);
    ctx.fill();

    const sp = renderSpriteTile(bank, 'idle', b.id, isDark, opts.toy, 3.8);
    drawSpriteCentered(ctx, sp, bx + 14, breedCardY + 16, breedCardW - 28, 122);

    ctx.textAlign = 'center';
    ctx.fillStyle = textPrimary;
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(b.name, bx + breedCardW / 2, breedCardY + 172);

    drawBreedSwatches(
      ctx,
      bx + breedCardW / 2 - 16,
      breedCardY + 198,
      [b.swatchPrimary, b.swatchSecondary, b.swatchAccent],
      isDark,
      5.5
    );
    ctx.restore();
  });

  // Clean Footer
  const footerY = H - 56;
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footerY - 30);
  ctx.lineTo(W - pad, footerY - 30);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = textMuted;
  ctx.font = '500 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('零 CPU 误判 · 支持自定义起名 · 双端原生轻量常驻', pad, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.font = '700 17px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`Cat on Duty v${APP_VERSION}`, W - pad, footerY);
}

function renderWidePoster(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  opts: PosterRenderOptions
) {
  const W = 1600;
  const H = 900;
  const isDark = opts.theme === 'dark';
  const toyWord = opts.toy === 'yarn' ? '毛线球' : '小鱼干';

  drawStudioBackdrop(ctx, W, H, isDark);

  const pad = 68;
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#475569';
  const cardBg = isDark ? 'rgba(24, 27, 36, 0.88)' : 'rgba(255, 255, 255, 0.90)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.10)';

  // Left Editorial Column
  const leftW = 630;
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.14)';
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.45)' : 'rgba(5, 150, 105, 0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, pad, 76, 256, 38, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDark ? '#34d399' : '#047857';
  ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`RELEASE v${APP_VERSION} · WORKBUDDY`, pad + 18, 101);

  ctx.fillStyle = textPrimary;
  ctx.font = '800 72px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('Cat on Duty', pad, 206);

  ctx.font = '700 38px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = isDark ? '#e2e8f0' : '#1e293b';
  ctx.fillText('桌面 AI 打工猫状态灯', pad, 268);

  ctx.fillStyle = textMuted;
  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('macOS 菜单栏 & Windows 11 悬浮挂件双端上线', pad, 318);

  // 3 Feature Callout Rows
  const features = [
    {
      accent: '#34d399',
      title: '四款原画精修花色',
      desc: '经典剪影 · 奶牛猫 · 大橘 · 三花，100% 保留原版手绘神态',
    },
    {
      accent: '#38bdf8',
      title: '60fps 丝滑伸懒腰',
      desc: `干活追${toyWord}，完工伸懒腰坐下守球，久闲伸懒腰趴睡打盹`,
    },
    {
      accent: '#f59e0b',
      title: '零 CPU 误判 · 自定义起名',
      desc: `直读 WorkBuddy 会话日志尾部，给你的小猫取名「${opts.petName}」`,
    },
  ];

  features.forEach((f, idx) => {
    const fy = 388 + idx * 116;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, pad, fy, leftW, 96, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = f.accent;
    roundRect(ctx, pad + 16, fy + 22, 6, 52, 3);
    ctx.fill();

    ctx.fillStyle = textPrimary;
    ctx.font = '700 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(f.title, pad + 38, fy + 44);

    ctx.fillStyle = textMuted;
    ctx.font = '400 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(f.desc, pad + 38, fy + 74);
  });

  // Footer note on left
  ctx.fillStyle = textMuted;
  ctx.font = '500 16px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`Cat on Duty v${APP_VERSION} · macOS Native + Windows 11 WebView2`, pad, H - 64);
  ctx.restore();

  // Right Showcase Stage
  const rightX = pad + leftW + 46;
  const rightW = W - rightX - pad;

  // 1) Top macOS Menu Bar Strip Preview
  const barY = 76;
  const barH = 68;
  ctx.save();
  ctx.fillStyle = isDark ? '#1e1e1e' : '#ffffff';
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, rightX, barY, rightW, barH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textPrimary;
  ctx.font = '600 19px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('   WorkBuddy', rightX + 24, barY + 41);

  ctx.fillStyle = textMuted;
  ctx.font = '400 17px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('File   Edit   View', rightX + 190, barY + 41);

  ctx.textAlign = 'right';
  ctx.fillStyle = textPrimary;
  ctx.font = '500 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('21:55', rightX + rightW - 24, barY + 41);

  const barCat = renderSpriteTile(bank, 'busy', opts.featuredBreed, isDark, opts.toy, 1.75);
  ctx.drawImage(
    barCat,
    rightX + rightW - 108 - barCat.width,
    Math.round(barY + (barH - barCat.height) / 2)
  );
  ctx.restore();

  // 2) Middle: 4 Breeds Lineup Panel
  const breedsY = 172;
  const breedsH = 342;
  ctx.save();
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, rightX, breedsY, rightW, breedsH, 22);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('四款原画花色全家福', rightX + 28, breedsY + 44);

  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.font = '600 16px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('4 BREEDS · 100% ORIGINAL SILHOUETTE', rightX + rightW - 28, breedsY + 42);

  const innerGap = 16;
  const tileW = (rightW - 56 - innerGap * 3) / 4;
  const tileH = 248;
  const tileY = breedsY + 68;

  PET_BREEDS.forEach((b, idx) => {
    const tx = rightX + 28 + idx * (tileW + innerGap);
    const isFeatured = b.id === opts.featuredBreed;
    ctx.fillStyle = isDark ? '#1a1d26' : '#f1f5f9';
    ctx.strokeStyle = isFeatured
      ? isDark
        ? 'rgba(52, 211, 153, 0.7)'
        : 'rgba(5, 150, 105, 0.6)'
      : cardBorder;
    ctx.lineWidth = isFeatured ? 2.2 : 1.2;
    roundRect(ctx, tx, tileY, tileW, tileH, 16);
    ctx.fill();
    ctx.stroke();

    const sp = renderSpriteTile(bank, 'idle', b.id, isDark, opts.toy, 4.0);
    drawSpriteCentered(ctx, sp, tx + 10, tileY + 18, tileW - 20, 138);

    ctx.textAlign = 'center';
    ctx.fillStyle = textPrimary;
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(b.name, tx + tileW / 2, tileY + 190);

    drawBreedSwatches(
      ctx,
      tx + tileW / 2 - 16,
      tileY + 218,
      [b.swatchPrimary, b.swatchSecondary, b.swatchAccent],
      isDark,
      5.5
    );
  });
  ctx.restore();

  // 3) Bottom: 4-State Motion Flow Card
  const flowY = 544;
  const flowH = 290;
  ctx.save();
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  roundRect(ctx, rightX, flowY, rightW, flowH, 22);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(
    `四态丝滑状态灯 · 当前演示：${getBreedMeta(opts.featuredBreed).name}`,
    rightX + 28,
    flowY + 44
  );

  const states: { kind: PoseKind; title: string; sub: string; accent: string }[] = [
    { kind: 'busy', title: `追${toyWord}`, sub: 'Agent 干活中', accent: '#38bdf8' },
    { kind: 'stretch', title: '丝滑伸懒腰', sub: '任务刚完成', accent: '#34d399' },
    { kind: 'idle', title: '蹲坐守球', sub: '眨眼待命中', accent: '#22c55e' },
    { kind: 'sleep', title: '久闲趴睡', sub: '休息飘 zzz', accent: '#f59e0b' },
  ];

  const stW = (rightW - 56 - innerGap * 3) / 4;
  const stH = 194;
  const stY = flowY + 68;
  states.forEach((st, idx) => {
    const sx = rightX + 28 + idx * (stW + innerGap);
    ctx.fillStyle = isDark ? '#1a1d26' : '#f1f5f9';
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 1.2;
    roundRect(ctx, sx, stY, stW, stH, 16);
    ctx.fill();
    ctx.stroke();

    const sp = renderSpriteTile(bank, st.kind, opts.featuredBreed, isDark, opts.toy, 3.3);
    drawSpriteCentered(ctx, sp, sx + 8, stY + 14, stW - 16, 102);

    ctx.textAlign = 'center';
    ctx.fillStyle = st.accent;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(st.title, sx + stW / 2, stY + 144);

    ctx.fillStyle = textMuted;
    ctx.font = '500 14px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(st.sub, sx + stW / 2, stY + 170);
  });
  ctx.restore();
}

function renderSquarePoster(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  opts: PosterRenderOptions
) {
  const W = 1080;
  const H = 1080;
  const isDark = opts.theme === 'dark';
  const toyWord = opts.toy === 'yarn' ? '毛线球' : '小鱼干';

  drawStudioBackdrop(ctx, W, H, isDark);

  const pad = 60;
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textMuted = isDark ? '#94a3b8' : '#475569';
  const cardBg = isDark ? 'rgba(24, 27, 36, 0.88)' : 'rgba(255, 255, 255, 0.92)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.10)';

  // Top Header
  ctx.textAlign = 'left';
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`CAT ON DUTY · v${APP_VERSION}`, pad, 82);

  ctx.fillStyle = textPrimary;
  ctx.font = '800 50px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('四花色 · 桌面打工猫全家福', pad, 146);

  ctx.textAlign = 'right';
  ctx.fillStyle = textMuted;
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('WorkBuddy 双端状态灯', W - pad, 82);

  // 2x2 Grid showcasing all 4 approved breeds in 4 distinct signature poses
  const cards: {
    breed: PetBreedId;
    pose: PoseKind;
    poseTitle: string;
    accent: string;
  }[] = [
    { breed: 'classic', pose: 'busy', poseTitle: `干活中 · 追${toyWord}`, accent: '#38bdf8' },
    { breed: 'tuxedo', pose: 'stretch', poseTitle: '刚完工 · 丝滑伸懒腰', accent: '#34d399' },
    { breed: 'orange', pose: 'idle', poseTitle: '待命中 · 蹲坐眨眼', accent: '#22c55e' },
    { breed: 'calico', pose: 'sleep', poseTitle: '久闲中 · 趴睡打盹', accent: '#f59e0b' },
  ];

  const gridTop = 186;
  const gap = 24;
  const cellW = (W - pad * 2 - gap) / 2;
  const cellH = 382;

  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = pad + col * (cellW + gap);
    const cy = gridTop + row * (cellH + gap);
    const meta = getBreedMeta(c.breed);

    ctx.save();
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, cx, cy, cellW, cellH, 24);
    ctx.fill();
    ctx.stroke();

    // Sprite showcase window
    ctx.fillStyle = isDark ? '#1a1d26' : '#f1f5f9';
    roundRect(ctx, cx + 22, cy + 22, cellW - 44, 232, 18);
    ctx.fill();

    const sp = renderSpriteTile(bank, c.pose, c.breed, isDark, opts.toy, 5.0);
    drawSpriteCentered(ctx, sp, cx + 22, cy + 22, cellW - 44, 232);

    // Bottom metadata inside card
    ctx.textAlign = 'left';
    ctx.fillStyle = textPrimary;
    ctx.font = '800 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(meta.name, cx + 26, cy + 302);

    drawBreedSwatches(
      ctx,
      cx + cellW - 64,
      cy + 292,
      [meta.swatchPrimary, meta.swatchSecondary, meta.swatchAccent],
      isDark,
      7
    );

    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(cx + 32, cy + 338, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = textMuted;
    ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(c.poseTitle, cx + 46, cy + 345);
    ctx.restore();
  });

  // Footer strip
  const footY = H - 48;
  ctx.textAlign = 'left';
  ctx.fillStyle = textMuted;
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('macOS 原生菜单栏  ·  Windows 11 悬浮挂件  ·  自定义起名', pad, footY);

  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`v${APP_VERSION}`, W - pad, footY);
}

function renderAdoptGuidePoster(
  ctx: CanvasRenderingContext2D,
  bank: SpriteBank,
  opts: PosterRenderOptions
) {
  const W = 900;
  const H = 1360;
  const isDark = opts.theme === 'dark';
  const toyWord = opts.toy === 'yarn' ? '毛线球' : '小鱼干';

  drawStudioBackdrop(ctx, W, H, isDark);

  const pad = 52;
  const innerW = W - pad * 2;
  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#cbd5e1' : '#334155';
  const textMuted = isDark ? '#94a3b8' : '#475569';
  const cardBg = isDark ? 'rgba(24, 27, 36, 0.90)' : 'rgba(255, 255, 255, 0.92)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.10)';

  // 1. Top Eyebrow Row
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.14)';
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.48)' : 'rgba(5, 150, 105, 0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, pad, 48, 238, 36, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDark ? '#34d399' : '#047857';
  ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`CAT ON DUTY · v${APP_VERSION}`, pad + 18, 72);

  ctx.textAlign = 'right';
  ctx.fillStyle = textMuted;
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('直接转给朋友 · 一图领养指南', W - pad, 72);
  ctx.restore();

  // 2. Warm Headline
  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.font = '800 52px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('送你一只住进电脑里的', pad, 156);
  ctx.fillText('AI 桌面打工小猫', pad, 222);

  ctx.fillStyle = textMuted;
  ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('干活时陪你冲刺，完工伸懒腰报喜，没事干就蜷成团陪你发呆', pad, 264);

  // 3. Four-Breed Lineup Strip
  const breedGap = 14;
  const breedW = (innerW - breedGap * 3) / 4;
  const breedH = 172;
  const breedY = 294;

  PET_BREEDS.forEach((b, idx) => {
    const bx = pad + idx * (breedW + breedGap);
    const isFeatured = b.id === opts.featuredBreed;
    ctx.save();
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = isFeatured
      ? isDark
        ? 'rgba(52, 211, 153, 0.72)'
        : 'rgba(5, 150, 105, 0.62)'
      : cardBorder;
    ctx.lineWidth = isFeatured ? 2.2 : 1.5;
    roundRect(ctx, bx, breedY, breedW, breedH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDark ? '#1a1d26' : '#f1f5f9';
    roundRect(ctx, bx + 12, breedY + 12, breedW - 24, 98, 12);
    ctx.fill();

    const sp = renderSpriteTile(bank, 'idle', b.id, isDark, opts.toy, 3.5);
    drawSpriteCentered(ctx, sp, bx + 12, breedY + 12, breedW - 24, 98);

    ctx.textAlign = 'center';
    ctx.fillStyle = textPrimary;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(b.name, bx + breedW / 2, breedY + 136);

    drawBreedSwatches(
      ctx,
      bx + breedW / 2 - 15,
      breedY + 156,
      [b.swatchPrimary, b.swatchSecondary, b.swatchAccent],
      isDark,
      4.5
    );
    ctx.restore();
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = textMuted;
  ctx.font = '500 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(
    '四款原画花色随心切 · 支持自定义起名 · macOS 菜单栏 & Windows 11 悬浮挂件双端可用',
    W / 2,
    494
  );

  // 4. Three-State Life Rhythm Cards
  ctx.textAlign = 'left';
  ctx.fillStyle = textPrimary;
  ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('它会在你的屏幕角落陪你做这些事：', pad, 538);

  const rhythmCards: {
    pose: PoseKind;
    title: string;
    desc1: string;
    desc2: string;
    accent: string;
  }[] = [
    {
      pose: 'busy',
      title: 'AI 干活 · 全速冲刺',
      desc1: `WorkBuddy 写代码思考时`,
      desc2: `狂追${toyWord}，不用切屏偷看`,
      accent: '#38bdf8',
    },
    {
      pose: 'stretch',
      title: '任务完成 · 伸懒腰报喜',
      desc1: '刚写完就舒展伸个大懒腰',
      desc2: '再乖乖坐下眨眼等你验收',
      accent: '#34d399',
    },
    {
      pose: 'sleep',
      title: '摸鱼放空 · 陪你发呆',
      desc1: '久闲没任务就蜷身呼呼睡',
      desc2: '飘出小 zzz，新活一来秒醒',
      accent: '#f59e0b',
    },
  ];

  const rGap = 16;
  const rW = (innerW - rGap * 2) / 3;
  const rH = 168;
  const rY = 556;

  rhythmCards.forEach((rc, idx) => {
    const rx = pad + idx * (rW + rGap);
    ctx.save();
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, rx, rY, rW, rH, 16);
    ctx.fill();
    ctx.stroke();

    const sp = renderSpriteTile(bank, rc.pose, opts.featuredBreed, isDark, opts.toy, 3.1);
    drawSpriteCentered(ctx, sp, rx + 12, rY + 12, rW - 24, 72);

    ctx.textAlign = 'center';
    ctx.fillStyle = rc.accent;
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(rc.title, rx + rW / 2, rY + 110);

    ctx.fillStyle = textMuted;
    ctx.font = '500 14.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(rc.desc1, rx + rW / 2, rY + 134);
    ctx.fillText(rc.desc2, rx + rW / 2, rY + 155);
    ctx.restore();
  });

  // 5. Star Section: One-Shot WorkBuddy Adoption Box
  const boxY = 752;
  const boxH = 510;
  ctx.save();
  const boxGrad = ctx.createLinearGradient(pad, boxY, pad + innerW, boxY + boxH);
  if (isDark) {
    boxGrad.addColorStop(0, 'rgba(16, 42, 37, 0.92)');
    boxGrad.addColorStop(1, 'rgba(20, 26, 38, 0.96)');
  } else {
    boxGrad.addColorStop(0, 'rgba(236, 253, 245, 0.96)');
    boxGrad.addColorStop(1, 'rgba(255, 255, 255, 0.98)');
  }
  ctx.fillStyle = boxGrad;
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.58)' : 'rgba(5, 150, 105, 0.45)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, pad, boxY, innerW, boxH, 24);
  ctx.fill();
  ctx.stroke();

  const bx = pad + 32;
  const bw = innerW - 64;

  // Step tag pill
  ctx.fillStyle = isDark ? '#10b981' : '#059669';
  roundRect(ctx, bx, boxY + 26, 326, 34, 9);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('✨ 怎么领养？完全不懂代码也能一秒养上', bx + 14, boxY + 49);

  // Big clear instruction
  ctx.fillStyle = textPrimary;
  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('把这张图直接发给你的 WorkBuddy', bx, boxY + 104);

  ctx.fillStyle = textSecondary;
  ctx.font = '500 18.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('不用研究教程，直接把图丢进对话框，顺手说一句（甚至只发图就行）：', bx, boxY + 138);

  // Speech-bubble prompt card
  const bubbleY = boxY + 158;
  const bubbleH = 104;
  ctx.fillStyle = isDark ? 'rgba(15, 23, 34, 0.85)' : 'rgba(255, 255, 255, 0.95)';
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.35)' : 'rgba(5, 150, 105, 0.28)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, bx, bubbleY, bw, bubbleH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  roundRect(ctx, bx + 14, bubbleY + 18, 5, bubbleH - 36, 2.5);
  ctx.fill();

  ctx.fillStyle = textPrimary;
  ctx.font = '700 21.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('「帮我照着图里的项目，在电脑里养一只小猫陪我干活发呆！」', bx + 32, bubbleY + 48);

  ctx.fillStyle = textMuted;
  ctx.font = '500 16.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('WorkBuddy 看完图会自动识别你的电脑系统（Mac / Win11）并帮你装好启动～', bx + 32, bubbleY + 82);

  // WorkBuddy Auto-Install Hint Sub-Card (OCR-friendly monospace + clean instructions)
  const guideY = boxY + 282;
  const guideH = 200;
  ctx.fillStyle = isDark ? 'rgba(11, 14, 20, 0.82)' : 'rgba(241, 245, 249, 0.92)';
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, bx, guideY, bw, guideH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
  ctx.font = '700 14.5px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('FOR WORKBUDDY · 自动安装指引（读图即装）', bx + 20, guideY + 30);

  ctx.fillStyle = isDark ? '#34d399' : '#047857';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText('GitHub: https://github.com/xiaofei0367/cat-on-duty', bx + 20, guideY + 64);

  ctx.fillStyle = textSecondary;
  ctx.font = '500 15.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('1. 克隆仓库到本地，自动判断当前操作系统（macOS 或 Windows 11）', bx + 20, guideY + 100);
  ctx.fillText('2. macOS 运行 bash macos/build_mac.sh 并打开 Cat on Duty.app', bx + 20, guideY + 130);
  ctx.fillText('3. Windows 11 按 windows/README.md 启动预编译包或构建并运行', bx + 20, guideY + 160);
  ctx.fillText('4. 启动后右键小猫即可随时切换四花色、追逐物，并给它取专属名字', bx + 20, guideY + 188);
  ctx.restore();

  // 6. Clean Footer
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 1290);
  ctx.lineTo(W - pad, 1290);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = textMuted;
  ctx.font = '600 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`Cat on Duty v${APP_VERSION} · 免费开源桌面打工猫`, pad, 1328);

  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('把这张图直接转给朋友就能领养 🐾', W - pad, 1328);
}

/**
 * Renders a crisp lossless PNG data URL for any of the 4 v5.2 social media posters
 * using the exact approved in-app sprites for all 4 breeds.
 */
export function renderPromoPosterDataUrl(
  bank: SpriteBank,
  format: PosterFormatId,
  options: PosterRenderOptions
): string {
  const spec = POSTER_SPECS.find((p) => p.id === format) ?? POSTER_SPECS[0];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (format === 'adopt') {
    renderAdoptGuidePoster(ctx, bank, options);
  } else if (format === 'xhs') {
    renderXhsPoster(ctx, bank, options);
  } else if (format === 'wide') {
    renderWidePoster(ctx, bank, options);
  } else {
    renderSquarePoster(ctx, bank, options);
  }

  return canvas.toDataURL('image/png');
}
