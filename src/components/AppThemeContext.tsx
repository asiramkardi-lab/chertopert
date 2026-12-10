/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * AppThemeContext: Global Light / Dark application color mode controller.
 * Synchronizes Tailwind v4 `.dark` class on <html> and persists preference cleanly.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppColorMode = 'dark' | 'light';

export const APP_COLOR_MODE_STORAGE_KEY = 'fei_app_color_mode_v1';

interface AppThemeContextValue {
  colorMode: AppColorMode;
  isDark: boolean;
  setColorMode: (mode: AppColorMode) => void;
  toggleColorMode: () => void;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function loadSavedAppColorMode(): AppColorMode {
  if (typeof window === 'undefined' || !window.localStorage) return 'dark';
  try {
    const raw = window.localStorage.getItem(APP_COLOR_MODE_STORAGE_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyColorModeToDocument(mode: AppColorMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
  }
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
}

export const AppThemeProvider: React.FC<{
  initialMode?: AppColorMode;
  children: React.ReactNode;
}> = ({ initialMode, children }) => {
  const [colorMode, setColorModeState] = useState<AppColorMode>(() => {
    const resolved = initialMode ?? loadSavedAppColorMode();
    applyColorModeToDocument(resolved);
    return resolved;
  });

  useEffect(() => {
    applyColorModeToDocument(colorMode);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(APP_COLOR_MODE_STORAGE_KEY, colorMode);
      } catch {
        // Ignore quota / privacy mode errors
      }
    }
  }, [colorMode]);

  const setColorMode = useCallback((mode: AppColorMode) => {
    setColorModeState(prev => (prev === mode ? prev : mode));
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorModeState(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      colorMode,
      isDark: colorMode === 'dark',
      setColorMode,
      toggleColorMode
    }),
    [colorMode, setColorMode, toggleColorMode]
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
};

export function useOptionalAppTheme(): AppThemeContextValue | null {
  return useContext(AppThemeContext);
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    return {
      colorMode: 'dark',
      isDark: true,
      setColorMode: () => {},
      toggleColorMode: () => {}
    };
  }
  return ctx;
}
