import Constants from "expo-constants";
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { getSettings } from "@/features/settings/settings";
import { listManifests } from "@/features/recording/sessionStore";
import { loadJob } from "@/features/upload/jobStore";
import { readRecentLogs } from "./diagLog";

async function safe<T>(f: () => Promise<T>): Promise<T | null> {
  try {
    return await f();
  } catch {
    return null;
  }
}

/** One JSON file for support: device, settings, recording and upload states, and the recent log. No audio, no passwords. */
export async function exportDiagnostics(who: {
  userId: string | null;
  canRecord: boolean | null;
}): Promise<void> {
  const level = await safe<number>(() => Battery.getBatteryLevelAsync());
  const report = {
    generatedAt: new Date().toISOString(),
    app: { version: Constants.expoConfig?.version ?? null },
    device: {
      brand: Device.brand,
      manufacturer: Device.manufacturer,
      model: Device.modelName,
      androidVersion: Device.osVersion,
      apiLevel: Device.platformApiLevel,
      ramMb: Device.totalMemory
        ? Math.round(Device.totalMemory / 1048576)
        : null,
      freeDiskMb: Math.round(Paths.availableDiskSpace / 1048576),
      batteryPct: level !== null && level >= 0 ? Math.round(level * 100) : null,
      batterySaverOn: await safe(() => Battery.isLowPowerModeEnabledAsync()),
      batteryOptimizationEnabledForApp: await safe(() =>
        Battery.isBatteryOptimizationEnabledAsync(),
      ),
    },
    account: who,
    settings: getSettings(),
    recordings: listManifests().map((m) => {
      const job = loadJob(m.id);
      return {
        id: m.id,
        createdAt: m.createdAt,
        status: m.status,
        parts: m.parts.length,
        markers: m.markers.length,
        durationMs: m.durationMs,
        preset: m.preset,
        final: m.final,
        upload: job
          ? {
              uploaded: job.serverId !== null,
              attempts: job.attempts,
              halt: job.halt,
              paused: job.paused,
              lastError: job.lastError,
            }
          : null,
      };
    }),
    log: readRecentLogs(300_000),
  };
  const f = new File(Paths.cache, `dawahtube-diagnostics-${Date.now()}.json`);
  f.create({ overwrite: true });
  f.write(JSON.stringify(report, null, 1));
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Sharing is not available on this phone.");
  await Sharing.shareAsync(f.uri, {
    mimeType: "application/json",
    dialogTitle: "Send diagnostics",
  });
}
