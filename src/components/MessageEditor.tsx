import { useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  CUSTOMER_NAME_PLACEHOLDER,
  MAX_MESSAGE_LENGTH,
  MAX_SECOND_LINE_LENGTH,
  MESSAGE_PRESETS,
} from '../constants';
import type { BannerStyleOptions, MessageLanguage, PresetId } from '../types';

interface MessageEditorProps {
  options: BannerStyleOptions;
  isDefault: boolean;
  onChange: (patch: Partial<BannerStyleOptions>) => void;
  onReset: () => void;
}

const LANGUAGES: Array<{ id: MessageLanguage; label: string; hint: string }> = [
  { id: 'en', label: 'English', hint: 'Ready messages in English' },
  { id: 'hi', label: 'हिंदी', hint: 'तैयार संदेश हिंदी में' },
  { id: 'en-hi', label: 'English + हिंदी', hint: 'Bilingual English & Hindi messages' },
];

export function MessageEditor({ options, isDefault, onChange, onReset }: MessageEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hasPlaceholder =
    options.message.includes(CUSTOMER_NAME_PLACEHOLDER) ||
    options.secondLine.includes(CUSTOMER_NAME_PLACEHOLDER);

  const activeLangMeta = LANGUAGES.find((l) => l.id === options.language) ?? LANGUAGES[0];

  const handleLanguageChange = (lang: MessageLanguage) => {
    const presetToApply =
      options.presetId === 'custom'
        ? MESSAGE_PRESETS[0]
        : MESSAGE_PRESETS.find((p) => p.id === options.presetId) ?? MESSAGE_PRESETS[0];

    const localized = presetToApply.content[lang];
    onChange({
      language: lang,
      presetId: presetToApply.id,
      message: localized.message,
      secondLine: localized.secondLine,
    });
  };

  const handlePresetClick = (presetId: Exclude<PresetId, 'custom'>) => {
    const preset = MESSAGE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const localized = preset.content[options.language];
    onChange({
      presetId,
      message: localized.message,
      secondLine: localized.secondLine,
    });
  };

  const insertPlaceholder = () => {
    const el = textareaRef.current;
    if (!el) {
      onChange({
        presetId: 'custom',
        message: `${options.message}${options.message.endsWith('\n') || !options.message ? '' : ' '}${CUSTOMER_NAME_PLACEHOLDER}`.slice(
          0,
          MAX_MESSAGE_LENGTH
        ),
      });
      return;
    }
    const start = el.selectionStart ?? options.message.length;
    const end = el.selectionEnd ?? options.message.length;
    const next =
      `${options.message.slice(0, start)}${CUSTOMER_NAME_PLACEHOLDER}${options.message.slice(end)}`.slice(
        0,
        MAX_MESSAGE_LENGTH
      );
    onChange({ presetId: 'custom', message: next });
    requestAnimationFrame(() => {
      el.focus();
      const caret = Math.min(next.length, start + CUSTOMER_NAME_PLACEHOLDER.length);
      el.setSelectionRange(caret, caret);
    });
  };

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-stone-900">Thank You Message</h2>
          <p className="text-xs text-stone-500">Saved automatically in your browser</p>
        </div>

        <button
          type="button"
          onClick={onReset}
          disabled={isDefault}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-stone-50 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to Default
        </button>
      </div>

      {/* Language selector */}
      <div className="mb-4">
        <label className="mb-1.5 block text-xs font-semibold text-stone-700">Language</label>
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGES.map((lang) => {
            const active = options.language === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => handleLanguageChange(lang.id)}
                className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-stone-200 bg-stone-50/50 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] text-stone-400">{activeLangMeta.hint}</p>
      </div>

      {/* Ready message presets */}
      <div className="mb-4">
        <label className="mb-1.5 block text-xs font-semibold text-stone-700">
          Start from a ready message
        </label>
        <div className="flex flex-wrap gap-1.5">
          {MESSAGE_PRESETS.map((preset) => {
            const active = options.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetClick(preset.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:bg-stone-50 hover:text-stone-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Message Textarea */}
      <div className="mb-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="ecom-mitra-message" className="text-xs font-semibold text-stone-700">
            Message
          </label>
          <span className="text-[11px] tabular-nums text-stone-400">
            {options.message.length}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>

        <textarea
          id="ecom-mitra-message"
          ref={textareaRef}
          value={options.message}
          maxLength={MAX_MESSAGE_LENGTH}
          onChange={(e) => onChange({ presetId: 'custom', message: e.target.value })}
          rows={5}
          placeholder="Write your personalized thank you message..."
          className="w-full resize-y rounded-xl border border-stone-200 bg-stone-50/50 px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
        />

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Use</span>
            <button
              type="button"
              onClick={insertPlaceholder}
              title="Click to insert placeholder at cursor"
              className="rounded-md border border-brand-border bg-brand-soft px-1.5 py-0.5 font-mono text-[11px] font-medium text-brand transition hover:bg-rose-100"
            >
              {CUSTOMER_NAME_PLACEHOLDER}
            </button>
            <span>for each customer&apos;s name</span>
          </div>

          {!hasPlaceholder && (
            <span className="text-[11px] font-medium text-amber-700">
              No name placeholder found
            </span>
          )}
        </div>
      </div>

      {/* Optional Second Line */}
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="ecom-mitra-second-line" className="text-xs font-semibold text-stone-700">
            Second line <span className="font-normal text-stone-400">(optional)</span>
          </label>
          <span className="text-[11px] tabular-nums text-stone-400">
            {options.secondLine.length}/{MAX_SECOND_LINE_LENGTH}
          </span>
        </div>

        <input
          id="ecom-mitra-second-line"
          type="text"
          value={options.secondLine}
          maxLength={MAX_SECOND_LINE_LENGTH}
          onChange={(e) => onChange({ secondLine: e.target.value })}
          placeholder="Your positive review helps our small business grow!"
          className="w-full rounded-xl border border-stone-200 bg-stone-50/50 px-3.5 py-2 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
        />
      </div>
    </section>
  );
}
