"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { MotionConfig } from "framer-motion";
import {
  type AccentPalette,
  CUSTOM_BACKGROUND_ID,
  DEFAULT_DARK_PRESET_ID,
  DEFAULT_LIGHT_PRESET_ID,
  deleteCustomBackground,
  getCustomBackground,
  getPresetById,
  saveCustomBackground,
} from "@/lib/appearance/presets";

export type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  lightBg: string;
  darkBg: string;
  setBackgroundPreset: (targetTheme: Theme, presetId: string) => void;
  customBgUrls: Record<Theme, string | null>;
  customBgNames: Record<Theme, string | null>;
  uploadCustomBackground: (targetTheme: Theme, file: File) => Promise<void>;
  clearCustomBackground: (targetTheme: Theme) => Promise<void>;
  reduceGraphics: boolean;
  setReduceGraphics: (value: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_KEY = "studyforge-theme";
const LIGHT_BG_KEY = "studyforge-bg-light";
const DARK_BG_KEY = "studyforge-bg-dark";
const REDUCE_GRAPHICS_KEY = "studyforge-reduce-graphics";

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function getThemeSnapshot(): Theme {
  const stored = window.localStorage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getThemeServerSnapshot(): Theme {
  return "light";
}

function getLightBgSnapshot(): string {
  return window.localStorage.getItem(LIGHT_BG_KEY) || DEFAULT_LIGHT_PRESET_ID;
}

function getDarkBgSnapshot(): string {
  return window.localStorage.getItem(DARK_BG_KEY) || DEFAULT_DARK_PRESET_ID;
}

function getReduceGraphicsSnapshot(): boolean {
  const stored = window.localStorage.getItem(REDUCE_GRAPHICS_KEY);
  if (stored === "true") return true;
  if (stored === "false") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);

  const mediaDark = window.matchMedia("(prefers-color-scheme: dark)");
  const mediaMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const onMediaDarkChange = () => {
    if (!window.localStorage.getItem(THEME_KEY)) {
      callback();
    }
  };
  const onMediaMotionChange = () => {
    if (!window.localStorage.getItem(REDUCE_GRAPHICS_KEY)) {
      callback();
    }
  };
  const onStorageChange = (e: StorageEvent) => {
    if (
      e.key === THEME_KEY ||
      e.key === LIGHT_BG_KEY ||
      e.key === DARK_BG_KEY ||
      e.key === REDUCE_GRAPHICS_KEY
    ) {
      callback();
    }
  };

  mediaDark.addEventListener("change", onMediaDarkChange);
  mediaMotion.addEventListener("change", onMediaMotionChange);
  window.addEventListener("storage", onStorageChange);

  return () => {
    listeners.delete(callback);
    mediaDark.removeEventListener("change", onMediaDarkChange);
    mediaMotion.removeEventListener("change", onMediaMotionChange);
    window.removeEventListener("storage", onStorageChange);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribe,
    getThemeSnapshot,
    getThemeServerSnapshot
  );
  const lightBg = useSyncExternalStore(
    subscribe,
    getLightBgSnapshot,
    () => DEFAULT_LIGHT_PRESET_ID
  );
  const darkBg = useSyncExternalStore(
    subscribe,
    getDarkBgSnapshot,
    () => DEFAULT_DARK_PRESET_ID
  );
  const reduceGraphics = useSyncExternalStore(
    subscribe,
    getReduceGraphicsSnapshot,
    () => false
  );

  const [customBgUrls, setCustomBgUrls] = useState<Record<Theme, string | null>>({
    light: null,
    dark: null,
  });
  const [customBgNames, setCustomBgNames] = useState<Record<Theme, string | null>>({
    light: null,
    dark: null,
  });
  const [customBgAccents, setCustomBgAccents] = useState<
    Record<Theme, AccentPalette | null>
  >({
    light: null,
    dark: null,
  });
  const urlsRef = useRef<Record<Theme, string | null>>({
    light: null,
    dark: null,
  });

  // Load any custom backgrounds from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    async function loadCustomBackgrounds() {
      try {
        const [lightRec, darkRec] = await Promise.all([
          getCustomBackground("light"),
          getCustomBackground("dark"),
        ]);
        if (cancelled) return;

        const nextUrls: Record<Theme, string | null> = {
          light: lightRec ? URL.createObjectURL(lightRec.blob) : null,
          dark: darkRec ? URL.createObjectURL(darkRec.blob) : null,
        };
        urlsRef.current = nextUrls;
        setCustomBgUrls(nextUrls);
        setCustomBgNames({
          light: lightRec ? lightRec.fileName : null,
          dark: darkRec ? darkRec.fileName : null,
        });
        setCustomBgAccents({
          light: lightRec?.accent ?? null,
          dark: darkRec?.accent ?? null,
        });
      } catch {
        // IndexedDB may be unavailable in restricted contexts; fall back to presets
      }
    }

    void loadCustomBackgrounds();

    return () => {
      cancelled = true;
      if (urlsRef.current.light) URL.revokeObjectURL(urlsRef.current.light);
      if (urlsRef.current.dark) URL.revokeObjectURL(urlsRef.current.dark);
    };
  }, []);

  // Sync theme, preset CSS variables, accent palette, and reduce-graphics attribute to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-reduce-graphics", reduceGraphics ? "true" : "false");

    const activePresetId = theme === "dark" ? darkBg : lightBg;
    const preset = getPresetById(theme, activePresetId);
    const activeAccent =
      activePresetId === CUSTOM_BACKGROUND_ID && customBgAccents[theme]
        ? customBgAccents[theme]
        : preset.accent;

    root.style.setProperty("--bg-canvas", preset.canvas);
    root.style.setProperty("--bg-mesh-1", preset.mesh1);
    root.style.setProperty("--bg-mesh-2", preset.mesh2);
    root.style.setProperty("--bg-mesh-3", preset.mesh3);
    root.style.setProperty("--bg-mesh-4", preset.mesh4);

    root.style.setProperty("--accent-primary", activeAccent.primary);
    root.style.setProperty("--accent-primary-hover", activeAccent.hover);
    root.style.setProperty("--accent-primary-soft", activeAccent.soft);
    root.style.setProperty("--accent-secondary", activeAccent.secondary);
    root.style.setProperty("--accent-shadow", activeAccent.shadow);
  }, [theme, lightBg, darkBg, reduceGraphics, customBgAccents]);

  const setTheme = useCallback((next: Theme) => {
    window.localStorage.setItem(THEME_KEY, next);
    document.documentElement.setAttribute("data-theme", next);
    notifyListeners();
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const setBackgroundPreset = useCallback(
    (targetTheme: Theme, presetId: string) => {
      const key = targetTheme === "dark" ? DARK_BG_KEY : LIGHT_BG_KEY;
      window.localStorage.setItem(key, presetId);
      notifyListeners();
    },
    []
  );

  const setReduceGraphics = useCallback((value: boolean) => {
    window.localStorage.setItem(REDUCE_GRAPHICS_KEY, value ? "true" : "false");
    document.documentElement.setAttribute(
      "data-reduce-graphics",
      value ? "true" : "false"
    );
    notifyListeners();
  }, []);

  const uploadCustomBackground = useCallback(
    async (targetTheme: Theme, file: File) => {
      const record = await saveCustomBackground(targetTheme, file);
      const nextUrl = URL.createObjectURL(record.blob);

      setCustomBgUrls((prev) => {
        const oldUrl = prev[targetTheme];
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        const updated = { ...prev, [targetTheme]: nextUrl };
        urlsRef.current = updated;
        return updated;
      });
      setCustomBgNames((prev) => ({
        ...prev,
        [targetTheme]: record.fileName,
      }));
      setCustomBgAccents((prev) => ({
        ...prev,
        [targetTheme]: record.accent ?? null,
      }));
      setBackgroundPreset(targetTheme, CUSTOM_BACKGROUND_ID);
    },
    [setBackgroundPreset]
  );

  const clearCustomBackground = useCallback(
    async (targetTheme: Theme) => {
      await deleteCustomBackground(targetTheme);
      setCustomBgUrls((prev) => {
        const oldUrl = prev[targetTheme];
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        const updated = { ...prev, [targetTheme]: null };
        urlsRef.current = updated;
        return updated;
      });
      setCustomBgNames((prev) => ({ ...prev, [targetTheme]: null }));
      setCustomBgAccents((prev) => ({ ...prev, [targetTheme]: null }));

      const currentId = targetTheme === "dark" ? darkBg : lightBg;
      if (currentId === CUSTOM_BACKGROUND_ID) {
        setBackgroundPreset(
          targetTheme,
          targetTheme === "dark"
            ? DEFAULT_DARK_PRESET_ID
            : DEFAULT_LIGHT_PRESET_ID
        );
      }
    },
    [darkBg, lightBg, setBackgroundPreset]
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        lightBg,
        darkBg,
        setBackgroundPreset,
        customBgUrls,
        customBgNames,
        uploadCustomBackground,
        clearCustomBackground,
        reduceGraphics,
        setReduceGraphics,
      }}
    >
      <MotionConfig reducedMotion={reduceGraphics ? "always" : "user"}>
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
