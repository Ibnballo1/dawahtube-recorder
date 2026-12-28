// The recording journal. Written to disk BEFORE and DURING recording so a crash,
// force-kill or dead battery never loses the audio. Pure: no React Native imports.

export interface PresetSnapshot {
  container: "aac_adts";
  encoder: "aac" | "he_aac";
  source: string;
  sampleRate: number;
  bitRate: number;
}

export type SessionStatus =
  | "recording"
  | "paused"
  | "interrupted"
  | "finalized";
export type StopReason = "user" | "storage" | "recovered";

export interface Marker {
  atMs: number;
  label: string;
}

export interface PartRef {
  uri: string; // exactly what the recorder reported
  fileName: string;
  startedAt: number;
}

export interface FinalInfo {
  fileName: string; // inside the session folder
  mime?: string; // absent = audio/aac (recorded in the app); set for imported files
  originalName?: string; // imported files: the name the file had when it was picked or shared
  sizeBytes: number;
  durationSec: number;
  frames: number;
  avgKbps: number;
  finalizedAt: number;
  stopReason: StopReason;
}

export interface SessionManifest {
  version: 1;
  /** Increases on every write. Two alternating slot files mean a torn write can only damage the older copy. */
  seq: number;
  id: string;
  createdAt: number;
  preset: PresetSnapshot;
  status: SessionStatus;
  parts: PartRef[];
  markers: Marker[];
  durationMs: number;
  appVersion: string;
  deviceModel: string | null;
  final: FinalInfo | null;
  source?: "import"; // absent = recorded in the app
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === "string";

function parsePart(v: unknown): PartRef | null {
  return isRec(v) && str(v.uri) && str(v.fileName) && num(v.startedAt)
    ? { uri: v.uri, fileName: v.fileName, startedAt: v.startedAt }
    : null;
}
function parseMarker(v: unknown): Marker | null {
  return isRec(v) && num(v.atMs) && str(v.label)
    ? { atMs: v.atMs, label: v.label }
    : null;
}
function parseFinal(v: unknown): FinalInfo | null {
  if (!isRec(v)) return null;
  const reason = v.stopReason;
  if (
    !(
      str(v.fileName) &&
      num(v.sizeBytes) &&
      num(v.durationSec) &&
      num(v.frames) &&
      num(v.avgKbps) &&
      num(v.finalizedAt)
    )
  )
    return null;
  if (reason !== "user" && reason !== "storage" && reason !== "recovered")
    return null;
  return {
    fileName: v.fileName,
    sizeBytes: v.sizeBytes,
    durationSec: v.durationSec,
    frames: v.frames,
    avgKbps: v.avgKbps,
    finalizedAt: v.finalizedAt,
    stopReason: reason,
    ...(str(v.mime) ? { mime: v.mime } : {}),
    ...(str(v.originalName) ? { originalName: v.originalName } : {}),
  };
}

export function parseManifest(text: string): SessionManifest | null {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (
    !isRec(j) ||
    j.version !== 1 ||
    !num(j.seq) ||
    !str(j.id) ||
    !num(j.createdAt) ||
    !num(j.durationMs) ||
    !str(j.appVersion)
  )
    return null;
  const p = j.preset;
  if (
    !isRec(p) ||
    p.container !== "aac_adts" ||
    (p.encoder !== "aac" && p.encoder !== "he_aac") ||
    !str(p.source) ||
    !num(p.sampleRate) ||
    !num(p.bitRate)
  )
    return null;
  const st = j.status;
  if (
    st !== "recording" &&
    st !== "paused" &&
    st !== "interrupted" &&
    st !== "finalized"
  )
    return null;
  if (!Array.isArray(j.parts) || !Array.isArray(j.markers)) return null;
  const parts = j.parts.map(parsePart);
  const markers = j.markers.map(parseMarker);
  if (parts.some((x) => x === null) || markers.some((x) => x === null))
    return null;
  const final = j.final === null ? null : parseFinal(j.final);
  if (j.final !== null && final === null) return null;
  return {
    version: 1,
    seq: j.seq,
    id: j.id,
    createdAt: j.createdAt,
    preset: {
      container: "aac_adts",
      encoder: p.encoder,
      source: p.source,
      sampleRate: p.sampleRate,
      bitRate: p.bitRate,
    },
    status: st,
    parts: parts as PartRef[],
    markers: markers as Marker[],
    durationMs: j.durationMs,
    appVersion: j.appVersion,
    deviceModel:
      j.deviceModel === null || str(j.deviceModel)
        ? (j.deviceModel as string | null)
        : null,
    final,
    ...(j.source === "import" ? { source: "import" as const } : {}),
  };
}

export const serializeManifest = (m: SessionManifest): string =>
  JSON.stringify(m);

/** Of the two slot files, keep the valid copy with the highest seq. */
export function pickNewest(
  candidates: (SessionManifest | null)[],
): SessionManifest | null {
  let best: SessionManifest | null = null;
  for (const c of candidates) if (c && (!best || c.seq > best.seq)) best = c;
  return best;
}

export type Recovery =
  | { kind: "done" }
  | { kind: "recoverable"; parts: PartRef[] }
  | { kind: "empty" };

/** partSizes: size in bytes by part uri (0 if the file is gone). finalSize: size of the finalized file (0 if absent). */
export function classifyRecovery(
  m: SessionManifest,
  partSizes: Record<string, number>,
  finalSize: number,
): Recovery {
  if (m.status === "finalized" && finalSize > 0) return { kind: "done" };
  const parts = m.parts.filter((p) => (partSizes[p.uri] ?? 0) > 0);
  return parts.length > 0 ? { kind: "recoverable", parts } : { kind: "empty" };
}
