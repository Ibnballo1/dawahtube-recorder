import { describe, expect, it } from "vitest";
import {
  batteryLevel,
  formatHms,
  formatRoomLeft,
  MIN_START_SECONDS,
  remainingSeconds,
  RESERVE_BYTES,
  storageLevel,
} from "./diskGuide";

describe("storage", () => {
  it("nothing usable under the reserve", () => {
    expect(remainingSeconds(RESERVE_BYTES - 1, 16000)).toBe(0);
    expect(remainingSeconds(0, 16000)).toBe(0);
  });
  it("is consistent with measured file sizes (16 kbps is about 7.6 MB/hour on disk)", () => {
    const oneHourBytes = 7.6 * 1024 * 1024;
    const r = remainingSeconds(RESERVE_BYTES + oneHourBytes, 16000);
    expect(r).toBeGreaterThan(3300);
    expect(r).toBeLessThan(3900);
  });
  it("levels", () => {
    expect(storageLevel(4 * 60)).toBe("critical");
    expect(storageLevel(20 * 60)).toBe("low");
    expect(storageLevel(2 * 3600)).toBe("ok");
  });
  it("start threshold is 15 minutes", () => {
    expect(MIN_START_SECONDS).toBe(900);
  });
  it("guards a zero bitrate instead of dividing by it", () => {
    expect(remainingSeconds(10 ** 9, 0)).toBe(0);
  });
});

describe("battery", () => {
  it("warns only when not charging", () => {
    expect(batteryLevel(10, false)).toBe("low");
    expect(batteryLevel(4, false)).toBe("critical");
    expect(batteryLevel(4, true)).toBe("ok");
    expect(batteryLevel(60, false)).toBe("ok");
    expect(batteryLevel(null, false)).toBe("ok");
  });
});

describe("formatting", () => {
  it("clock", () => {
    expect(formatHms(65)).toBe("01:05");
    expect(formatHms(3725)).toBe("1:02:05");
    expect(formatHms(-3)).toBe("00:00");
  });
  it("room left", () => {
    expect(formatRoomLeft(5400)).toBe("1 h 30 min");
    expect(formatRoomLeft(1200)).toBe("20 min");
  });
});
