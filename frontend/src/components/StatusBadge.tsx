import type { ReactNode } from 'react';

export type StatusTone = 'teal' | 'clay' | 'brass' | 'neutral';

export interface StatusBadgeProps {
  tone?: StatusTone;
  label: string;
  icon?: ReactNode;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  teal: 'border-[#72c6b4]/35 bg-[#0f2b27]/85 text-[#d4f7ef]',
  clay: 'border-[#f0836d]/35 bg-[#361613]/80 text-[#ffd7ce]',
  brass: 'border-[#e3b56c]/35 bg-[#2a2112]/80 text-[#fae2b4]',
  neutral: 'border-white/15 bg-white/6 text-white/80',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  teal: 'bg-[#72c6b4]',
  clay: 'bg-[#f0836d]',
  brass: 'bg-[#e3b56c]',
  neutral: 'bg-[#9aafb7]',
};

export function StatusBadge({ tone = 'neutral', label, icon }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-technical text-[11px] font-medium tracking-[0.06em] uppercase backdrop-blur-md ${TONE_CLASSES[tone]}`}
    >
      {icon ? (
        <span aria-hidden="true" className="inline-flex items-center">
          {icon}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${DOT_CLASSES[tone]}`}
        />
      )}
      <span>{label}</span>
    </span>
  );
}
