import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import * as superAdminApi from '../lib/superAdminApi';
import * as systemSettingsApi from '../lib/systemSettingsApi';
import { SuperAdminSystemPage } from './SuperAdminSystemPage';

vi.mock('../lib/authApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/authApi')>(
    '../lib/authApi',
  );
  return {
    ...actual,
    refreshAuthSession: vi.fn(),
    logoutAuthSession: vi.fn(),
  };
});

vi.mock('../lib/publicApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/publicApi')>(
    '../lib/publicApi',
  );
  return {
    ...actual,
    fetchFoundationStatus: vi.fn(),
  };
});

vi.mock('../lib/superAdminApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/superAdminApi')>(
    '../lib/superAdminApi',
  );
  return {
    ...actual,
    fetchActuatorMetricNames: vi.fn(),
  };
});

vi.mock('../lib/systemSettingsApi', async () => {
  const actual = await vi.importActual<
    typeof import('../lib/systemSettingsApi')
  >('../lib/systemSettingsApi');
  return {
    ...actual,
    fetchAdminSystemSettings: vi.fn(),
    updateAdminSystemSettings: vi.fn(),
  };
});

function renderSystemPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/super-admin/system']}>
          <SuperAdminSystemPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('SuperAdminSystemPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.setItem('unisphere_session_active', '1');
    vi.mocked(authApi.refreshAuthSession).mockResolvedValue({
      accessToken: 'tok-sa',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: 'sa-1',
        email: 'root@unisphere.edu',
        displayName: 'Root Admin',
        status: 'ACTIVE',
        emailVerifiedAt: '2026-12-01T08:00:00Z',
        roles: ['SUPER_ADMIN'],
        permissions: ['SYSTEM_CONFIGURATION_MANAGE'],
      },
    });
    vi.mocked(publicApi.fetchFoundationStatus).mockResolvedValue({
      application: 'UniSphere',
      status: 'UP',
      latencyMs: 12,
    });
    vi.mocked(superAdminApi.fetchActuatorMetricNames).mockResolvedValue({
      names: ['http.server.requests', 'jvm.memory.used'],
    });
    vi.mocked(systemSettingsApi.fetchAdminSystemSettings).mockResolvedValue({
      studentRegistrationEnabled: true,
      maintenanceMode: false,
      maintenanceMessage: 'UniSphere is temporarily unavailable.',
      updatedAt: '2026-12-01T08:00:00Z',
    });
    vi.mocked(systemSettingsApi.updateAdminSystemSettings).mockImplementation(
      async (settings) => ({
        ...settings,
        updatedAt: '2026-12-01T08:30:00Z',
      }),
    );
  });

  it('displays editable settings and safe runtime metrics without secrets', async () => {
    renderSystemPage();

    expect(
      await screen.findByRole('checkbox', {
        name: /allow student registration/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /enable maintenance mode/i }),
    ).not.toBeChecked();
    expect(await screen.findByText('http.server.requests')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/BEGIN RSA|sk_live|jwt_secret/i);
  });

  it('saves settings and applies the response to the public settings query', async () => {
    const user = userEvent.setup();
    renderSystemPage();

    await user.click(
      await screen.findByRole('checkbox', {
        name: /enable maintenance mode/i,
      }),
    );
    const maintenanceNotice = screen.getByRole('textbox', {
      name: /maintenance notice shown to users/i,
    });
    await user.clear(maintenanceNotice);
    await user.type(
      maintenanceNotice,
      'Planned maintenance in progress.',
    );
    await user.click(screen.getByRole('button', { name: 'Save system settings' }));

    expect(systemSettingsApi.updateAdminSystemSettings).toHaveBeenCalledWith(
      {
        studentRegistrationEnabled: true,
        maintenanceMode: true,
        maintenanceMessage: 'Planned maintenance in progress.',
      },
      expect.anything(),
    );
    expect(
      await screen.findByText('System settings saved and applied.'),
    ).toBeInTheDocument();
  });
});
