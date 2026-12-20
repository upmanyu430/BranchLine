import { useCallback, useEffect, useState } from 'react';
import type { AppSettings } from '../types/github';
import { setSessionTokenHeader } from '../lib/githubApi';

const SETTINGS_STORAGE_KEY = 'branchline:settings:v1';
const TOKEN_STORAGE_KEY = 'branchline:token:v1';

const DEFAULT_SETTINGS: AppSettings = {
  autoRefreshSec: 0,
  notificationsEnabled: false,
  rememberToken: false,
};

function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    const validInterval = [0, 60, 300, 900].includes(Number(parsed?.autoRefreshSec))
      ? (Number(parsed.autoRefreshSec) as AppSettings['autoRefreshSec'])
      : 0;
    return {
      autoRefreshSec: validInterval,
      notificationsEnabled: Boolean(parsed?.notificationsEnabled),
      rememberToken: Boolean(parsed?.rememberToken),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadRememberedToken(remember: boolean): string {
  if (typeof window === 'undefined' || !remember) return '';
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [sessionToken, setSessionTokenState] = useState<string>(() =>
    loadRememberedToken(loadSettings().rememberToken),
  );

  useEffect(() => {
    setSessionTokenHeader(sessionToken);
  }, [sessionToken]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
      if (settings.rememberToken && sessionToken) {
        localStorage.setItem(TOKEN_STORAGE_KEY, sessionToken);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Storage may be blocked in strict privacy modes.
    }
  }, [settings, sessionToken]);

  const setAutoRefreshSec = useCallback((autoRefreshSec: AppSettings['autoRefreshSec']) => {
    setSettings((prev) => ({ ...prev, autoRefreshSec }));
  }, []);

  const setNotificationsEnabled = useCallback((notificationsEnabled: boolean) => {
    setSettings((prev) => ({ ...prev, notificationsEnabled }));
  }, []);

  const setRememberToken = useCallback((rememberToken: boolean) => {
    setSettings((prev) => ({ ...prev, rememberToken }));
    if (!rememberToken) {
      try {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      } catch {
        // Storage may be blocked in strict privacy modes.
      }
    }
  }, []);

  const setSessionToken = useCallback((token: string) => {
    const trimmed = token.trim();
    setSessionTokenHeader(trimmed);
    setSessionTokenState(trimmed);
  }, []);

  const clearSessionToken = useCallback(() => {
    setSessionTokenHeader('');
    setSessionTokenState('');
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Storage may be blocked in strict privacy modes.
    }
  }, []);
  return {
    settings,
    sessionToken,
    setAutoRefreshSec,
    setNotificationsEnabled,
    setRememberToken,
    setSessionToken,
    clearSessionToken,
  };
}
