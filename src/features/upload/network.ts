// Pure. "Wi-Fi only" means a connection that is not metered: a phone hotspot looks like Wi-Fi but is
// flagged as expensive on Android, and for this user base that is exactly the data they pay for.

export interface NetState {
  connected: boolean;
  reachable: boolean | null; // null = not known yet
  type: string; // "wifi" | "cellular" | "ethernet" | "none" | "unknown" ...
  expensive: boolean | null;
}

export type Verdict = "ok" | "offline" | "waitingWifi";

export const UNKNOWN_NET: NetState = {
  connected: false,
  reachable: null,
  type: "unknown",
  expensive: null,
};

export function networkVerdict(n: NetState, allowCellular: boolean): Verdict {
  if (!n.connected || n.reachable === false) return "offline";
  if (allowCellular) return "ok";
  const unmetered =
    (n.type === "wifi" || n.type === "ethernet") && n.expensive !== true;
  return unmetered ? "ok" : "waitingWifi";
}
