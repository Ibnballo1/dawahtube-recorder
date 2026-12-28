import { describe, expect, it } from "vitest";
import {
  classifyRecovery,
  parseManifest,
  pickNewest,
  serializeManifest,
  type SessionManifest,
} from "./manifest";

const base: SessionManifest = {
  version: 1,
  seq: 3,
  id: "s1",
  createdAt: 1000,
  preset: {
    container: "aac_adts",
    encoder: "aac",
    source: "mic",
    sampleRate: 16000,
    bitRate: 16000,
  },
  status: "recording",
  parts: [
    { uri: "file:///a.aac", fileName: "a.aac", startedAt: 1100 },
    { uri: "file:///b.aac", fileName: "b.aac", startedAt: 2000 },
  ],
  markers: [{ atMs: 5000, label: "Q&A starts" }],
  durationMs: 9000,
  appVersion: "0.0.1",
  deviceModel: "TECNO CD6j",
  final: null,
};

describe("manifest", () => {
  it("round-trips", () => {
    expect(parseManifest(serializeManifest(base))).toEqual(base);
  });
  it("round-trips a finalized manifest", () => {
    const f: SessionManifest = {
      ...base,
      status: "finalized",
      final: {
        fileName: "original.aac",
        sizeBytes: 10,
        durationSec: 1.5,
        frames: 23,
        avgKbps: 16.9,
        finalizedAt: 5,
        stopReason: "user",
      },
    };
    expect(parseManifest(serializeManifest(f))).toEqual(f);
  });
  it("round-trips an imported file", () => {
    const f: SessionManifest = {
      ...base,
      status: "finalized",
      parts: [],
      source: "import",
      final: {
        fileName: "original.ogg",
        mime: "audio/ogg",
        originalName: "PTT-20261224-WA0003.opus",
        sizeBytes: 100,
        durationSec: 30,
        frames: 0,
        avgKbps: 27,
        finalizedAt: 5,
        stopReason: "user",
      },
    };
    expect(parseManifest(serializeManifest(f))).toEqual(f);
  });
  it("rejects torn or wrong-shaped JSON instead of crashing", () => {
    expect(parseManifest('{"version":1,"seq":3,"id":"s1"')).toBeNull();
    expect(parseManifest("")).toBeNull();
    expect(parseManifest(JSON.stringify({ ...base, version: 2 }))).toBeNull();
    expect(
      parseManifest(JSON.stringify({ ...base, parts: [{ uri: 1 }] })),
    ).toBeNull();
    expect(
      parseManifest(JSON.stringify({ ...base, status: "weird" })),
    ).toBeNull();
  });
  it("keeps the newest valid slot when the other is damaged", () => {
    const older = { ...base, seq: 4 };
    const newer = { ...base, seq: 5, durationMs: 12000 };
    expect(pickNewest([older, newer])?.seq).toBe(5);
    expect(pickNewest([null, older])?.seq).toBe(4);
    expect(pickNewest([null, null])).toBeNull();
  });
});

describe("classifyRecovery", () => {
  it("done when finalized and the file exists", () => {
    expect(
      classifyRecovery({ ...base, status: "finalized" }, {}, 500).kind,
    ).toBe("done");
  });
  it("recoverable keeps only parts that have bytes", () => {
    const r = classifyRecovery(
      base,
      { "file:///a.aac": 0, "file:///b.aac": 2048 },
      0,
    );
    expect(r.kind).toBe("recoverable");
    if (r.kind === "recoverable")
      expect(r.parts.map((p) => p.fileName)).toEqual(["b.aac"]);
  });
  it("finalized but its file vanished falls back to the parts", () => {
    expect(
      classifyRecovery(
        { ...base, status: "finalized" },
        { "file:///a.aac": 10 },
        0,
      ).kind,
    ).toBe("recoverable");
  });
  it("empty when nothing has bytes", () => {
    expect(classifyRecovery(base, {}, 0).kind).toBe("empty");
    expect(classifyRecovery({ ...base, parts: [] }, {}, 0).kind).toBe("empty");
  });
});
