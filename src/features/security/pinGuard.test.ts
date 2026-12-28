import { describe, expect, it } from "vitest";
import {
  NO_FAILS,
  checkPin,
  lockMs,
  parsePinState,
  validPinFormat,
} from "./pinGuard";

describe("pin format", () => {
  it("4 to 6 digits only", () => {
    expect(validPinFormat("1234")).toBe(true);
    expect(validPinFormat("123456")).toBe(true);
    expect(validPinFormat("123")).toBe(false);
    expect(validPinFormat("1234567")).toBe(false);
    expect(validPinFormat("12a4")).toBe(false);
  });
});

describe("checkPin", () => {
  it("the right PIN clears the failures", () => {
    expect(
      checkPin("1234", "1234", { fails: 3, lockedUntil: 0 }, 1000),
    ).toEqual({ result: "ok", next: NO_FAILS, waitMs: 0 });
  });
  it("wrong PINs are counted; the fifth in a row locks for 30 s", () => {
    let st = NO_FAILS;
    for (let i = 1; i <= 4; i++) {
      const r = checkPin("0000", "1234", st, 1000);
      expect(r.result).toBe("wrong");
      st = r.next;
    }
    const fifth = checkPin("0000", "1234", st, 1000);
    expect(fifth.result).toBe("locked");
    expect(fifth.waitMs).toBe(30_000);
    expect(fifth.next.lockedUntil).toBe(31_000);
  });
  it("while locked even the right PIN is refused", () => {
    expect(
      checkPin("1234", "1234", { fails: 5, lockedUntil: 31_000 }, 5000).result,
    ).toBe("locked");
    expect(
      checkPin("1234", "1234", { fails: 5, lockedUntil: 31_000 }, 31_001)
        .result,
    ).toBe("ok");
  });
  it("the lock doubles and is capped at 15 minutes", () => {
    expect([4, 5, 9, 10, 15, 20, 100].map(lockMs)).toEqual([
      0, 30_000, 30_000, 60_000, 120_000, 240_000, 900_000,
    ]);
  });
  it("damaged stored state means no failures, never a crash", () => {
    expect(parsePinState(null)).toEqual(NO_FAILS);
    expect(parsePinState("{oops")).toEqual(NO_FAILS);
    expect(parsePinState('{"fails":2,"lockedUntil":9}')).toEqual({
      fails: 2,
      lockedUntil: 9,
    });
  });
});
