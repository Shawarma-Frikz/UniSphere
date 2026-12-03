import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../lib/authApi';
import { AcceptInvitationPage } from './AcceptInvitationPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    completeStaffInvitation: vi.fn(),
  };
});

function renderInvitationPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[
          '/accept-invitation?email=professor%40unisphere.edu',
        ]}
      >
        <AcceptInvitationPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AcceptInvitationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authApi.completeStaffInvitation).mockResolvedValue();
  });

  it('sets the invited staff password and confirms activation', async () => {
    const user = userEvent.setup();
    renderInvitationPage();

    expect(screen.getByLabelText('Email address')).toHaveValue(
      'professor@unisphere.edu',
    );
    await user.type(screen.getByLabelText('Invitation code'), '123456');
    await user.type(
      screen.getByLabelText('Create password'),
      'Strong!Passphrase-2026',
    );
    await user.type(
      screen.getByLabelText('Confirm password'),
      'Strong!Passphrase-2026',
    );
    await user.click(
      screen.getByRole('button', { name: /set password and activate/i }),
    );

    await waitFor(() => {
      expect(authApi.completeStaffInvitation).toHaveBeenCalledWith(
        {
          email: 'professor@unisphere.edu',
          code: '123456',
          newPassword: 'Strong!Passphrase-2026',
        },
        expect.anything(),
      );
    });
    expect(
      await screen.findByRole('heading', {
        name: 'Your staff account is ready',
      }),
    ).toBeInTheDocument();
  });
});
