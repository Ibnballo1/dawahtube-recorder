import { describe, expect, it } from "vitest";
import {
  autoTitle,
  emptyMeta,
  parseMeta,
  problemsForUpload,
  readiness,
  speakerLabel,
  trimProblem,
} from "./meta";

const ready = {
  ...emptyMeta(1),
  scholarId: "s1",
  scholarLabel: "Shaykh Ahmad",
  consent: true,
};

describe("meta parsing", () => {
  it("round-trips", () => {
    const m = {
      ...ready,
      title: "Tafsir",
      seriesId: "x",
      episodeNumber: 3,
      language: "ar" as const,
      trimStartMs: 1000,
      trimEndMs: 9000,
    };
    expect(parseMeta(JSON.stringify(m))).toEqual(m);
  });
  it("tolerates missing and wrong-typed fields without throwing", () => {
    const m = parseMeta(
      '{"title":5,"language":"klingon","consent":"yes","episodeNumber":"3"}',
    );
    expect(m?.title).toBe("");
    expect(m?.language).toBeNull();
    expect(m?.consent).toBe(false); // only a real true counts
    expect(m?.episodeNumber).toBeNull();
  });
  it("rejects torn JSON and non-objects", () => {
    expect(parseMeta('{"title":"x"')).toBeNull();
    expect(parseMeta("[]")).toBeNull();
    expect(parseMeta("")).toBeNull();
  });
});

describe("titles", () => {
  const at = new Date(2026, 11, 24, 7, 5).getTime(); // local time: the same in every timezone
  it("uses a typed title when present", () => {
    expect(autoTitle({ ...ready, title: "  Tafsir of Al-Fatihah " }, at)).toBe(
      "Tafsir of Al-Fatihah",
    );
  });
  it("falls back to speaker, date and time", () => {
    expect(autoTitle(ready, at)).toBe("Shaykh Ahmad, 2026-12-24, 07:05");
    expect(
      autoTitle({ ...emptyMeta(1), speakerName: " Ustaz Musa " }, at),
    ).toBe("Ustaz Musa, 2026-12-24, 07:05");
    expect(autoTitle(emptyMeta(1), at)).toBe("Recording, 2026-12-24, 07:05");
  });
  it("prefers the scholar label over free text", () => {
    expect(speakerLabel({ ...ready, speakerName: "someone else" })).toBe(
      "Shaykh Ahmad",
    );
  });
});

describe("readiness", () => {
  it("a fresh recording needs details (consent is never assumed)", () => {
    expect(readiness(emptyMeta(1), 60000)).toBe("needsDetails");
    expect(problemsForUpload(emptyMeta(1), 60000).length).toBe(2);
  });
  it("consent plus a scholar or a typed speaker is enough", () => {
    expect(readiness(ready, 60000)).toBe("ready");
    expect(
      readiness(
        { ...emptyMeta(1), speakerName: "Ustaz Musa", consent: true },
        60000,
      ),
    ).toBe("ready");
  });
  it("consent alone is not enough, nor is a whitespace-only speaker", () => {
    expect(readiness({ ...emptyMeta(1), consent: true }, 60000)).toBe(
      "needsDetails",
    );
    expect(
      readiness({ ...emptyMeta(1), speakerName: "   ", consent: true }, 60000),
    ).toBe("needsDetails");
  });
  it("an episode number needs a series and must be a sensible integer", () => {
    expect(problemsForUpload({ ...ready, episodeNumber: 2 }, 60000)).toContain(
      "Choose a series, or clear the episode number.",
    );
    expect(
      readiness({ ...ready, seriesId: "x", episodeNumber: 2 }, 60000),
    ).toBe("ready");
    expect(
      readiness({ ...ready, seriesId: "x", episodeNumber: 0 }, 60000),
    ).toBe("needsDetails");
    expect(
      readiness({ ...ready, seriesId: "x", episodeNumber: 1.5 }, 60000),
    ).toBe("needsDetails");
  });
});

describe("trim", () => {
  it("accepts no trim, a one-sided trim and a normal trim", () => {
    expect(trimProblem(null, null, 60000)).toBeNull();
    expect(trimProblem(5000, null, 60000)).toBeNull();
    expect(trimProblem(null, 50000, 60000)).toBeNull();
    expect(trimProblem(5000, 50000, 60000)).toBeNull();
  });
  it("rejects reversed, too-short and out-of-range trims", () => {
    expect(trimProblem(50000, 5000, 60000)).not.toBeNull();
    expect(trimProblem(5000, 5500, 60000)).not.toBeNull();
    expect(trimProblem(-1, 5000, 60000)).not.toBeNull();
    expect(trimProblem(5000, 90000, 60000)).not.toBeNull();
  });
  it("a bad trim blocks upload readiness", () => {
    expect(
      readiness({ ...ready, trimStartMs: 50000, trimEndMs: 5000 }, 60000),
    ).toBe("needsDetails");
  });
});
