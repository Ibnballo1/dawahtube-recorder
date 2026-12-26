import { describe, expect, it } from "vitest";
import {
  INITIAL_STATE,
  isActive,
  transition,
  type SessionEvent,
  type SessionState,
} from "./sessionMachine";

const run = (
  events: SessionEvent[],
  from: SessionState = INITIAL_STATE,
): SessionState => events.reduce(transition, from);

describe("session machine", () => {
  it("happy path: start, pause, resume, stop, save", () => {
    expect(
      run([
        { type: "START" },
        { type: "STARTED" },
        { type: "PAUSE" },
        { type: "RESUME" },
        { type: "STOP" },
        { type: "STOPPED" },
      ]).phase,
    ).toBe("saved");
  });
  it("an interruption can be resumed or stopped", () => {
    const s = run([
      { type: "START" },
      { type: "STARTED" },
      { type: "INTERRUPT", message: "call" },
    ]);
    expect(s).toEqual({ phase: "interrupted", message: "call" });
    expect(transition(s, { type: "RESUME" }).phase).toBe("recording");
    expect(transition(s, { type: "STOP" }).phase).toBe("stopping");
  });
  it("a paused recording can also be interrupted", () => {
    expect(
      run([
        { type: "START" },
        { type: "STARTED" },
        { type: "PAUSE" },
        { type: "INTERRUPT", message: "x" },
      ]).phase,
    ).toBe("interrupted");
  });
  it("ignores impossible transitions", () => {
    expect(transition(INITIAL_STATE, { type: "STOP" })).toBe(INITIAL_STATE);
    expect(transition(INITIAL_STATE, { type: "PAUSE" })).toBe(INITIAL_STATE);
    const recording = run([{ type: "START" }, { type: "STARTED" }]);
    expect(transition(recording, { type: "START" })).toBe(recording);
    expect(transition(recording, { type: "RESUME" })).toBe(recording);
  });
  it("start failure and stop failure both end in failed, then reset to idle", () => {
    expect(
      run([{ type: "START" }, { type: "FAIL", message: "no mic" }]),
    ).toEqual({ phase: "failed", message: "no mic" });
    const failed = run([
      { type: "START" },
      { type: "STARTED" },
      { type: "STOP" },
      { type: "FAIL", message: "x" },
    ]);
    expect(failed.phase).toBe("failed");
    expect(transition(failed, { type: "RESET" })).toEqual(INITIAL_STATE);
  });
  it("saved and failed only leave via RESET", () => {
    const saved = run([
      { type: "START" },
      { type: "STARTED" },
      { type: "STOP" },
      { type: "STOPPED" },
    ]);
    expect(transition(saved, { type: "START" })).toBe(saved);
  });
  it("isActive covers every phase that owns the microphone or unsaved audio", () => {
    for (const p of [
      "starting",
      "recording",
      "paused",
      "interrupted",
      "stopping",
    ] as const)
      expect(isActive(p)).toBe(true);
    for (const p of ["idle", "saved", "failed"] as const)
      expect(isActive(p)).toBe(false);
  });
});
