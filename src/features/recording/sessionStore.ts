import { Directory, File, Paths } from "expo-file-system";
import {
  classifyRecovery,
  parseManifest,
  pickNewest,
  serializeManifest,
  type Recovery,
  type SessionManifest,
} from "./manifest";

export function recordingsDir(): Directory {
  const d = new Directory(Paths.document, "recordings");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

export function sessionDir(id: string, create = false): Directory {
  const d = new Directory(recordingsDir(), id);
  if (create && !d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/**
 * Two alternating slot files (manifest.0.json / manifest.1.json) with a rising seq.
 * A crash in the middle of a write can only damage the slot being written; the other
 * still holds the previous complete state.
 */
export function writeManifest(m: SessionManifest): SessionManifest {
  const next: SessionManifest = { ...m, seq: m.seq + 1 };
  const f = new File(sessionDir(m.id, true), `manifest.${next.seq % 2}.json`);
  f.create({ overwrite: true });
  f.write(serializeManifest(next));
  return next;
}

export function readManifest(dir: Directory): SessionManifest | null {
  const read = (slot: number): SessionManifest | null => {
    const f = new File(dir, `manifest.${slot}.json`);
    if (!f.exists) return null;
    try {
      return parseManifest(f.textSync());
    } catch (e) {
      console.error("[recording] manifest unreadable", f.uri, e);
      return null;
    }
  };
  return pickNewest([read(0), read(1)]);
}

export function listManifests(): SessionManifest[] {
  const out: SessionManifest[] = [];
  for (const item of recordingsDir().list()) {
    if (!(item instanceof Directory)) continue;
    const m = readManifest(item);
    if (m) out.push(m);
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export function removeSession(id: string): void {
  const d = sessionDir(id);
  if (d.exists) d.delete();
}

export function sizeOf(uri: string): number {
  try {
    const f = new File(uri);
    return f.exists ? f.size : 0;
  } catch {
    return 0;
  }
}

export function recoveryFor(m: SessionManifest): Recovery {
  const partSizes: Record<string, number> = {};
  for (const p of m.parts) partSizes[p.uri] = sizeOf(p.uri);
  const finalSize = m.final
    ? sizeOf(new File(sessionDir(m.id), m.final.fileName).uri)
    : 0;
  return classifyRecovery(m, partSizes, finalSize);
}

export const finalFile = (m: SessionManifest): File | null =>
  m.final ? new File(sessionDir(m.id), m.final.fileName) : null;

export const newId = (): string =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
