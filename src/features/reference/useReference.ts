import { useEffect, useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";
import { api } from "@/core/api/client";
import { authClient } from "@/features/auth/authClient";
import {
  applyResponse,
  parseCache,
  parseReferenceResponse,
  type ReferenceCache,
} from "./reference";

interface Snap {
  data: ReferenceCache | null;
  refreshing: boolean;
  error: string | null;
}

const cacheFile = (): File => new File(Paths.document, "reference.json");
const listeners = new Set<() => void>();
let snap: Snap | null = null;
let inFlight: Promise<void> | null = null;
let lastAttempt = 0;

function readDisk(): ReferenceCache | null {
  try {
    const f = cacheFile();
    return f.exists ? parseCache(f.textSync()) : null;
  } catch (e) {
    console.error("[reference] cache unreadable", e);
    return null;
  }
}

const get = (): Snap =>
  (snap ??= { data: readDisk(), refreshing: false, error: null });
function set(patch: Partial<Snap>): void {
  snap = { ...get(), ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** Downloads the lists when the server says they changed. Never throws: offline simply keeps the cache. */
export function refreshReference(): Promise<void> {
  if (inFlight) return inFlight;
  lastAttempt = Date.now();
  inFlight = (async () => {
    set({ refreshing: true, error: null });
    try {
      const version = get().data?.version;
      const raw = await api<unknown>(
        `/api/v1/recorder/reference${version ? `?version=${encodeURIComponent(version)}` : ""}`,
      );
      const parsed = parseReferenceResponse(raw);
      if (!parsed)
        throw new Error(
          "The server's reference lists were in an unexpected format.",
        );
      const next = applyResponse(get().data, parsed, Date.now());
      if (next) {
        const f = cacheFile();
        f.create({ overwrite: true });
        f.write(JSON.stringify(next));
        set({ data: next });
      }
    } catch (e) {
      console.warn("[reference] refresh failed", e);
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ refreshing: false });
      inFlight = null;
    }
  })();
  return inFlight;
}

const HOUR = 3_600_000;

export function useReference(
  autoRefresh = true,
): Snap & { refresh: () => Promise<void> } {
  const s = useSyncExternalStore(subscribe, get, get);
  useEffect(() => {
    if (!autoRefresh || !authClient.getCookie() || get().refreshing) return;
    const stale =
      !get().data || Date.now() - (get().data?.fetchedAt ?? 0) > HOUR;
    if (stale && Date.now() - lastAttempt > 60_000) void refreshReference();
  }, [autoRefresh]);
  return { ...s, refresh: refreshReference };
}
