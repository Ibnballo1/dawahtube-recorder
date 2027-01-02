import { describe, expect, it } from "vitest";
import { parseMineList, stateLabel } from "./mine";

const base = {
  id: "rec_1",
  title: "Tafsir",
  speaker: "Shaykh Ahmad",
  language: "ar",
  recordedOn: "2026-12-01",
  durationSecs: 600,
  createdAt: "2026-12-02T10:00:00.000Z",
  reviewedAt: null,
  status: "pending",
  state: "pending",
  rejectedReason: null,
  lecture: null,
};

describe("parseMineList", () => {
  it("parses a pending item", () => {
    const [x] = parseMineList([base]);
    expect(x?.state).toBe("pending");
    expect(x?.lectureUrl).toBeNull();
  });
  it("keeps the rejection reason only when rejected", () => {
    expect(
      parseMineList([
        {
          ...base,
          state: "rejected",
          status: "rejected",
          rejectedReason: "Too much noise",
        },
      ])[0]?.rejectedReason,
    ).toBe("Too much noise");
    expect(
      parseMineList([{ ...base, rejectedReason: "stale" }])[0]?.rejectedReason,
    ).toBeNull();
  });
  it("exposes the public URL only once published", () => {
    const lecture = {
      id: "l1",
      status: "published",
      url: "https://x.test/lectures/a",
    };
    expect(
      parseMineList([{ ...base, state: "published", lecture }])[0]?.lectureUrl,
    ).toBe("https://x.test/lectures/a");
    expect(
      parseMineList([{ ...base, state: "approved", lecture }])[0]?.lectureUrl,
    ).toBeNull();
  });
  it("skips unknown states and malformed items, and tolerates a non-list", () => {
    expect(
      parseMineList([base, { ...base, state: "weird" }, { id: 5 }, null])
        .length,
    ).toBe(1);
    expect(parseMineList({ nope: true })).toEqual([]);
  });
  it("knows when removal was already requested", () => {
    expect(
      parseMineList([
        {
          ...base,
          state: "published",
          removalRequestedAt: "2026-12-30T10:00:00.000Z",
        },
      ])[0]?.removalRequested,
    ).toBe(true);
    expect(
      parseMineList([
        { ...base, state: "published", removalRequestedAt: null },
      ])[0]?.removalRequested,
    ).toBe(false);
    expect(
      parseMineList([{ ...base, state: "published" }])[0]?.removalRequested,
    ).toBe(false);
  });
  it("labels", () => {
    expect(stateLabel("pending")).toBe("In review");
    expect(stateLabel("removed")).toBe("Removed");
  });
});
