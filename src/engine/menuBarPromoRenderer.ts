import {
  APP_VERSION,
  CatState,
  getToyMeta,
  MenuBarTheme,
  PetBodyMorph,
  PetBreedId,
  PetStage,
  STRETCH_DURATION_SEC,
  ToyType,
  WinWidgetScale,
} from '../types/catOnDuty';
import {
  renderV6AtlasFrame,
  V6AtlasBank,
  v6CanvasWidth,
  V6PoseId,
  v6RunSpeedScale,
} from './v6AtlasRenderer';
import { getBreedMeta, getStageMeta } from './petGrowthEngine';
import { smoothstep } from './stretchSprites';
import { encodeGif, GifFrameInput } from './gifEncoder';

export type PromoSceneStyle = 'menubar-strip' | 'menubar-desktop' | 'win11-widget';
export type PromoCatState = CatState;

export interface WinWidgetRenderOptions {
  xRatio?: number;
  yRatio?: number;
  scale?: WinWidgetScale;
  glassBackdrop?: boolean;
}

export interface StoryboardSegment {
  duration: number;
  state: PromoCatState;
  badge: string;
  headline: string;
  subline: string;
  accent: string;
}

export const MENU_BAR_STORYBOARD: StoryboardSegment[] = [
  {
    duration: 3.0,
    state: 'busy',
    badge: 'WORKING',
    headline: '干活中 · 奔跑追毛线球',
    subline: 'Agent 正在执行工具或思考，小猫全速追逐玩具',
    accent: '#38bdf8',
  },
  {
    duration: STRETCH_DURATION_SEC,
    state: 'stretchToSit',
    badge: 'STRETCH',
    headline: '任务完成 · 丝滑伸懒腰坐下',
    subline: '60fps 连续补间舒展弓背，追到手的玩具稳稳停在身旁',
    accent: '#34d399',
  },
  {
    duration: 2.2,
    state: 'idle',
    badge: 'SITTING',
    headline: '蹲坐守球 · 眨眼待命',
    subline: '本轮已完成，每 3.2 秒自然眨眼，静候下一条指令',
    accent: '#30d159',
  },
  {
    duration: STRETCH_DURATION_SEC,
    state: 'stretchToSleep',
    badge: 'SLEEPY STRETCH',
    headline: '久闲犯困 · 再伸个懒腰趴下',
    subline: '长时间没有新任务，舒展筋骨后顺势蜷身准备打盹',
    accent: '#fbbf24',
  },
  {
    duration: 2.4,
    state: 'sleep',
    badge: 'SLEEPING',
    headline: '长期空闲 · 趴睡守球',
    subline: '玩具乖乖守在身旁，飘出轻柔 zzz，新任务一来瞬间唤醒',
    accent: '#f59e0b',
  },
];

export const TOTAL_STORYBOARD_SEC = MENU_BAR_STORYBOARD.reduce(
  (sum, s) => sum + s.duration,
  0
);

let scratchSpriteCanvas: HTMLCanvasElement | null = null;
function getScratch(w: number, h: number): HTMLCanvasElement {
  if (!scratchSpriteCanvas) {
    scratchSpriteCanvas = document.createElement('canvas');
  }
  if (scratchSpriteCanvas.width !== w || scratchSpriteCanvas.height !== h) {
    scratchSpriteCanvas.width = w;
    scratchSpriteCanvas.height = h;
  }
  return scratchSpriteCanvas;
}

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

function drawWifiIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.6;

  // 3 arcs
  for (const r of [8.5, 5.5, 2.7]) {
    ctx.beginPath();
    ctx.arc(0, 4, r, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 4.2, 1.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBatteryIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.3;
  roundRect(ctx, 0, 0, 20, 10, 2.5);
  ctx.stroke();
  roundRect(ctx, 2, 2, 14, 6, 1.2);
  ctx.fill();
  roundRect(ctx, 21, 3, 2, 4, 0.8);
  ctx.fill();
  ctx.restore();
}

function drawStateSprite(
  bank: V6AtlasBank,
  state: PromoCatState,
  localTime: number,
  dark: boolean,
  toy: ToyType,
  zoom: number,
  busySettle = 0,
  _isSingleState = false,
  morph?: PetBodyMorph
): { canvas: HTMLCanvasElement; w: number; h: number } {
  const stage: PetStage = morph?.stage ?? 2;
  const breed: PetBreedId = morph?.breed ?? 'classic';
  const s = state === 'busy' ? smoothstep(busySettle) : 0;
  const pose: V6PoseId =
    state === 'busy'
      ? 'busy'
      : state === 'stretchToSit' || state === 'stretchToSleep'
      ? 'stretch'
      : state === 'sleep'
      ? 'sleep'
      : 'idle';

  const busyW = v6CanvasWidth('busy', stage);
  const stretchW = v6CanvasWidth('stretch', stage);
  const logicalW =
    state === 'busy'
      ? busyW + (stretchW - busyW) * s
      : v6CanvasWidth(pose, stage);
  const w = Math.ceil(logicalW * zoom);
  const h = Math.ceil(18 * zoom);
  const stageCanvas = getScratch(w, h);
  const sctx = stageCanvas.getContext('2d');

  if (sctx) {
    const speedScale = v6RunSpeedScale(stage);
    const chaseTime = localTime * speedScale;
    const runFrame = Math.floor(chaseTime * 12) % 6;
    renderV6AtlasFrame(sctx, bank, zoom, {
      stage,
      pose,
      breed,
      toy,
      dark,
      time: pose === 'busy' ? chaseTime : localTime,
      runFrame,
      stretchProgress:
        pose === 'stretch'
          ? Math.min(0.9999, Math.max(0, localTime / STRETCH_DURATION_SEC))
          : undefined,
      settle: s,
    });
  }
  return { canvas: stageCanvas, w, h };
}

function formatSegmentCopy(seg: StoryboardSegment, toy: ToyType): StoryboardSegment {
  if (toy === 'yarn') return seg;
  const meta = getToyMeta(toy);
  return {
    ...seg,
    headline: seg.headline.replace('毛线球', meta.name).replace('守球', `守${meta.shortName}`),
    subline: seg.subline.replace('玩具', meta.name),
  };
}

function computeBusySettle(seg: StoryboardSegment, localTime: number, isSingleState: boolean): number {
  if (isSingleState || seg.state !== 'busy') return 0;
  const settleWindow = 0.55;
  const rem = seg.duration - localTime;
  if (rem >= settleWindow) return 0;
  return Math.max(0, Math.min(1, (settleWindow - rem) / settleWindow));
}

function getSegmentAt(elapsed: number): {
  seg: StoryboardSegment;
  localTime: number;
} {
  let acc = 0;
  for (const s of MENU_BAR_STORYBOARD) {
    if (elapsed < acc + s.duration) {
      return { seg: s, localTime: elapsed - acc };
    }
    acc += s.duration;
  }
  return {
    seg: MENU_BAR_STORYBOARD[0],
    localTime: 0,
  };
}

/**
 * Draws the authentic macOS Menu Bar or Windows 11 Desktop Widget simulation frame for both GIF and Video exports.
 */
export function renderMenuBarPromoFrame(
  ctx: CanvasRenderingContext2D,
  bank: V6AtlasBank,
  W: number,
  H: number,
  elapsed: number,
  options: {
    style: PromoSceneStyle;
    theme: MenuBarTheme;
    toy: ToyType;
    forcedState?: PromoCatState;
    winWidget?: WinWidgetRenderOptions;
    morph?: PetBodyMorph;
    petName?: string;
  }
) {
  const { style, theme, toy, forcedState, winWidget, morph, petName } = options;
  const isDark = theme === 'dark';

  let rawSeg: StoryboardSegment;
  let localTime: number;

  if (forcedState) {
    rawSeg =
      MENU_BAR_STORYBOARD.find((s) => s.state === forcedState) ??
      MENU_BAR_STORYBOARD[0];
    localTime = elapsed;
  } else {
    const res = getSegmentAt(elapsed % TOTAL_STORYBOARD_SEC);
    rawSeg = res.seg;
    localTime = res.localTime;
  }

  const seg = formatSegmentCopy(rawSeg, toy);
  const breedLabel = getBreedMeta(morph?.breed ?? 'classic').name;
  const stageMeta = getStageMeta(morph?.stage ?? 2);
  const stageLabel = `Lv.${stageMeta.stage} ${stageMeta.title}`;

  // Outer canvas background
  ctx.fillStyle = isDark ? '#111215' : '#e5e9f0';
  ctx.fillRect(0, 0, W, H);

  if (style === 'menubar-strip') {
    renderStripScene(
      ctx,
      bank,
      W,
      H,
      seg,
      localTime,
      isDark,
      toy,
      elapsed,
      Boolean(forcedState),
      morph,
      breedLabel,
      stageLabel,
      petName
    );
  } else if (style === 'win11-widget') {
    renderWin11WidgetScene(
      ctx,
      bank,
      W,
      H,
      seg,
      localTime,
      isDark,
      toy,
      elapsed,
      Boolean(forcedState),
      winWidget,
      morph,
      breedLabel,
      stageLabel,
      petName
    );
  } else {
    renderDesktopScene(
      ctx,
      bank,
      W,
      H,
      seg,
      localTime,
      isDark,
      toy,
      elapsed,
      Boolean(forcedState),
      morph,
      breedLabel,
      stageLabel,
      petName
    );
  }
}

function renderStripScene(
  ctx: CanvasRenderingContext2D,
  bank: V6AtlasBank,
  W: number,
  H: number,
  seg: StoryboardSegment,
  localTime: number,
  isDark: boolean,
  toy: ToyType,
  elapsed: number,
  isSingleState: boolean,
  morph?: PetBodyMorph,
  breedLabel = '经典剪影',
  stageLabel = 'Lv.2 标准成年猫',
  petName?: string
) {
  const padX = Math.round(W * 0.045);
  const barW = W - padX * 2;
  const barH = Math.round(H * 0.44);
  const barX = padX;
  const barY = Math.round(H * 0.14);

  // Subtle glow behind menu bar
  const glow = ctx.createRadialGradient(
    W * 0.72,
    barY + barH / 2,
    10,
    W * 0.72,
    barY + barH / 2,
    W * 0.36
  );
  glow.addColorStop(0, `${seg.accent}22`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Simulated macOS Menu Bar container (matches MacMenuBarSimulator)
  ctx.save();
  ctx.fillStyle = isDark ? '#1e1e1e' : '#f5f5f5';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 2;
  roundRect(ctx, barX, barY, barW, barH, 16);
  ctx.fill();
  ctx.stroke();

  const textColor = isDark ? '#f4f4f5' : '#18181b';
  const mutedText = isDark ? 'rgba(244,244,245,0.72)' : 'rgba(24,24,27,0.70)';
  const fontSize = Math.max(14, Math.round(barH * 0.30));
  const midY = barY + barH / 2 + fontSize * 0.35;

  // Left: Apple logo + active app + menu items
  ctx.fillStyle = textColor;
  ctx.font = `600 ${Math.round(fontSize * 1.15)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'left';
  let cursorX = barX + Math.round(barH * 0.45);
  ctx.fillText('', cursorX, midY);
  cursorX += Math.round(fontSize * 1.6);

  const appName = 'WorkBuddy';
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(appName, cursorX, midY);
  cursorX += ctx.measureText(appName).width + Math.round(fontSize * 1.25);

  ctx.fillStyle = mutedText;
  ctx.font = `400 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  for (const item of ['File', 'Edit', 'View', 'Window']) {
    if (cursorX > barX + barW * 0.48) break;
    ctx.fillText(item, cursorX, midY);
    cursorX += ctx.measureText(item).width + Math.round(fontSize * 1.1);
  }

  // Right: Clock + Battery + Wi-Fi + Cat on Duty Sprite
  const rightPad = barX + barW - Math.round(barH * 0.42);
  ctx.fillStyle = textColor;
  ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'right';
  const clockStr = '21:55';
  ctx.fillText(clockStr, rightPad, midY);

  const clockW = ctx.measureText(clockStr).width;
  const iconScale = Math.max(1, barH / 52);
  const batteryX = rightPad - clockW - 16 * iconScale - 24 * iconScale;
  drawBatteryIcon(
    ctx,
    batteryX,
    barY + barH / 2 - 5 * iconScale,
    iconScale,
    textColor
  );

  const wifiX = batteryX - 18 * iconScale;
  drawWifiIcon(ctx, wifiX, barY + barH / 2 - 1 * iconScale, iconScale, textColor);

  // Cat sprite right next to Wi-Fi!
  const spriteZoom = (barH * 0.48) / 18;
  const settle = computeBusySettle(seg, localTime, isSingleState);
  const { canvas: catCanvas, w: catW, h: catH } = drawStateSprite(
    bank,
    seg.state,
    localTime,
    isDark,
    toy,
    spriteZoom,
    settle,
    isSingleState,
    morph
  );
  const catX = Math.round(wifiX - 18 * iconScale - catW);
  const catY = Math.round(barY + (barH - catH) / 2);

  // Subtle focus pill behind the cat status item
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
  roundRect(ctx, catX - 8, catY - 5, catW + 16, catH + 10, 8);
  ctx.fill();
  ctx.drawImage(catCanvas, catX, catY);
  ctx.restore();

  // Bottom Status Caption Strip
  const footerY = barY + barH + Math.round(H * 0.14);
  const badgeFont = Math.max(12, Math.round(H * 0.052));
  ctx.save();
  ctx.textAlign = 'left';

  // Status dot + badge
  ctx.fillStyle = seg.accent;
  ctx.beginPath();
  ctx.arc(barX + 10, footerY - badgeFont * 0.3, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `700 ${badgeFont}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(seg.badge, barX + 24, footerY);

  const badgeW = ctx.measureText(seg.badge).width;
  ctx.fillStyle = isDark ? '#f4f4f5' : '#18181b';
  ctx.font = `600 ${Math.round(badgeFont * 1.1)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(`·  ${seg.headline}`, barX + 34 + badgeW, footerY);

  ctx.fillStyle = isDark ? '#a1a1aa' : '#52525b';
  ctx.font = `400 ${Math.round(badgeFont * 0.92)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(seg.subline, barX + 24, footerY + Math.round(badgeFont * 1.6));

  // Right watermark
  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#71717a' : '#71717a';
  ctx.font = `500 ${Math.round(badgeFont * 0.9)}px -apple-system, BlinkMacSystemFont, sans-serif`;
  const tagText = petName
    ? `Cat on Duty v${APP_VERSION} · ${breedLabel}「${petName}」· ${stageLabel}`
    : `Cat on Duty v${APP_VERSION} · ${breedLabel} · ${stageLabel}`;
  ctx.fillText(tagText, barX + barW - 4, footerY);
  ctx.restore();

  // Progress bar at very bottom (only in multi-state cycle)
  if (!isSingleState) {
    const progY = H - 10;
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    roundRect(ctx, barX, progY, barW, 4, 2);
    ctx.fill();

    const ratio = Math.min(1, (elapsed % TOTAL_STORYBOARD_SEC) / TOTAL_STORYBOARD_SEC);
    ctx.fillStyle = seg.accent;
    roundRect(ctx, barX, progY, Math.max(6, barW * ratio), 4, 2);
    ctx.fill();
  }
}

function renderDesktopScene(
  ctx: CanvasRenderingContext2D,
  bank: V6AtlasBank,
  W: number,
  H: number,
  seg: StoryboardSegment,
  localTime: number,
  isDark: boolean,
  toy: ToyType,
  elapsed: number,
  isSingleState: boolean,
  morph?: PetBodyMorph,
  breedLabel = '经典剪影',
  stageLabel = 'Lv.2 标准成年猫',
  petName?: string
) {
  const isPortrait = H > W;
  const margin = Math.round(W * 0.04);
  const frameX = margin;
  const frameY = margin;
  const frameW = W - margin * 2;
  const frameH = H - margin * 2 - 22;

  // Desktop window frame
  ctx.save();
  ctx.fillStyle = isDark ? '#16181d' : '#f0f3f8';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  roundRect(ctx, frameX, frameY, frameW, frameH, 20);
  ctx.fill();
  ctx.stroke();
  ctx.clip();

  // Top macOS menu bar inside frame (1:1 realistic proportion)
  const topBarH = isPortrait ? 52 : 44;
  ctx.fillStyle = isDark ? '#1e1e1e' : '#f5f5f5';
  ctx.fillRect(frameX, frameY, frameW, topBarH);
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
  ctx.fillRect(frameX, frameY + topBarH - 1, frameW, 1);

  const textColor = isDark ? '#f4f4f5' : '#18181b';
  const mutedText = isDark ? 'rgba(244,244,245,0.7)' : 'rgba(24,24,27,0.68)';
  const menuFont = isPortrait ? 16 : 14;
  const menuMidY = frameY + topBarH / 2 + menuFont * 0.36;

  ctx.fillStyle = textColor;
  ctx.font = `600 ${menuFont + 2}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('', frameX + 20, menuMidY);

  const appName = 'WorkBuddy';
  ctx.font = `600 ${menuFont}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(appName, frameX + 46, menuMidY);

  ctx.fillStyle = mutedText;
  ctx.font = `400 ${menuFont}px -apple-system, BlinkMacSystemFont, sans-serif`;
  let mx = frameX + 144;
  for (const item of ['File', 'Edit', 'View']) {
    if (isPortrait && item === 'View') break;
    ctx.fillText(item, mx, menuMidY);
    mx += 48;
  }

  // Right tray of top menu bar (1.35x crisp scale)
  const rightX = frameX + frameW - 20;
  ctx.fillStyle = textColor;
  ctx.font = `500 ${menuFont}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('21:55', rightX, menuMidY);

  drawBatteryIcon(ctx, rightX - 78, frameY + topBarH / 2 - 5, 1.0, textColor);
  drawWifiIcon(ctx, rightX - 96, frameY + topBarH / 2 - 1, 0.95, textColor);

  const topZoom = 1.35;
  const settle = computeBusySettle(seg, localTime, isSingleState);
  const { canvas: topCat, w: topCatW, h: topCatH } = drawStateSprite(
    bank,
    seg.state,
    localTime,
    isDark,
    toy,
    topZoom,
    settle,
    isSingleState,
    morph
  );
  const topCatX = Math.round(rightX - 118 - topCatW);
  const topCatY = Math.round(frameY + (topBarH - topCatH) / 2);
  ctx.drawImage(topCat, topCatX, topCatY);

  // Subtle highlight ring around the status item in top menu bar
  ctx.strokeStyle = seg.accent;
  ctx.lineWidth = 1.8;
  roundRect(ctx, topCatX - 6, topCatY - 4, topCatW + 12, topCatH + 8, 7);
  ctx.stroke();

  // Mock editor/terminal card subtly in background
  const mockX = frameX + Math.round(frameW * 0.06);
  const mockY = frameY + topBarH + Math.round(frameH * 0.08);
  const mockW = frameW - Math.round(frameW * 0.12);
  const mockH = frameH - topBarH - Math.round(frameH * 0.14);

  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
  ctx.lineWidth = 1;
  roundRect(ctx, mockX, mockY, mockW, mockH, 14);
  ctx.fill();
  ctx.stroke();

  // Traffic lights on mock window
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = ['#ff5f57', '#febc2e', '#28c840'][i];
    ctx.beginPath();
    ctx.arc(mockX + 20 + i * 16, mockY + 18, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Magnifier Callout Card showing 4x zoomed cat sprite!
  const callW = isPortrait ? frameW * 0.84 : Math.min(540, frameW * 0.62);
  const callH = isPortrait ? 270 : 210;
  const callX = Math.round((W - callW) / 2);
  const callY = Math.round(frameY + topBarH + (frameH - topBarH - callH) * 0.44);

  // Dashed connector line from top-bar ring to magnifier card
  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = `${seg.accent}aa`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(topCatX + topCatW / 2, topCatY + topCatH + 6);
  ctx.lineTo(callX + callW * 0.72, callY);
  ctx.stroke();
  ctx.restore();

  // Magnifier card surface
  ctx.fillStyle = isDark ? '#1e1e1e' : '#f5f5f5';
  ctx.strokeStyle = seg.accent;
  ctx.lineWidth = 2;
  roundRect(ctx, callX, callY, callW, callH, 18);
  ctx.fill();
  ctx.stroke();

  const zoomScale = isPortrait ? 4.4 : 4.2;
  const { canvas: zoomCat, w: zoomCatW } = drawStateSprite(
    bank,
    seg.state,
    localTime,
    isDark,
    toy,
    zoomScale,
    settle,
    isSingleState,
    morph
  );
  ctx.drawImage(
    zoomCat,
    Math.round(callX + (callW - zoomCatW) / 2),
    Math.round(callY + (isPortrait ? 52 : 38))
  );

  // Headline + subline inside callout
  ctx.textAlign = 'center';
  ctx.fillStyle = seg.accent;
  ctx.font = `700 ${isPortrait ? 18 : 14}px ui-monospace, SFMono-Regular, monospace`;
  const desktopBadge = petName
    ? `v${APP_VERSION} · ${breedLabel}「${petName}」· ${stageLabel} · ${seg.badge}`
    : `v${APP_VERSION} · ${breedLabel} · ${stageLabel} · ${seg.badge}`;
  ctx.fillText(desktopBadge, callX + callW / 2, callY + callH - (isPortrait ? 86 : 70));

  ctx.fillStyle = isDark ? '#ffffff' : '#18181b';
  ctx.font = `700 ${isPortrait ? 28 : 24}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(seg.headline, callX + callW / 2, callY + callH - (isPortrait ? 50 : 40));

  ctx.fillStyle = isDark ? '#a1a1aa' : '#52525b';
  ctx.font = `400 ${isPortrait ? 16 : 14}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(seg.subline, callX + callW / 2, callY + callH - (isPortrait ? 22 : 16));

  ctx.restore();

  if (!isSingleState) {
    const progY = H - 14;
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    roundRect(ctx, frameX, progY, frameW, 5, 2.5);
    ctx.fill();

    const ratio = Math.min(1, (elapsed % TOTAL_STORYBOARD_SEC) / TOTAL_STORYBOARD_SEC);
    ctx.fillStyle = seg.accent;
    roundRect(ctx, frameX, progY, Math.max(8, frameW * ratio), 5, 2.5);
    ctx.fill();
  }
}

function drawWin11StartLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  isDark: boolean
) {
  const gap = Math.max(1.5, size * 0.11);
  const cell = (size - gap) / 2;
  ctx.save();
  ctx.fillStyle = isDark ? '#4cc2ff' : '#0078d4';
  ctx.fillRect(x, y, cell, cell);
  ctx.fillRect(x + cell + gap, y, cell, cell);
  ctx.fillRect(x, y + cell + gap, cell, cell);
  ctx.fillRect(x + cell + gap, y + cell + gap, cell, cell);
  ctx.restore();
}

function renderWin11WidgetScene(
  ctx: CanvasRenderingContext2D,
  bank: V6AtlasBank,
  W: number,
  H: number,
  seg: StoryboardSegment,
  localTime: number,
  isDark: boolean,
  toy: ToyType,
  elapsed: number,
  isSingleState: boolean,
  winWidget?: WinWidgetRenderOptions,
  morph?: PetBodyMorph,
  breedLabel = '经典剪影',
  stageLabel = 'Lv.2 标准成年猫',
  petName?: string
) {
  const isPortrait = H > W;
  const margin = Math.round(W * 0.036);
  const frameX = margin;
  const frameY = margin;
  const frameW = W - margin * 2;
  const frameH = H - margin * 2 - (isSingleState ? 0 : 18);

  const glassBackdrop = winWidget?.glassBackdrop ?? true;
  const userScale = winWidget?.scale ?? 1.5;

  // Desktop viewport clip
  ctx.save();
  const bgGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
  if (isDark) {
    bgGrad.addColorStop(0, '#101521');
    bgGrad.addColorStop(0.55, '#131a29');
    bgGrad.addColorStop(1, '#0e131d');
  } else {
    bgGrad.addColorStop(0, '#e3edf9');
    bgGrad.addColorStop(0.55, '#ebf2fb');
    bgGrad.addColorStop(1, '#dfe8f5');
  }
  ctx.fillStyle = bgGrad;
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)';
  ctx.lineWidth = 2;
  roundRect(ctx, frameX, frameY, frameW, frameH, 18);
  ctx.fill();
  ctx.stroke();
  ctx.clip();

  // Subtle Win11 Bloom-inspired ambient mesh
  const bloom = ctx.createRadialGradient(
    frameX + frameW * 0.56,
    frameY + frameH * 0.42,
    18,
    frameX + frameW * 0.56,
    frameY + frameH * 0.42,
    frameW * 0.48
  );
  bloom.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.18)');
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(frameX, frameY, frameW, frameH);

  // Subtle WorkBuddy application window inside Win11 desktop
  const taskbarH = isPortrait ? 56 : 48;
  const desktopH = frameH - taskbarH;
  const winX = frameX + Math.round(frameW * 0.06);
  const winY = frameY + Math.round(desktopH * 0.08);
  const winW = Math.round(frameW * (isPortrait ? 0.88 : 0.62));
  const winH = Math.round(desktopH * (isPortrait ? 0.50 : 0.78));

  ctx.fillStyle = isDark ? 'rgba(24, 27, 34, 0.88)' : 'rgba(255, 255, 255, 0.84)';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.10)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, winX, winY, winW, winH, 12);
  ctx.fill();
  ctx.stroke();

  // WorkBuddy title bar (Win11 style: title left, minimize/maximize/close right)
  const titleBarH = isPortrait ? 38 : 34;
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)';
  ctx.fillRect(winX, winY, winW, titleBarH);
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  ctx.fillRect(winX, winY + titleBarH, winW, 1);

  ctx.fillStyle = isDark ? '#e4e4e7' : '#1e293b';
  ctx.font = `600 ${isPortrait ? 14 : 13}px "Segoe UI", -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(
    seg.state === 'sleep' ? 'WorkBuddy — 久闲休息中' : 'WorkBuddy — cat-on-duty',
    winX + 16,
    winY + titleBarH / 2 + 5
  );

  // Win11 window controls (- [] x)
  ctx.strokeStyle = isDark ? 'rgba(228,228,231,0.55)' : 'rgba(30,41,59,0.55)';
  ctx.lineWidth = 1.2;
  const ctrlY = winY + titleBarH / 2;
  ctx.beginPath();
  ctx.moveTo(winX + winW - 76, ctrlY);
  ctx.lineTo(winX + winW - 66, ctrlY);
  ctx.stroke();
  ctx.strokeRect(winX + winW - 50, ctrlY - 4.5, 9, 9);
  ctx.beginPath();
  ctx.moveTo(winX + winW - 24, ctrlY - 4.5);
  ctx.lineTo(winX + winW - 15, ctrlY + 4.5);
  ctx.moveTo(winX + winW - 15, ctrlY - 4.5);
  ctx.lineTo(winX + winW - 24, ctrlY + 4.5);
  ctx.stroke();

  // Simulated code / agent lines inside WorkBuddy window
  const lineStartY = winY + titleBarH + 26;
  const lineGap = isPortrait ? 24 : 21;
  const mockLines = [
    { w: 0.42, c: isDark ? 'rgba(56,189,248,0.42)' : 'rgba(2,132,199,0.35)' },
    { w: 0.68, c: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.14)' },
    { w: 0.56, c: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.11)' },
    { w: 0.74, c: isDark ? 'rgba(52,211,153,0.32)' : 'rgba(16,185,129,0.30)' },
    { w: 0.48, c: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)' },
  ];
  for (let i = 0; i < mockLines.length; i++) {
    const ly = lineStartY + i * lineGap;
    if (ly + 10 > winY + winH - 16) break;
    ctx.fillStyle = mockLines[i].c;
    roundRect(ctx, winX + 18, ly, Math.round((winW - 36) * mockLines[i].w), 9, 4.5);
    ctx.fill();
  }

  // Always-on-Top Draggable Floating Cat Widget
  const baseWidgetZoom = (isPortrait ? 2.4 : 2.35) * (userScale / 1.5);
  const settle = computeBusySettle(seg, localTime, isSingleState);
  const { canvas: catCanvas, w: catW, h: catH } = drawStateSprite(
    bank,
    seg.state,
    localTime,
    isDark,
    toy,
    baseWidgetZoom,
    settle,
    isSingleState,
    morph
  );

  const padX = glassBackdrop ? Math.round(baseWidgetZoom * 8) : 6;
  const padY = glassBackdrop ? Math.round(baseWidgetZoom * 5.5) : 4;
  const pillW = catW + padX * 2;
  const pillH = catH + padY * 2;

  const targetXRatio = winWidget?.xRatio ?? (isPortrait ? 0.5 : 0.80);
  const targetYRatio = winWidget?.yRatio ?? (isPortrait ? 0.28 : 0.24);
  const widgetX = Math.round(
    frameX + Math.max(16, Math.min(frameW - pillW - 16, targetXRatio * frameW - pillW / 2))
  );
  const widgetY = Math.round(
    frameY + Math.max(16, Math.min(desktopH - pillH - 16, targetYRatio * desktopH - pillH / 2))
  );

  // Drop shadow & Acrylic capsule
  if (glassBackdrop) {
    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.18)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = isDark ? 'rgba(32, 34, 39, 0.86)' : 'rgba(249, 250, 252, 0.90)';
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, widgetX, widgetY, pillW, pillH, Math.min(18, pillH / 2));
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, widgetX, widgetY, pillW, pillH, Math.min(18, pillH / 2));
    ctx.stroke();
  }

  ctx.drawImage(catCanvas, widgetX + padX, widgetY + padY);

  // Caption card in bottom-right / bottom-center above taskbar
  const capW = isPortrait ? Math.round(frameW * 0.88) : Math.round(frameW * 0.44);
  const capH = isPortrait ? 132 : 96;
  const capX = isPortrait
    ? frameX + Math.round((frameW - capW) / 2)
    : frameX + frameW - capW - Math.round(frameW * 0.045);
  const capY = frameY + desktopH - capH - Math.round(desktopH * 0.06);

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(20, 22, 28, 0.88)' : 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, capX, capY, capW, capH, 14);
  ctx.fill();
  ctx.stroke();

  const capPad = 18;
  ctx.fillStyle = seg.accent;
  ctx.beginPath();
  ctx.arc(capX + capPad + 4, capY + 26, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.font = `700 ${isPortrait ? 15 : 13}px ui-monospace, SFMono-Regular, monospace`;
  const winBadge = petName
    ? `v${APP_VERSION} · ${breedLabel}「${petName}」· ${stageLabel} · ${seg.badge}`
    : `WIN11 v${APP_VERSION} · ${breedLabel} · ${stageLabel} · ${seg.badge}`;
  ctx.fillText(winBadge, capX + capPad + 16, capY + 31);

  ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
  ctx.font = `700 ${isPortrait ? 24 : 19}px "Segoe UI", -apple-system, sans-serif`;
  ctx.fillText(seg.headline, capX + capPad, capY + (isPortrait ? 70 : 60));

  ctx.fillStyle = isDark ? '#a1a1aa' : '#475569';
  ctx.font = `400 ${isPortrait ? 15 : 13}px "Segoe UI", -apple-system, sans-serif`;
  ctx.fillText(seg.subline, capX + capPad, capY + (isPortrait ? 102 : 82));
  ctx.restore();

  // Windows 11 Centered Taskbar at bottom
  const tbY = frameY + desktopH;
  ctx.fillStyle = isDark ? 'rgba(28, 30, 36, 0.94)' : 'rgba(243, 246, 251, 0.94)';
  ctx.fillRect(frameX, tbY, frameW, taskbarH);
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
  ctx.fillRect(frameX, tbY, frameW, 1);

  // Center icons: Start + Explorer + Terminal + WorkBuddy
  const iconSize = isPortrait ? 22 : 19;
  const centerCount = 4;
  const iconGap = isPortrait ? 20 : 18;
  const totalIconsW = centerCount * iconSize + (centerCount - 1) * iconGap;
  let ix = frameX + Math.round((frameW - totalIconsW) / 2);
  const iy = tbY + Math.round((taskbarH - iconSize) / 2);

  drawWin11StartLogo(ctx, ix, iy, iconSize, isDark);
  ix += iconSize + iconGap;

  // Folder / Explorer
  ctx.fillStyle = '#f5b841';
  roundRect(ctx, ix, iy + 2, iconSize, iconSize - 4, 3);
  ctx.fill();
  ix += iconSize + iconGap;

  // Terminal
  ctx.fillStyle = isDark ? '#27272a' : '#334155';
  roundRect(ctx, ix, iy, iconSize, iconSize, 4);
  ctx.fill();
  ctx.fillStyle = '#e4e4e7';
  ctx.font = `700 10px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('>_', ix + iconSize / 2, iy + iconSize / 2 + 3.5);
  ix += iconSize + iconGap;

  // WorkBuddy taskbar icon + active pill underline
  ctx.fillStyle = '#10b981';
  roundRect(ctx, ix, iy, iconSize, iconSize, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 11px "Segoe UI", sans-serif`;
  ctx.fillText('W', ix + iconSize / 2, iy + iconSize / 2 + 4);
  ctx.fillStyle = '#38bdf8';
  roundRect(ctx, ix + 4, tbY + taskbarH - 4, iconSize - 8, 2.5, 1.2);
  ctx.fill();

  // Right system tray: Mini Cat Tray Icon + Wi-Fi + Clock
  const trayRightX = frameX + frameW - 18;
  const trayText = isDark ? '#e4e4e7' : '#1e293b';
  ctx.fillStyle = trayText;
  ctx.font = `500 ${isPortrait ? 13 : 12}px "Segoe UI", -apple-system, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('21:55', trayRightX, tbY + taskbarH / 2 - 2);
  ctx.fillStyle = isDark ? '#a1a1aa' : '#64748b';
  ctx.font = `400 ${isPortrait ? 11 : 10}px "Segoe UI", -apple-system, sans-serif`;
  ctx.fillText('2026/11/29', trayRightX, tbY + taskbarH / 2 + 12);

  drawWifiIcon(ctx, trayRightX - 72, tbY + taskbarH / 2 - 2, 0.85, trayText);

  // Tiny 16x16 tray indicator dot for Cat on Duty
  const trayCatX = trayRightX - 102;
  const trayCatY = tbY + Math.round((taskbarH - 16) / 2);
  const { canvas: miniCat } = drawStateSprite(
    bank,
    'idle',
    0,
    isDark,
    toy,
    0.72,
    0,
    true,
    morph
  );
  ctx.drawImage(miniCat, trayCatX - 4, trayCatY + 1);

  ctx.restore();

  if (!isSingleState) {
    const progY = H - 10;
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    roundRect(ctx, frameX, progY, frameW, 4, 2);
    ctx.fill();

    const ratio = Math.min(1, (elapsed % TOTAL_STORYBOARD_SEC) / TOTAL_STORYBOARD_SEC);
    ctx.fillStyle = seg.accent;
    roundRect(ctx, frameX, progY, Math.max(8, frameW * ratio), 4, 2);
    ctx.fill();
  }
}

/**
 * Generates an animated GIF blob instantaneously in memory.
 */
export async function generateMenuBarGif(
  bank: V6AtlasBank,
  options: {
    style: PromoSceneStyle;
    theme: MenuBarTheme;
    toy: ToyType;
    aspect?: '16:9' | '3:4';
    forcedState?: PromoCatState;
    winWidget?: WinWidgetRenderOptions;
    morph?: PetBodyMorph;
    petName?: string;
    onProgress?: (pct: number) => void;
  }
): Promise<Blob> {
  const isStrip = options.style === 'menubar-strip';
  const isPortrait = !isStrip && options.aspect === '3:4';
  const W = isStrip ? 760 : isPortrait ? 540 : 800;
  const H = isStrip ? 180 : isPortrait ? 720 : 450;

  const fps = 18;
  const delayCs = Math.round(100 / fps); // ~5-6cs
  const totalSec = options.forcedState
    ? options.forcedState === 'stretchToSit' || options.forcedState === 'stretchToSleep'
      ? STRETCH_DURATION_SEC
      : options.forcedState === 'idle'
      ? 3.4
      : 2.4
    : TOTAL_STORYBOARD_SEC;
  const frameCount = Math.max(12, Math.round(totalSec * fps));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const frames: GifFrameInput[] = [];

  for (let i = 0; i < frameCount; i++) {
    const t = i / fps;
    renderMenuBarPromoFrame(ctx, bank, W, H, t, options);
    const imgData = ctx.getImageData(0, 0, W, H);
    frames.push({
      rgba: imgData.data,
      delayCs,
    });
    if (options.onProgress && i % 6 === 0) {
      options.onProgress(Math.round(((i + 1) / frameCount) * 85));
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  options.onProgress?.(95);
  await new Promise((r) => setTimeout(r, 0));
  const blob = encodeGif(W, H, frames);
  options.onProgress?.(100);
  return blob;
}
