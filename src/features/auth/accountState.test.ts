import { describe, expect, it } from "vitest";
import { deriveAccountState, type AccountCache, type MeQuery } from "./accountState";

const approved: AccountCache = { userId: "u1", email: "a@b.c", name: null, canRecord: true, checkedAt: 1 };
const notApproved: AccountCache = { ...approved, canRecord: false };
const base = { cacheLoaded: true, cache: null as AccountCache | null, hasCookie: true, me: { status: "loading" } as MeQuery };

describe("deriveAccountState", () => {
  it("waits for the local cache before deciding", () => {
    expect(deriveAccountState({ ...base, cacheLoaded: false }).kind).toBe("loading");
  });
  it("never-activated phone with no session is signed out", () => {
    expect(deriveAccountState({ ...base, hasCookie: false }).kind).toBe("signedOut");
  });
  it("approved phone with no session can still record, with a banner", () => {
    expect(deriveAccountState({ ...base, hasCookie: false, cache: approved })).toEqual({ kind: "ready", banner: "sessionExpired" });
  });
  it("approved phone is ready immediately while the check is in flight", () => {
    expect(deriveAccountState({ ...base, cache: approved })).toEqual({ kind: "ready", banner: null });
  });
  it("unknown phone shows loading while the check is in flight", () => {
    expect(deriveAccountState(base).kind).toBe("loading");
  });
  it("server says approved -> ready, not approved -> waiting", () => {
    expect(deriveAccountState({ ...base, me: { status: "success", canRecord: true } })).toEqual({ kind: "ready", banner: null });
    expect(deriveAccountState({ ...base, me: { status: "success", canRecord: false } }).kind).toBe("waiting");
  });
  it("revoked approval wins over a stale approved cache", () => {
    expect(deriveAccountState({ ...base, cache: approved, me: { status: "success", canRecord: false } }).kind).toBe("waiting");
  });
  it("401: signed out if never approved, banner if approved before", () => {
    const me: MeQuery = { status: "error", httpStatus: 401 };
    expect(deriveAccountState({ ...base, me }).kind).toBe("signedOut");
    expect(deriveAccountState({ ...base, cache: approved, me })).toEqual({ kind: "ready", banner: "sessionExpired" });
  });
  it("offline or 5xx: error if never approved, offline banner if approved", () => {
    for (const httpStatus of [0, 500, 503]) {
      const me: MeQuery = { status: "error", httpStatus };
      expect(deriveAccountState({ ...base, cache: notApproved, me }).kind).toBe("error");
      expect(deriveAccountState({ ...base, cache: approved, me })).toEqual({ kind: "ready", banner: "offline" });
    }
  });
  it("404 means the server lacks /recorder/me", () => {
    const me: MeQuery = { status: "error", httpStatus: 404 };
    expect(deriveAccountState({ ...base, me }).kind).toBe("serverUnsupported");
    expect(deriveAccountState({ ...base, cache: approved, me })).toEqual({ kind: "ready", banner: null });
  });
});
