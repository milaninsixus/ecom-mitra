import { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Ban,
  Gift,
  Heart,
  Minus,
  Smile,
  Square,
  Star,
} from 'lucide-react';
import { SAMPLE_PREVIEW_NAME } from '../constants';
import { computeCanvasMessageLayout, drawLayoutOnCanvas } from '../lib/canvasRenderer';
import type {
  BannerBorder,
  BannerPicture,
  BannerStyleOptions,
  BlankArea,
  TextAlignment,
} from '../types';

interface LookAndFeelCardProps {
  options: BannerStyleOptions;
  previewCustomerName: string | null;
  onChange: (patch: Partial<BannerStyleOptions>) => void;
}

const PICTURE_OPTIONS: Array<{
  id: BannerPicture;
  label: string;
  icon: typeof Star;
}> = [
  { id: 'stars', label: '5 stars', icon: Star },
  { id: 'heart', label: 'Heart', icon: Heart },
  { id: 'smile', label: 'Smile', icon: Smile },
  { id: 'gift', label: 'Gift', icon: Gift },
  { id: 'none', label: 'None', icon: Ban },
];

const BORDER_OPTIONS: Array<{
  id: BannerBorder;
  label: string;
  previewClass: string;
}> = [
  { id: 'solid', label: 'Solid', previewClass: 'border border-stone-700' },
  { id: 'dashed', label: 'Dashed', previewClass: 'border border-dashed border-stone-700' },
  { id: 'double', label: 'Double', previewClass: 'border-2 border-double border-stone-700' },
  { id: 'none', label: 'None', previewClass: 'border-b border-stone-400' },
];

const ALIGN_OPTIONS: Array<{
  id: TextAlignment;
  label: string;
  icon: typeof AlignCenter;
}> = [
  { id: 'left', label: 'Left', icon: AlignLeft },
  { id: 'center', label: 'Centre', icon: AlignCenter },
  { id: 'right', label: 'Right', icon: AlignRight },
];

export function LookAndFeelCard({
  options,
  previewCustomerName,
  onChange,
}: LookAndFeelCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sampleName = previewCustomerName || SAMPLE_PREVIEW_NAME;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const widthPts = 420;
    const heightPts = 148;
    const scale = 2;

    canvas.width = widthPts * scale;
    canvas.height = heightPts * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const area: BlankArea = {
      x: 10,
      y: 10,
      width: widthPts - 20,
      height: heightPts - 20,
      contentBottomY: 0,
      hasSpace: true,
    };

    const style = {
      secondLine: options.secondLine,
      picture: options.picture,
      border: options.border,
      textAlign: options.textAlign,
    };

    const layout = computeCanvasMessageLayout(options.message, sampleName, area, ctx, style);
    drawLayoutOnCanvas(ctx, layout, area.width, area.height, scale, area.x, area.y, style);
  }, [options, sampleName]);

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div className="mb-4">
        <h2 className="font-display text-sm font-bold text-stone-900">Look and feel</h2>
        <p className="text-xs text-stone-500">Customize icon, border, and alignment</p>
      </div>

      {/* Picture */}
      <div className="mb-4">
        <label className="mb-1.5 block text-xs font-semibold text-stone-700">Picture</label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PICTURE_OPTIONS.map((item) => {
            const Icon = item.icon;
            const active = options.picture === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ picture: item.id })}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Border */}
      <div className="mb-4">
        <label className="mb-1.5 block text-xs font-semibold text-stone-700">Border</label>
        <div className="grid grid-cols-2 gap-2">
          {BORDER_OPTIONS.map((item) => {
            const active = options.border === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ border: item.id })}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                {item.id === 'none' ? (
                  <Minus className="h-3.5 w-3.5 shrink-0 opacity-70" />
                ) : item.id === 'solid' ? (
                  <Square className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <span className={`inline-block h-3 w-3.5 shrink-0 rounded-[2px] ${item.previewClass}`} />
                )}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Text position */}
      <div className="mb-4">
        <label className="mb-1.5 block text-xs font-semibold text-stone-700">Text position</label>
        <div className="grid grid-cols-3 gap-2">
          {ALIGN_OPTIONS.map((item) => {
            const Icon = item.icon;
            const active = options.textAlign === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange({ textAlign: item.id })}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Mini Banner Preview */}
      <div className="rounded-xl border border-stone-200/80 bg-stone-50/90 p-3">
        <canvas
          ref={canvasRef}
          className="block h-auto w-full rounded-lg bg-white shadow-xs"
          style={{ aspectRatio: '420 / 148' }}
        />
        <p className="mt-2 text-center text-[11px] text-stone-500">
          This note style is stamped on every shipping label (name updates per page).
        </p>
      </div>
    </section>
  );
}
