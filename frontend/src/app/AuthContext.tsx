import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { registerAuthInterceptors } from '../lib/apiClient';
import { logoutAuthSession, refreshAuthSession } from '../lib/authApi';
import type { CurrentUserResponse, TokenResponse } from '../types/api';

const SESSION_HINT_KEY = 'unisphere_session_active';

function hasSessionHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setSessionHint(active: boolean) {
  try {
    if (typeof window === 'undefined') return;
    if (active) {
      window.sessionStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage unavailability in restricted browser contexts.
  }
}

export interface AuthContextValue {
  user: CurrentUserResponse | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  applyTokenResponse: (token: TokenResponse) => void;
  updateUser: (user: CurrentUserResponse) => void;
  refreshSession: () => Promise<string | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<CurrentUserResponse | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState<boolean>(() => hasSessionHint());

  const accessTokenRef = useRef<string | null>(null);
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    setAccessToken(null);
    setUser(null);
    setSessionHint(false);
  }, []);

  const applyTokenResponse = useCallback((token: TokenResponse) => {
    accessTokenRef.current = token.accessToken;
    setAccessToken(token.accessToken);
    setUser(token.user);
    setSessionHint(true);
  }, []);

  const updateUser = useCallback((nextUser: CurrentUserResponse) => {
    setUser(nextUser);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const pending = refreshAuthSession()
      .then((token) => {
        applyTokenResponse(token);
        return token.accessToken;
      })
      .catch(() => {
        clearSession();
        return null;
      })
      .finally(() => {
        refreshInFlightRef.current = null;
      });

    refreshInFlightRef.current = pending;
    return pending;
  }, [applyTokenResponse, clearSession]);

  const logout = useCallback(async () => {
    try {
      await logoutAuthSession();
    } catch {
      // Clear local session state even if the cookie/session was already invalidated.
    } finally {
      clearSession();
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'public',
      });
    }
  }, [clearSession, queryClient]);

  useEffect(() => {
    registerAuthInterceptors({
      getAccessToken: () => accessTokenRef.current,
      refreshAccessToken: refreshSession,
    });
  }, [refreshSession]);

  useEffect(() => {
    if (!hasSessionHint()) {
      setIsRestoring(false);
      return;
    }

    let cancelled = false;
    void refreshSession().finally(() => {
      if (!cancelled) {
        setIsRestoring(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [refreshSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isRestoring,
      applyTokenResponse,
      updateUser,
      refreshSession,
      logout,
    }),
    [accessToken, applyTokenResponse, isRestoring, logout, refreshSession, updateUser, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
