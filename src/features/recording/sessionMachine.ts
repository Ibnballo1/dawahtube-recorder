// Pure recording-session state machine. Invalid transitions are ignored (state returned unchanged).

export type Phase =
  | "idle"
  | "starting"
  | "recording"
  | "paused"
  | "interrupted"
  | "stopping"
  | "saved"
  | "failed";

export interface SessionState {
  phase: Phase;
  message: string | null;
}

export type SessionEvent =
  | { type: "START" }
  | { type: "STARTED" }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "INTERRUPT"; message: string }
  | { type: "STOP" }
  | { type: "STOPPED" }
  | { type: "FAIL"; message: string }
  | { type: "RESET" };

export const INITIAL_STATE: SessionState = { phase: "idle", message: null };

/** A session that owns the microphone or has unsaved audio in flight. */
export const isActive = (p: Phase): boolean =>
  p === "starting" ||
  p === "recording" ||
  p === "paused" ||
  p === "interrupted" ||
  p === "stopping";

export function transition(s: SessionState, e: SessionEvent): SessionState {
  const to = (phase: Phase, message: string | null = null): SessionState => ({
    phase,
    message,
  });
  switch (s.phase) {
    case "idle":
      return e.type === "START" ? to("starting") : s;
    case "starting":
      if (e.type === "STARTED") return to("recording");
      if (e.type === "FAIL") return to("failed", e.message);
      return s;
    case "recording":
      if (e.type === "PAUSE") return to("paused");
      if (e.type === "INTERRUPT") return to("interrupted", e.message);
      if (e.type === "STOP") return to("stopping");
      if (e.type === "FAIL") return to("failed", e.message);
      return s;
    case "paused":
      if (e.type === "RESUME") return to("recording");
      if (e.type === "INTERRUPT") return to("interrupted", e.message);
      if (e.type === "STOP") return to("stopping");
      if (e.type === "FAIL") return to("failed", e.message);
      return s;
    case "interrupted":
      if (e.type === "RESUME") return to("recording");
      if (e.type === "STOP") return to("stopping");
      if (e.type === "FAIL") return to("failed", e.message);
      return s;
    case "stopping":
      if (e.type === "STOPPED") return to("saved");
      if (e.type === "FAIL") return to("failed", e.message);
      return s;
    case "saved":
    case "failed":
      return e.type === "RESET" ? to("idle") : s;
  }
}
