import { describe, expect, it } from "vitest";
import {
  assess,
  initialHealth,
  type HealthSample,
  type HealthState,
} from "./health";

const s = (t: number, o: Partial<HealthSample> = {}): HealthSample => ({
  t,
  isRecording: true,
  fileBytes: t,
  meterDb: -20,
  ...o,
});
const step = (state: HealthState, sample: HealthSample, expect_ = true) =>
  assess(state, sample, expect_);

describe("assess", () => {
  it("healthy recording raises no signals", () => {
    let st = initialHealth(0);
    for (let t = 2000; t <= 60000; t += 2000) {
      const r = step(st, s(t));
      expect(r.signals).toEqual([]);
      st = r.next;
    }
  });
  it("flags a stall only after STALL_MS", () => {
    let st = initialHealth(0);
    let r = step(st, s(2000, { isRecording: false }));
    st = r.next;
    expect(r.signals).toEqual([]);
    r = step(st, s(4000, { isRecording: false }));
    st = r.next;
    expect(r.signals).toEqual([]);
    r = step(st, s(5000, { isRecording: false }));
    expect(r.signals).toContain("stalled");
  });
  it("flags a file that stops growing while the recorder claims to record", () => {
    let st = initialHealth(0);
    let r = step(st, s(2000, { fileBytes: 100 }));
    st = r.next;
    r = step(st, s(10000, { fileBytes: 100 }));
    st = r.next;
    expect(r.signals).toEqual([]);
    r = step(st, s(23000, { fileBytes: 100 }));
    expect(r.signals).toContain("noGrowth");
  });
  it("flags sustained digital silence (muted or blocked mic), then clears it", () => {
    let st = initialHealth(0);
    let last: string[] = [];
    for (let t = 2000; t <= 24000; t += 2000) {
      const r = step(st, s(t, { meterDb: -160 }));
      st = r.next;
      last = r.signals;
    }
    expect(last).toContain("silence");
    expect(step(st, s(26000, { meterDb: -25 })).signals).not.toContain(
      "silence",
    );
  });
  it("flags clipping immediately", () => {
    expect(
      step(initialHealth(0), s(2000, { meterDb: -0.5 })).signals,
    ).toContain("clipping");
  });
  it("expects nothing while paused: no stall, no silence, timers reset", () => {
    let st = initialHealth(0);
    for (let t = 2000; t <= 60000; t += 2000) {
      const r = step(
        st,
        s(t, { isRecording: false, meterDb: -160, fileBytes: 5 }),
        false,
      );
      expect(r.signals).toEqual([]);
      st = r.next;
    }
    expect(st.stalledSince).toBeNull();
    expect(step(st, s(62000, { isRecording: false })).signals).toEqual([]); // grace period restarts on resume
  });
});
