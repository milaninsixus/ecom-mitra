import { useRef, useState } from 'react';
import { FileText, Upload, RefreshCw, AlertCircle } from 'lucide-react';

interface UploadAreaProps {
  fileName: string | null;
  pageCount: number;
  isProcessing: boolean;
  progressText: string | null;
  error: string | null;
  onFileSelected: (file: File) => void;
}

export function UploadArea({
  fileName,
  pageCount,
  isProcessing,
  progressText,
  error,
  onFileSelected,
}: UploadAreaProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    onFileSelected(file);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  // Compact uploaded state bar
  if (fileName && !isProcessing) {
    return (
      <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-stone-900" title={fileName}>
                {fileName}
              </p>
              <p className="text-xs text-stone-500">
                <span className="font-medium text-stone-700">
                  {pageCount} {pageCount === 1 ? 'order / page' : 'orders / pages'}
                </span>{' '}
                detected
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Replace PDF
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      className={`rounded-2xl border-2 border-dashed bg-white p-7 text-center transition ${
        isDragging
          ? 'border-brand bg-brand-soft/60'
          : 'border-stone-300/90 hover:border-brand/60 hover:bg-stone-50/40'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
        disabled={isProcessing}
      />

      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        {isProcessing ? (
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand/30 border-t-brand" />
        ) : (
          <Upload className="h-5 w-5" />
        )}
      </div>

      {isProcessing ? (
        <div className="space-y-1">
          <p className="text-sm font-semibold text-stone-900">Analyzing your Meesho PDF...</p>
          <p className="text-xs text-stone-500">
            {progressText || 'Extracting customer names and finding blank space'}
          </p>
        </div>
      ) : (
        <>
          <h2 className="font-display text-base font-bold text-stone-900">
            Upload Meesho Shipping Label PDF
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-stone-500">
            Drag and drop your PDF here, or choose a file from your device. Everything is processed
            privately inside your browser.
          </p>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-hover active:scale-[0.99]"
          >
            <Upload className="h-4 w-4" />
            Upload PDF
          </button>
        </>
      )}

      {error && (
        <div className="mx-auto mt-4 flex max-w-md items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-left text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
