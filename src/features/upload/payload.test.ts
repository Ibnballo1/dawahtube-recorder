import { describe, expect, it } from "vitest";
import { emptyMeta, type RecordingMeta } from "@/features/metadata/meta";
import {
  buildConfirmBody,
  buildCreateBody,
  buildPresignBody,
  localDate,
  newSubmissionId,
  parseConfirm,
  parseCreated,
  parsePresign,
} from "./payload";

const at = new Date(2026, 11, 24, 7, 5).getTime();
const ready: RecordingMeta = {
  ...emptyMeta(1),
  scholarId: "sch1",
  scholarLabel: "Shaykh Ahmad",
  consent: true,
};
const base = {
  submissionId: "11111111-1111-4111-8111-111111111111",
  assetId: "ast_1",
  createdAt: at,
  durationMs: 90_400,
  markers: [],
  appVersion: "0.0.1",
  deviceModel: "TECNO CD6j",
  now: at + 1000,
};

describe("newSubmissionId", () => {
  it("is a v4 UUID the server's zod .uuid() accepts, and differs between calls", () => {
    const re =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const a = newSubmissionId();
    expect(re.test(a)).toBe(true);
    expect(a === newSubmissionId()).toBe(false);
    expect(re.test(newSubmissionId(() => 0))).toBe(true);
    expect(re.test(newSubmissionId(() => 0.999999))).toBe(true);
  });
});

describe("buildCreateBody", () => {
  it("never sends null or empty optional fields (the server rejects null)", () => {
    const b = buildCreateBody({ ...base, meta: ready });
    expect(Object.values(b).some((v) => v === null)).toBe(false);
    expect(b).toEqual({
      clientSubmissionId: base.submissionId,
      assetId: "ast_1",
      consentGiven: true,
      title: "Shaykh Ahmad, 2026-12-24, 07:05",
      recordedOn: "2026-12-24",
      durationSecs: 90,
      markers: [],
      scholarId: "sch1",
      appVersion: "0.0.1",
      deviceModel: "TECNO CD6j",
    });
  });
  it("sends the typed speaker only when no scholar is chosen", () => {
    const typed = buildCreateBody({
      ...base,
      meta: {
        ...ready,
        scholarId: null,
        scholarLabel: null,
        speakerName: "  Ustaz Musa ",
      },
    });
    expect(typed.speakerName).toBe("Ustaz Musa");
    expect(typed.scholarId).toBeUndefined();
    expect(
      buildCreateBody({ ...base, meta: { ...ready, speakerName: "ignored" } })
        .speakerName,
    ).toBeUndefined();
  });
  it("sends an episode only inside a series", () => {
    expect(
      buildCreateBody({ ...base, meta: { ...ready, episodeNumber: 4 } })
        .episodeNumber,
    ).toBeUndefined();
    const b = buildCreateBody({
      ...base,
      meta: { ...ready, seriesId: "se1", episodeNumber: 4 },
    });
    expect([b.seriesId, b.episodeNumber]).toEqual(["se1", 4]);
  });
  it("carries language, venue, notes, category and trim; trims whitespace; omits blanks", () => {
    const b = buildCreateBody({
      ...base,
      meta: {
        ...ready,
        language: "yo",
        venue: " Masjid ",
        notes: "  ",
        categoryId: "c1",
        trimStartMs: 1000.4,
        trimEndMs: 80000,
      },
    });
    expect([
      b.language,
      b.venue,
      b.notes,
      b.categoryId,
      b.trimStartMs,
      b.trimEndMs,
    ]).toEqual(["yo", "Masjid", undefined, "c1", 1000, 80000]);
  });
  it("caps markers at 200 and labels at 100 characters, rounds times", () => {
    const markers = Array.from({ length: 250 }, (_, i) => ({
      atMs: i + 0.6,
      label: "x".repeat(150),
    }));
    const b = buildCreateBody({ ...base, meta: ready, markers });
    expect(b.markers.length).toBe(200);
    expect(b.markers[0]).toEqual({ atMs: 1, label: "x".repeat(100) });
  });
  it("duration is at least 1 second, and the date is never in the future", () => {
    expect(
      buildCreateBody({ ...base, meta: ready, durationMs: 100 }).durationSecs,
    ).toBe(1);
    expect(localDate(at + 10 * 86400000, at)).toBe("2026-12-24");
  });
  it("uses a typed title when there is one", () => {
    expect(
      buildCreateBody({ ...base, meta: { ...ready, title: "Tafsir" } }).title,
    ).toBe("Tafsir");
  });
});

describe("request bodies", () => {
  it("presign and confirm", () => {
    expect(buildPresignBody("u", 5)).toEqual({
      clientSubmissionId: "u",
      mimeType: "audio/aac",
      sizeBytes: 5,
    });
    expect(buildConfirmBody("u", 5, 90_400, "a.aac")).toEqual({
      clientSubmissionId: "u",
      mimeType: "audio/aac",
      sizeBytes: 5,
      durationSecs: 90,
      filename: "a.aac",
    });
  });
});

describe("response parsing", () => {
  it("presign: already uploaded, or a signed https URL that insists on the right Content-Type", () => {
    expect(parsePresign({ alreadyUploaded: true, assetId: "a1" })).toEqual({
      alreadyUploaded: true,
      assetId: "a1",
    });
    const ok = {
      alreadyUploaded: false,
      uploadUrl: "https://x.r2.cloudflarestorage.com/k?sig=1",
      headers: { "Content-Type": "audio/aac" },
    };
    expect(parsePresign(ok)).toEqual(ok);
    expect(parsePresign({ ...ok, uploadUrl: "http://insecure" })).toBeNull();
    expect(
      parsePresign({ ...ok, headers: { "Content-Type": "audio/mp4" } }),
    ).toBeNull();
    expect(parsePresign({ alreadyUploaded: true })).toBeNull();
    expect(parsePresign(null)).toBeNull();
  });
  it("confirm and create", () => {
    expect(parseConfirm({ assetId: "a1", alreadyConfirmed: false })).toBe("a1");
    expect(parseConfirm({})).toBeNull();
    expect(
      parseCreated({ id: "rec_1", status: "pending", duplicate: true }),
    ).toEqual({ id: "rec_1", status: "pending", duplicate: true });
    expect(parseCreated({ id: 5 })).toBeNull();
  });
});

describe("other file types (imports)", () => {
  it("presign and confirm carry the file's own mime type", () => {
    expect(buildPresignBody("u", 5, "audio/mp4").mimeType).toBe("audio/mp4");
    expect(
      buildConfirmBody("u", 5, 90_400, "a.m4a", "audio/mp4").mimeType,
    ).toBe("audio/mp4");
  });
  it("the signed Content-Type must match the type that was asked for", () => {
    const ok = {
      alreadyUploaded: false,
      uploadUrl: "https://x.r2.cloudflarestorage.com/k?sig=1",
      headers: { "Content-Type": "audio/mp4" },
    };
    expect(parsePresign(ok, "audio/mp4")).toEqual(ok);
    expect(parsePresign(ok)).toBeNull(); // default is audio/aac
  });
});
