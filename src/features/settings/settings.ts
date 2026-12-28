import { useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";
import type { Quality } from "@/features/recording/presets";

export interface Settings {
  quality: Quality;
  wifiOnly: boolean; // uploads wait for an unmetered connection unless the recorder sends one recording over mobile data
  batteryHintDismissed: boolean; // the Record-tab reminder about battery optimization
  onboardingDone: boolean; // the first-run tips screen
  haptics: boolean; // short vibrations for start, pause, stop and markers
}

const DEFAULTS: Settings = {
  quality: "smallest",
  wifiOnly: true,
  batteryHintDismissed: false,
  onboardingDone: false,
  haptics: true,
};
let current: Settings | null = null;
const listeners = new Set<() => void>();
const file = (): File => new File(Paths.document, "settings.json");

function load(): Settings {
  try {
    const f = file();
    if (!f.exists) return DEFAULTS;
    const p: unknown = JSON.parse(f.textSync());
    if (typeof p === "object" && p !== null) {
      const o = p as {
        quality?: unknown;
        wifiOnly?: unknown;
        batteryHintDismissed?: unknown;
        onboardingDone?: unknown;
        haptics?: unknown;
      };
      const q = o.quality;
      return {
        quality:
          q === "smallest" || q === "balanced" || q === "best"
            ? q
            : DEFAULTS.quality,
        wifiOnly:
          typeof o.wifiOnly === "boolean" ? o.wifiOnly : DEFAULTS.wifiOnly,
        batteryHintDismissed: o.batteryHintDismissed === true,
        onboardingDone: o.onboardingDone === true,
        haptics: typeof o.haptics === "boolean" ? o.haptics : DEFAULTS.haptics,
      };
    }
  } catch (e) {
    console.error("[settings] unreadable, using defaults", e);
  }
  return DEFAULTS;
}

export function getSettings(): Settings {
  if (!current) current = load();
  return current;
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...getSettings(), ...patch };
  try {
    const f = file();
    f.create({ overwrite: true });
    f.write(JSON.stringify(current));
  } catch (e) {
    console.error("[settings] could not save", e);
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    getSettings,
    getSettings,
  );
}
