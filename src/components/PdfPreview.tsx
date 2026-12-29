import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, User, AlertTriangle, Crop, Eye, RotateCcw } from 'lucide-react';
import { FALLBACK_CUSTOMER_NAME } from '../constants';
import { computeCanvasMessageLayout, drawLayoutOnCanvas } from '../lib/canvasRenderer';
import { computeCroppedBannerArea } from '../lib/pdfModifier';
import type { BannerStyleOptions, CropRect, ExtractedPageData } from '../types';
import { CropSelector } from './CropSelector';

interface PdfPreviewProps {
  pages: ExtractedPageData[];
  currentIndex: number;
  options: BannerStyleOptions;
  cropRect: CropRect;
  onChangeCropRect: (next: CropRect) => void;
  onResetCrop: () => void;
  onChangeIndex: (index: number) => void;
}

export function PdfPreview({
  pages,
  currentIndex,
  options,
  cropRect,
  onChangeCropRect,
  onResetCrop,
  onChangeIndex,
}: PdfPreviewProps) {
  const bannerCanvasRef = useRef<HTMLCanvasElement>(null);
  const fullOverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [cropViewMode, setCropViewMode] = useState<'adjust' | 'result'>('adjust');

  const page = pages[currentIndex];
  const isCropped = options.printFormat === 'cropped-label';

  const renderStyle = {
    secondLine: options.secondLine,
    picture: options.picture,
    border: options.border,
    textAlign: options.textAlign,
  };

  // Full A4 overlay canvas
  useEffect(() => {
    const canvas = fullOverlayCanvasRef.current;
    if (!canvas || !page || isCropped) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.max(2, dpr * 2);
    const pixelW = Math.max(1, Math.round(page.width * scale));
    const pixelH = Math.max(1, Math.round(page.height * scale));

    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, pixelW, pixelH);

    if (!page.blankArea.hasSpace || (!options.message.trim() && options.picture === 'none')) {
      return;
    }

    const layout = computeCanvasMessageLayout(
      options.message,
      page.customerName,
      page.blankArea,
      ctx,
      renderStyle
    );

    drawLayoutOnCanvas(
      ctx,
      layout,
      page.blankArea.width,
      page.blankArea.height,
      scale,
      page.blankArea.x,
      page.blankArea.y,
      renderStyle
    );
  }, [page, options, isCropped]);

  // Exact crop dimensions in PDF points
  const cropWFrac = page ? Math.max(0.05, cropRect.right - cropRect.left) : 1;
  const cropHFrac = page ? Math.max(0.05, cropRect.bottom - cropRect.top) : 1;
  const cropLeftPts = page ? cropRect.left * page.width : 0;
  const cropWPts = page ? page.width * cropWFrac : 0;
  const cropHPts = page ? page.height * cropHFrac : 0;
  const isFullWidthCrop = cropRect.left <= 0.02 && cropRect.right >= 0.98;

  const croppedBannerArea = page
    ? computeCroppedBannerArea(
        cropWPts,
        options,
        isFullWidthCrop
          ? {
              x: Math.max(0, page.blankArea.x - cropLeftPts),
              width: Math.min(cropWPts, page.blankArea.width),
            }
          : undefined
      )
    : null;

  // Cropped label banner canvas (rendered tightly matching final PDF output)
  useEffect(() => {
    const canvas = bannerCanvasRef.current;
    if (!canvas || !page || !isCropped || cropViewMode !== 'result' || !croppedBannerArea) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.max(2, dpr * 2);

    // Measure exact tight card height first so preview === downloaded PDF
    const measureCtx = canvas.getContext('2d');
    if (!measureCtx) return;

    const probeLayout = computeCanvasMessageLayout(
      options.message,
      page.customerName,
      { ...croppedBannerArea, height: 260 },
      measureCtx,
      renderStyle
    );
    const tightH = Math.max(40, Math.ceil(probeLayout.cardHeight) + 2);
    const finalArea = { ...croppedBannerArea, height: tightH };
    const totalCanvasH = tightH + 22;

    canvas.width = Math.max(1, Math.round(cropWPts * scale));
    canvas.height = Math.max(1, Math.round(totalCanvasH * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const layout = computeCanvasMessageLayout(
      options.message,
      page.customerName,
      finalArea,
      ctx,
      renderStyle
    );

    drawLayoutOnCanvas(
      ctx,
      layout,
      finalArea.width,
      finalArea.height,
      scale,
      finalArea.x,
      10,
      renderStyle
    );
  }, [page, options, isCropped, cropViewMode, cropRect, cropWPts]);

  if (!page) return null;

  const isFallback = !page.customerName;
  const displayName = page.customerName || FALLBACK_CUSTOMER_NAME;

  return (
    <section className="flex flex-col rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="font-display text-sm font-bold text-stone-900">Preview</h2>
          <span className="text-stone-300">·</span>
          <div
            className={`inline-flex max-w-[200px] items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium sm:max-w-[260px] ${
              isFallback
                ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                : 'bg-stone-100 text-stone-700'
            }`}
            title={
              isFallback
                ? 'Customer name could not be detected on this page. Using safe fallback.'
                : `Detected from ${page.extractionSource === 'ocr' ? 'OCR' : 'PDF text'}: ${displayName}`
            }
          >
            {isFallback ? (
              <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
            ) : (
              <User className="h-3 w-3 shrink-0 text-stone-500" />
            )}
            <span className="truncate">{displayName}</span>
          </div>
        </div>

        {/* Page Navigation */}
        {pages.length > 1 ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeIndex(Math.max(0, currentIndex - 1))}
              disabled={currentIndex === 0}
              aria-label="Previous page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition hover:bg-stone-50 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[82px] text-center text-xs font-medium text-stone-600 tabular-nums">
              Page {page.pageNumber} of {pages.length}
            </span>
            <button
              type="button"
              onClick={() => onChangeIndex(Math.min(pages.length - 1, currentIndex + 1))}
              disabled={currentIndex === pages.length - 1}
              aria-label="Next page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition hover:bg-stone-50 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <span className="text-xs font-medium text-stone-500">Page 1 of 1</span>
        )}
      </div>

      {/* Crop Mode Toolbar (shown only in Cropped label + banner mode) */}
      {isCropped && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/70 px-4 py-2.5 sm:px-5">
          <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setCropViewMode('adjust')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                cropViewMode === 'adjust'
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Crop className="h-3.5 w-3.5" />
              Adjust Crop
            </button>
            <button
              type="button"
              onClick={() => setCropViewMode('result')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                cropViewMode === 'result'
                  ? 'bg-brand text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Preview Result
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-stone-500 sm:inline">
              Applies to all {pages.length} {pages.length === 1 ? 'page' : 'pages'}
            </span>
            <button
              type="button"
              onClick={onResetCrop}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Crop
            </button>
          </div>
        </div>
      )}

      {/* Warning banner only when full-A4 blank bottom area is unexpectedly tiny */}
      {!isCropped && !page.blankArea.hasSpace && (
        <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/80 px-4 py-2 text-xs text-amber-800 sm:px-5">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            No sufficient blank space detected below the invoice on page {page.pageNumber}. Original
            page will be kept untouched to avoid overlap.
          </span>
        </div>
      )}

      {/* Preview Stage */}
      <div className="flex flex-col items-center bg-stone-100/80 p-4 sm:p-6">
        {isCropped ? (
          cropViewMode === 'adjust' ? (
            <>
              <CropSelector
                imageUrl={page.previewDataUrl}
                pageWidthPts={page.width}
                pageHeightPts={page.height}
                crop={cropRect}
                onChange={onChangeCropRect}
              />
              <p className="mt-2.5 text-center text-[11px] text-stone-500">
                Drag any corner, edge, or inside the box to select the exact label area you want to
                keep, then tap <span className="font-semibold text-stone-700">Preview Result</span>.
              </p>
            </>
          ) : (
            <div className="paper-shadow w-full max-w-[520px] overflow-hidden rounded-sm bg-white">
              {/* Exact 4-edge cropped shipping label */}
              <div
                className="relative w-full overflow-hidden bg-white"
                style={{ aspectRatio: `${cropWPts} / ${cropHPts}` }}
              >
                <img
                  src={page.previewDataUrl}
                  alt={`Cropped shipping label page ${page.pageNumber}`}
                  className="pointer-events-none absolute max-w-none select-none"
                  style={{
                    width: `${(1 / cropWFrac) * 100}%`,
                    height: `${(1 / cropHFrac) * 100}%`,
                    left: `${-(cropRect.left / cropWFrac) * 100}%`,
                    top: `${-(cropRect.top / cropHFrac) * 100}%`,
                  }}
                  draggable={false}
                />
              </div>

              {/* Banner stamped directly underneath the cropped shipping label */}
              <canvas
                ref={bannerCanvasRef}
                className="block h-auto w-full bg-white"
              />
            </div>
          )
        ) : (
          <div
            className="paper-shadow relative w-full max-w-[520px] overflow-hidden rounded-sm bg-white"
            style={{ aspectRatio: `${page.width} / ${page.height}` }}
          >
            <img
              src={page.previewDataUrl}
              alt={`PDF page ${page.pageNumber}`}
              className="block h-full w-full select-none object-contain"
              draggable={false}
            />
            <canvas
              ref={fullOverlayCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
          </div>
        )}
      </div>
    </section>
  );
}
