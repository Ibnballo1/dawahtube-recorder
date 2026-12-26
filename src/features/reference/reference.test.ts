import { describe, expect, it } from "vitest";
import {
  applyResponse,
  normalize,
  parseCache,
  parseReferenceResponse,
  searchByName,
  searchScholars,
  seriesFor,
  type ReferenceCache,
  type Scholar,
} from "./reference";

const sch = (
  id: string,
  name: string,
  arabicName: string | null = null,
  honorifics: string | null = null,
): Scholar => ({
  id,
  slug: id,
  name,
  honorifics,
  arabicName,
  displayName: [honorifics, name].filter(Boolean).join(" "),
});
const scholars = [
  sch("1", "Ahmad Bello", "أحمد بللو", "Shaykh"),
  sch("2", "Abdullateef Ọlámilékan"),
  sch("3", "Muhammad Al-Albani", "محمد ناصر الدين الألباني"),
  sch("4", "Yusuf Ibrahim"),
];
const full = {
  changed: true,
  version: "v1",
  serverTime: "2026-12-24T10:00:00.000Z",
  scholars,
  series: [
    {
      id: "se1",
      slug: "a",
      title: "Kitab at-Tawheed",
      scholarId: "1",
      itemCount: 3,
    },
    {
      id: "se2",
      slug: "b",
      title: "Ramadan Reminders",
      scholarId: null,
      itemCount: 0,
    },
    { id: "se3", slug: "c", title: "Other", scholarId: "3", itemCount: 1 },
  ],
  categories: [{ id: "c1", slug: "aqeedah", name: "Aqeedah" }],
  languages: [{ code: "yo", name: "Yoruba", native: "Yorùbá", rtl: false }],
};

describe("normalize", () => {
  it("strips Latin diacritics and case", () => {
    expect(normalize("Ọlámilékan")).toBe("olamilekan");
    expect(normalize("Yorùbá")).toBe("yoruba");
    expect(normalize("  Al-Albani ")).toBe("al albani");
  });
  it("unifies Arabic letter variants and removes marks", () => {
    expect(normalize("أحمد")).toBe(normalize("احمد"));
    expect(normalize("مُحَمَّد")).toBe(normalize("محمد"));
    expect(normalize("الألباني")).toBe(normalize("الالباني"));
  });
});

describe("searchScholars", () => {
  it("finds by Latin name, honorific and Arabic name", () => {
    expect(searchScholars(scholars, "bello")[0]?.id).toBe("1");
    expect(searchScholars(scholars, "shaykh")[0]?.id).toBe("1");
    expect(searchScholars(scholars, "احمد")[0]?.id).toBe("1");
    expect(searchScholars(scholars, "الباني")[0]?.id).toBe("3");
  });
  it("matches Yoruba names typed without diacritics", () => {
    expect(searchScholars(scholars, "olamilekan")[0]?.id).toBe("2");
  });
  it("ranks prefix matches above substring matches and respects the limit", () => {
    expect(searchScholars(scholars, "ab")[0]?.id).toBe("2");
    expect(searchScholars(scholars, "", 2).length).toBe(2);
  });
  it("returns nothing for no match", () => {
    expect(searchScholars(scholars, "zzzz")).toEqual([]);
  });
  it("searchByName works for series", () => {
    expect(searchByName(full.series, (s) => s.title, "tawheed")[0]?.id).toBe(
      "se1",
    );
  });
});

describe("seriesFor", () => {
  it("scholar's series first, then unassigned, never another scholar's", () => {
    expect(seriesFor(full.series, "1").map((s) => s.id)).toEqual([
      "se1",
      "se2",
    ]);
    expect(seriesFor(full.series, null).length).toBe(3);
  });
});

describe("responses and cache", () => {
  it("parses a full response and an unchanged response", () => {
    expect(parseReferenceResponse(full)?.changed).toBe(true);
    expect(
      parseReferenceResponse({
        changed: false,
        version: "v1",
        serverTime: "t",
      }),
    ).toEqual({ changed: false, version: "v1", serverTime: "t" });
  });
  it("drops broken rows instead of failing the whole payload", () => {
    const r = parseReferenceResponse({
      ...full,
      scholars: [...scholars, { id: 5 }, null],
    });
    expect(r && r.changed ? r.scholars.length : -1).toBe(4);
  });
  it("rejects a response that is not the contract", () => {
    expect(parseReferenceResponse({ version: "v1" })).toBeNull();
    expect(
      parseReferenceResponse({
        changed: true,
        version: "v1",
        serverTime: "t",
        scholars: "x",
      }),
    ).toBeNull();
    expect(parseReferenceResponse(null)).toBeNull();
  });
  it("applyResponse replaces on change and only refreshes the stamp when unchanged", () => {
    const parsed = parseReferenceResponse(full);
    const c1 = parsed ? applyResponse(null, parsed, 100) : null;
    expect(c1?.fetchedAt).toBe(100);
    const c2 = c1
      ? applyResponse(
          c1,
          { changed: false, version: "v1", serverTime: "t2" },
          200,
        )
      : null;
    expect(c2?.scholars.length).toBe(4);
    expect(c2?.fetchedAt).toBe(200);
    expect(
      applyResponse(
        null,
        { changed: false, version: "v1", serverTime: "t" },
        1,
      ),
    ).toBeNull();
  });
  it("round-trips through the on-disk format", () => {
    const parsed = parseReferenceResponse(full);
    const c = parsed ? applyResponse(null, parsed, 5) : null;
    const back: ReferenceCache | null = c
      ? parseCache(JSON.stringify(c))
      : null;
    expect(back).toEqual(c);
    expect(parseCache("{broken")).toBeNull();
  });
});
