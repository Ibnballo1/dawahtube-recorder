// Pure. Judges a 10-second sound check from the level meter (dBFS). Thresholds are first guesses based on the
// lab takes (speech sat around -10 to -20 dB, peaks -4 to -8): tune them with real field recordings.

export type Verdict = "silent" | "tooLoud" | "tooQuiet" | "noisy" | "good";

export interface Judgement {
  verdict: Verdict;
  speechDb: number; // typical loud passages (90th percentile)
  floorDb: number; // background (10th percentile)
}

const pct = (sorted: number[], p: number): number =>
  sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? -160;

export function judgeLevels(samples: number[]): Judgement | null {
  const s = samples.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (s.length < 10) return null; // not enough audio to say anything
  const speechDb = pct(s, 0.9);
  const floorDb = pct(s, 0.1);
  const clipped = s.filter((x) => x > -1).length / s.length;
  const verdict: Verdict =
    speechDb < -60
      ? "silent"
      : clipped > 0.02 || speechDb > -3
        ? "tooLoud"
        : speechDb < -35
          ? "tooQuiet"
          : floorDb > -40 && speechDb - floorDb < 15
            ? "noisy"
            : "good";
  return { verdict, speechDb, floorDb };
}
