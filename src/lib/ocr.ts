import { extractCustomerNameFromOcrText } from './nameExtractor';

/**
 * Lazily loads Tesseract.js ONLY when a PDF page contains no extractable text
 * (e.g., scanned or flattened image-based PDFs).
 *
 * Normal Meesho PDFs with selectable text never download or run OCR.
 */
export async function extractCustomerNameWithOcr(
  sourceCanvas: HTMLCanvasElement
): Promise<string | null> {
  const { createWorker } = await import('tesseract.js');

  // First try the top-left quadrant (where Meesho places Customer Address)
  // at higher contrast for fast, accurate OCR.
  const cropLeft = document.createElement('canvas');
  const cropW = Math.max(1, Math.floor(sourceCanvas.width * 0.56));
  const cropH = Math.max(1, Math.floor(sourceCanvas.height * 0.36));
  cropLeft.width = cropW;
  cropLeft.height = cropH;
  const ctxLeft = cropLeft.getContext('2d');
  if (!ctxLeft) return null;

  ctxLeft.fillStyle = '#ffffff';
  ctxLeft.fillRect(0, 0, cropW, cropH);
  ctxLeft.drawImage(sourceCanvas, 0, 0, cropW, cropH, 0, 0, cropW, cropH);

  const worker = await createWorker('eng');
  try {
    const leftResult = await worker.recognize(cropLeft);
    const nameFromLeft = extractCustomerNameFromOcrText(leftResult.data.text);
    if (nameFromLeft) return nameFromLeft;

    // Fallback: scan the full upper half of the page if anchor wasn't in top-left
    const cropTop = document.createElement('canvas');
    const topH = Math.max(1, Math.floor(sourceCanvas.height * 0.52));
    cropTop.width = sourceCanvas.width;
    cropTop.height = topH;
    const ctxTop = cropTop.getContext('2d');
    if (ctxTop) {
      ctxTop.fillStyle = '#ffffff';
      ctxTop.fillRect(0, 0, cropTop.width, topH);
      ctxTop.drawImage(sourceCanvas, 0, 0, cropTop.width, topH, 0, 0, cropTop.width, topH);
      const topResult = await worker.recognize(cropTop);
      return extractCustomerNameFromOcrText(topResult.data.text);
    }

    return null;
  } finally {
    await worker.terminate();
  }
}
