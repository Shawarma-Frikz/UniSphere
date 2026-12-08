import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import campusHeroUrl from '../assets/campus-hero.jpg';
import { ROUTES } from '../app/routes';
import { BrandMark } from '../components/BrandMark';
import { ThemeToggle } from '../components/ThemeToggle';

export interface AuthLayoutProps {
  eyebrow: string;
  title: string;
  description: string;
  asideFooter?: ReactNode;
  children: ReactNode;
}

export function AuthLayout({
  eyebrow,
  title,
  description,
  asideFooter,
  children,
}: AuthLayoutProps) {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(motionPreference.matches);
    motionPreference.addEventListener('change', updatePreference);
    return () => motionPreference.removeEventListener('change', updatePreference);
  }, []);

  return (
    <div className="min-h-screen px-3 py-3 text-(--text-primary) sm:px-5 sm:py-5 lg:px-7 lg:py-6">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <main id="main-content" className="mx-auto max-w-[1360px]">
        <div className="hero-frame animate-frame-settle flex min-h-[calc(100vh-2rem)] flex-col justify-between rounded-[24px] lg:min-h-[calc(100vh-3rem)] lg:rounded-[30px]">
          <video
            aria-hidden="true"
            autoPlay={!prefersReducedMotion}
            muted
            loop
            playsInline
            preload="metadata"
            poster={campusHeroUrl}
            className="auth-background-video"
          >
            <source src="/videos/welcome-to-cambridge.mp4" type="video/mp4" />
          </video>
          <div aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0" />

          <header className="relative z-20 flex flex-wrap items-center justify-between gap-4 px-5 pt-5 sm:px-9 sm:pt-7">
            <Link to={ROUTES.home} className="rounded-xl">
              <div className="auth-brand">
                <BrandMark subtitle="Identity & Access" />
              </div>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <ThemeToggle />
              <Link
                to={ROUTES.home}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/22 bg-white/8 px-3.5 py-2 text-xs font-medium text-white/90 backdrop-blur-md transition-colors hover:bg-white/16 hover:text-white"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Back to UniSphere</span>
              </Link>
            </div>
          </header>

          <div className="relative z-20 grid flex-1 grid-cols-1 items-center gap-10 px-5 py-10 sm:px-9 lg:grid-cols-12 lg:gap-12">
            <div className="auth-copy animate-hero-rise lg:col-span-6">
              <p className="font-technical text-[11px] tracking-[0.14em] text-(--accent-mist) uppercase">
                {eyebrow}
              </p>
              <h1 className="font-display mt-3 max-w-[540px] text-[clamp(2.3rem,5vw,4.1rem)] leading-[1.02] font-light tracking-[-0.03em] text-white">
                {title}
              </h1>
              <p className="mt-4 max-w-[460px] text-[15px] leading-relaxed text-white/78 sm:text-[16px]">
                {description}
              </p>
              {asideFooter ? <div className="mt-7">{asideFooter}</div> : null}
            </div>

            <div className="lg:col-span-6 lg:flex lg:justify-end">
              <section
                aria-label="Authentication form"
                className="glass-panel animate-hero-rise w-full max-w-[460px] rounded-2xl p-6 sm:p-8"
              >
                {children}
              </section>
            </div>
          </div>

          <footer className="auth-footer relative z-20 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 px-5 py-4 text-xs text-white/55 sm:px-9">
            <span className="font-technical tracking-[0.06em] uppercase">
              UniSphere · Role-Aware Authentication
            </span>
            <span className="font-technical tracking-[0.06em] uppercase">
              HTTP-Only Refresh Sessions
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
