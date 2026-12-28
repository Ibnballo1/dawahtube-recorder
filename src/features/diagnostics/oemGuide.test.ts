import { describe, expect, it } from "vitest";
import { detectOem, guideFor } from "./oemGuide";

describe("detectOem", () => {
  it("recognises the Transsion brands used in your market", () => {
    expect(detectOem("TECNO", "TECNO")).toBe("transsion");
    expect(detectOem("Infinix", "INFINIX MOBILITY LIMITED")).toBe("transsion");
    expect(detectOem("itel", "ITEL")).toBe("transsion");
  });
  it("recognises the other big brands, including sub-brands", () => {
    expect(detectOem("samsung", "samsung")).toBe("samsung");
    expect(detectOem("Redmi", "Xiaomi")).toBe("xiaomi");
    expect(detectOem("POCO", "Xiaomi")).toBe("xiaomi");
    expect(detectOem("HONOR", "HUAWEI")).toBe("huawei");
    expect(detectOem("realme", "realme")).toBe("oppo");
    expect(detectOem("vivo", "vivo")).toBe("vivo");
    expect(detectOem("OnePlus", "OnePlus")).toBe("oneplus");
  });
  it("falls back to the generic guide", () => {
    expect(detectOem("Google", "Google")).toBe("other");
    expect(detectOem(null, null)).toBe("other");
  });
});

describe("guideFor", () => {
  it("every guide has steps, mentions the app by name, and warns that menu names vary", () => {
    for (const id of [
      "transsion",
      "samsung",
      "xiaomi",
      "huawei",
      "oppo",
      "vivo",
      "oneplus",
      "other",
    ] as const) {
      const g = guideFor(id);
      expect(g.steps.length > 1).toBe(true);
      expect(g.steps.some((s) => s.includes("Da'wahTube Recorder"))).toBe(true);
      expect(g.note.length > 0).toBe(true);
    }
  });
});
