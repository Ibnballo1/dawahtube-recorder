// Pure watchdog. Fed one sample every ~2 s while a session is active.
// Android gives us no "call started" event through expo-audio, so interruptions are
// detected from their effect: the recorder stops, or the file stops growing.

export interface HealthSample {
  t: number; // ms
  isRecording: boolean;
  fileBytes: number;
  meterDb: number | null; // dBFS, null if unavailable
}

export interface HealthState {
  stalledSince: number | null;
  lastGrowthAt: number;
  lastBytes: number;
  silentSince: number | null;
}

export type Signal = "stalled" | "noGrowth" | "silence" | "clipping";

export const STALL_MS = 3_000;
export const NO_GROWTH_MS = 20_000;
export const SILENCE_MS = 20_000;
export const SILENCE_DB = -70;
export const CLIP_DB = -1;

export const initialHealth = (t: number): HealthState => ({
  stalledSince: null,
  lastGrowthAt: t,
  lastBytes: 0,
  silentSince: null,
});

export function assess(
  prev: HealthState,
  s: HealthSample,
  expectRecording: boolean,
): { next: HealthState; signals: Signal[] } {
  if (!expectRecording) {
    // paused, interrupted, stopping: nothing is expected to grow
    return {
      next: {
        stalledSince: null,
        lastGrowthAt: s.t,
        lastBytes: s.fileBytes,
        silentSince: null,
      },
      signals: [],
    };
  }
  const signals: Signal[] = [];
  const next: HealthState = { ...prev };

  if (!s.isRecording) {
    next.stalledSince = prev.stalledSince ?? s.t;
    if (s.t - next.stalledSince >= STALL_MS) signals.push("stalled");
  } else {
    next.stalledSince = null;
  }

  if (s.fileBytes > prev.lastBytes) {
    next.lastBytes = s.fileBytes;
    next.lastGrowthAt = s.t;
  } else if (s.isRecording && s.t - prev.lastGrowthAt >= NO_GROWTH_MS) {
    signals.push("noGrowth");
  }

  if (s.meterDb !== null && s.meterDb < SILENCE_DB) {
    next.silentSince = prev.silentSince ?? s.t;
    if (s.t - next.silentSince >= SILENCE_MS) signals.push("silence");
  } else {
    next.silentSince = null;
  }

  if (s.meterDb !== null && s.meterDb > CLIP_DB) signals.push("clipping");
  return { next, signals };
}
