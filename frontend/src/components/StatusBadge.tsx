import type { ReactNode } from 'react';

export type StatusTone = 'teal' | 'clay' | 'brass' | 'neutral';

export interface StatusBadgeProps {
  tone?: StatusTone;
  label: string;
  icon?: ReactNode;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  teal: 'border-[#84c5d2]/35 bg-[#123842]/75 text-[#b6e8f2]',
  clay: 'border-[#f0836d]/40 bg-[#401a16]/75 text-[#ffd2c8]',
  brass: 'border-[#e6ac57]/40 bg-[#3a2a12]/75 text-[#f7d89f]',
  neutral: 'border-white/20 bg-white/10 text-white/85',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  teal: 'bg-[#84c5d2]',
  clay: 'bg-[#f0836d]',
  brass: 'bg-[#e6ac57]',
  neutral: 'bg-white/65',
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
