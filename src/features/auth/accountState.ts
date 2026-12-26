// Pure state derivation, unit-tested. Principle: once a phone has been approved,
// RECORDING NEVER DEPENDS ON THE NETWORK OR A VALID SESSION. Only uploads do.

export interface AccountCache {
  userId: string;
  email: string;
  name: string | null;
  canRecord: boolean;
  checkedAt: number;
}

export type MeQuery =
  | { status: "idle" | "loading" }
  | { status: "success"; canRecord: boolean }
  | { status: "error"; httpStatus: number }; // 0 = no response

export type Banner = "offline" | "sessionExpired" | null;

export type AccountState =
  | { kind: "loading" }
  | { kind: "signedOut" }
  | { kind: "waiting" }
  | { kind: "ready"; banner: Banner }
  | { kind: "error" }
  | { kind: "serverUnsupported" };

interface Input {
  cacheLoaded: boolean;
  cache: AccountCache | null;
  hasCookie: boolean;
  me: MeQuery;
}

export function deriveAccountState({ cacheLoaded, cache, hasCookie, me }: Input): AccountState {
  if (!cacheLoaded) return { kind: "loading" };
  const approved = cache?.canRecord === true;

  if (!hasCookie) return approved ? { kind: "ready", banner: "sessionExpired" } : { kind: "signedOut" };

  switch (me.status) {
    case "idle":
    case "loading":
      return approved ? { kind: "ready", banner: null } : { kind: "loading" };
    case "success":
      return me.canRecord ? { kind: "ready", banner: null } : { kind: "waiting" };
    case "error":
      if (me.httpStatus === 401) return approved ? { kind: "ready", banner: "sessionExpired" } : { kind: "signedOut" };
      if (me.httpStatus === 404) return approved ? { kind: "ready", banner: null } : { kind: "serverUnsupported" };
      return approved ? { kind: "ready", banner: "offline" } : { kind: "error" };
  }
}
