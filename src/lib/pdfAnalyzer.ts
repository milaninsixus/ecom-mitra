import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import type { ExtractedPageData, TextItemBox } from '../types';
import { detectBottomBlankArea, detectLabelBottomY } from './blankAreaDetector';
import { extractCustomerNameFromItems } from './nameExtractor';
import { extractCustomerNameWithOcr } from './ocr';

// Configure PDF.js worker locally (no CDN dependency, works completely offline inside browser)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface AnalysisProgress {
  currentPage: number;
  totalPages: number;
  status: 'parsing' | 'ocr';
}

/**
 * Checks if a PDF.js fontName or style fontFamily indicates bold weight.
 */
function isFontBold(fontName: string, styles: Record<string, { fontFamily?: string }>): boolean {
  const family = styles[fontName]?.fontFamily ?? '';
  return /(bold|black|heavy|semibold|demi|medi|\b[bB]\d?$|_b\b|-b\b)/i.test(
    `${fontName} ${family}`
  );
}

/**
 * Converts PDF.js textContent items into normalized top-left-origin bounding boxes
 * in displayed PDF points (independent of canvas render scale or page rotation).
 */
function extractNormalizedTextItems(
  items: Array<TextItem | { type: string }>,
  styles: Record<string, { fontFamily?: string }>,
  viewport: pdfjsLib.PageViewport
): TextItemBox[] {
  const boxes: TextItemBox[] = [];

  for (const raw of items) {
    if (!('str' in raw) || typeof raw.str !== 'string') continue;
    const str = raw.str;
    if (str.length === 0) continue;

    // Multiply page transform by viewport transform to get displayed coords (top-left origin)
    const tx = pdfjsLib.Util.transform(viewport.transform, raw.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]);
    const fontSize = Math.max(1, fontHeight || raw.height || 10);

    // Raw text item height in viewport space (divide by viewport.scale to get PDF points)
    const scale = viewport.scale || 1;
    const x = tx[4] / scale;
    const baselineY = tx[5] / scale;
    const heightPts = Math.max(1, (raw.height ? raw.height : fontSize / scale));
    const widthPts = Math.max(0, raw.width || 0);
    const topY = baselineY - heightPts * 0.85;

    boxes.push({
      str,
      x,
      y: topY,
      width: widthPts,
      height: heightPts,
      bottom: topY + heightPts,
      right: x + widthPts,
      fontName: raw.fontName || '',
      isBold: isFontBold(raw.fontName || '', styles),
      fontSize: heightPts,
    });
  }

  return boxes;
}

/**
 * Parses an uploaded Meesho PDF completely locally in the browser.
 * For every page:
 *  - Preserves exact displayed dimensions & rotation
 *  - Extracts customer name from "Customer Address" (uses OCR ONLY when page has no text)
 *  - Analyzes pixels + text bounds to detect the blank space below the invoice
 *  - Renders a crisp preview image of the original page
 */
export async function analyzePdf(
  pdfBytes: Uint8Array,
  onProgress?: (progress: AnalysisProgress) => void
): Promise<ExtractedPageData[]> {
  // Clone bytes because PDF.js may detach/transfer the underlying ArrayBuffer
  const dataCopy = pdfBytes.slice();

  const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const results: ExtractedPageData[] = [];

  try {
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.({ currentPage: pageNum, totalPages, status: 'parsing' });

      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const pageWidth = baseViewport.width;
      const pageHeight = baseViewport.height;
      const rotation = ((page.rotate || 0) % 360 + 360) % 360;

      // Render crisp preview image (~1.8x–2x, capped at 1200px wide for speed & low memory)
      const renderScale = Math.max(1.2, Math.min(2.2, 1100 / Math.max(1, pageWidth)));
      const renderViewport = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(renderViewport.width));
      canvas.height = Math.max(1, Math.round(renderViewport.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
      }

      // Extract selectable text with spatial positions
      const textContent = await page.getTextContent();
      const textItems = extractNormalizedTextItems(
        textContent.items,
        textContent.styles as Record<string, { fontFamily?: string }>,
        renderViewport
      );

      const meaningfulTextChars = textItems
        .map((t) => t.str.trim())
        .join('')
        .replace(/\s+/g, '').length;

      let customerName: string | null = null;
      let extractionSource: 'text' | 'ocr' | 'fallback' = 'fallback';

      if (meaningfulTextChars >= 15) {
        // Normal extractable PDF: never touch OCR
        customerName = extractCustomerNameFromItems(textItems, pageWidth, pageHeight);
        if (customerName) {
          extractionSource = 'text';
        }
      } else if (ctx) {
        // Scanned / image-only page: run lazy-loaded OCR ONLY for this page
        onProgress?.({ currentPage: pageNum, totalPages, status: 'ocr' });
        try {
          customerName = await extractCustomerNameWithOcr(canvas);
          if (customerName) {
            extractionSource = 'ocr';
          }
        } catch (err) {
          console.warn(`OCR fallback failed on page ${pageNum}:`, err);
        }
      }

      // Detect exact blank white space below the invoice on THIS page
      const blankArea = detectBottomBlankArea(canvas, pageWidth, pageHeight, textItems);

      // Detect upper shipping-label cut line above TAX INVOICE for "Cropped label + banner" mode
      const { labelBottomY, hasInvoiceCut } = detectLabelBottomY(
        canvas,
        pageWidth,
        pageHeight,
        textItems,
        blankArea.contentBottomY
      );

      // Export compressed JPEG/PNG data URL for crisp fast preview switching
      const previewDataUrl = canvas.toDataURL('image/png');

      results.push({
        pageNumber: pageNum,
        width: pageWidth,
        height: pageHeight,
        rotation,
        customerName,
        extractionSource,
        blankArea,
        labelBottomY,
        hasInvoiceCut,
        previewDataUrl,
      });

      page.cleanup();
    }
  } finally {
    await pdfDoc.destroy();
  }

  return results;
}
