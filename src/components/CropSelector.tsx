import { useRef, useState } from 'react';
import type { CropRect } from '../types';

interface CropSelectorProps {
  imageUrl: string;
  pageWidthPts: number;
  pageHeightPts: number;
  crop: CropRect;
  onChange: (next: CropRect) => void;
}

type DragMode = 'move' | 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

const MIN_SPAN = 0.1;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function CropSelector({
  imageUrl,
  pageWidthPts,
  pageHeightPts,
  crop,
  onChange,
}: CropSelectorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startCrop: CropRect;
    rectW: number;
    rectH: number;
  } | null>(null);
  const [activeMode, setActiveMode] = useState<DragMode | null>(null);

  const beginDrag = (e: React.PointerEvent, mode: DragMode) => {
    e.preventDefault();
    e.stopPropagation();
    const container = containerRef.current;
    if (!container) return;

    const bounds = container.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
      rectW: bounds.width,
      rectH: bounds.height,
    };
    setActiveMode(mode);
  };

  const handleMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    const dx = (e.clientX - drag.startX) / drag.rectW;
    const dy = (e.clientY - drag.startY) / drag.rectH;
    const s = drag.startCrop;
    const next: CropRect = { ...s };

    if (drag.mode === 'move') {
      const w = s.right - s.left;
      const h = s.bottom - s.top;
      const newLeft = clamp(s.left + dx, 0, 1 - w);
      const newTop = clamp(s.top + dy, 0, 1 - h);
      next.left = newLeft;
      next.right = newLeft + w;
      next.top = newTop;
      next.bottom = newTop + h;
    } else {
      if (drag.mode.includes('w')) {
        next.left = clamp(s.left + dx, 0, s.right - MIN_SPAN);
      }
      if (drag.mode.includes('e')) {
        next.right = clamp(s.right + dx, s.left + MIN_SPAN, 1);
      }
      if (drag.mode.includes('n')) {
        next.top = clamp(s.top + dy, 0, s.bottom - MIN_SPAN);
      }
      if (drag.mode.includes('s')) {
        next.bottom = clamp(s.bottom + dy, s.top + MIN_SPAN, 1);
      }
    }

    onChange(next);
  };

  const endDrag = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    dragRef.current = null;
    setActiveMode(null);
  };

  const leftPct = crop.left * 100;
  const topPct = crop.top * 100;
  const widthPct = (crop.right - crop.left) * 100;
  const heightPct = (crop.bottom - crop.top) * 100;
  const rightPct = (1 - crop.right) * 100;
  const bottomPct = (1 - crop.bottom) * 100;

  const cropWPts = Math.round((crop.right - crop.left) * pageWidthPts);
  const cropHPts = Math.round((crop.bottom - crop.top) * pageHeightPts);

  return (
    <div
      ref={containerRef}
      className="paper-shadow relative w-full max-w-[520px] select-none overflow-hidden rounded-sm bg-white touch-none"
      style={{ aspectRatio: `${pageWidthPts} / ${pageHeightPts}` }}
    >
      {/* Original full PDF page */}
      <img
        src={imageUrl}
        alt="Drag crop handles to select shipping label area"
        className="pointer-events-none block h-full w-full object-contain"
        draggable={false}
      />

      {/* Dimmed translucent mask outside the crop rectangle */}
      <div
        className="pointer-events-none absolute top-0 left-0 right-0 bg-stone-900/45"
        style={{ height: `${topPct}%` }}
      />
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 bg-stone-900/45"
        style={{ height: `${bottomPct}%` }}
      />
      <div
        className="pointer-events-none absolute left-0 bg-stone-900/45"
        style={{
          top: `${topPct}%`,
          height: `${heightPct}%`,
          width: `${leftPct}%`,
        }}
      />
      <div
        className="pointer-events-none absolute right-0 bg-stone-900/45"
        style={{
          top: `${topPct}%`,
          height: `${heightPct}%`,
          width: `${rightPct}%`,
        }}
      />

      {/* Active Crop Selection Box */}
      <div
        onPointerDown={(e) => beginDrag(e, 'move')}
        onPointerMove={handleMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="absolute cursor-move border-2 border-brand shadow-[0_0_0_1px_rgba(255,255,255,0.65)]"
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: `${widthPct}%`,
          height: `${heightPct}%`,
        }}
      >
        {/* Subtle rule-of-thirds guides while dragging */}
        {activeMode && (
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute top-0 bottom-0 left-1/3 border-l border-white/50" />
            <div className="absolute top-0 bottom-0 left-2/3 border-l border-white/50" />
            <div className="absolute left-0 right-0 top-1/3 border-t border-white/50" />
            <div className="absolute left-0 right-0 top-2/3 border-t border-white/50" />
          </div>
        )}

        {/* Small dimensions badge */}
        <div className="pointer-events-none absolute top-1.5 right-1.5 rounded bg-stone-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums backdrop-blur-[1px]">
          {cropWPts} × {cropHPts} pt
        </div>

        {/* 4 Corner Handles */}
        {(
          [
            { mode: 'nw' as DragMode, pos: '-top-2 -left-2 cursor-nwse-resize' },
            { mode: 'ne' as DragMode, pos: '-top-2 -right-2 cursor-nesw-resize' },
            { mode: 'sw' as DragMode, pos: '-bottom-2 -left-2 cursor-nesw-resize' },
            { mode: 'se' as DragMode, pos: '-bottom-2 -right-2 cursor-nwse-resize' },
          ]
        ).map((h) => (
          <div
            key={h.mode}
            onPointerDown={(e) => beginDrag(e, h.mode)}
            onPointerMove={handleMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={`absolute h-4 w-4 rounded-sm border-2 border-brand bg-white shadow-sm ${h.pos}`}
          />
        ))}

        {/* 4 Edge Handles */}
        <div
          onPointerDown={(e) => beginDrag(e, 'n')}
          onPointerMove={handleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute -top-2 left-1/2 flex h-4 w-10 -translate-x-1/2 cursor-ns-resize items-center justify-center"
        >
          <span className="h-1.5 w-7 rounded-full border border-white bg-brand shadow-xs" />
        </div>
        <div
          onPointerDown={(e) => beginDrag(e, 's')}
          onPointerMove={handleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute -bottom-2 left-1/2 flex h-4 w-10 -translate-x-1/2 cursor-ns-resize items-center justify-center"
        >
          <span className="h-1.5 w-7 rounded-full border border-white bg-brand shadow-xs" />
        </div>
        <div
          onPointerDown={(e) => beginDrag(e, 'w')}
          onPointerMove={handleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute top-1/2 -left-2 flex h-10 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center"
        >
          <span className="h-7 w-1.5 rounded-full border border-white bg-brand shadow-xs" />
        </div>
        <div
          onPointerDown={(e) => beginDrag(e, 'e')}
          onPointerMove={handleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute top-1/2 -right-2 flex h-10 w-4 -translate-y-1/2 cursor-ew-resize items-center justify-center"
        >
          <span className="h-7 w-1.5 rounded-full border border-white bg-brand shadow-xs" />
        </div>
      </div>
    </div>
  );
}
