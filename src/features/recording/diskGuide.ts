// Pure storage and battery guards.

export const RESERVE_BYTES = 200 * 1024 * 1024; // always leave this for Android and other apps
export const MIN_START_SECONDS = 15 * 60; // refuse to start with less room than this
export const AUTO_STOP_SECONDS = 60; // stop and save before the disk is full
const OVERHEAD = 1.06; // ADTS headers add about 5.5% at 16 kbps / 16 kHz

export function remainingSeconds(
  freeBytes: number,
  bitRateBps: number,
): number {
  if (bitRateBps <= 0) return 0;
  const usable = Math.max(0, freeBytes - RESERVE_BYTES);
  return Math.floor((usable * 8) / (bitRateBps * OVERHEAD));
}

export type StorageLevel = "ok" | "low" | "critical";
export function storageLevel(remainingSec: number): StorageLevel {
  if (remainingSec < 5 * 60) return "critical";
  if (remainingSec < 30 * 60) return "low";
  return "ok";
}

export type BatteryLevel = "ok" | "low" | "critical";
export function batteryLevel(
  pct: number | null,
  charging: boolean,
): BatteryLevel {
  if (pct === null || charging) return "ok";
  if (pct <= 5) return "critical";
  if (pct <= 15) return "low";
  return "ok";
}

export function formatHms(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatRoomLeft(sec: number): string {
  if (sec >= 3600)
    return `${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} min`;
  return `${Math.floor(sec / 60)} min`;
}
