import { useSyncExternalStore } from "react";

// Two bits of shared state: is a recording running, and is the pocket-mode lock on.
// Other screens use them to stay out of the way (no playback or deleting; the tab bar hides while locked).
const make = () => {
  let value = false;
  const listeners = new Set<() => void>();
  return {
    set(v: boolean) {
      if (value === v) return;
      value = v;
      listeners.forEach((l) => l());
    },
    use(): boolean {
      return useSyncExternalStore(
        (cb) => {
          listeners.add(cb);
          return () => {
            listeners.delete(cb);
          };
        },
        () => value,
        () => value,
      );
    },
  };
};

const active = make();
const locked = make();

export const setRecordingActive = active.set;
export const useRecordingActive = active.use;
export const setRecordingLocked = locked.set;
export const useRecordingLocked = locked.use;
