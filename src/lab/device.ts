import * as Battery from "expo-battery";
import * as Device from "expo-device";
import { Paths } from "expo-file-system";

export interface DeviceInfo {
  brand: string | null;
  model: string | null;
  androidVersion: string | null;
  apiLevel: number | null;
  ramMb: number | null;
  freeDiskMb: number;
  batteryPct: number | null;
}

export async function getDeviceInfo(): Promise<DeviceInfo> {
  let batteryPct: number | null = null;
  try {
    const lvl = await Battery.getBatteryLevelAsync();
    batteryPct = lvl >= 0 ? Math.round(lvl * 100) : null;
  } catch (e) {
    console.error("[lab] battery read failed", e);
  }
  return {
    brand: Device.brand,
    model: Device.modelName,
    androidVersion: Device.osVersion,
    apiLevel: Device.platformApiLevel,
    ramMb: Device.totalMemory ? Math.round(Device.totalMemory / 1048576) : null,
    freeDiskMb: Math.round(Paths.availableDiskSpace / 1048576),
    batteryPct,
  };
}
