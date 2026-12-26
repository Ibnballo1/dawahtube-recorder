import { File, Paths } from "expo-file-system";
import { sessionDir } from "@/features/recording/sessionStore";
import { parseMeta, type LanguageCode, type RecordingMeta } from "./meta";

const metaFile = (id: string, create: boolean): File =>
  new File(sessionDir(id, create), "meta.json");

export function loadMeta(id: string): RecordingMeta | null {
  try {
    const f = metaFile(id, false);
    return f.exists ? parseMeta(f.textSync()) : null;
  } catch (e) {
    console.error("[meta] unreadable", id, e);
    return null;
  }
}

export function saveMeta(id: string, m: RecordingMeta): void {
  const f = metaFile(id, true);
  f.create({ overwrite: true });
  f.write(JSON.stringify({ ...m, updatedAt: Date.now() }));
}

/** "Quick defaults": the last scholar, series and language. Consent is deliberately NOT remembered. */
export interface Defaults {
  scholarId: string | null;
  scholarLabel: string | null;
  seriesId: string | null;
  seriesLabel: string | null;
  language: LanguageCode | null;
}
const defaultsFile = (): File => new File(Paths.document, "defaults.json");

export function loadDefaults(): Defaults {
  const none: Defaults = {
    scholarId: null,
    scholarLabel: null,
    seriesId: null,
    seriesLabel: null,
    language: null,
  };
  try {
    const f = defaultsFile();
    if (!f.exists) return none;
    const m = parseMeta(f.textSync());
    return m
      ? {
          scholarId: m.scholarId,
          scholarLabel: m.scholarLabel,
          seriesId: m.seriesId,
          seriesLabel: m.seriesLabel,
          language: m.language,
        }
      : none;
  } catch (e) {
    console.error("[meta] defaults unreadable", e);
    return none;
  }
}

export function saveDefaults(patch: Partial<Defaults>): void {
  try {
    const next = { ...loadDefaults(), ...patch };
    const f = defaultsFile();
    f.create({ overwrite: true });
    f.write(JSON.stringify(next));
  } catch (e) {
    console.error("[meta] could not save defaults", e);
  }
}
