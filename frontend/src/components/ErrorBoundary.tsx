import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Home, RefreshCw, ShieldAlert } from 'lucide-react';
import campusHeroUrl from '../assets/campus-hero.jpg';
import { BrandMark } from './BrandMark';
import { StatusBadge } from './StatusBadge';

export interface ErrorFallbackViewProps {
  onRetry?: () => void;
}

export function ErrorFallbackView({ onRetry }: ErrorFallbackViewProps) {
  return (
    <div className="min-h-screen px-3 py-3 text-[var(--text-primary)] sm:px-5 sm:py-5 lg:px-7 lg:py-6">
      <main className="mx-auto max-w-[1360px]">
        <div className="hero-frame flex min-h-[calc(100vh-2rem)] flex-col justify-between rounded-[24px] lg:min-h-[calc(100vh-3rem)] lg:rounded-[30px]">
          <img
            src={campusHeroUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          />
          <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0" />

          <header className="relative z-20 flex items-center justify-between px-5 pt-5 sm:px-9 sm:pt-7">
            <a href="/" className="rounded-xl">
              <BrandMark subtitle="Recovery" />
            </a>
          </header>

          <div className="relative z-20 mx-auto my-auto w-full max-w-[520px] px-5 py-12">
            <section
              role="alert"
              aria-labelledby="global-error-heading"
              className="glass-panel rounded-2xl p-6 sm:p-8"
            >
              <StatusBadge
                tone="clay"
                label="Unexpected error"
                icon={<ShieldAlert className="h-3.5 w-3.5" />}
              />

              <h1
                id="global-error-heading"
                className="font-display mt-4 text-2xl font-medium tracking-[-0.02em] text-white sm:text-3xl"
              >
                Something went wrong on this page.
              </h1>

              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                An unexpected client issue interrupted this view. No account
                details are shown here. Try reloading the view or return to the
                UniSphere home page.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    if (onRetry) {
                      onRetry();
                    } else if (typeof window !== 'undefined') {
                      window.location.reload();
                    }
                  }}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#081217] shadow-sm transition-colors hover:bg-[#e5eff2]"
                >
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  <span>Try again</span>
                </button>

                <a
                  href="/"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/18"
                >
                  <Home aria-hidden="true" className="h-4 w-4" />
                  <span>Return to UniSphere</span>
                </a>
              </div>
            </section>
          </div>

          <footer className="relative z-20 border-t border-white/12 px-5 py-4 text-xs text-white/55 sm:px-9">
            <span className="font-technical tracking-[0.06em] uppercase">
              UniSphere · Safe Error Recovery
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally avoid logging sensitive state or rendering raw stack traces to the UI.
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return <ErrorFallbackView onRetry={this.handleRetry} />;
    }
    return this.props.children;
  }
}
