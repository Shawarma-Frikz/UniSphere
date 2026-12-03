import type { ReactNode } from 'react';

export type StatusTone = 'teal' | 'clay' | 'brass' | 'neutral';

export interface StatusBadgeProps {
  tone?: StatusTone;
  label: string;
  icon?: ReactNode;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  teal: 'border-[#176b68]/30 bg-[#dce9e2] text-[#174f4d]',
  clay: 'border-[#b85b40]/30 bg-[#f1dfd5] text-[#803d2a]',
  brass: 'border-[#bd984f]/40 bg-[#f5edda] text-[#6b501a]',
  neutral: 'border-[#d8d3c7] bg-[#fffdf7] text-[#4b5c60]',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  teal: 'bg-[#176b68]',
  clay: 'bg-[#b85b40]',
  brass: 'bg-[#8b6a24]',
  neutral: 'bg-[#687579]',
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
