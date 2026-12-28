import { describe, expect, it } from "vitest";
import { judgeLevels } from "./levelJudge";

const mix = (n: number, low: number, high: number): number[] =>
  Array.from({ length: n }, (_, i) => (i % 2 === 0 ? low : high));

describe("judgeLevels", () => {
  it("needs enough samples", () => expect(judgeLevels([-20, -20])).toBeNull());
  it("good: clear speech over a quiet room", () =>
    expect(judgeLevels(mix(50, -45, -14))?.verdict).toBe("good"));
  it("silent: nothing but digital silence", () =>
    expect(judgeLevels(new Array(50).fill(-160))?.verdict).toBe("silent"));
  it("too quiet: speech far below the usual level", () =>
    expect(judgeLevels(mix(50, -60, -40))?.verdict).toBe("tooQuiet"));
  it("too loud: constant clipping", () =>
    expect(judgeLevels(mix(50, -20, -0.5))?.verdict).toBe("tooLoud"));
  it("noisy: no gap between speech and background", () =>
    expect(judgeLevels(mix(50, -30, -22))?.verdict).toBe("noisy"));
  it("ignores NaN and infinities", () =>
    expect(judgeLevels([...mix(40, -45, -14), NaN, -Infinity])?.verdict).toBe(
      "good",
    ));
});
