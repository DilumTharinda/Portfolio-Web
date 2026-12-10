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

  const [theme, setTheme] = useState<Theme>(() => {
    if (switchable && typeof window !== "undefined" && isAdminPath(window.location.pathname)) {
      return readAdminStoredTheme(defaultTheme);
    }
    return defaultTheme;
  });

  // Switch between remembered Admin Panel theme (in /admin) and default dark mode (public/login pages)
  useEffect(() => {
    if (!switchable) return;
    if (inAdmin) {
      setTheme(readAdminStoredTheme(defaultTheme));
    } else {
      setTheme(defaultTheme);
    }
  }, [inAdmin, defaultTheme, switchable]);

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
        setTheme(prev => {
          const next: Theme = prev === "light" ? "dark" : "light";
          if (inAdmin) {
            try {
              window.localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next);
            } catch {
              // ignore storage errors
            }
          }
          return next;
        });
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
