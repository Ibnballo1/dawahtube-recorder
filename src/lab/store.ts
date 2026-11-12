import { Directory, File, Paths } from "expo-file-system";
import type { BlindSession, Take } from "./types";

const AUDIO_EXT = /\.(aac|m4a|3gp|mp4)$/i;

export function labDir(): Directory {
  const d = new Directory(Paths.document, "lab");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

function readJson<T>(name: string, fallback: T): T {
  const f = new File(labDir(), name);
  if (!f.exists) return fallback;
  try {
    return JSON.parse(f.textSync()) as T;
  } catch (e) {
    // Never silently lose data: keep the unreadable file for inspection.
    console.error(`[lab] ${name} unreadable`, e);
    f.copySync(new File(labDir(), `${name}.corrupt-${Date.now()}`));
    return fallback;
  }
}

function writeJson(name: string, value: unknown): void {
  const f = new File(labDir(), name);
  if (!f.exists) f.create();
  f.write(JSON.stringify(value, null, 1));
}

export const loadTakes = (): Take[] => readJson<Take[]>("takes.json", []);

export function addTake(t: Take): void {
  writeJson("takes.json", [t, ...loadTakes().filter((x) => x.id !== t.id)]);
}

export function removeTake(t: Take): void {
  const audio = new File(t.uri);
  if (audio.exists) audio.delete();
  const log = logFile(t.id);
  if (log.exists) log.delete();
  writeJson("takes.json", loadTakes().filter((x) => x.id !== t.id));
}

export const logFile = (id: string): File => new File(labDir(), `${id}.log.jsonl`);

export function appendLog(id: string, entry: Record<string, unknown>): void {
  try {
    const f = logFile(id);
    if (!f.exists) f.create();
    f.write(JSON.stringify(entry) + "\n", { append: true });
  } catch (e) {
    console.error("[lab] log write failed", e);
  }
}

/** Audio files on disk that no take references: what a crash leaves behind. */
export function listOrphans(takes: Take[]): File[] {
  const known = new Set(takes.map((t) => t.fileName));
  const out: File[] = [];
  for (const dir of [new Directory(Paths.document), labDir()]) {
    for (const item of dir.list()) {
      if (item instanceof File && AUDIO_EXT.test(item.name) && !known.has(item.name)) out.push(item);
    }
  }
  return out;
}

export const loadBlind = (): BlindSession[] => readJson<BlindSession[]>("blind-results.json", []);
export const addBlind = (s: BlindSession): void => writeJson("blind-results.json", [s, ...loadBlind()]);

export const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
