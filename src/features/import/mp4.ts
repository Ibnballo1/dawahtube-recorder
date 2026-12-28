// Pure. Reads the duration of an M4A/MP4 file from its 'mvhd' box without decoding anything.
// The 'moov' box can be at the start or at the very end of the file, so top-level boxes are walked by size.

export type ReadAt = (offset: number, length: number) => Uint8Array;

const u32 = (b: Uint8Array, o: number): number =>
  (b[o] ?? 0) * 2 ** 24 +
  (((b[o + 1] ?? 0) << 16) | ((b[o + 2] ?? 0) << 8) | (b[o + 3] ?? 0));
const u64 = (b: Uint8Array, o: number): number =>
  u32(b, o) * 2 ** 32 + u32(b, o + 4);
const tag = (b: Uint8Array, o: number): string =>
  String.fromCharCode(b[o] ?? 0, b[o + 1] ?? 0, b[o + 2] ?? 0, b[o + 3] ?? 0);

interface Box {
  type: string;
  start: number;
  header: number;
  end: number;
}

function boxAt(read: ReadAt, off: number, limit: number): Box | null {
  if (off + 8 > limit) return null;
  const h = read(off, 16);
  if (h.length < 8) return null;
  let size = u32(h, 0);
  let header = 8;
  if (size === 1) {
    if (h.length < 16) return null;
    size = u64(h, 8);
    header = 16;
  } else if (size === 0) {
    size = limit - off;
  }
  if (size < header || off + size > limit) return null;
  return { type: tag(h, 4), start: off, header, end: off + size };
}

export function mp4DurationSec(read: ReadAt, fileSize: number): number | null {
  for (let off = 0; ; ) {
    const box = boxAt(read, off, fileSize);
    if (!box) return null;
    if (box.type === "moov") return mvhdDuration(read, box);
    off = box.end;
  }
}

function mvhdDuration(read: ReadAt, moov: Box): number | null {
  for (let off = moov.start + moov.header; ; ) {
    const box = boxAt(read, off, moov.end);
    if (!box) return null;
    if (box.type === "mvhd") {
      const d = read(box.start + box.header, 32);
      const version = d[0] ?? 0;
      const timescale = version === 1 ? u32(d, 20) : u32(d, 12);
      const duration = version === 1 ? u64(d, 24) : u32(d, 16);
      return timescale > 0 && duration > 0 ? duration / timescale : null;
    }
    off = box.end;
  }
}
