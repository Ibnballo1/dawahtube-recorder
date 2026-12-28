// Pure. Duration of an Ogg/Opus file (WhatsApp and Telegram voice notes): the last Ogg page carries the
// total number of samples at 48 kHz; the first packet ('OpusHead') carries how many leading samples to skip.

const OGG = [0x4f, 0x67, 0x67, 0x53]; // "OggS"
const find = (b: Uint8Array, pat: number[], from: number): number => {
  for (let i = from; i + pat.length <= b.length; i++)
    if (pat.every((p, k) => b[i + k] === p)) return i;
  return -1;
};

export function oggOpusDurationSec(
  head: Uint8Array,
  tail: Uint8Array,
): number | null {
  if (find(head, OGG, 0) !== 0) return null;
  const oh = find(head, [0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0); // "OpusHead"
  if (oh < 0 || oh + 12 > head.length) return null;
  const preSkip = (head[oh + 10] ?? 0) | ((head[oh + 11] ?? 0) << 8);

  for (let i = tail.length - 27; i >= 0; i--) {
    if (!OGG.every((p, k) => tail[i + k] === p)) continue;
    let g = 0; // granule position: 8 bytes little-endian at +6
    for (let k = 7; k >= 0; k--) g = g * 256 + (tail[i + 6 + k] ?? 0);
    if (g >= 2 ** 53 || g < preSkip) continue; // -1 (no packet finished on this page) or nonsense: look at the previous page
    return (g - preSkip) / 48000;
  }
  return null;
}
