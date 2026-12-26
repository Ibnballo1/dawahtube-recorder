import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/core/api/client";
import { isApiError } from "@/core/api/envelope";
import { env } from "@/core/env";
import { authClient } from "./authClient";
import { loadAccountCache, saveAccountCache } from "./accountCache";
import {
  deriveAccountState,
  type AccountCache,
  type AccountState,
  type MeQuery,
} from "./accountState";

export const ME_KEY = ["recorder", "me"] as const;

// BACKEND REQUIREMENT: GET /api/v1/recorder/me (see Phase 1 web handoff)
export interface RecorderMe {
  user: {
    id: string;
    name: string | null;
    email: string;
    emailVerified: boolean;
  };
  canRecord: boolean;
}

export interface AccountValue {
  state: AccountState;
  cache: AccountCache | null;
  errorMessage?: string;
  refetch: () => void;
}

export function useAccount(): AccountValue {
  authClient.useSession(); // re-render when sign-in or sign-out changes the stored cookie
  const hasCookie = Boolean(authClient.getCookie());

  const [cache, setCache] = useState<AccountCache | null>(null);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  useEffect(() => {
    loadAccountCache()
      .then(setCache)
      .catch((e: unknown) =>
        console.error("[auth] could not read account cache", e),
      )
      .finally(() => setCacheLoaded(true));
  }, []);

  const query = useQuery({
    queryKey: ME_KEY,
    queryFn: () => api<RecorderMe>("/api/v1/recorder/me"),
    enabled: hasCookie,
    retry: false,
    networkMode: "always", // fail fast offline instead of pausing
    staleTime: 60_000,
  });

  const me = query.data;
  useEffect(() => {
    if (!me) return;
    const next: AccountCache = {
      userId: me.user.id,
      email: me.user.email,
      name: me.user.name,
      canRecord: me.canRecord,
      checkedAt: Date.now(),
    };
    setCache(next);
    saveAccountCache(next).catch((e: unknown) =>
      console.error("[auth] could not save account cache", e),
    );
  }, [me]);

  let meState: MeQuery;
  if (!hasCookie) meState = { status: "idle" };
  else if (query.status === "success")
    meState = { status: "success", canRecord: query.data.canRecord };
  else if (query.status === "error")
    meState = {
      status: "error",
      httpStatus: isApiError(query.error) ? query.error.status : 0,
    };
  else meState = { status: "loading" };

  let state = deriveAccountState({
    cacheLoaded,
    cache,
    hasCookie,
    me: meState,
  });
  if (
    env.assumeApproved &&
    (state.kind === "error" || state.kind === "serverUnsupported")
  )
    state = { kind: "ready", banner: null };

  const { refetch } = query;
  return {
    state,
    cache,
    refetch: useCallback(() => void refetch(), [refetch]),
  };
}
