import { useEffect, useSyncExternalStore } from "react";
import * as SecureStore from "expo-secure-store";
import { NO_FAILS, checkPin, parsePinState, type PinResult } from "./pinGuard";

const PIN_KEY = "dawahtube-recorder.pin.v1"; // SecureStore is encrypted by Android; the PIN is a lock for casual use
const STATE_KEY = "dawahtube-recorder.pinstate.v1";

interface Snap {
  loaded: boolean;
  isSet: boolean;
  unlocked: boolean;
}

let snap: Snap = { loaded: false, isSet: false, unlocked: false };
const listeners = new Set<() => void>();
const set = (p: Partial<Snap>): void => {
  snap = { ...snap, ...p };
  listeners.forEach((l) => l());
};

export async function loadPin(): Promise<void> {
  try {
    set({
      loaded: true,
      isSet: (await SecureStore.getItemAsync(PIN_KEY)) !== null,
    });
  } catch (e) {
    console.error("[pin] could not read", e);
    set({ loaded: true });
  }
}

export async function setPin(pin: string): Promise<void> {
  await SecureStore.setItemAsync(PIN_KEY, pin);
  await SecureStore.setItemAsync(STATE_KEY, JSON.stringify(NO_FAILS));
  set({ isSet: true, unlocked: true });
}

export async function removePin(): Promise<void> {
  await SecureStore.deleteItemAsync(PIN_KEY);
  await SecureStore.deleteItemAsync(STATE_KEY);
  set({ isSet: false, unlocked: false });
}

export async function tryUnlock(entered: string): Promise<PinResult> {
  const stored = await SecureStore.getItemAsync(PIN_KEY);
  if (stored === null) {
    set({ unlocked: true });
    return { result: "ok", next: NO_FAILS, waitMs: 0 };
  }
  const state = parsePinState(await SecureStore.getItemAsync(STATE_KEY));
  const r = checkPin(entered, stored, state, Date.now());
  await SecureStore.setItemAsync(STATE_KEY, JSON.stringify(r.next)); // saved first: restarting the app does not reset the count
  if (r.result === "ok") set({ unlocked: true });
  return r;
}

export const lockNow = (): void => set({ unlocked: false });

export function usePin(): Snap {
  useEffect(() => {
    if (!snap.loaded) void loadPin();
  }, []);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => snap,
    () => snap,
  );
}
