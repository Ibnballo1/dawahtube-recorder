import type { AdtsInfo } from "./types";

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

const isSync = (b: Uint8Array, p: number): boolean =>
  p + 1 < b.length && b[p] === 0xff && (b[p + 1] & 0xf0) === 0xf0;

/**
 * Walks every ADTS frame. Gives the real core sample rate, frame count and a
 * duration/bitrate computed from the bytes on disk (not from what we asked for).
 * Limit: HE-AAC's SBR layer is implicit, so the header shows the CORE rate/LC
 * and cannot prove SBR is active. Confirm with ffprobe or by ear.
 */
export function parseAdts(b: Uint8Array): AdtsInfo | null {
  let pos = 0;
  while (pos + 7 <= b.length && !isSync(b, pos)) pos++;
  if (pos + 7 > b.length) return null;
  const start = pos;

  const objectType = ((b[pos + 2] >> 6) & 3) + 1;
  const coreSampleRate = RATES[(b[pos + 2] >> 2) & 0xf] ?? 0;
  const channels = ((b[pos + 2] & 1) << 2) | (b[pos + 3] >> 6);
  if (!coreSampleRate) return null;

  let frames = 0;
  let syncLosses = 0;
  while (pos + 7 <= b.length) {
    if (!isSync(b, pos)) {
      syncLosses++;
      while (pos + 7 <= b.length && !isSync(b, pos)) pos++;
      continue;
    }
    const len = ((b[pos + 3] & 3) << 11) | (b[pos + 4] << 3) | (b[pos + 5] >> 5);
    if (len < 7) {
      syncLosses++;
      pos++;
      continue;
    }
    if (pos + len > b.length) break; // truncated final frame
    frames++;
    pos += len;
  }

  const durationSec = (frames * 1024) / coreSampleRate;
  return {
    frames,
    objectType,
    coreSampleRate,
    channels,
    durationSec,
    avgKbps: durationSec > 0 ? ((pos - start) * 8) / durationSec / 1000 : 0,
    syncLosses,
    trailingBytes: b.length - pos,
  };
}
