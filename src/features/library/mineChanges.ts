import type { MineItem, MineState } from "./mine";

export interface Change {
  id: string;
  title: string;
  state: MineState;
  reason: string | null;
}

/** Submissions whose review outcome is new since the person last looked. A brand-new pending item is not news. */
export function newOutcomes(
  seen: Record<string, MineState>,
  items: MineItem[],
): Change[] {
  const out: Change[] = [];
  for (const it of items) {
    if (it.state === "pending") continue;
    if (seen[it.id] === it.state) continue;
    out.push({
      id: it.id,
      title: it.title ?? it.speaker ?? "Recording",
      state: it.state,
      reason: it.rejectedReason,
    });
  }
  return out;
}

export const snapshot = (items: MineItem[]): Record<string, MineState> =>
  Object.fromEntries(items.map((i) => [i.id, i.state]));

export function parseSeen(text: string): Record<string, MineState> {
  try {
    const j: unknown = JSON.parse(text);
    if (typeof j !== "object" || j === null || Array.isArray(j)) return {};
    const ok: MineState[] = [
      "pending",
      "approved",
      "published",
      "rejected",
      "removed",
    ];
    const out: Record<string, MineState> = {};
    for (const [k, v] of Object.entries(j)) {
      const s = ok.find((x) => x === v);
      if (s) out[k] = s;
    }
    return out;
  } catch {
    return {};
  }
}
