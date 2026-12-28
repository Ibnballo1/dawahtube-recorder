import { describe, expect, it } from "vitest";
import {
  detectLocale,
  isRtl,
  pluralCategory,
  translate,
  type Dicts,
} from "./i18n";

const dicts: Dicts = {
  en: {
    hello: "Hello {name}",
    rec_one: "{count} recording",
    rec_other: "{count} recordings",
    only_en: "English only",
  },
  ar: {
    hello: "مرحبا {name}",
    rec_zero: "لا تسجيلات",
    rec_one: "تسجيل واحد",
    rec_two: "تسجيلان",
    rec_few: "{count} تسجيلات",
    rec_many: "{count} تسجيلًا",
    rec_other: "{count} تسجيل",
  },
};

describe("translate", () => {
  it("fills placeholders and picks the language", () => {
    expect(translate(dicts, "en", "hello", { name: "Musa" })).toBe(
      "Hello Musa",
    );
    expect(translate(dicts, "ar", "hello", { name: "موسى" })).toBe(
      "مرحبا موسى",
    );
  });
  it("falls back to English key by key, then to the key itself", () => {
    expect(translate(dicts, "ar", "only_en")).toBe("English only");
    expect(translate(dicts, "yo", "hello", { name: "A" })).toBe("Hello A");
    expect(translate(dicts, "en", "missing.key")).toBe("missing.key");
  });
  it("plurals follow the language's rules", () => {
    expect(translate(dicts, "en", "rec", { count: 1 })).toBe("1 recording");
    expect(translate(dicts, "en", "rec", { count: 0 })).toBe("0 recordings");
    expect(translate(dicts, "ar", "rec", { count: 0 })).toBe("لا تسجيلات");
    expect(translate(dicts, "ar", "rec", { count: 2 })).toBe("تسجيلان");
    expect(translate(dicts, "ar", "rec", { count: 5 })).toBe("5 تسجيلات");
    expect(translate(dicts, "ar", "rec", { count: 15 })).toBe("15 تسجيلًا");
    expect(translate(dicts, "ar", "rec", { count: 100 })).toBe("100 تسجيل");
  });
  it("an unknown placeholder stays visible", () => {
    expect(translate(dicts, "en", "hello", {})).toBe("Hello {name}");
  });
});

describe("locale helpers", () => {
  it("detects the phone language", () => {
    expect(detectLocale("ar_EG")).toBe("ar");
    expect(detectLocale("ha-NG")).toBe("ha");
    expect(detectLocale("yo_NG")).toBe("yo");
    expect(detectLocale("fr_FR")).toBe("en");
    expect(detectLocale(null)).toBe("en");
  });
  it("only Arabic is right to left here", () => {
    expect(isRtl("ar")).toBe(true);
    expect(isRtl("ha")).toBe(false);
    expect(pluralCategory("en", 1)).toBe("one");
  });
});
