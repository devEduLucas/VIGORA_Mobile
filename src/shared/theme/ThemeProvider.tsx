import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { darkColors, lightColors } from "./colors";
import type { ThemeColors } from "./colors";

export type ThemeName = "light" | "dark";

interface ThemeContextValue {
  name: ThemeName;
  colors: ThemeColors;
  ready: boolean;
  setTheme: (name: ThemeName) => void;
}

const STORAGE_KEY = "vigora.theme";
const ThemeContext = createContext<ThemeContextValue>({
  name: "dark",
  colors: darkColors,
  ready: false,
  setTheme: () => undefined,
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<ThemeName>("dark");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (active && (saved === "light" || saved === "dark")) setName(saved);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    Appearance.setColorScheme?.(name);
  }, [name]);

  const setTheme = useCallback((next: ThemeName) => {
    setName(next);
    Appearance.setColorScheme?.(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({
    name,
    colors: name === "light" ? lightColors : darkColors,
    ready,
    setTheme,
  }), [name, ready, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [colors, factory]);
}
