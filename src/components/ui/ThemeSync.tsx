'use client';

import { useEffect } from 'react';
import { useWorkspaceStore } from '@/lib/store';
import { recordThemePreference } from '@/lib/storage/safeStorage';
import {
  initializeAuthoritativeWorkspace,
  syncIfServerRevisionAhead,
} from '@/lib/storage/backendSync';

export function ThemeSync() {
  const theme = useWorkspaceStore((s) => s.theme);
  const fontFamily = useWorkspaceStore((s) => s.appearanceSettings?.fontFamily ?? 'geist');
  const compactMode = useWorkspaceStore((s) => s.appearanceSettings?.compactMode ?? false);

  useEffect(() => {
    recordThemePreference(theme);
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        theme === 'dark' ||
        (theme === 'system' && mediaQuery.matches);

      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.colorScheme = 'light';
      }
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (fontFamily === 'inter') {
      root.dataset.uiFont = 'inter';
      root.style.setProperty('--font-ui', 'var(--font-inter), "Inter", system-ui, sans-serif');
    } else if (fontFamily === 'system') {
      root.dataset.uiFont = 'system';
      root.style.setProperty('--font-ui', 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
    } else {
      root.dataset.uiFont = 'geist';
      root.style.setProperty('--font-ui', 'var(--font-geist-sans), system-ui, sans-serif');
    }
  }, [fontFamily]);

  useEffect(() => {
    const root = document.documentElement;
    if (compactMode) {
      root.dataset.compact = 'true';
    } else {
      delete root.dataset.compact;
    }
  }, [compactMode]);

  useEffect(() => {
    void initializeAuthoritativeWorkspace();
    const syncOnReturn = () => {
      if (document.visibilityState === 'visible') {
        void syncIfServerRevisionAhead();
      }
    };
    window.addEventListener('focus', syncOnReturn);
    document.addEventListener('visibilitychange', syncOnReturn);
    return () => {
      window.removeEventListener('focus', syncOnReturn);
      document.removeEventListener('visibilitychange', syncOnReturn);
    };
  }, []);

  return null;
}
