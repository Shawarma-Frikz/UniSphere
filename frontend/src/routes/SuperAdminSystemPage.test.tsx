import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../app/AuthContext';
import * as authApi from '../lib/authApi';
import * as publicApi from '../lib/publicApi';
import * as superAdminApi from '../lib/superAdminApi';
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
        permissions: [],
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
  });

  it('displays safe runtime status and metrics while reporting the missing system-configuration write API without secrets', async () => {
    renderSystemPage();

    expect(
      await screen.findByText(
        'Global system-configuration write API not implemented',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('UniSphere')).toBeInTheDocument();
    expect(await screen.findByText('http.server.requests')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/BEGIN RSA|sk_live|jwt_secret/i);
  });
});
