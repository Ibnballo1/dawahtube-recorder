// Pure. What the importer understands, found from the file's first bytes (names and mime types lie).
// `uploadSupported` mirrors what the Da'wahTube server accepts TODAY (audio/aac and audio/mp4 only).
// When the web side adds a format and a transcoding step, flip that one flag.

export type Probe = "adts" | "mp4" | "ogg";

export interface ImportFormat {
  id: "aac" | "m4a" | "ogg";
  ext: string; // extension of the stored copy
  mime: string; // content type sent to the server
  probe: Probe;
  uploadSupported: boolean;
  label: string;
}

export const FORMATS: readonly ImportFormat[] = [
  {
    id: "aac",
    ext: "aac",
    mime: "audio/aac",
    probe: "adts",
    uploadSupported: true,
    label: "AAC",
  },
  {
    id: "m4a",
    ext: "m4a",
    mime: "audio/mp4",
    probe: "mp4",
    uploadSupported: true,
    label: "M4A",
  },
  {
    id: "ogg",
    ext: "ogg",
    mime: "audio/ogg",
    probe: "ogg",
    uploadSupported: false,
    label: "Ogg/Opus voice note",
  },
];

export function detectFormat(head: Uint8Array): ImportFormat | null {
  const find = (id: ImportFormat["id"]) =>
    FORMATS.find((f) => f.id === id) ?? null;
  if (
    head.length >= 4 &&
    head[0] === 0x4f &&
    head[1] === 0x67 &&
    head[2] === 0x67 &&
    head[3] === 0x53
  )
    return find("ogg");
  if (
    head.length >= 8 &&
    head[4] === 0x66 &&
    head[5] === 0x74 &&
    head[6] === 0x79 &&
    head[7] === 0x70
  )
    return find("m4a"); // "ftyp"
  if (head.length >= 2 && head[0] === 0xff && ((head[1] ?? 0) & 0xf0) === 0xf0)
    return find("aac");
  return null;
}

/** Recordings made in the app have no mime in their manifest: they are always ADTS AAC. */
export const mimeOf = (m: string | undefined): string => m ?? "audio/aac";
export const isUploadable = (mime: string | undefined): boolean =>
  FORMATS.some((f) => f.mime === mimeOf(mime) && f.uploadSupported);
export const extOf = (mime: string | undefined): string =>
  FORMATS.find((f) => f.mime === mimeOf(mime))?.ext ?? "aac";
