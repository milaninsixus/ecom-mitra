import { FileText, Printer, Scissors } from 'lucide-react';
import type { BannerStyleOptions, PrintFormat } from '../types';

interface PrintFormatCardProps {
  printFormat: PrintFormat;
  onChange: (patch: Partial<BannerStyleOptions>) => void;
}

export function PrintFormatCard({ printFormat, onChange }: PrintFormatCardProps) {
  const isFullA4 = printFormat === 'full-a4';

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-stone-900">Print format</h2>
          <p className="text-xs text-stone-500">Choose how your final PDF is laid out</p>
        </div>

        <Printer className="h-4 w-4 text-stone-400" />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChange({ printFormat: 'full-a4' })}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition ${
            isFullA4
              ? 'border-brand bg-brand-soft text-brand'
              : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
          }`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span>Full A4 page + banner</span>
        </button>

        <button
          type="button"
          onClick={() => onChange({ printFormat: 'cropped-label' })}
          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition ${
            !isFullA4
              ? 'border-brand bg-brand-soft text-brand'
              : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
          }`}
        >
          <Scissors className="h-3.5 w-3.5 shrink-0" />
          <span>Cropped label + banner</span>
        </button>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
        {isFullA4
          ? 'Keeps the whole original page with the invoice, and inserts the Thank You banner in the blank space at the bottom.'
          : 'Drag the crop box on the preview (just like an image crop tool) to keep the exact label area you want, and stamp the Thank You banner directly underneath.'}
      </p>
    </section>
  );
}
