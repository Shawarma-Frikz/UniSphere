import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type ActionVariant = 'primary' | 'secondary' | 'light' | 'ghost';

const VARIANT_CLASSES: Record<ActionVariant, string> = {
  primary:
    'border border-[#176b68] bg-[#176b68] text-white hover:bg-[#125956] hover:border-[#125956] shadow-sm',
  secondary:
    'border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/18 hover:border-white/45',
  light:
    'border border-[#d8d3c7] bg-[#fffdf7] text-[#17272c] shadow-sm hover:bg-[#f3f0e7]',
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
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-all duration-150 ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
    </Link>
  );
}
