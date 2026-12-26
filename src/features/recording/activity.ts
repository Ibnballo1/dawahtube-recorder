import { useSyncExternalStore } from "react";

// One bit of shared state: is a recording running right now? Other screens use it to stay out of the way
// (no playback, no deleting) while the microphone is in use.
let active = false;
const listeners = new Set<() => void>();

export function setRecordingActive(v: boolean): void {
  if (active === v) return;
  active = v;
  listeners.forEach((l) => l());
}

export function useRecordingActive(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => active,
    () => active,
  );
}
