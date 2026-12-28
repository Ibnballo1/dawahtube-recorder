import { describe, expect, it } from "vitest";
import type { MineItem } from "./mine";
import { newOutcomes, parseSeen, snapshot } from "./mineChanges";

const item = (
  id: string,
  state: MineItem["state"],
  o: Partial<MineItem> = {},
): MineItem => ({
  id,
  title: `T-${id}`,
  speaker: null,
  language: null,
  recordedOn: null,
  durationSecs: null,
  createdAt: "",
  state,
  rejectedReason: null,
  lectureUrl: null,
  ...o,
});

describe("newOutcomes", () => {
  it("a new pending submission is not news", () =>
    expect(newOutcomes({}, [item("a", "pending")])).toEqual([]));
  it("reports a first-seen decision and a pending item that was decided", () => {
    const c = newOutcomes({ a: "pending" }, [
      item("a", "published"),
      item("b", "rejected", { rejectedReason: "Noise" }),
    ]);
    expect(c.map((x) => [x.id, x.state, x.reason])).toEqual([
      ["a", "published", null],
      ["b", "rejected", "Noise"],
    ]);
  });
  it("does not repeat what was already seen, but does report a later change", () => {
    expect(newOutcomes({ a: "published" }, [item("a", "published")])).toEqual(
      [],
    );
    expect(
      newOutcomes({ a: "approved" }, [item("a", "published")]).length,
    ).toBe(1);
  });
  it("falls back to the speaker, then a generic title", () => {
    expect(
      newOutcomes({}, [
        item("a", "approved", { title: null, speaker: "Shaykh Ahmad" }),
      ])[0]?.title,
    ).toBe("Shaykh Ahmad");
    expect(
      newOutcomes({}, [item("a", "approved", { title: null })])[0]?.title,
    ).toBe("Recording");
  });
});

describe("seen store", () => {
  it("round-trips and survives garbage", () => {
    expect(
      parseSeen(JSON.stringify(snapshot([item("a", "approved")]))),
    ).toEqual({ a: "approved" });
    expect(parseSeen("{broken")).toEqual({});
    expect(parseSeen("[]")).toEqual({});
    expect(parseSeen('{"a":"weird","b":"rejected"}')).toEqual({
      b: "rejected",
    });
  });
});
