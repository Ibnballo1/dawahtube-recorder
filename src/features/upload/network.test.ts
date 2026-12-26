import { describe, expect, it } from "vitest";
import { networkVerdict, type NetState } from "./network";

const n = (o: Partial<NetState>): NetState => ({
  connected: true,
  reachable: true,
  type: "wifi",
  expensive: false,
  ...o,
});

describe("networkVerdict", () => {
  it("home Wi-Fi is fine", () =>
    expect(networkVerdict(n({}), false)).toBe("ok"));
  it("mobile data waits when Wi-Fi only", () =>
    expect(
      networkVerdict(n({ type: "cellular", expensive: true }), false),
    ).toBe("waitingWifi"));
  it("a phone hotspot is Wi-Fi but metered: treated as mobile data", () =>
    expect(networkVerdict(n({ expensive: true }), false)).toBe("waitingWifi"));
  it("mobile data is fine once allowed", () =>
    expect(networkVerdict(n({ type: "cellular", expensive: true }), true)).toBe(
      "ok",
    ));
  it("offline is offline, even if allowed", () => {
    expect(networkVerdict(n({ connected: false, type: "none" }), true)).toBe(
      "offline",
    );
    expect(networkVerdict(n({ reachable: false }), true)).toBe("offline");
  });
  it("unknown reachability is given the benefit of the doubt", () =>
    expect(networkVerdict(n({ reachable: null }), false)).toBe("ok"));
  it("metered status unknown on Wi-Fi counts as Wi-Fi", () =>
    expect(networkVerdict(n({ expensive: null }), false)).toBe("ok"));
});
