import { useCallback, useEffect, useState } from 'react';
import { Download, Heart, ShieldCheck } from 'lucide-react';
import { DEFAULT_OPTIONS, buildTimestampedFilename } from './constants';
import { LookAndFeelCard } from './components/LookAndFeelCard';
import { MessageEditor } from './components/MessageEditor';
import { PdfPreview } from './components/PdfPreview';
import { PrintFormatCard } from './components/PrintFormatCard';
import { UploadArea } from './components/UploadArea';
import { analyzePdf } from './lib/pdfAnalyzer';
import { generateModifiedPdf } from './lib/pdfModifier';
import { loadSavedOptions, resetSavedOptions, saveOptions } from './lib/storage';
import type { BannerStyleOptions, CropRect, ExtractedPageData } from './types';

function computeDefaultCropRect(page?: ExtractedPageData): CropRect {
  if (!page) {
    return { left: 0, top: 0, right: 1, bottom: 0.48 };
  }
  const bottom = Math.max(0.18, Math.min(0.92, page.labelBottomY / Math.max(1, page.height)));
  return { left: 0, top: 0, right: 1, bottom };
}

export function App() {
  const [options, setOptions] = useState<BannerStyleOptions>(() => loadSavedOptions());
  const [originalPdfBytes, setOriginalPdfBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pages, setPages] = useState<ExtractedPageData[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cropRect, setCropRect] = useState<CropRect>(() => computeDefaultCropRect());

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-save ONLY the seller's customization preferences to localStorage
  useEffect(() => {
    saveOptions(options);
  }, [options]);

  const updateOptions = useCallback((patch: Partial<BannerStyleOptions>) => {
    setOptions((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleReset = useCallback(() => {
    const restored = resetSavedOptions();
    setOptions(restored);
  }, []);

  const handleFileSelected = useCallback(async (file: File) => {
    setError(null);

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Please upload a valid PDF file.');
      return;
    }

    setIsProcessing(true);
    setProgressText('Reading PDF...');

    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      const extractedPages = await analyzePdf(bytes, (progress) => {
        if (progress.status === 'ocr') {
          setProgressText(
            `Running OCR on scanned page ${progress.currentPage} of ${progress.totalPages}...`
          );
        } else {
          setProgressText(
            `Scanning page ${progress.currentPage} of ${progress.totalPages}...`
          );
        }
      });

      if (extractedPages.length === 0) {
        setError('This PDF does not contain any readable pages.');
        return;
      }

      setOriginalPdfBytes(bytes);
      setFileName(file.name);
      setPages(extractedPages);
      setCurrentIndex(0);
      setCropRect(computeDefaultCropRect(extractedPages[0]));
    } catch (err) {
      console.error('Failed to process PDF:', err);
      setError(
        'Could not read this PDF. Please make sure it is a valid, uncorrupted Meesho shipping label PDF.'
      );
    } finally {
      setIsProcessing(false);
      setProgressText(null);
    }
  }, []);

  const handleResetCrop = useCallback(() => {
    setCropRect(computeDefaultCropRect(pages[currentIndex] ?? pages[0]));
  }, [pages, currentIndex]);

  const handleDownload = useCallback(async () => {
    if (!originalPdfBytes || pages.length === 0) return;

    setError(null);
    setIsDownloading(true);
    try {
      const modifiedBytes = await generateModifiedPdf(
        originalPdfBytes,
        pages,
        options,
        cropRect
      );

      const blob = new Blob([modifiedBytes.slice().buffer], {
        type: 'application/pdf',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = buildTimestampedFilename();
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Failed to generate modified PDF:', err);
      setError('Something went wrong while generating the PDF. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  }, [originalPdfBytes, pages, options, cropRect]);

  const isDefault =
    options.language === DEFAULT_OPTIONS.language &&
    options.presetId === DEFAULT_OPTIONS.presetId &&
    options.message === DEFAULT_OPTIONS.message &&
    options.secondLine === DEFAULT_OPTIONS.secondLine &&
    options.picture === DEFAULT_OPTIONS.picture &&
    options.border === DEFAULT_OPTIONS.border &&
    options.textAlign === DEFAULT_OPTIONS.textAlign &&
    options.printFormat === DEFAULT_OPTIONS.printFormat;

  const hasPdf = pages.length > 0 && !isProcessing;
  const activeCustomerName = pages[currentIndex]?.customerName ?? null;

  return (
    <div className="min-h-screen bg-[#faf8f6] text-stone-900">
      {/* Header */}
      <header className="border-b border-stone-200/80 bg-white/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
              <Heart className="h-5 w-5 fill-white/20" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold leading-tight tracking-tight text-stone-900">
                Ecom Mitra
              </h1>
              <p className="text-xs text-stone-500">
                Personalized Thank You Messages for Meesho Sellers
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-600 sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            100% Browser-Only · Private
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Upload + Customization Cards + Download */}
          <div className="space-y-5 lg:col-span-5">
            <UploadArea
              fileName={fileName}
              pageCount={pages.length}
              isProcessing={isProcessing}
              progressText={progressText}
              error={error}
              onFileSelected={handleFileSelected}
            />

            <MessageEditor
              options={options}
              isDefault={isDefault}
              onChange={updateOptions}
              onReset={handleReset}
            />

            <LookAndFeelCard
              options={options}
              previewCustomerName={activeCustomerName}
              onChange={updateOptions}
            />

            <PrintFormatCard printFormat={options.printFormat} onChange={updateOptions} />

            {hasPdf && (
              <button
                type="button"
                onClick={handleDownload}
                disabled={isDownloading}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-brand px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-wait disabled:opacity-75"
              >
                {isDownloading ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Preparing PDF...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Download Modified PDF
                  </>
                )}
              </button>
            )}
          </div>

          {/* Right Column: Live PDF Preview (sticky on desktop) */}
          <div className="lg:sticky lg:top-6 lg:col-span-7">
            {hasPdf ? (
              <div className="space-y-4">
                <PdfPreview
                  pages={pages}
                  currentIndex={currentIndex}
                  options={options}
                  cropRect={cropRect}
                  onChangeCropRect={setCropRect}
                  onResetCrop={handleResetCrop}
                  onChangeIndex={setCurrentIndex}
                />

                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-brand px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-wait disabled:opacity-75 lg:hidden"
                >
                  {isDownloading ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      Preparing PDF...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Download Modified PDF
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
                <div className="mb-4">
                  <h2 className="font-display text-sm font-bold text-stone-900">PDF Preview</h2>
                  <p className="text-xs text-stone-500">
                    Upload your Meesho shipping label PDF to preview every page before downloading.
                  </p>
                </div>

                <div className="flex aspect-[3/4] max-h-[540px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-stone-300/80 bg-stone-50/70 px-6 text-center">
                  <p className="text-sm font-semibold text-stone-700">No PDF uploaded yet</p>
                  <p className="mt-1 max-w-xs text-xs text-stone-500">
                    Your customized message, icon, border, and print format preview live here once
                    you upload a label PDF.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
