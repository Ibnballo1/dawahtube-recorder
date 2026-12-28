import { File, Paths } from "expo-file-system";
import { parseSeen } from "./mineChanges";
import type { MineState } from "./mine";

const file = (): File => new File(Paths.document, "mine-seen.json");

/** null = never saved (first run): the caller records the current state silently instead of announcing it all. */
export function loadSeen(): Record<string, MineState> | null {
  try {
    const f = file();
    return f.exists ? parseSeen(f.textSync()) : null;
  } catch (e) {
    console.warn("[library] seen states unreadable", e);
    return null;
  }
}

export function saveSeen(s: Record<string, MineState>): void {
  try {
    const f = file();
    f.create({ overwrite: true });
    f.write(JSON.stringify(s));
  } catch (e) {
    console.warn("[library] could not save seen states", e);
  }
}
