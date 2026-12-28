// Pure. Builds exactly what the web API accepts. The server's validators use zod `.optional()`,
// which accepts a MISSING field but rejects null, so null and empty values are omitted, never sent.

import type { Marker } from "@/features/recording/manifest";
import { autoTitle, type RecordingMeta } from "@/features/metadata/meta";

export const MIME = "audio/aac" as const;

export function newSubmissionId(rand: () => number = Math.random): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(rand() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export interface CreateBody {
  clientSubmissionId: string;
  assetId: string;
  consentGiven: true;
  scholarId?: string;
  speakerName?: string;
  seriesId?: string;
  episodeNumber?: number;
  categoryId?: string;
  title?: string;
  language?: string;
  recordedOn?: string;
  venue?: string;
  notes?: string;
  durationSecs?: number;
  markers: { atMs: number; label: string }[];
  trimStartMs?: number;
  trimEndMs?: number;
  appVersion?: string;
  deviceModel?: string;
}

const two = (n: number) => String(n).padStart(2, "0");
/** The recording date in the recorder's own time zone, never in the future. */
export function localDate(createdAt: number, now: number = Date.now()): string {
  const d = new Date(Math.min(createdAt, now));
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const clip = (s: string, max: number) => s.trim().slice(0, max);

export function buildCreateBody(i: {
  submissionId: string;
  assetId: string;
  meta: RecordingMeta;
  createdAt: number;
  durationMs: number;
  markers: Marker[];
  appVersion: string;
  deviceModel: string | null;
  now?: number;
}): CreateBody {
  const m = i.meta;
  const body: CreateBody = {
    clientSubmissionId: i.submissionId,
    assetId: i.assetId,
    consentGiven: true,
    title: clip(autoTitle(m, i.createdAt), 255),
    recordedOn: localDate(i.createdAt, i.now),
    durationSecs: Math.max(1, Math.round(i.durationMs / 1000)),
    markers: i.markers
      .slice(0, 200)
      .map((k) => ({
        atMs: Math.max(0, Math.round(k.atMs)),
        label: clip(k.label, 100),
      })),
  };
  if (m.scholarId) body.scholarId = m.scholarId;
  else if (m.speakerName && m.speakerName.trim())
    body.speakerName = clip(m.speakerName, 255);
  if (m.seriesId) {
    body.seriesId = m.seriesId;
    if (m.episodeNumber !== null) body.episodeNumber = m.episodeNumber; // an episode only makes sense inside a series
  }
  if (m.categoryId) body.categoryId = m.categoryId;
  if (m.language) body.language = m.language;
  if (m.venue.trim()) body.venue = clip(m.venue, 255);
  if (m.notes.trim()) body.notes = clip(m.notes, 1000);
  if (m.trimStartMs !== null)
    body.trimStartMs = Math.max(0, Math.round(m.trimStartMs));
  if (m.trimEndMs !== null)
    body.trimEndMs = Math.max(0, Math.round(m.trimEndMs));
  if (i.appVersion) body.appVersion = i.appVersion.slice(0, 32);
  if (i.deviceModel) body.deviceModel = i.deviceModel.slice(0, 128);
  return body;
}

export const buildPresignBody = (
  submissionId: string,
  sizeBytes: number,
  mime: string = MIME,
) => ({ clientSubmissionId: submissionId, mimeType: mime, sizeBytes });
export const buildConfirmBody = (
  submissionId: string,
  sizeBytes: number,
  durationMs: number,
  filename: string,
  mime: string = MIME,
) => ({
  clientSubmissionId: submissionId,
  mimeType: mime,
  sizeBytes,
  durationSecs: Math.max(1, Math.round(durationMs / 1000)),
  filename,
});

// ── response validation (the server owns these shapes) ───────────────────────
const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export type Presign =
  | { alreadyUploaded: true; assetId: string }
  | {
      alreadyUploaded: false;
      uploadUrl: string;
      headers: Record<string, string>;
    };

export function parsePresign(v: unknown, mime: string = MIME): Presign | null {
  if (!isRec(v)) return null;
  if (v.alreadyUploaded === true)
    return typeof v.assetId === "string" && v.assetId
      ? { alreadyUploaded: true, assetId: v.assetId }
      : null;
  if (
    v.alreadyUploaded !== false ||
    typeof v.uploadUrl !== "string" ||
    !/^https:\/\//.test(v.uploadUrl) ||
    !isRec(v.headers)
  )
    return null;
  const headers: Record<string, string> = {};
  for (const [k, val] of Object.entries(v.headers))
    if (typeof val === "string") headers[k] = val;
  return headers["Content-Type"] === mime
    ? { alreadyUploaded: false, uploadUrl: v.uploadUrl, headers }
    : null;
}

export const parseConfirm = (v: unknown): string | null =>
  isRec(v) && typeof v.assetId === "string" && v.assetId ? v.assetId : null;

export function parseCreated(
  v: unknown,
): { id: string; status: string; duplicate: boolean } | null {
  return isRec(v) && typeof v.id === "string" && typeof v.status === "string"
    ? { id: v.id, status: v.status, duplicate: v.duplicate === true }
    : null;
}
