import { useCallback, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import * as Battery from "expo-battery";

export interface BatteryHealth {
  /** true = Android may stop the app in the background (bad for long recordings). null = unknown. */
  optimizationEnabled: boolean | null;
  batterySaverOn: boolean | null;
  refresh: () => void;
}

export function useBatteryOptimization(): BatteryHealth {
  const [optimizationEnabled, setOpt] = useState<boolean | null>(null);
  const [batterySaverOn, setSaver] = useState<boolean | null>(null);

  const refresh = useCallback(() => {
    Battery.isBatteryOptimizationEnabledAsync()
      .then(setOpt)
      .catch((e: unknown) =>
        console.warn("[battery] optimization check failed", e),
      );
    Battery.isLowPowerModeEnabledAsync()
      .then(setSaver)
      .catch((e: unknown) => console.warn("[battery] saver check failed", e));
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh(); // the person has just come back from Settings
    });
    return () => sub.remove();
  }, [refresh]);

  return { optimizationEnabled, batterySaverOn, refresh };
}

export async function openBatterySettings(): Promise<void> {
  try {
    await Linking.sendIntent(
      "android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS",
    );
  } catch (e) {
    console.warn(
      "[battery] could not open the battery list, opening app settings",
      e,
    );
    await Linking.openSettings();
  }
}
