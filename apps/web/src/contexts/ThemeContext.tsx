import React, { createContext, useContext, useEffect, useState } from "react";
import { useLocation } from "wouter";

type Theme = "light" | "dark";

const ADMIN_THEME_STORAGE_KEY = "admin_theme";

interface ThemeContextType {
  theme: Theme;
  toggleTheme?: () => void;
  switchable: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
  switchable?: boolean;
}

function isAdminPath(path: string): boolean {
  return path === "/admin" || path.startsWith("/admin/");
}

function readAdminStoredTheme(fallback: Theme): Theme {
  try {
    const stored = window.localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function ThemeProvider({
  children,
  defaultTheme = "dark",
  switchable = false,
}: ThemeProviderProps) {
  const [location] = useLocation();
  const inAdmin = isAdminPath(location);

  const [adminTheme, setAdminTheme] = useState<Theme>(() =>
    switchable && typeof window !== "undefined" ? readAdminStoredTheme(defaultTheme) : defaultTheme
  );
  const [publicTheme, setPublicTheme] = useState<Theme>(defaultTheme);

  const theme: Theme = switchable ? (inAdmin ? adminTheme : publicTheme) : defaultTheme;

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  const toggleTheme = switchable
    ? () => {
        if (inAdmin) {
          setAdminTheme(prev => {
            const next: Theme = prev === "light" ? "dark" : "light";
            try {
              window.localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next);
            } catch {
              // ignore storage errors
            }
            return next;
          });
        } else {
          setPublicTheme(prev => (prev === "light" ? "dark" : "light"));
        }
      }
    : undefined;

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, switchable }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}
