'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppLocale, getDictionary, TranslationDictionary } from '@fasohack/i18n';
import { AuthUserProfile, PlatformPublicStatus } from '@fasohack/shared';
import { getStoredLocale, sdk, setStoredLocale } from '../sdk';

interface AppContextValue {
  locale: AppLocale;
  dict: TranslationDictionary;
  setLocale: (next: AppLocale) => void;
  user: AuthUserProfile | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  platformStatus: PlatformPublicStatus | null;
  isOnline: boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>('fr');
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [platformStatus, setPlatformStatus] = useState<PlatformPublicStatus | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const refreshUser = useCallback(async () => {
    setAuthLoading(true);
    try {
      const me = await sdk.auth.me();
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    setLocaleState(getStoredLocale());
    void refreshUser();
    void sdk.admin
      .getPublicPlatformStatus()
      .then((status) => setPlatformStatus(status))
      .catch(() => null);

    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => null);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshUser]);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    setStoredLocale(next);
  }, []);

  const logout = useCallback(async () => {
    try {
      await sdk.auth.logout();
    } finally {
      setUser(null);
      // RG64 : Purge stricte du cache navigateur à la déconnexion
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_ALL_CACHES' });
      }
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        locale,
        dict: getDictionary(locale),
        setLocale,
        user,
        authLoading,
        refreshUser,
        logout,
        platformStatus,
        isOnline,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp doit être utilisé à l’intérieur de AppProvider');
  }
  return ctx;
}
