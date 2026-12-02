import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function ThrowOnce({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error(
      'INTERNAL_DB_FAILURE bearer=secret_token_12345 at stack.ts:42',
    );
  }
  return <p>Healthy workspace content</p>;
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders a non-technical fallback without leaking error messages, stack traces, or tokens, and recovers on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();

    let shouldThrow = true;
    const { rerender } = render(
      <ErrorBoundary>
        <ThrowOnce shouldThrow={shouldThrow} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Something went wrong on this page.',
      }),
    ).toBeInTheDocument();

    const homeLink = screen.getByRole('link', { name: /Return to UniSphere/i });
    expect(homeLink).toHaveAttribute('href', '/');

    expect(document.body.textContent).not.toContain('INTERNAL_DB_FAILURE');
    expect(document.body.textContent).not.toContain('secret_token_12345');
    expect(document.body.textContent).not.toContain('stack.ts:42');

    shouldThrow = false;
    rerender(
      <ErrorBoundary>
        <ThrowOnce shouldThrow={shouldThrow} />
      </ErrorBoundary>,
    );

    await user.click(screen.getByRole('button', { name: /Try again/i }));
    expect(screen.getByText('Healthy workspace content')).toBeInTheDocument();
  });
});
