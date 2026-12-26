import { File, FileMode } from "expo-file-system";
import { AdtsScanner, type ScanResult } from "./adtsScanner";
import type { SessionManifest, StopReason } from "./manifest";
import {
  removeSession,
  sessionDir,
  sizeOf,
  writeManifest,
} from "./sessionStore";

const CHUNK = 64 * 1024;

/** Streams the file through the scanner: constant memory however long the recording is. */
export function scanFile(file: File): ScanResult | null {
  const h = file.open(FileMode.ReadOnly);
  try {
    const scanner = new AdtsScanner();
    const size = file.size;
    let read = 0;
    while (read < size) {
      const chunk = h.readBytes(Math.min(CHUNK, size - read));
      if (chunk.length === 0) break;
      scanner.feed(chunk);
      read += chunk.length;
    }
    return scanner.result();
  } finally {
    h.close();
  }
}

/** Raw ADTS frames are self-contained, so parts recorded with the same settings can simply be joined byte for byte. */
function concatInto(target: File, parts: File[]): void {
  target.create({ overwrite: true });
  const out = target.open(FileMode.WriteOnly);
  try {
    for (const part of parts) {
      const inp = part.open(FileMode.ReadOnly);
      try {
        const size = part.size;
        let read = 0;
        while (read < size) {
          const chunk = inp.readBytes(Math.min(CHUNK, size - read));
          if (chunk.length === 0) break;
          out.writeBytes(chunk);
          read += chunk.length;
        }
      } finally {
        inp.close();
      }
    }
  } finally {
    out.close();
  }
}

/**
 * Turns the parts of a session into ONE original.aac inside the session folder, verifies it parses,
 * then records that in the manifest. Parts are deleted only after the finalized manifest is on disk.
 * Throws if nothing usable exists; the session stays recoverable.
 */
export function finalizeSession(
  m: SessionManifest,
  reason: StopReason,
): SessionManifest {
  const dir = sessionDir(m.id, true);
  const parts = m.parts
    .map((p) => new File(p.uri))
    .filter((f) => f.exists && f.size > 0);
  if (parts.length === 0) throw new Error("No audio was captured.");

  const target = new File(dir, "original.aac");
  if (target.exists) target.delete();

  if (parts.length === 1) {
    const only = parts[0]!;
    only.moveSync(dir);
    only.rename("original.aac");
  } else {
    concatInto(target, parts);
  }

  const final = new File(dir, "original.aac");
  const scan = scanFile(final);
  if (!scan) throw new Error("The saved file is not valid audio.");

  const done = writeManifest({
    ...m,
    status: "finalized",
    durationMs: Math.round(scan.durationSec * 1000),
    final: {
      fileName: "original.aac",
      sizeBytes: final.size,
      durationSec: scan.durationSec,
      frames: scan.frames,
      avgKbps: scan.avgKbps,
      finalizedAt: Date.now(),
      stopReason: reason,
    },
  });

  if (parts.length > 1) {
    for (const p of parts) {
      try {
        p.delete();
      } catch (e) {
        console.error("[recording] could not delete part", p.uri, e);
      }
    }
  }
  return done;
}

export function discardEmpty(m: SessionManifest): void {
  if (m.parts.every((p) => sizeOf(p.uri) === 0)) removeSession(m.id);
}
