// Per-recording details the recorder fills in. Pure: no React Native imports.

export type LanguageCode = "en" | "ar" | "ha" | "yo" | "fr";
export const LANGUAGE_CODES: readonly LanguageCode[] = [
  "en",
  "ar",
  "ha",
  "yo",
  "fr",
];

export interface RecordingMeta {
  version: 1;
  title: string; // empty = use the automatic title
  scholarId: string | null;
  scholarLabel: string | null; // copied at selection time so the list works offline and after the cache changes
  speakerName: string | null; // free text when the scholar is not in the list
  seriesId: string | null;
  seriesLabel: string | null;
  episodeNumber: number | null;
  categoryId: string | null;
  categoryLabel: string | null;
  language: LanguageCode | null;
  venue: string;
  notes: string;
  consent: boolean; // NEVER prefilled from defaults
  consentAt: number | null;
  trimStartMs: number | null;
  trimEndMs: number | null;
  updatedAt: number;
}

export const emptyMeta = (now: number = Date.now()): RecordingMeta => ({
  version: 1,
  title: "",
  scholarId: null,
  scholarLabel: null,
  speakerName: null,
  seriesId: null,
  seriesLabel: null,
  episodeNumber: null,
  categoryId: null,
  categoryLabel: null,
  language: null,
  venue: "",
  notes: "",
  consent: false,
  consentAt: null,
  trimStartMs: null,
  trimEndMs: null,
  updatedAt: now,
});

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const sOrNull = (v: unknown): string | null =>
  typeof v === "string" && v.length > 0 ? v : null;
const nOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Tolerant: unknown or missing fields fall back to empty values; only non-objects are rejected. */
export function parseMeta(text: string): RecordingMeta | null {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRec(j)) return null;
  const base = emptyMeta(nOrNull(j.updatedAt) ?? 0);
  const lang = LANGUAGE_CODES.find((c) => c === j.language) ?? null;
  return {
    ...base,
    title: typeof j.title === "string" ? j.title : "",
    scholarId: sOrNull(j.scholarId),
    scholarLabel: sOrNull(j.scholarLabel),
    speakerName: sOrNull(j.speakerName),
    seriesId: sOrNull(j.seriesId),
    seriesLabel: sOrNull(j.seriesLabel),
    episodeNumber: nOrNull(j.episodeNumber),
    categoryId: sOrNull(j.categoryId),
    categoryLabel: sOrNull(j.categoryLabel),
    language: lang,
    venue: typeof j.venue === "string" ? j.venue : "",
    notes: typeof j.notes === "string" ? j.notes : "",
    consent: j.consent === true,
    consentAt: nOrNull(j.consentAt),
    trimStartMs: nOrNull(j.trimStartMs),
    trimEndMs: nOrNull(j.trimEndMs),
  };
}

export const speakerLabel = (m: RecordingMeta): string | null =>
  m.scholarLabel ?? (m.speakerName?.trim() || null);

const two = (n: number) => String(n).padStart(2, "0");

/** The title shown (and sent) when the recorder did not type one: "Scholar, 2026-12-24, 18:30". */
export function autoTitle(m: RecordingMeta, createdAt: number): string {
  const typed = m.title.trim();
  if (typed) return typed;
  const d = new Date(createdAt);
  return `${speakerLabel(m) ?? "Recording"}, ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export const MIN_TRIM_MS = 1000;

export function trimProblem(
  start: number | null,
  end: number | null,
  durationMs: number,
): string | null {
  if (start === null && end === null) return null;
  const s = start ?? 0;
  const e = end ?? durationMs;
  if (s < 0 || e > durationMs + 500)
    return "The trim marks are outside the recording.";
  if (e - s < MIN_TRIM_MS)
    return "The trim start must be at least one second before the end.";
  return null;
}

/** Everything that must be fixed before this recording can be submitted. Empty = ready. */
export function problemsForUpload(
  m: RecordingMeta,
  durationMs: number,
): string[] {
  const out: string[] = [];
  if (!m.consent)
    out.push(
      "Confirm that the speaker agreed to this recording being published.",
    );
  if (!m.scholarId && !(m.speakerName && m.speakerName.trim()))
    out.push("Choose the scholar, or type the speaker's name.");
  if (
    m.episodeNumber !== null &&
    (!Number.isInteger(m.episodeNumber) ||
      m.episodeNumber < 1 ||
      m.episodeNumber > 9999)
  )
    out.push("The episode number must be a whole number from 1 to 9999.");
  if (m.episodeNumber !== null && !m.seriesId)
    out.push("Choose a series, or clear the episode number.");
  const t = trimProblem(m.trimStartMs, m.trimEndMs, durationMs);
  if (t) out.push(t);
  return out;
}

export type Readiness = "needsDetails" | "ready";
export const readiness = (m: RecordingMeta, durationMs: number): Readiness =>
  problemsForUpload(m, durationMs).length === 0 ? "ready" : "needsDetails";
