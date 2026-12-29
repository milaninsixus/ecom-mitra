import type {
  BannerBorder,
  BannerPicture,
  BlankArea,
  MessageLayout,
  TextAlignment,
} from '../types';
import { computeMessageLayout } from './messageLayout';

// Clean, minimal-ink palette — crisp on laser, inkjet, and thermal printers
const COLOR_HEADING = '#111827';
const COLOR_BODY = '#27272a';
const COLOR_NAME = '#09090b';
const COLOR_CLOSING = '#3f3f46';
const COLOR_SECOND = '#52525b';
const COLOR_ACCENT_RULE = '#d4d4d8';
const COLOR_ICON = '#18181b';
const COLOR_HEART = '#be4b52';

const FONT_STACK =
  '"Inter", "Noto Sans Devanagari", "Nirmala UI", "Mangal", "Helvetica Neue", Helvetica, Arial, sans-serif';

function buildCanvasFont(fontSize: number, bold: boolean, italic: boolean): string {
  const style = italic ? 'italic ' : '';
  const weight = bold ? '700 ' : '400 ';
  return `${style}${weight}${fontSize}px ${FONT_STACK}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCanvasBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  border: BannerBorder
) {
  if (border === 'none' || h <= 4 || w <= 4) return;

  ctx.save();
  if (border === 'solid') {
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 0.9;
    drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 7);
    ctx.stroke();
  } else if (border === 'dashed') {
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([4.5, 3]);
    drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 7);
    ctx.stroke();
  } else if (border === 'double') {
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 0.9;
    drawRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 7);
    ctx.stroke();
    ctx.strokeStyle = '#a1a1aa';
    ctx.lineWidth = 0.55;
    drawRoundedRectPath(ctx, x + 4, y + 4, w - 8, h - 8, 4.5);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCanvasHeart(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  color: string
) {
  const s = size * 0.44;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(centerX, centerY + s * 0.88);
  ctx.bezierCurveTo(
    centerX - s * 1.25,
    centerY + s * 0.1,
    centerX - s * 1.15,
    centerY - s * 0.95,
    centerX,
    centerY - s * 0.32
  );
  ctx.bezierCurveTo(
    centerX + s * 1.15,
    centerY - s * 0.95,
    centerX + s * 1.25,
    centerY + s * 0.1,
    centerX,
    centerY + s * 0.88
  );
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawCanvasStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color: string
) {
  const innerR = outerR * 0.44;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawCanvasPicture(
  ctx: CanvasRenderingContext2D,
  picture: BannerPicture,
  cx: number,
  cy: number,
  size: number
) {
  if (picture === 'none') return;
  ctx.save();

  if (picture === 'stars') {
    const r = size * 0.36;
    const gap = r * 2.55;
    for (let i = -2; i <= 2; i++) {
      drawCanvasStar(ctx, cx + i * gap, cy, r, COLOR_ICON);
    }
  } else if (picture === 'heart') {
    drawCanvasHeart(ctx, cx, cy, size * 1.05, COLOR_HEART);
  } else if (picture === 'smile') {
    const r = size * 0.44;
    ctx.strokeStyle = COLOR_ICON;
    ctx.lineWidth = Math.max(1.1, size * 0.085);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Eyes
    ctx.fillStyle = COLOR_ICON;
    ctx.beginPath();
    ctx.arc(cx - r * 0.34, cy - r * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.34, cy - r * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Smile arc
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.02, r * 0.48, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  } else if (picture === 'gift') {
    const bw = size * 0.86;
    const bh = size * 0.62;
    const lidH = size * 0.2;
    const left = cx - bw / 2;
    const top = cy - (bh + lidH) / 2 + size * 0.08;
    ctx.strokeStyle = COLOR_ICON;
    ctx.lineWidth = Math.max(1.05, size * 0.075);

    // Lid
    ctx.strokeRect(left - size * 0.06, top, bw + size * 0.12, lidH);
    // Box
    ctx.strokeRect(left, top + lidH, bw, bh);
    // Vertical ribbon
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(cx, top + lidH + bh);
    ctx.stroke();
    // Bow loops
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.17, top - size * 0.08, size * 0.16, size * 0.09, -0.35, 0, Math.PI * 2);
    ctx.ellipse(cx + size * 0.17, top - size * 0.08, size * 0.16, size * 0.09, 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export interface RenderBannerStyle {
  secondLine: string;
  picture: BannerPicture;
  border: BannerBorder;
  textAlign: TextAlignment;
}

export function computeCanvasMessageLayout(
  template: string,
  extractedName: string | null,
  blankArea: BlankArea,
  ctx: CanvasRenderingContext2D,
  style: Pick<RenderBannerStyle, 'secondLine' | 'picture' | 'border'>
): MessageLayout {
  return computeMessageLayout(
    template,
    extractedName,
    blankArea,
    (text, fontSize, bold, italic) => {
      ctx.save();
      ctx.font = buildCanvasFont(fontSize, bold, italic);
      const width = ctx.measureText(text).width;
      ctx.restore();
      return width;
    },
    style
  );
}

/**
 * Computes aligned X starting point for a line or icon inside an inner box.
 */
function getAlignedLineStartX(
  innerWidth: number,
  lineWidth: number,
  textAlign: TextAlignment
): number {
  if (textAlign === 'left') return 0;
  if (textAlign === 'right') return Math.max(0, innerWidth - lineWidth);
  return (innerWidth - lineWidth) / 2;
}

function getAlignedPictureCenterX(
  innerWidth: number,
  picture: BannerPicture,
  size: number,
  textAlign: TextAlignment
): number {
  const visualHalfW = picture === 'stars' ? size * 0.36 * 2.55 * 2 + size * 0.36 : size * 0.5;
  if (textAlign === 'left') return visualHalfW;
  if (textAlign === 'right') return Math.max(visualHalfW, innerWidth - visualHalfW);
  return innerWidth / 2;
}

/**
 * Draws the styled Thank You banner (border + picture + aligned text + optional second line)
 * onto a Canvas 2D context mapped to `blankArea` in PDF points scaled by `scale`.
 */
export function drawLayoutOnCanvas(
  ctx: CanvasRenderingContext2D,
  layout: MessageLayout,
  areaWidthPts: number,
  areaHeightPts: number,
  scale: number,
  originXPts = 0,
  originYPts = 0,
  style: RenderBannerStyle = {
    secondLine: '',
    picture: 'none',
    border: 'none',
    textAlign: 'center',
  }
): void {
  if (layout.lines.length === 0 && style.picture === 'none') return;

  ctx.save();
  ctx.translate(originXPts * scale, originYPts * scale);
  ctx.scale(scale, scale);

  // Hard clip inside the banner box
  ctx.beginPath();
  ctx.rect(0, 0, areaWidthPts, areaHeightPts);
  ctx.clip();

  // Draw sleek tailored border hugging the content cleanly
  drawCanvasBorder(
    ctx,
    layout.cardX,
    layout.cardY,
    layout.cardWidth,
    layout.cardHeight,
    style.border
  );

  const innerX = layout.innerPaddingX;
  const innerY = layout.innerPaddingY;
  const blockTopY = innerY + layout.offsetY;

  // Optional top icon (5 stars, heart, smile, gift)
  if (style.picture !== 'none' && layout.pictureSize > 0) {
    const picCx =
      innerX +
      getAlignedPictureCenterX(
        layout.innerWidth,
        style.picture,
        layout.pictureSize,
        style.textAlign
      );
    drawCanvasPicture(ctx, style.picture, picCx, blockTopY + layout.pictureCenterY, layout.pictureSize);
  }

  // Optional subtle hairline divider before the optional second line
  if (layout.showSecondLineRule) {
    const ruleW = Math.min(layout.innerWidth * 0.42, 130);
    let rx = innerX + (layout.innerWidth - ruleW) / 2;
    if (style.textAlign === 'left') rx = innerX;
    else if (style.textAlign === 'right') rx = innerX + layout.innerWidth - ruleW;
    const ry = blockTopY + layout.secondLineRuleY;
    ctx.save();
    ctx.strokeStyle = COLOR_ACCENT_RULE;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + ruleW, ry);
    ctx.stroke();
    ctx.restore();
  }

  // Optional subtle hairline divider (only when border=none and picture=none)
  if (layout.showDividerTop) {
    const centerX = innerX + layout.innerWidth / 2;
    const y = blockTopY + layout.dividerTopY;
    ctx.strokeStyle = COLOR_ACCENT_RULE;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(centerX - layout.dividerWidth / 2, y);
    ctx.lineTo(centerX + layout.dividerWidth / 2, y);
    ctx.stroke();
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  for (const line of layout.lines) {
    let cursorX = innerX + getAlignedLineStartX(layout.innerWidth, line.width, style.textAlign);
    const baselineY = blockTopY + line.y;

    for (const seg of line.segments) {
      if (seg.isHeart) {
        const slotWidth = line.fontSize * 0.95;
        drawCanvasHeart(
          ctx,
          cursorX + slotWidth / 2,
          baselineY - line.fontSize * 0.3,
          line.fontSize,
          COLOR_HEART
        );
        cursorX += slotWidth;
        continue;
      }

      ctx.font = buildCanvasFont(line.fontSize, seg.bold, seg.italic);

      if (line.role === 'heading') {
        ctx.fillStyle = COLOR_HEADING;
      } else if (line.role === 'second-line') {
        ctx.fillStyle = COLOR_SECOND;
      } else if (line.role === 'closing') {
        ctx.fillStyle = COLOR_CLOSING;
      } else if (seg.bold && line.role === 'greeting') {
        ctx.fillStyle = COLOR_NAME;
      } else {
        ctx.fillStyle = COLOR_BODY;
      }

      ctx.fillText(seg.text, cursorX, baselineY);
      cursorX += ctx.measureText(seg.text).width;
    }
  }

  if (layout.showDividerBottom) {
    const centerX = innerX + layout.innerWidth / 2;
    const y = blockTopY + layout.dividerBottomY;
    ctx.strokeStyle = COLOR_ACCENT_RULE;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(centerX - layout.dividerWidth / 2, y);
    ctx.lineTo(centerX + layout.dividerWidth / 2, y);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Generates a crisp 4× (high-DPI print-ready) transparent PNG of the styled Thank You banner
 * for non-WinAnsi Unicode scripts (e.g. Hindi / Devanagari) or emojis.
 */
export async function renderBannerToHighDpiPng(
  template: string,
  extractedName: string | null,
  blankArea: BlankArea,
  style: RenderBannerStyle
): Promise<Uint8Array | null> {
  if (!blankArea.hasSpace || blankArea.width <= 0 || blankArea.height <= 0) {
    return null;
  }

  const scale = Math.min(4, 2400 / Math.max(1, blankArea.width));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(blankArea.width * scale));
  canvas.height = Math.max(1, Math.round(blankArea.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const layout = computeCanvasMessageLayout(template, extractedName, blankArea, ctx, style);
  drawLayoutOnCanvas(ctx, layout, blankArea.width, blankArea.height, scale, 0, 0, style);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return null;
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}
