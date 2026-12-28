// Pure. A PIN stops casual changes on a shared phone; it is not a vault. Wrong guesses are slowed down so
// the 10,000 possible 4-digit PINs cannot be tried quickly (5 wrong tries = 30 s, doubling, at most 15 minutes).

export interface PinState {
  fails: number;
  lockedUntil: number;
}
export const NO_FAILS: PinState = { fails: 0, lockedUntil: 0 };

export const validPinFormat = (pin: string): boolean => /^\d{4,6}$/.test(pin);

export function lockMs(fails: number): number {
  if (fails < 5) return 0;
  return Math.min(30_000 * 2 ** (Math.floor(fails / 5) - 1), 15 * 60_000);
}

export type PinResult = {
  result: "ok" | "wrong" | "locked";
  next: PinState;
  waitMs: number;
};

export function checkPin(
  entered: string,
  stored: string,
  state: PinState,
  now: number,
): PinResult {
  if (state.lockedUntil > now)
    return { result: "locked", next: state, waitMs: state.lockedUntil - now };
  if (entered === stored) return { result: "ok", next: NO_FAILS, waitMs: 0 };
  const fails = state.fails + 1;
  const wait = lockMs(fails);
  return {
    result: wait > 0 ? "locked" : "wrong",
    next: { fails, lockedUntil: wait > 0 ? now + wait : 0 },
    waitMs: wait,
  };
}

export function parsePinState(text: string | null): PinState {
  if (!text) return NO_FAILS;
  try {
    const j = JSON.parse(text) as { fails?: unknown; lockedUntil?: unknown };
    return typeof j.fails === "number" && typeof j.lockedUntil === "number"
      ? { fails: j.fails, lockedUntil: j.lockedUntil }
      : NO_FAILS;
  } catch {
    return NO_FAILS;
  }
}
