import { PDFDocument, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import type {
  BannerBorder,
  BannerPicture,
  BannerStyleOptions,
  BlankArea,
  CropRect,
  ExtractedPageData,
  TextAlignment,
} from '../types';
import { renderBannerToHighDpiPng, type RenderBannerStyle } from './canvasRenderer';
import {
  computeMessageLayout,
  interpolateMessage,
  isMessageWinAnsiSafe,
} from './messageLayout';

// Clean, minimal-ink palette matching canvasRenderer.ts
const RGB_HEADING = rgb(17 / 255, 24 / 255, 39 / 255);
const RGB_BODY = rgb(39 / 255, 39 / 255, 42 / 255);
const RGB_NAME = rgb(9 / 255, 9 / 255, 11 / 255);
const RGB_CLOSING = rgb(63 / 255, 63 / 255, 70 / 255);
const RGB_SECOND = rgb(82 / 255, 82 / 255, 91 / 255);
const RGB_BORDER = rgb(39 / 255, 39 / 255, 42 / 255);
const RGB_BORDER_MUTED = rgb(161 / 255, 161 / 255, 170 / 255);
const RGB_BORDER_DASHED = rgb(82 / 255, 82 / 255, 91 / 255);
const RGB_ACCENT_RULE = rgb(212 / 255, 212 / 255, 216 / 255);
const RGB_ICON = rgb(24 / 255, 24 / 255, 27 / 255);
const RGB_HEART = rgb(190 / 255, 75 / 255, 82 / 255);

/**
 * Computes the cropped banner area height directly below the upper shipping label
 * for the "Cropped label + banner" print format.
 */
/**
 * Computes the cropped banner area directly below the user-cropped shipping label.
 * When `alignedBounds` is provided (e.g. default full-width crop), aligns flush with
 * the detected Meesho label border edges.
 */
export function computeCroppedBannerArea(
  cropWidthPts: number,
  options: Pick<BannerStyleOptions, 'message' | 'secondLine' | 'picture' | 'border'>,
  alignedBounds?: { x: number; width: number }
): BlankArea {
  const fallbackMargin = Math.min(18, Math.max(6, cropWidthPts * 0.02));
  const x = alignedBounds ? alignedBounds.x : fallbackMargin;
  const width = alignedBounds
    ? Math.max(80, alignedBounds.width)
    : Math.max(80, cropWidthPts - fallbackMargin * 2);

  const lineCount =
    options.message
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean).length + (options.secondLine.trim() ? 1 : 0);

  const pictureExtra = options.picture !== 'none' ? 24 : 0;
  const borderExtra = options.border !== 'none' ? 22 : 10;
  // Slightly wider safety buffer for narrow custom crops where text wraps onto extra lines
  const widthWrapBonus = cropWidthPts < 380 ? Math.min(48, Math.round((380 - cropWidthPts) * 0.25)) : 0;
  const estHeight = Math.max(
    84,
    Math.min(220, 38 + lineCount * 15 + pictureExtra + borderExtra + widthWrapBonus)
  );

  return {
    x,
    y: 10,
    width,
    height: estHeight,
    contentBottomY: 0,
    hasSpace: true,
  };
}

/**
 * Maps visual displayed coordinates (top-left origin, PDF points) into
 * raw PDF page coordinates (bottom-left origin, respecting CropBox + Rotate).
 */
function visualToPdfCoords(
  vx: number,
  vy: number,
  rawBox: { x: number; y: number; width: number; height: number },
  rotation: number
): { x: number; y: number; angle: number } {
  const rot = ((rotation % 360) + 360) % 360;
  switch (rot) {
    case 90:
      return { x: rawBox.x + vy, y: rawBox.y + vx, angle: 90 };
    case 180:
      return { x: rawBox.x + rawBox.width - vx, y: rawBox.y + vy, angle: 180 };
    case 270:
      return { x: rawBox.x + rawBox.width - vy, y: rawBox.y + rawBox.height - vx, angle: 270 };
    default:
      return { x: rawBox.x + vx, y: rawBox.y + rawBox.height - vy, angle: 0 };
  }
}

function drawRoundedBorderRect(
  page: PDFPage,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number,
  rawBox: { x: number; y: number; width: number; height: number },
  rotation: number,
  inset: number,
  thickness: number,
  borderColor: ReturnType<typeof rgb>,
  dashed: boolean,
  radius = 7
) {
  const x = rectX + inset;
  const y = rectY + inset;
  const w = Math.max(2, rectW - inset * 2);
  const h = Math.max(2, rectH - inset * 2);

  if (rotation === 0) {
    const r = Math.min(radius, w / 4, h / 4);
    const tl = visualToPdfCoords(x, y, rawBox, 0);
    const path = [
      `M ${r} 0`,
      `L ${w - r} 0`,
      `Q ${w} 0 ${w} ${r}`,
      `L ${w} ${h - r}`,
      `Q ${w} ${h} ${w - r} ${h}`,
      `L ${r} ${h}`,
      `Q 0 ${h} 0 ${h - r}`,
      `L 0 ${r}`,
      `Q 0 0 ${r} 0`,
      `Z`,
    ].join(' ');
    page.drawSvgPath(path, {
      x: tl.x,
      y: tl.y,
      borderColor,
      borderWidth: thickness,
      borderDashArray: dashed ? [4.5, 3] : undefined,
    });
    return;
  }

  // Fallback simple 4-line border for rotated pages
  const corners = [
    visualToPdfCoords(x, y, rawBox, rotation),
    visualToPdfCoords(x + w, y, rawBox, rotation),
    visualToPdfCoords(x + w, y + h, rawBox, rotation),
    visualToPdfCoords(x, y + h, rawBox, rotation),
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    page.drawLine({
      start: { x: a.x, y: a.y },
      end: { x: b.x, y: b.y },
      thickness,
      color: borderColor,
      dashArray: dashed ? [4.5, 3] : undefined,
    });
  }
}

function drawPdfBorder(
  page: PDFPage,
  rectX: number,
  rectY: number,
  rectW: number,
  rectH: number,
  rawBox: { x: number; y: number; width: number; height: number },
  rotation: number,
  border: BannerBorder
) {
  if (border === 'none' || rectH <= 4 || rectW <= 4) return;
  if (border === 'solid') {
    drawRoundedBorderRect(page, rectX, rectY, rectW, rectH, rawBox, rotation, 0.5, 0.9, RGB_BORDER, false, 7);
  } else if (border === 'dashed') {
    drawRoundedBorderRect(page, rectX, rectY, rectW, rectH, rawBox, rotation, 0.5, 0.9, RGB_BORDER_DASHED, true, 7);
  } else if (border === 'double') {
    drawRoundedBorderRect(page, rectX, rectY, rectW, rectH, rawBox, rotation, 0.5, 0.9, RGB_BORDER, false, 7);
    drawRoundedBorderRect(page, rectX, rectY, rectW, rectH, rawBox, rotation, 4, 0.55, RGB_BORDER_MUTED, false, 4.5);
  }
}

function drawPdfVectorHeart(
  page: PDFPage,
  visualCx: number,
  visualCy: number,
  size: number,
  rawBox: { x: number; y: number; width: number; height: number },
  rotation: number
) {
  const s = size * 0.44;
  if (rotation === 0) {
    const pt = visualToPdfCoords(visualCx, visualCy, rawBox, 0);
    const path = [
      `M 0 ${0.88 * s}`,
      `C ${-1.25 * s} ${0.1 * s} ${-1.15 * s} ${-0.95 * s} 0 ${-0.32 * s}`,
      `C ${1.15 * s} ${-0.95 * s} ${1.25 * s} ${0.1 * s} 0 ${0.88 * s}`,
      `Z`,
    ].join(' ');
    page.drawSvgPath(path, {
      x: pt.x,
      y: pt.y,
      color: RGB_HEART,
    });
    return;
  }

  // Rotated page fallback: smooth filled circle/diamond substitute
  const pt = visualToPdfCoords(visualCx, visualCy, rawBox, rotation);
  page.drawCircle({ x: pt.x, y: pt.y, size: s * 0.65, color: RGB_HEART });
}

function drawPdfVectorPicture(
  page: PDFPage,
  picture: BannerPicture,
  visualCx: number,
  visualCy: number,
  size: number,
  rawBox: { x: number; y: number; width: number; height: number },
  rotation: number
) {
  if (picture === 'none') return;

  if (picture === 'heart') {
    drawPdfVectorHeart(page, visualCx, visualCy, size * 1.05, rawBox, rotation);
    return;
  }

  if (picture === 'stars') {
    const r = size * 0.36;
    const innerR = r * 0.44;
    const gap = r * 2.55;
    for (let sIdx = -2; sIdx <= 2; sIdx++) {
      const scx = visualCx + sIdx * gap;
      if (rotation === 0) {
        const pt = visualToPdfCoords(scx, visualCy, rawBox, 0);
        const cmds: string[] = [];
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? r : innerR;
          const angle = (Math.PI / 5) * i - Math.PI / 2;
          const px = Math.cos(angle) * rad;
          const py = Math.sin(angle) * rad;
          cmds.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
        }
        cmds.push('Z');
        page.drawSvgPath(cmds.join(' '), {
          x: pt.x,
          y: pt.y,
          color: RGB_ICON,
        });
      } else {
        const pt = visualToPdfCoords(scx, visualCy, rawBox, rotation);
        page.drawCircle({ x: pt.x, y: pt.y, size: r * 0.72, color: RGB_ICON });
      }
    }
    return;
  }

  if (picture === 'smile') {
    const r = size * 0.44;
    const pt = visualToPdfCoords(visualCx, visualCy, rawBox, rotation);
    const strokeW = Math.max(1.05, size * 0.08);
    if (rotation === 0) {
      const path = [
        `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`,
        `M ${(-r * 0.42).toFixed(2)} ${(r * 0.2).toFixed(2)}`,
        `A ${(r * 0.48).toFixed(2)} ${(r * 0.48).toFixed(2)} 0 0 0 ${(r * 0.42).toFixed(2)} ${(r * 0.2).toFixed(2)}`,
      ].join(' ');
      page.drawSvgPath(path, {
        x: pt.x,
        y: pt.y,
        borderColor: RGB_ICON,
        borderWidth: strokeW,
      });
      const eyeL = visualToPdfCoords(visualCx - r * 0.34, visualCy - r * 0.2, rawBox, 0);
      const eyeR = visualToPdfCoords(visualCx + r * 0.34, visualCy - r * 0.2, rawBox, 0);
      page.drawCircle({ x: eyeL.x, y: eyeL.y, size: r * 0.12, color: RGB_ICON });
      page.drawCircle({ x: eyeR.x, y: eyeR.y, size: r * 0.12, color: RGB_ICON });
    } else {
      page.drawCircle({ x: pt.x, y: pt.y, size: r, borderColor: RGB_ICON, borderWidth: strokeW });
    }
    return;
  }

  if (picture === 'gift') {
    const bw = size * 0.86;
    const bh = size * 0.62;
    const lidH = size * 0.2;
    const left = visualCx - bw / 2;
    const top = visualCy - (bh + lidH) / 2 + size * 0.08;
    const strokeW = Math.max(1.0, size * 0.075);

    if (rotation === 0) {
      const origin = visualToPdfCoords(left, top, rawBox, 0);
      const path = [
        // Lid
        `M ${(-size * 0.06).toFixed(2)} 0 L ${(bw + size * 0.06).toFixed(2)} 0 L ${(bw + size * 0.06).toFixed(2)} ${lidH.toFixed(2)} L ${(-size * 0.06).toFixed(2)} ${lidH.toFixed(2)} Z`,
        // Box body
        `M 0 ${lidH.toFixed(2)} L ${bw.toFixed(2)} ${lidH.toFixed(2)} L ${bw.toFixed(2)} ${(lidH + bh).toFixed(2)} L 0 ${(lidH + bh).toFixed(2)} Z`,
        // Center vertical ribbon
        `M ${(bw / 2).toFixed(2)} 0 L ${(bw / 2).toFixed(2)} ${(lidH + bh).toFixed(2)}`,
        // Left & right bow loops
        `M ${(bw / 2).toFixed(2)} 0 C ${(bw / 2 - size * 0.34).toFixed(2)} ${(-size * 0.05).toFixed(2)} ${(bw / 2 - size * 0.22).toFixed(2)} ${(-size * 0.25).toFixed(2)} ${(bw / 2).toFixed(2)} 0`,
        `M ${(bw / 2).toFixed(2)} 0 C ${(bw / 2 + size * 0.34).toFixed(2)} ${(-size * 0.05).toFixed(2)} ${(bw / 2 + size * 0.22).toFixed(2)} ${(-size * 0.25).toFixed(2)} ${(bw / 2).toFixed(2)} 0`,
      ].join(' ');
      page.drawSvgPath(path, {
        x: origin.x,
        y: origin.y,
        borderColor: RGB_ICON,
        borderWidth: strokeW,
      });
    } else {
      const pt = visualToPdfCoords(visualCx, visualCy, rawBox, rotation);
      page.drawRectangle({
        x: pt.x - bw / 2,
        y: pt.y - bh / 2,
        width: bw,
        height: bh,
        borderColor: RGB_ICON,
        borderWidth: strokeW,
      });
    }
  }
}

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
 * Generates the final print-ready PDF matching the seller's chosen options:
 *  - Full A4 page + banner: preserves exact original pages, dimensions, rotation & invoice
 *  - Cropped label + banner: cleanly crops above TAX INVOICE and places the banner directly
 *    underneath the shipping label (vector-preserved, ideal for thermal/4x6 printers)
 */
export async function generateModifiedPdf(
  originalPdfBytes: Uint8Array,
  pagesData: ExtractedPageData[],
  options: BannerStyleOptions,
  cropRect?: CropRect
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(originalPdfBytes.slice(), {
    ignoreEncryption: true,
  });

  const isCropped = options.printFormat === 'cropped-label';
  const outDoc = isCropped ? await PDFDocument.create() : srcDoc;
  const srcPages = srcDoc.getPages();

  const renderStyle: RenderBannerStyle = {
    secondLine: options.secondLine,
    picture: options.picture,
    border: options.border,
    textAlign: options.textAlign,
  };

  let helvetica: Awaited<ReturnType<typeof outDoc.embedFont>> | null = null;
  let helveticaBold: Awaited<ReturnType<typeof outDoc.embedFont>> | null = null;
  let helveticaOblique: Awaited<ReturnType<typeof outDoc.embedFont>> | null = null;
  let helveticaBoldOblique: Awaited<ReturnType<typeof outDoc.embedFont>> | null = null;

  const ensureFonts = async () => {
    if (!helvetica) helvetica = await outDoc.embedFont(StandardFonts.Helvetica);
    if (!helveticaBold) helveticaBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
    if (!helveticaOblique) helveticaOblique = await outDoc.embedFont(StandardFonts.HelveticaOblique);
    if (!helveticaBoldOblique) {
      helveticaBoldOblique = await outDoc.embedFont(StandardFonts.HelveticaBoldOblique);
    }
    return { helvetica, helveticaBold, helveticaOblique, helveticaBoldOblique };
  };

  const count = Math.min(srcPages.length, pagesData.length);

  for (let i = 0; i < count; i++) {
    const srcPage = srcPages[i];
    const data = pagesData[i];

    let targetPage: PDFPage;
    let rawBox: { x: number; y: number; width: number; height: number };
    let rotation: number;
    let bannerArea: BlankArea;

    if (isCropped) {
      // Preserve user-selected shipping label region crisply as vector embedded PDF page
      const origCrop = srcPage.getCropBox();
      const origRot = ((srcPage.getRotation().angle % 360) + 360) % 360;

      const effCrop: CropRect = cropRect ?? {
        left: 0,
        top: 0,
        right: 1,
        bottom: Math.max(0.15, Math.min(1, data.labelBottomY / Math.max(1, data.height))),
      };

      const cropLeftPts = Math.max(0, Math.min(data.width - 20, effCrop.left * data.width));
      const cropRightPts = Math.max(cropLeftPts + 20, Math.min(data.width, effCrop.right * data.width));
      const cropTopPts = Math.max(0, Math.min(data.height - 20, effCrop.top * data.height));
      const cropBottomPts = Math.max(cropTopPts + 20, Math.min(data.height, effCrop.bottom * data.height));

      const cropW = cropRightPts - cropLeftPts;
      const cropH = cropBottomPts - cropTopPts;

      // Align banner flush with detected Meesho label borders when crop spans near full width
      const isFullWidthCrop = effCrop.left <= 0.02 && effCrop.right >= 0.98;
      bannerArea = computeCroppedBannerArea(
        cropW,
        options,
        isFullWidthCrop
          ? {
              x: Math.max(0, data.blankArea.x - cropLeftPts),
              width: Math.min(cropW, data.blankArea.width),
            }
          : undefined
      );

      // Compute exact tight height for the banner card using actual font metrics
      const canProbeVector = isMessageWinAnsiSafe(
        interpolateMessage(options.message, data.customerName),
        interpolateMessage(options.secondLine, data.customerName)
      );
      if (canProbeVector) {
        const fonts = await ensureFonts();
        const pickProbe = (bold: boolean, italic: boolean) => {
          if (bold && italic) return fonts.helveticaBoldOblique;
          if (bold) return fonts.helveticaBold;
          if (italic) return fonts.helveticaOblique;
          return fonts.helvetica;
        };
        const probeLayout = computeMessageLayout(
          options.message,
          data.customerName,
          { ...bannerArea, height: 260 },
          (text, fontSize, bold, italic) => pickProbe(bold, italic).widthOfTextAtSize(text, fontSize),
          {
            secondLine: options.secondLine,
            picture: options.picture,
            border: options.border,
          }
        );
        if (probeLayout.cardHeight > 0) {
          bannerArea = { ...bannerArea, height: Math.ceil(probeLayout.cardHeight) + 2 };
        }
      }

      const topGap = 10;
      const bottomGap = 12;
      const outW = cropW;
      const outH = cropH + bannerArea.height + topGap + bottomGap;
      targetPage = outDoc.addPage([outW, outH]);
      rawBox = { x: 0, y: 0, width: outW, height: outH };
      rotation = 0;

      // Embed the EXACT cropped region with 100% vector quality (barcodes, QR codes, text)
      if (origRot === 0) {
        const embedded = await outDoc.embedPage(srcPage, {
          left: origCrop.x + cropLeftPts,
          right: origCrop.x + cropRightPts,
          top: origCrop.y + origCrop.height - cropTopPts,
          bottom: origCrop.y + origCrop.height - cropBottomPts,
        });
        targetPage.drawPage(embedded, {
          x: 0,
          y: outH - cropH,
          width: cropW,
          height: cropH,
        });
      } else {
        const p1 = visualToPdfCoords(cropLeftPts, cropTopPts, origCrop, origRot);
        const p2 = visualToPdfCoords(cropRightPts, cropBottomPts, origCrop, origRot);
        const embedded = await outDoc.embedPage(srcPage, {
          left: Math.min(p1.x, p2.x),
          right: Math.max(p1.x, p2.x),
          bottom: Math.min(p1.y, p2.y),
          top: Math.max(p1.y, p2.y),
        });
        if (origRot === 90) {
          targetPage.drawPage(embedded, {
            x: 0,
            y: outH,
            width: cropH,
            height: cropW,
            rotate: degrees(-90),
          });
        } else if (origRot === 180) {
          targetPage.drawPage(embedded, {
            x: cropW,
            y: outH - cropH,
            width: cropW,
            height: cropH,
            rotate: degrees(180),
          });
        } else {
          // 270°
          targetPage.drawPage(embedded, {
            x: cropW,
            y: outH - cropH,
            width: cropH,
            height: cropW,
            rotate: degrees(90),
          });
        }
      }

      // Position banner cleanly directly beneath the cropped shipping label
      bannerArea = {
        ...bannerArea,
        y: cropH + topGap,
      };
    } else {
      targetPage = srcPage;
      const c = targetPage.getCropBox();
      rawBox = { x: c.x, y: c.y, width: c.width, height: c.height };
      rotation = ((targetPage.getRotation().angle % 360) + 360) % 360;
      bannerArea = data.blankArea;
    }

    if (!bannerArea.hasSpace || bannerArea.width <= 12 || bannerArea.height <= 12) {
      continue;
    }

    const resolvedMsg = interpolateMessage(options.message, data.customerName);
    const resolvedSecond = interpolateMessage(options.secondLine, data.customerName);
    const canUseVector = isMessageWinAnsiSafe(resolvedMsg, resolvedSecond);

    if (canUseVector) {
      const fonts = await ensureFonts();
      const pickFont = (bold: boolean, italic: boolean) => {
        if (bold && italic) return fonts.helveticaBoldOblique;
        if (bold) return fonts.helveticaBold;
        if (italic) return fonts.helveticaOblique;
        return fonts.helvetica;
      };

      const layout = computeMessageLayout(
        options.message,
        data.customerName,
        bannerArea,
        (text, fontSize, bold, italic) => pickFont(bold, italic).widthOfTextAtSize(text, fontSize),
        {
          secondLine: options.secondLine,
          picture: options.picture,
          border: options.border,
        }
      );

      if (layout.lines.length === 0 && options.picture === 'none') continue;

      // Tailored border frame hugging the content cleanly
      drawPdfBorder(
        targetPage,
        bannerArea.x + layout.cardX,
        bannerArea.y + layout.cardY,
        layout.cardWidth,
        layout.cardHeight,
        rawBox,
        rotation,
        options.border
      );

      const innerX = bannerArea.x + layout.innerPaddingX;
      const innerY = bannerArea.y + layout.innerPaddingY;
      const blockTopY = innerY + layout.offsetY;

      // Top picture icon (5 stars, heart, smile, gift)
      if (options.picture !== 'none' && layout.pictureSize > 0) {
        const picCx =
          innerX +
          getAlignedPictureCenterX(
            layout.innerWidth,
            options.picture,
            layout.pictureSize,
            options.textAlign
          );
        drawPdfVectorPicture(
          targetPage,
          options.picture,
          picCx,
          blockTopY + layout.pictureCenterY,
          layout.pictureSize,
          rawBox,
          rotation
        );
      }

      // Subtle delicate hairline rule before optional second line
      if (layout.showSecondLineRule) {
        const ruleW = Math.min(layout.innerWidth * 0.42, 130);
        let rx = innerX + (layout.innerWidth - ruleW) / 2;
        if (options.textAlign === 'left') rx = innerX;
        else if (options.textAlign === 'right') rx = innerX + layout.innerWidth - ruleW;
        const ry = blockTopY + layout.secondLineRuleY;
        const lp = visualToPdfCoords(rx, ry, rawBox, rotation);
        const rp = visualToPdfCoords(rx + ruleW, ry, rawBox, rotation);
        targetPage.drawLine({
          start: { x: lp.x, y: lp.y },
          end: { x: rp.x, y: rp.y },
          thickness: 0.65,
          color: RGB_ACCENT_RULE,
        });
      }

      // Subtle hairline dividers when border=none and picture=none
      if (layout.showDividerTop) {
        const cx = innerX + layout.innerWidth / 2;
        const y = blockTopY + layout.dividerTopY;
        const lp = visualToPdfCoords(cx - layout.dividerWidth / 2, y, rawBox, rotation);
        const rp = visualToPdfCoords(cx + layout.dividerWidth / 2, y, rawBox, rotation);
        targetPage.drawLine({
          start: { x: lp.x, y: lp.y },
          end: { x: rp.x, y: rp.y },
          thickness: 0.75,
          color: RGB_ACCENT_RULE,
        });
      }

      // Wrapped text lines
      for (const line of layout.lines) {
        let cursorX =
          innerX + getAlignedLineStartX(layout.innerWidth, line.width, options.textAlign);
        const baselineY = blockTopY + line.y;

        for (const seg of line.segments) {
          if (seg.isHeart) {
            const slotWidth = line.fontSize * 0.95;
            drawPdfVectorHeart(
              targetPage,
              cursorX + slotWidth / 2,
              baselineY - line.fontSize * 0.3,
              line.fontSize,
              rawBox,
              rotation
            );
            cursorX += slotWidth;
            continue;
          }

          const font = pickFont(seg.bold, seg.italic);
          const color =
            line.role === 'heading'
              ? RGB_HEADING
              : line.role === 'second-line'
                ? RGB_SECOND
                : line.role === 'closing'
                  ? RGB_CLOSING
                  : seg.bold && line.role === 'greeting'
                    ? RGB_NAME
                    : RGB_BODY;

          const pos = visualToPdfCoords(cursorX, baselineY, rawBox, rotation);
          targetPage.drawText(seg.text, {
            x: pos.x,
            y: pos.y,
            size: line.fontSize,
            font,
            color,
            rotate: degrees(pos.angle),
          });

          cursorX += font.widthOfTextAtSize(seg.text, line.fontSize);
        }
      }

      if (layout.showDividerBottom) {
        const cx = innerX + layout.innerWidth / 2;
        const y = blockTopY + layout.dividerBottomY;
        const lp = visualToPdfCoords(cx - layout.dividerWidth / 2, y, rawBox, rotation);
        const rp = visualToPdfCoords(cx + layout.dividerWidth / 2, y, rawBox, rotation);
        targetPage.drawLine({
          start: { x: lp.x, y: lp.y },
          end: { x: rp.x, y: rp.y },
          thickness: 0.75,
          color: RGB_ACCENT_RULE,
        });
      }
    } else {
      // High-DPI transparent PNG fallback for Hindi (Devanagari), bilingual, or emojis
      const pngBytes = await renderBannerToHighDpiPng(
        options.message,
        data.customerName,
        bannerArea,
        renderStyle
      );
      if (!pngBytes) continue;

      const embeddedPng = await outDoc.embedPng(pngBytes);
      const anchor = visualToPdfCoords(
        bannerArea.x,
        bannerArea.y + bannerArea.height,
        rawBox,
        rotation
      );

      targetPage.drawImage(embeddedPng, {
        x: anchor.x,
        y: anchor.y,
        width: bannerArea.width,
        height: bannerArea.height,
        rotate: degrees(anchor.angle),
      });
    }
  }

  return outDoc.save();
}
