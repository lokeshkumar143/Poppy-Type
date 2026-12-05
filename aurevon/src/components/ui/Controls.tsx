import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export function SliderField({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-[11px] text-[#CFCFC9]">
        <span>{label}</span>
        <span className="text-[#8C8C88]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-white cursor-pointer"
      />
    </label>
  );
}

export function ColorWell({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-[10px] text-[#8C8C88]">
      <span>{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-8 rounded-lg bg-transparent border border-[#2E2E2C] cursor-pointer"
      />
    </label>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="p-3.5 rounded-xl bg-[#2A1A18] border border-[#C83A30] text-xs font-mono-ui text-[#FFD6D2] flex items-start justify-between gap-3"
    >
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="text-[#FFD6D2] hover:text-white shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#262624] bg-[#161615] p-10 text-center max-w-lg mx-auto">
      <h2 className="font-playfair text-2xl text-white mb-2">{title}</h2>
      <p className="text-xs font-mono-ui text-[#8C8C88] mb-6 leading-relaxed">{description}</p>
      {action}
    </div>
  );
}

export function ExportProgressBar({
  current,
  total,
  onCancel,
}: {
  current: number;
  total: number;
  onCancel?: () => void;
}) {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  return (
    <div className="space-y-2 p-3 rounded-xl bg-[#111110] border border-[#262624]">
      <div className="flex justify-between text-[11px] text-[#CFCFC9]">
        <span>Rendering frame {current} of {total}</span>
        <span>{pct}%</span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-[#262624] overflow-hidden">
        <div
          className="h-full bg-white transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="w-full py-1.5 rounded-full border border-[#3A2828] text-[11px] text-[#E5989B] hover:border-[#E5989B]"
        >
          Cancel export
        </button>
      )}
    </div>
  );
}

export function LoadingSpinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2" role="status" aria-live="polite">
      <div className="w-6 h-6 rounded-full border-2 border-white/25 border-t-white animate-spin" />
      {label && <span className="text-[11px] text-[#BDBDBD]">{label}</span>}
    </div>
  );
}
