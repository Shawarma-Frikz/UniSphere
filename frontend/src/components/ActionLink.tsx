import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type ActionVariant = 'primary' | 'secondary' | 'ghost';

const VARIANT_CLASSES: Record<ActionVariant, string> = {
  primary:
    'border border-white bg-white text-[#081217] hover:bg-[#e5eff2] hover:border-[#e5eff2] shadow-sm',
  secondary:
    'border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/18 hover:border-white/45',
  ghost:
    'border border-transparent bg-transparent text-white/80 hover:text-white hover:bg-white/10',
};

export interface ActionLinkProps {
  to: string;
  variant?: ActionVariant;
  children: ReactNode;
  className?: string;
}

export function ActionLink({
  to,
  variant = 'primary',
  children,
  className = '',
}: ActionLinkProps) {
  return (
    <Link
      to={to}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-150 ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
    </Link>
  );
}
