"use client";
import { useSyncExternalStore } from "react";

export interface Settings {
  preview: boolean;
  reviewer: string;
  dailyGoal: number;
}
const DEFAULTS: Settings = { preview: true, reviewer: "", dailyGoal: 20 };
const KEY = "tiaspi-settings";
const listeners = new Set<() => void>();
let cache: Settings | null = null;

function load(): Settings {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) };
  } catch {
    cache = DEFAULTS;
  }
  return cache;
}

export function saveSettings(patch: Partial<Settings>) {
  cache = { ...load(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((l) => l());
}

export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    load,
    () => DEFAULTS,
  );
  return [s, saveSettings];
}

