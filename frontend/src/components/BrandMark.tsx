import logoUrl from '../assets/unisphere-logo.jpg';

export interface BrandMarkProps {
  subtitle?: string;
  tone?: 'light' | 'dark';
  compact?: boolean;
}

export function BrandMark({
  subtitle,
  tone = 'light',
  compact = false,
}: BrandMarkProps) {
  const textTone = tone === 'dark' ? 'text-[#17272c]' : 'text-white';
  const subtitleTone = tone === 'dark' ? 'text-[#687579]' : 'text-white/60';
  const logoBorderTone = tone === 'dark' ? 'border-[#d8d3c7]' : 'border-white/25';

  return (
    <div className={`inline-flex items-center gap-3 ${compact ? 'justify-center' : ''}`}>
      <img
        src={logoUrl}
        alt=""
        width={38}
        height={38}
        className={`h-9 w-9 shrink-0 rounded-xl border object-cover shadow-md ${logoBorderTone}`}
      />
      {!compact ? (
        <span className="flex flex-col leading-tight">
          <span
            className={`font-display text-[15px] font-semibold tracking-[-0.02em] ${textTone}`}
          >
            UniSphere
          </span>
          {subtitle ? (
            <span
              className={`font-technical text-[10px] tracking-[0.08em] uppercase ${subtitleTone}`}
            >
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
