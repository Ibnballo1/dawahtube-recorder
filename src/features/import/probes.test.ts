import { describe, expect, it } from "vitest";
import { detectFormat, extOf, isUploadable, mimeOf } from "./importFormats";
import { mp4DurationSec, type ReadAt } from "./mp4";
import { oggOpusDurationSec } from "./ogg";

const be32 = (n: number) => [
  (n >>> 24) & 255,
  (n >>> 16) & 255,
  (n >>> 8) & 255,
  n & 255,
];
const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0));
const box = (type: string, payload: number[]) => [
  ...be32(8 + payload.length),
  ...ascii(type),
  ...payload,
];
const mvhd = (timescale: number, duration: number) =>
  box("mvhd", [
    0,
    0,
    0,
    0,
    ...be32(0),
    ...be32(0),
    ...be32(timescale),
    ...be32(duration),
    ...new Array(80).fill(0),
  ]);
const reader = (bytes: number[]): ReadAt => {
  const u = Uint8Array.from(bytes);
  return (o, l) => u.slice(o, o + l);
};

describe("mp4DurationSec", () => {
  const ftyp = box("ftyp", [
    ...ascii("M4A "),
    0,
    0,
    0,
    0,
    ...ascii("M4A "),
    ...ascii("isom"),
  ]);
  const mdat = box("mdat", new Array(500).fill(7));
  it("moov at the end (typical phone voice memo)", () => {
    const f = [...ftyp, ...mdat, ...box("moov", mvhd(1000, 90_500))];
    expect(mp4DurationSec(reader(f), f.length)).toBe(90.5);
  });
  it("moov at the start (faststart)", () => {
    const f = [...ftyp, ...box("moov", mvhd(44100, 44100 * 60)), ...mdat];
    expect(mp4DurationSec(reader(f), f.length)).toBe(60);
  });
  it("moov that has other children before mvhd", () => {
    const f = [
      ...ftyp,
      ...box("moov", [...box("free", [1, 2, 3]), ...mvhd(600, 1200)]),
    ];
    expect(mp4DurationSec(reader(f), f.length)).toBe(2);
  });
  it("a truncated or non-mp4 file gives null instead of throwing", () => {
    const f = [...ftyp, ...mdat];
    expect(mp4DurationSec(reader(f), f.length)).toBeNull();
    expect(mp4DurationSec(reader([1, 2, 3]), 3)).toBeNull();
    expect(
      mp4DurationSec(reader([...be32(9999), ...ascii("moov")]), 8),
    ).toBeNull();
  });
  it("a zero timescale is rejected", () => {
    const f = [...ftyp, ...box("moov", mvhd(0, 100))];
    expect(mp4DurationSec(reader(f), f.length)).toBeNull();
  });
});

function oggPage(granule: number, headerType = 0): number[] {
  const g: number[] = [];
  let v = granule < 0 ? 2 ** 53 : granule; // -1 is represented as all 0xFF below
  for (let i = 0; i < 8; i++) {
    g.push(granule < 0 ? 255 : v % 256);
    v = Math.floor(v / 256);
  }
  return [
    ...ascii("OggS"),
    0,
    headerType,
    ...g,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    0,
  ];
}
const opusHead = (preSkip: number) => [
  ...oggPage(0, 2),
  ...ascii("OpusHead"),
  1,
  1,
  preSkip & 255,
  preSkip >> 8,
  0x80,
  0xbb,
  0,
  0,
  0,
  0,
  0,
];

describe("oggOpusDurationSec", () => {
  it("(granule - pre-skip) / 48000 from the last page", () => {
    const head = Uint8Array.from(opusHead(312));
    const tail = Uint8Array.from([
      ...oggPage(1000),
      ...new Array(100).fill(9),
      ...oggPage(48000 * 30 + 312),
    ]);
    expect(oggOpusDurationSec(head, tail)).toBe(30);
  });
  it("skips a last page whose granule is -1 and uses the one before", () => {
    const head = Uint8Array.from(opusHead(0));
    const tail = Uint8Array.from([
      ...oggPage(48000 * 5),
      ...new Array(50).fill(1),
      ...oggPage(-1),
    ]);
    expect(oggOpusDurationSec(head, tail)).toBe(5);
  });
  it("is null for anything that is not Ogg/Opus", () => {
    expect(
      oggOpusDurationSec(Uint8Array.from([1, 2, 3]), new Uint8Array(100)),
    ).toBeNull();
    expect(
      oggOpusDurationSec(
        Uint8Array.from([...oggPage(0, 2), ...ascii("vorbis...........")]),
        new Uint8Array(100),
      ),
    ).toBeNull();
  });
});

describe("detectFormat", () => {
  it("recognises the three formats by their first bytes", () => {
    expect(
      detectFormat(Uint8Array.from([0xff, 0xf1, 0x40, 0x40, 0, 0, 0, 0]))?.id,
    ).toBe("aac");
    expect(
      detectFormat(Uint8Array.from([0, 0, 0, 0x20, ...ascii("ftypM4A ")]))?.id,
    ).toBe("m4a");
    expect(detectFormat(Uint8Array.from([...ascii("OggS"), 0, 2]))?.id).toBe(
      "ogg",
    );
  });
  it("rejects everything else (mp3, wav, text)", () => {
    expect(detectFormat(Uint8Array.from(ascii("ID3\u0003")))).toBeNull();
    expect(detectFormat(Uint8Array.from(ascii("RIFF....WAVE")))).toBeNull();
    expect(detectFormat(new Uint8Array(0))).toBeNull();
  });
  it("uploads: only what the server accepts today", () => {
    expect(isUploadable(undefined)).toBe(true); // recordings made in the app
    expect(isUploadable("audio/aac")).toBe(true);
    expect(isUploadable("audio/mp4")).toBe(true);
    expect(isUploadable("audio/ogg")).toBe(false);
    expect(mimeOf(undefined)).toBe("audio/aac");
    expect(extOf("audio/mp4")).toBe("m4a");
  });
});
