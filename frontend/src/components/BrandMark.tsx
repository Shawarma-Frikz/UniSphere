import logoUrl from '../assets/unisphere-logo.jpg';

export interface BrandMarkProps {
  subtitle?: string;
}

export function BrandMark({ subtitle }: BrandMarkProps) {
  return (
    <div className="inline-flex items-center gap-3">
      <img
        src={logoUrl}
        alt=""
        width={38}
        height={38}
        className="h-9 w-9 shrink-0 rounded-xl border border-white/25 object-cover shadow-md"
      />
      <span className="flex flex-col leading-tight">
        <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-white">
          UniSphere
        </span>
        {subtitle ? (
          <span className="font-technical text-[10px] tracking-[0.08em] text-white/60 uppercase">
            {subtitle}
          </span>
        ) : null}
      </span>
    </div>
  );
}
