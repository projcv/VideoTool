import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'cartoon_studio_theme';

export function readStoredTheme(): ThemeMode {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function resolveThemeDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

export function applyThemeToDocument(mode: ThemeMode): boolean {
  const isDark = resolveThemeDark(mode);
  document.documentElement.classList.toggle('dark', isDark);
  return isDark;
}

export function useTheme() {
  const [mode, setModeState] = useState<ThemeMode>(() =>
    typeof window === 'undefined' ? 'dark' : readStoredTheme(),
  );
  const [resolvedDark, setResolvedDark] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : resolveThemeDark(readStoredTheme()),
  );

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    setResolvedDark(applyThemeToDocument(next));
  }, []);

  const toggleDark = useCallback(() => {
    setMode(resolvedDark ? 'light' : 'dark');
  }, [resolvedDark, setMode]);

  useEffect(() => {
    setResolvedDark(applyThemeToDocument(mode));
    if (mode !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setResolvedDark(applyThemeToDocument('system'));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  return { mode, resolvedDark, setMode, toggleDark };
}
