import { useQuery } from '@tanstack/react-query';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { normalizeApiError } from '../lib/apiClient';
import {
  fetchPublicSystemSettings,
  systemSettingsQueryKeys,
} from '../lib/systemSettingsApi';

export function SystemRuntimeNotice() {
  const settingsQuery = useQuery({
    queryKey: systemSettingsQueryKeys.public,
    queryFn: ({ signal }) => fetchPublicSystemSettings(signal),
    staleTime: 15_000,
  });

  if (settingsQuery.isError) {
    return (
      <div
        role="status"
        className="border-b border-[#bd984f]/40 bg-[#f5edda] px-4 py-2 text-sm text-[#594616] sm:px-8"
      >
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3">
          <span>
            UniSphere system status could not be checked. Some services may be
            unavailable.
          </span>
          <button
            type="button"
            onClick={() => void settingsQuery.refetch()}
            aria-label={`Retry system status check: ${normalizeApiError(settingsQuery.error).message}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#80601e]/30 px-2 py-1 text-xs font-medium"
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!settingsQuery.data?.maintenanceMode) {
    return null;
  }

  return (
    <div
      role="alert"
      className="border-b border-[#bd984f]/40 bg-[#f5edda] px-4 py-3 text-sm text-[#594616] sm:px-8"
    >
      <div className="mx-auto flex max-w-[1200px] items-start gap-2.5">
        <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{settingsQuery.data.maintenanceMessage}</p>
      </div>
    </div>
  );
}
