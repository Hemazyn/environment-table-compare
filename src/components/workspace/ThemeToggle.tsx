"use client";

import { useSyncExternalStore } from "react";
import { Button, MoonIcon, SunIcon } from "@/components/ui";

const STORAGE_KEY = "environment-table-compare-theme";
const THEME_EVENT = "environment-table-compare:theme";

function subscribe(callback: () => void): () => void {
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

function getServerSnapshot(): boolean {
  return false;
}

/** Toggles the theme on the html element and remembers the choice locally. */
export function ThemeToggle() {
  const isDark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  const toggleTheme = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // The toggle still works when storage is blocked.
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  return (
    <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={label} title={label}>
      {isDark ? <SunIcon className="size-[1.1rem]" /> : <MoonIcon className="size-[1.1rem]" />}
    </Button>
  );
}
