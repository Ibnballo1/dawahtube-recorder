import { describe, expect, it } from "vitest";
import { AdtsScanner } from "./adtsScanner";

function frame(len: number, rateIdx = 8, ch = 1): Uint8Array {
  const f = new Uint8Array(len);
  f[0] = 0xff;
  f[1] = 0xf1;
  f[2] = (1 << 6) | (rateIdx << 2) | ((ch >> 2) & 1);
  f[3] = ((ch & 3) << 6) | ((len >> 11) & 3);
  f[4] = (len >> 3) & 0xff;
  f[5] = ((len & 7) << 5) | 0x1f;
  f[6] = 0xfc;
  return f;
}
const join = (...a: Uint8Array[]): Uint8Array => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of a) {
    o.set(x, p);
    p += x.length;
  }
  return o;
};
const frames = (n: number, len = 100) =>
  join(...Array.from({ length: n }, () => frame(len)));

describe("AdtsScanner", () => {
  it("counts frames, rate and bitrate", () => {
    const sc = new AdtsScanner();
    sc.feed(frames(100));
    const r = sc.result();
    expect(r?.frames).toBe(100);
    expect(r?.coreSampleRate).toBe(16000);
    expect(r?.channels).toBe(1);
    expect(r?.objectType).toBe(2);
    expect(r?.durationSec).toBeCloseTo(6.4, 5);
    expect(r?.avgKbps).toBeCloseTo(12.5, 5);
    expect(r?.trailingBytes).toBe(0);
  });
  it("gives the same answer however the bytes are chunked (frames spanning chunks)", () => {
    const all = frames(200, 123);
    for (const size of [1, 7, 50, 64, 1000, all.length]) {
      const sc = new AdtsScanner();
      for (let i = 0; i < all.length; i += size)
        sc.feed(all.subarray(i, i + size));
      expect(sc.result()?.frames).toBe(200);
    }
  });
  it("reports a crash-truncated tail instead of failing", () => {
    const sc = new AdtsScanner();
    sc.feed(join(frames(50), frame(100).subarray(0, 40)));
    const r = sc.result();
    expect(r?.frames).toBe(50);
    expect(r?.trailingBytes).toBe(40);
  });
  it("handles two concatenated parts as one stream (what finalize produces)", () => {
    const sc = new AdtsScanner();
    sc.feed(join(frames(30), frames(70)));
    expect(sc.result()?.frames).toBe(100);
    expect(sc.result()?.syncLosses).toBe(0);
  });
  it("skips junk before the first frame and counts a mid-stream loss once", () => {
    const sc = new AdtsScanner();
    sc.feed(
      join(
        new Uint8Array([1, 2, 3, 4, 5]),
        frames(10),
        new Uint8Array(20),
        frames(10),
      ),
    );
    const r = sc.result();
    expect(r?.frames).toBe(20);
    expect(r?.syncLosses).toBe(1);
  });
  it("returns null for data with no frames", () => {
    const sc = new AdtsScanner();
    sc.feed(new Uint8Array(500));
    expect(sc.result()).toBeNull();
  });
});
