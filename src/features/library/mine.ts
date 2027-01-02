// Review status of what this recorder already submitted: GET /api/v1/recorder/recordings/mine. Pure.

export type MineState =
  | "pending"
  | "approved"
  | "published"
  | "rejected"
  | "removed";

export interface MineItem {
  id: string;
  title: string | null;
  speaker: string | null;
  language: string | null;
  recordedOn: string | null;
  durationSecs: number | null;
  createdAt: string;
  state: MineState;
  rejectedReason: string | null;
  lectureUrl: string | null;
  removalRequested?: boolean; // the recorder already asked an admin to remove the approved/published lecture
}

const STATES: readonly MineState[] = [
  "pending",
  "approved",
  "published",
  "rejected",
  "removed",
];
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const sOrNull = (v: unknown): string | null =>
  typeof v === "string" && v ? v : null;

export function parseMineList(raw: unknown): MineItem[] {
  if (!Array.isArray(raw)) return [];
  const out: MineItem[] = [];
  for (const x of raw) {
    if (!isRec(x) || typeof x.id !== "string") continue;
    const state = STATES.find((s) => s === x.state);
    if (!state) continue;
    const created = typeof x.createdAt === "string" ? x.createdAt : "";
    const lecture = isRec(x.lecture) ? x.lecture : null;
    out.push({
      id: x.id,
      title: sOrNull(x.title),
      speaker: sOrNull(x.speaker),
      language: sOrNull(x.language),
      recordedOn: sOrNull(x.recordedOn),
      durationSecs: typeof x.durationSecs === "number" ? x.durationSecs : null,
      createdAt: created,
      state,
      rejectedReason: state === "rejected" ? sOrNull(x.rejectedReason) : null,
      lectureUrl:
        state === "published" && lecture ? sOrNull(lecture.url) : null,
      removalRequested:
        typeof x.removalRequestedAt === "string" &&
        x.removalRequestedAt.length > 0,
    });
  }
  return out;
}

export const stateLabel = (s: MineState): string =>
  s === "pending"
    ? "In review"
    : s === "approved"
      ? "Approved"
      : s === "published"
        ? "Published"
        : s === "rejected"
          ? "Rejected"
          : "Removed";
