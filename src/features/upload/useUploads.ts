import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import NetInfo, { type NetInfoState } from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/features/auth/authClient";
import { useSettings } from "@/features/settings/settings";
import { networkVerdict, type NetState } from "./network";
import {
  configureRunner,
  getStore,
  kick,
  setNet,
  subscribe,
  type RunnerStore,
} from "./uploadRunner";
import { describeJob, type JobView, type UploadJob } from "./uploadJob";

export const useUploadStore = (): RunnerStore =>
  useSyncExternalStore(subscribe, getStore, getStore);

function toNet(s: NetInfoState): NetState {
  const d = s.details as { isConnectionExpensive?: boolean } | null;
  return {
    connected: s.isConnected === true,
    reachable: s.isInternetReachable,
    type: String(s.type),
    expensive:
      d && typeof d.isConnectionExpensive === "boolean"
        ? d.isConnectionExpensive
        : null,
  };
}

/** Mounted once in the root layout: wakes the upload queue whenever something that could unblock it happens. */
export function useUploadRunner(opts: {
  enabled: boolean;
  userId: string | null;
  email: string;
}): void {
  const queryClient = useQueryClient();
  const { enabled, userId, email } = opts;
  const signedIn = Boolean(authClient.getCookie());

  useEffect(() => {
    configureRunner(
      enabled && userId ? { userId, email } : null,
      () =>
        void queryClient.invalidateQueries({ queryKey: ["recorder", "mine"] }),
    );
  }, [enabled, userId, email, signedIn, queryClient]);

  useEffect(() => {
    NetInfo.fetch()
      .then((s) => setNet(toNet(s)))
      .catch((e: unknown) => console.warn("[upload] network check failed", e));
    const unsub = NetInfo.addEventListener((s) => setNet(toNet(s)));
    const app = AppState.addEventListener("change", (a) => {
      if (a === "active") kick();
    });
    return () => {
      unsub();
      app.remove();
    };
  }, []);
}

export interface JobState {
  job: UploadJob | null;
  view: JobView | null;
  uploading: boolean;
  pct: number | null;
}

export function useJobView(sessionId: string): JobState {
  const s = useUploadStore();
  const { wifiOnly } = useSettings();
  const job = s.jobs[sessionId] ?? null;
  if (!job) return { job: null, view: null, uploading: false, pct: null };
  const pct = s.current === sessionId ? (s.progress[sessionId] ?? 0) : null;
  const view = describeJob(job, {
    verdict: networkVerdict(s.net, job.allowCellular || !wifiOnly),
    progressPct: pct,
    now: Date.now(),
    currentUserId: s.account?.userId ?? null,
    signedIn: Boolean(authClient.getCookie()),
  });
  return { job, view, uploading: pct !== null, pct };
}
