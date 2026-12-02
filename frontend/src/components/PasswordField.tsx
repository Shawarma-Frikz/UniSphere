import { forwardRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface PasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  labelAction?: React.ReactNode;
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField({ id, label, error, hint, labelAction, className = '', ...rest }, ref) {
    const [visible, setVisible] = useState(false);
    const errorId = error ? `${id}-error` : undefined;
    const hintId = hint ? `${id}-hint` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label
            htmlFor={id}
            className="font-technical text-[11px] font-medium tracking-[0.1em] text-white/75 uppercase"
          >
            {label}
          </label>
          {labelAction}
        </div>

        <div className="relative flex items-center">
          <input
            ref={ref}
            id={id}
            type={visible ? 'text' : 'password'}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={`min-h-11 w-full rounded-xl border bg-white/8 pr-12 pl-3.5 text-sm text-white placeholder:text-white/40 transition-colors focus:outline-none ${
              error
                ? 'border-[#f0836d]/75 focus:border-[#f0836d]'
                : 'border-white/18 focus:border-white/55'
            } ${className}`.trim()}
            {...rest}
          />
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            aria-pressed={visible}
            className="absolute right-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          >
            {visible ? (
              <EyeOff aria-hidden="true" className="h-4 w-4" />
            ) : (
              <Eye aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>

        {hint ? (
          <p id={hintId} className="mt-1.5 text-xs text-white/55">
            {hint}
          </p>
        ) : null}

        {error ? (
          <p id={errorId} role="alert" className="mt-1.5 text-xs text-[#ffb4a4]">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
