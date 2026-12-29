import type { BlankArea, TextItemBox } from '../types';

/**
 * Analyzes an individual PDF page's rendered pixel data AND PDF.js text bounds
 * to locate the exact large blank white space below the invoice section.
 *
 * Works dynamically across arbitrary page dimensions (A4, Letter, Thermal 4x6, etc.)
 * and guarantees we NEVER overlap the address, barcode/QR code, product details,
 * invoice table, borders, or any existing text.
 */
export function detectBottomBlankArea(
  canvas: HTMLCanvasElement,
  pageWidthPts: number,
  pageHeightPts: number,
  textItems: TextItemBox[]
): BlankArea {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const pxToPtY = pageHeightPts / Math.max(1, h);

  // Fallback conservative safe padding
  const fallbackSideMarginPt = Math.min(36, Math.max(16, pageWidthPts * 0.055));
  let detectedLeftPt = fallbackSideMarginPt;
  let detectedRightPt = pageWidthPts - fallbackSideMarginPt;

  // 1. Lowest text item baseline (in top-left origin PDF points)
  let lowestTextPt = 0;
  for (const item of textItems) {
    if (item.str.trim().length > 0 && item.bottom > lowestTextPt) {
      // Ignore tiny footer text near the very bottom 4% edge only if it would
      // leave no space; we still check pixel ink bands cleanly below.
      if (item.bottom < pageHeightPts * 0.99) {
        lowestTextPt = Math.max(lowestTextPt, item.bottom);
      }
    }
  }

  let bestStartY = 0;
  let bestEndY = pageHeightPts;

  if (ctx && w > 0 && h > 0) {
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const pxToPtX = pageWidthPts / Math.max(1, w);

    // Ignore ultra-thin outer page-frame vertical borders & 1-2px JPEG noise/dust,
    // while still detecting any real text, barcode, QR code, logo, or horizontal line.
    const xStart = Math.max(2, Math.floor(w * 0.015));
    const xEnd = Math.min(w - 2, Math.ceil(w * 0.985));
    const sampledWidth = Math.max(1, xEnd - xStart);

    // Minimum dark pixels in a row to count as real content/border/table line
    // (ignores pair of 1-2px vertical outer frame borders & anti-aliasing speckles).
    const rowInkThreshold = Math.max(6, Math.floor(sampledWidth * 0.005));
    // Luminance threshold below which a pixel is considered non-white ink
    const inkLuminance = 240;

    const rowHasInk = new Uint8Array(h);

    for (let y = 0; y < h; y++) {
      let inkCount = 0;
      const rowOffset = y * w * 4;
      for (let x = xStart; x < xEnd; x++) {
        const idx = rowOffset + x * 4;
        const a = data[idx + 3];
        if (a < 20) continue; // transparent background = white
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        // Fast perceptual luminance approximation
        const lum = (r * 77 + g * 150 + b * 29) >> 8;
        if (lum < inkLuminance) {
          inkCount++;
          if (inkCount >= rowInkThreshold) {
            rowHasInk[y] = 1;
            break;
          }
        }
      }
    }

    // Measure actual horizontal span of the Meesho label/invoice border above the blank area
    // so our Thank You card aligns flush with the label box edges instead of looking off-width!
    let colMinPx = w;
    let colMaxPx = -1;
    const contentScanBottom = Math.min(h - 1, Math.floor(h * 0.85));
    const contentScanTop = Math.floor(h * 0.03);
    for (let y = contentScanTop; y <= contentScanBottom; y += 2) {
      if (!rowHasInk[y]) continue;
      const rowOffset = y * w * 4;
      let rowLeft = -1;
      let rowRight = -1;
      for (let x = 2; x < w - 2; x++) {
        const idx = rowOffset + x * 4;
        if (data[idx + 3] < 20) continue;
        const lum = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
        if (lum < 210) {
          rowLeft = x;
          break;
        }
      }
      for (let x = w - 3; x >= 2; x--) {
        const idx = rowOffset + x * 4;
        if (data[idx + 3] < 20) continue;
        const lum = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
        if (lum < 210) {
          rowRight = x;
          break;
        }
      }
      if (rowLeft >= 0 && rowRight > rowLeft) {
        if (rowLeft < colMinPx) colMinPx = rowLeft;
        if (rowRight > colMaxPx) colMaxPx = rowRight;
      }
    }
    if (colMaxPx > colMinPx) {
      const candLeft = colMinPx * pxToPtX;
      const candRight = (colMaxPx + 1) * pxToPtX;
      const candWidth = candRight - candLeft;
      // Use detected edges only when they look like a realistic label/invoice frame
      if (candWidth >= pageWidthPts * 0.65 && candLeft >= 6 && candRight <= pageWidthPts - 6) {
        detectedLeftPt = candLeft;
        detectedRightPt = candRight;
      }
    }

    // Check bottom-most ink row (standard Meesho label: everything below TAX INVOICE is pure white)
    let lowestInkRow = -1;
    for (let y = h - 1; y >= 0; y--) {
      if (rowHasInk[y]) {
        lowestInkRow = y;
        break;
      }
    }

    // Also look for any tall contiguous blank vertical band in the lower 72% of the page.
    // This handles Meesho labels that happen to have a tiny 1-line footer/page-number at
    // the very bottom edge (e.g. "Page 1") with a huge blank gap directly below the invoice!
    const searchStartRow = Math.floor(h * 0.25);
    let largestBandStart = -1;
    let largestBandEnd = -1;
    let curStart = -1;

    for (let y = searchStartRow; y < h; y++) {
      if (!rowHasInk[y]) {
        if (curStart === -1) curStart = y;
      } else if (curStart !== -1) {
        if (y - curStart > largestBandEnd - largestBandStart) {
          largestBandStart = curStart;
          largestBandEnd = y;
        }
        curStart = -1;
      }
    }
    if (curStart !== -1 && h - curStart > largestBandEnd - largestBandStart) {
      largestBandStart = curStart;
      largestBandEnd = h;
    }

    const bottomTailStart = lowestInkRow + 1;
    const bottomTailHeight = h - bottomTailStart;
    const largestBandHeight =
      largestBandStart >= 0 ? largestBandEnd - largestBandStart : 0;

    // Prefer the pure blank area at the very bottom if it's large enough or comparable
    // to any internal blank band. Only switch to an internal band below the invoice if
    // it is substantially larger (e.g., > 1.35x and at least 18% of page height) AND sits
    // below any major content above it (so we never pick a gap between shipping label and invoice!).
    const hasFooterGapBelowInvoice =
      largestBandHeight > bottomTailHeight * 1.35 &&
      largestBandHeight > h * 0.18 &&
      largestBandStart > h * 0.42 &&
      largestBandEnd >= h * 0.85;

    if (hasFooterGapBelowInvoice) {
      bestStartY = largestBandStart * pxToPtY;
      bestEndY = largestBandEnd * pxToPtY;
    } else if (lowestInkRow >= 0) {
      bestStartY = bottomTailStart * pxToPtY;
      bestEndY = pageHeightPts;
    } else {
      // Completely blank page (edge case)
      bestStartY = pageHeightPts * 0.55;
      bestEndY = pageHeightPts;
    }

    // Safety cross-check with PDF.js text bounds:
    // If lowestTextPt is inside the bottom tail case, push start below text too.
    if (!hasFooterGapBelowInvoice && lowestTextPt > bestStartY && lowestTextPt < pageHeightPts * 0.96) {
      bestStartY = lowestTextPt;
    }
  } else {
    // Fallback if canvas pixel access fails: use lowest text position
    bestStartY = Math.max(lowestTextPt, pageHeightPts * 0.52);
    bestEndY = pageHeightPts;
  }

  // Raw gap height below invoice
  const rawGapHeight = Math.max(0, bestEndY - bestStartY);

  // Add generous safety padding below the invoice border & above bottom page margin
  const topPad = Math.max(18, Math.min(40, rawGapHeight * 0.08));
  const bottomPad = Math.max(16, Math.min(34, rawGapHeight * 0.07));

  const safeY = bestStartY + topPad;
  const safeHeight = Math.max(0, bestEndY - bottomPad - safeY);
  const safeWidth = Math.max(0, detectedRightPt - detectedLeftPt);

  // Consider space usable if at least ~36pt high and ~120pt wide
  const hasSpace = safeHeight >= 36 && safeWidth >= 120;

  return {
    x: detectedLeftPt,
    y: hasSpace ? safeY : bestStartY,
    width: safeWidth,
    height: hasSpace ? safeHeight : 0,
    contentBottomY: bestStartY,
    hasSpace,
  };
}

/**
 * Detects the Y coordinate (top-left origin, PDF points) right below the upper
 * Meesho shipping label and right ABOVE the `TAX INVOICE` section.
 *
 * Used strictly for the "Cropped label + banner" print format so the shipping
 * label, barcode, QR code, and Product Details remain untouched while the invoice
 * is cleanly omitted.
 */
export function detectLabelBottomY(
  canvas: HTMLCanvasElement,
  pageWidthPts: number,
  pageHeightPts: number,
  textItems: TextItemBox[],
  fallbackBottomY: number
): { labelBottomY: number; hasInvoiceCut: boolean } {
  // Find `TAX INVOICE` heading (or `BILL TO / SHIP TO` if heading is phrased differently)
  const invoiceHeaders = textItems
    .filter((it) => {
      const t = it.str.trim();
      return (
        /tax\s*invoice/i.test(t) ||
        /^invoice$/i.test(t) ||
        /bill\s*to\s*\/\s*ship\s*to/i.test(t)
      );
    })
    .filter((it) => it.y > pageHeightPts * 0.22 && it.y < pageHeightPts * 0.85)
    .sort((a, b) => a.y - b.y);

  // Also check adjacent text tokens that spell "TAX" + "INVOICE" separately
  let invoiceTextTopY: number | null = invoiceHeaders[0]?.y ?? null;
  if (invoiceTextTopY === null) {
    const taxTokens = textItems.filter(
      (it) =>
        /^tax$/i.test(it.str.trim()) &&
        it.y > pageHeightPts * 0.22 &&
        it.y < pageHeightPts * 0.85
    );
    for (const tax of taxTokens) {
      const nearInvoice = textItems.find(
        (it) =>
          /invoice/i.test(it.str) &&
          Math.abs(it.y - tax.y) < Math.max(8, tax.height * 0.8) &&
          it.x >= tax.x - 10 &&
          it.x <= tax.right + 120
      );
      if (nearInvoice) {
        invoiceTextTopY = Math.min(tax.y, nearInvoice.y);
        break;
      }
    }
  }

  // If no invoice section exists (e.g., already a label-only 4x6 PDF), keep up to contentBottomY
  if (invoiceTextTopY === null) {
    return {
      labelBottomY: Math.min(pageHeightPts, Math.max(fallbackBottomY + 12, pageHeightPts * 0.35)),
      hasInvoiceCut: false,
    };
  }

  // Scan pixel rows upward from invoiceTextTopY to find the clean horizontal whitespace
  // gap separating the shipping label box from the TAX INVOICE border!
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const ptToPxY = h / Math.max(1, pageHeightPts);
  const pxToPtY = pageHeightPts / Math.max(1, h);

  if (!ctx || w <= 0 || h <= 0) {
    return {
      labelBottomY: Math.max(pageHeightPts * 0.2, invoiceTextTopY - 22),
      hasInvoiceCut: true,
    };
  }

  const scanBottomRow = Math.min(h - 1, Math.max(0, Math.floor(invoiceTextTopY * ptToPxY)));
  const scanTopRow = Math.max(0, Math.floor(Math.max(pageHeightPts * 0.16, invoiceTextTopY - 95) * ptToPxY));

  const img = ctx.getImageData(0, scanTopRow, w, Math.max(1, scanBottomRow - scanTopRow + 1));
  const data = img.data;
  const xStart = Math.max(2, Math.floor(w * 0.02));
  const xEnd = Math.min(w - 2, Math.ceil(w * 0.98));
  const rowInkThreshold = Math.max(6, Math.floor((xEnd - xStart) * 0.005));

  const rowHasInk = new Uint8Array(img.height);
  for (let ry = 0; ry < img.height; ry++) {
    let ink = 0;
    const offset = ry * w * 4;
    for (let x = xStart; x < xEnd; x++) {
      const idx = offset + x * 4;
      if (data[idx + 3] < 20) continue;
      const lum = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
      if (lum < 240) {
        ink++;
        if (ink >= rowInkThreshold) {
          rowHasInk[ry] = 1;
          break;
        }
      }
    }
  }

  // Find the largest white band immediately ABOVE the invoice border/text
  let bestStart = -1;
  let bestEnd = -1;
  let curStart = -1;

  for (let ry = 0; ry < img.height; ry++) {
    if (!rowHasInk[ry]) {
      if (curStart === -1) curStart = ry;
    } else if (curStart !== -1) {
      if (ry - curStart >= bestEnd - bestStart) {
        bestStart = curStart;
        bestEnd = ry;
      }
      curStart = -1;
    }
  }
  if (curStart !== -1 && img.height - curStart >= bestEnd - bestStart) {
    bestStart = curStart;
    bestEnd = img.height;
  }

  let cutPtY: number;
  if (bestStart >= 0 && bestEnd - bestStart >= 4) {
    // Cut slightly into the lower half of the clean gap (preserves full label bottom border,
    // never clips invoice top border!)
    const cutRow = scanTopRow + Math.round(bestStart + (bestEnd - bestStart) * 0.45);
    cutPtY = cutRow * pxToPtY;
  } else {
    // Conservative fallback right above invoice text
    cutPtY = Math.max(pageHeightPts * 0.2, invoiceTextTopY - 18);
  }

  return {
    labelBottomY: Math.min(Math.max(cutPtY, pageHeightPts * 0.18), pageWidthPts * 1.9, pageHeightPts),
    hasInvoiceCut: true,
  };
}
