import { describe, expect, it } from "vitest";
import {
  filesToDelete,
  formatLine,
  logFileName,
  redact,
  tailLines,
} from "./diag";

describe("redact", () => {
  it("drops anything that looks like a secret or an address, keeps the rest", () => {
    expect(
      redact({
        ms: 5,
        token: "abc",
        Cookie: "x",
        userEmail: "a@b.c",
        password: "p",
        app: "active",
      }),
    ).toEqual({ ms: 5, app: "active" });
  });
  it("truncates long strings and nests safely", () => {
    const r = redact({
      big: "x".repeat(1000),
      deep: { a: { b: { c: { d: 1 } } } },
    });
    expect((r.big as string).length).toBeLessThan(500);
    expect(JSON.stringify(r.deep)).toContain("[object]");
  });
  it("drops functions and undefined", () => {
    expect(redact({ f: () => 1, u: undefined, ok: true })).toEqual({
      ok: true,
    });
  });
});

describe("formatLine", () => {
  it("is one line of JSON", () => {
    const l = formatLine({ t: 1, kind: "hb", data: { ms: 10 } });
    expect(l.includes("\n")).toBe(false);
    expect(JSON.parse(l)).toEqual({ t: 1, kind: "hb", data: { ms: 10 } });
  });
  it("never writes an enormous line", () => {
    const l = formatLine({
      t: 1,
      kind: "x",
      data: { list: Array.from({ length: 20 }, () => "y".repeat(399)) },
    });
    expect(l.length < 4100).toBe(true);
  });
});

describe("log files", () => {
  const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 12);
  it("names by UTC day", () => {
    expect(logFileName(day(2026, 12, 25))).toBe("log-2026-12-25.jsonl");
  });
  it("deletes only log files older than the retention window", () => {
    const names = [
      "log-2026-12-10.jsonl",
      "log-2026-12-20.jsonl",
      "log-2026-12-25.jsonl",
      "notes.txt",
      "log-bad.jsonl",
    ];
    expect(filesToDelete(names, day(2026, 12, 25), 7)).toEqual([
      "log-2026-12-10.jsonl",
    ]);
  });
});

describe("tailLines", () => {
  it("keeps the newest whole lines that fit", () => {
    expect(tailLines("a\nbb\nccc\ndddd\n", 9)).toEqual(["ccc", "dddd"]);
    expect(tailLines("", 100)).toEqual([]);
    expect(tailLines("aaaa\nbbbb", 3)).toEqual([]);
  });
});
