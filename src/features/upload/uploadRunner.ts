import { AppState } from "react-native";
import { File, UploadType } from "expo-file-system";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { api } from "@/core/api/client";
import { logEvent } from "@/features/diagnostics/diagLog";
import { ApiError, isApiError } from "@/core/api/envelope";
import { authClient } from "@/features/auth/authClient";
import { problemsForUpload } from "@/features/metadata/meta";
import { loadMeta } from "@/features/metadata/metaStore";
import {
  finalFile,
  listManifests,
  readManifest,
  sessionDir,
} from "@/features/recording/sessionStore";
import { getSettings } from "@/features/settings/settings";
import { etagFrom, etagMatchesMd5 } from "./etag";
import { deleteJobFiles, loadJob, saveJob } from "./jobStore";
import { networkVerdict, UNKNOWN_NET, type NetState } from "./network";
import { extOf, isUploadable, mimeOf } from "@/features/import/importFormats";
import {
  buildConfirmBody,
  buildCreateBody,
  buildPresignBody,
  newSubmissionId,
  parseConfirm,
  parseCreated,
  parsePresign,
} from "./payload";
import {
  afterFailure,
  isDue,
  newJob,
  retryNow as resetJob,
  type Step,
  type UploadJob,
} from "./uploadJob";

// ── store (read by the UI through useUploads) ─────────────────────────────────
export interface RunnerStore {
  jobs: Record<string, UploadJob>;
  progress: Record<string, number>; // percent, only for the job being sent
  current: string | null;
  net: NetState;
  account: { userId: string; email: string } | null;
  loaded: boolean;
}

let store: RunnerStore = {
  jobs: {},
  progress: {},
  current: null,
  net: UNKNOWN_NET,
  account: null,
  loaded: false,
};
const listeners = new Set<() => void>();
export const getStore = (): RunnerStore => store;
export const subscribe = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
function patch(p: Partial<RunnerStore>): void {
  store = { ...store, ...p };
  listeners.forEach((l) => l());
}
function putJob(j: UploadJob): UploadJob {
  let saved = j;
  try {
    saved = saveJob(j);
  } catch (e) {
    console.error(
      "[upload] could not save the queue entry (continuing in memory)",
      e,
    ); // e.g. disk full
  }
  patch({ jobs: { ...store.jobs, [j.sessionId]: saved } });
  return saved;
}

function ensureLoaded(): void {
  if (store.loaded) return;
  const jobs: Record<string, UploadJob> = {};
  try {
    for (const m of listManifests()) {
      const j = loadJob(m.id);
      if (j) jobs[m.id] = j;
    }
  } catch (e) {
    console.error("[upload] could not load the queue", e);
  }
  patch({ jobs, loaded: true });
}

// ── configuration from the app ────────────────────────────────────────────────
let onDone: (() => void) | null = null;
export function configureRunner(
  account: { userId: string; email: string } | null,
  done: () => void,
): void {
  onDone = done;
  patch({ account });
  kick();
}
export function setNet(n: NetState): void {
  patch({ net: n });
  kick();
}

// ── actions ───────────────────────────────────────────────────────────────────
type Result = { ok: true } | { ok: false; message: string };

export function enqueue(sessionId: string, allowCellular: boolean): Result {
  ensureLoaded();
  const account = store.account;
  if (!account)
    return {
      ok: false,
      message: "This phone is not signed in to an approved account.",
    };
  const m = readManifest(sessionDir(sessionId));
  const file = m ? finalFile(m) : null;
  const meta = loadMeta(sessionId);
  if (!m?.final || !file || !file.exists || !meta)
    return { ok: false, message: "The recording file is missing." };
  if (!isUploadable(m.final.mime))
    return {
      ok: false,
      message:
        "The Da'wahTube server cannot accept this type of file yet. It stays on this phone.",
    };
  const problems = problemsForUpload(
    meta,
    Math.round(m.final.durationSec * 1000),
  );
  if (problems.length > 0)
    return { ok: false, message: problems[0] ?? "Complete the details first." };

  const existing = store.jobs[sessionId];
  if (existing?.serverId)
    return { ok: false, message: "This recording was already uploaded." };
  if (existing && existing.ownerUserId !== account.userId)
    return {
      ok: false,
      message: `It belongs to ${existing.ownerEmail || "another account"}.`,
    };
  const base =
    existing ??
    newJob({
      sessionId,
      submissionId: newSubmissionId(),
      ownerUserId: account.userId,
      ownerEmail: account.email,
      sizeBytes: file.size,
      allowCellular,
      now: Date.now(),
    });
  putJob({
    ...resetJob(base),
    allowCellular: allowCellular || base.allowCellular,
  });
  kick();
  return { ok: true };
}

const update = (sessionId: string, f: (j: UploadJob) => UploadJob): void => {
  const j = store.jobs[sessionId];
  if (j) putJob(f(j));
};

let activeTask: { cancel: () => void } | null = null;
let cancelRequested = false;
const stopIfSending = (sessionId: string): void => {
  if (store.current === sessionId && activeTask) {
    cancelRequested = true;
    activeTask.cancel();
  }
};

export function pauseJob(sessionId: string): void {
  update(sessionId, (j) => ({ ...j, paused: true }));
  stopIfSending(sessionId);
}
export function resumeJob(sessionId: string): void {
  update(sessionId, (j) => ({ ...j, paused: false }));
  kick();
}
export function retryJob(sessionId: string): void {
  update(sessionId, (j) => resetJob(j));
  kick();
}
export function allowMobileData(sessionId: string): void {
  update(sessionId, (j) => ({ ...j, allowCellular: true, paused: false }));
  kick();
}
/** Takes a recording out of the queue (never touches the audio) or forgets it after the recording was deleted. */
export function removeFromQueue(sessionId: string): void {
  stopIfSending(sessionId);
  try {
    deleteJobFiles(sessionId);
  } catch (e) {
    console.error("[upload] could not delete queue files", e);
  }
  const { [sessionId]: _gone, ...rest } = store.jobs;
  patch({ jobs: rest });
}

// ── the loop ──────────────────────────────────────────────────────────────────
let running = false;
let wake: ReturnType<typeof setTimeout> | null = null;

export function kick(): void {
  void run();
}

const allowsMobile = (j: UploadJob): boolean =>
  j.allowCellular || !getSettings().wifiOnly;
const verdictFor = (j: UploadJob) => networkVerdict(store.net, allowsMobile(j));

async function run(): Promise<void> {
  if (running) return;
  running = true;
  try {
    ensureLoaded();
    for (;;) {
      const acct = store.account;
      if (!acct || !authClient.getCookie()) break; // recordings stay queued until someone signs in
      const now = Date.now();
      const job = Object.values(store.jobs)
        .filter(
          (j) =>
            j.ownerUserId === acct.userId &&
            isDue(j, now) &&
            verdictFor(j) === "ok",
        )
        .sort((a, b) => a.queuedAt - b.queuedAt)[0];
      if (!job) break;
      await processJob(job);
    }
  } finally {
    running = false;
    scheduleWake();
  }
}

function scheduleWake(): void {
  if (wake) clearTimeout(wake);
  wake = null;
  const now = Date.now();
  const waits = Object.values(store.jobs)
    .filter(
      (j) =>
        j.ownerUserId === store.account?.userId &&
        !j.paused &&
        j.halt === null &&
        j.serverId === null &&
        j.nextAttemptAt > now,
    )
    .map((j) => j.nextAttemptAt - now);
  if (waits.length)
    wake = setTimeout(kick, Math.min(Math.min(...waits) + 250, 30 * 60_000));
}

let lastProgressAt = 0;
function progress(sessionId: string, sent: number, total: number): void {
  const t = Date.now();
  if (t - lastProgressAt < 400 && sent < total) return;
  lastProgressAt = t;
  patch({
    progress: {
      ...store.progress,
      [sessionId]:
        total > 0 ? Math.min(99, Math.floor((sent / total) * 100)) : 0,
    },
  });
}

async function processJob(start: UploadJob): Promise<void> {
  let job = start;
  let step: Step = "submit"; // pre-checks below are reported as 400 at this step: permanent until a person fixes them
  let localCheck = true; // true until the on-phone checks pass; after that a 400 comes from the server
  cancelRequested = false;
  patch({
    current: job.sessionId,
    progress: { ...store.progress, [job.sessionId]: 0 },
  });
  try {
    const m = readManifest(sessionDir(job.sessionId));
    const file = m ? finalFile(m) : null;
    const meta = loadMeta(job.sessionId);
    if (!m?.final || !file || !file.exists)
      throw new ApiError("The recording file is missing from this phone.", 400);
    if (!meta) throw new ApiError("The recording details are missing.", 400);
    const durationMs = Math.round(m.final.durationSec * 1000);
    const mime = mimeOf(m.final.mime);
    if (!isUploadable(m.final.mime))
      throw new ApiError(
        "The Da'wahTube server cannot accept this type of file yet. It stays on this phone.",
        400,
      );
    const problems = problemsForUpload(meta, durationMs);
    if (problems.length > 0)
      throw new ApiError(problems[0] ?? "Complete the details first.", 400);
    if (file.size !== job.sizeBytes)
      job = putJob({ ...job, sizeBytes: file.size });
    localCheck = false;

    if (!job.assetId) {
      step = "presign";
      const presign = parsePresign(
        await api<unknown>("/api/v1/recorder/presign", {
          method: "POST",
          body: buildPresignBody(job.submissionId, job.sizeBytes, mime),
        }),
        mime,
      );
      if (!presign)
        throw new ApiError(
          "The server's upload answer was in an unexpected format.",
          502,
        );
      if (presign.alreadyUploaded) {
        job = putJob({ ...job, assetId: presign.assetId });
      } else {
        step = "put";
        await putFile(file, presign.uploadUrl, presign.headers, (sent, total) =>
          progress(job.sessionId, sent, total),
        );
        step = "confirm";
        const assetId = parseConfirm(
          await api<unknown>("/api/v1/recorder/confirm", {
            method: "POST",
            body: buildConfirmBody(
              job.submissionId,
              job.sizeBytes,
              durationMs,
              `${job.submissionId}.${extOf(mime)}`,
              mime,
            ),
          }),
        );
        if (!assetId)
          throw new ApiError(
            "The server's confirmation was in an unexpected format.",
            502,
          );
        job = putJob({ ...job, assetId });
      }
    }

    step = "submit";
    const body = buildCreateBody({
      submissionId: job.submissionId,
      assetId: job.assetId!,
      meta,
      createdAt: m.createdAt,
      durationMs,
      markers: m.markers,
      appVersion: Constants.expoConfig?.version ?? "unknown",
      deviceModel: Device.modelName,
    });
    const created = parseCreated(
      await api<unknown>("/api/v1/recorder/recordings", {
        method: "POST",
        body,
      }),
    );
    if (!created)
      throw new ApiError(
        "The server's answer was in an unexpected format.",
        502,
      );
    job = putJob({
      ...job,
      serverId: created.id,
      serverStatus: created.status,
      submittedAt: Date.now(),
      lastError: null,
      halt: null,
    });
    logEvent("upload_ok", {
      session: job.sessionId,
      sizeBytes: job.sizeBytes,
      attempts: job.attempts,
      duplicate: created.duplicate,
    });
    onDone?.();
  } catch (e) {
    if (cancelRequested) {
      cancelRequested = false; // paused or removed by the person: not a failure
    } else {
      const status = isApiError(e) ? e.status : 0;
      const raw = e instanceof Error ? e.message : "The upload failed.";
      const message =
        status === 400 && !localCheck && step === "submit"
          ? `The server did not accept the details: ${raw} Fix them on this recording's page, then tap Retry.`
          : raw;
      console.warn(`[upload] ${step} failed (${status}):`, message);
      logEvent("upload_fail", {
        session: job.sessionId,
        step,
        status,
        message,
        attempts: job.attempts,
      });
      job = putJob(afterFailure(job, status, step, message, Date.now()));
    }
  } finally {
    activeTask = null;
    const { [start.sessionId]: _p, ...rest } = store.progress;
    patch({ current: null, progress: rest });
  }
}

async function putFile(
  file: File,
  url: string,
  headers: Record<string, string>,
  onProgress: (sent: number, total: number) => void,
): Promise<void> {
  const task = file.createUploadTask(url, {
    httpMethod: "PUT",
    headers,
    uploadType: UploadType.BINARY_CONTENT,
    onProgress: (p) => onProgress(p.bytesSent, p.totalBytes),
  });
  activeTask = task;
  let res: { status: number; headers: Record<string, string> };
  try {
    res = await task.uploadAsync();
  } finally {
    activeTask = null;
    task.release();
  }
  if (res.status < 200 || res.status >= 300)
    throw new ApiError(
      `The storage service refused the upload (HTTP ${res.status}).`,
      res.status,
    );

  // End-to-end check: R2's ETag for a single PUT is the MD5 of what it stored.
  const check = etagMatchesMd5(
    etagFrom(res.headers),
    file.info({ md5: true }).md5 ?? null,
  );
  if (check === "mismatch")
    throw new ApiError(
      "The uploaded copy did not match the file on the phone. Trying again.",
      0,
    );
  if (check === "unknown")
    console.warn(
      "[upload] could not verify the stored copy (no usable ETag); relying on the size check",
    );
}
