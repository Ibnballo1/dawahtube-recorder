// Pure upload-queue logic. One job per recording, kept next to the recording on disk, so the queue
// survives app kills, reboots, sign-outs and a different person signing in on a shared phone.

export type Tone = "good" | "info" | "warn" | "bad" | "muted";
export type Step = "presign" | "put" | "confirm" | "submit";
export type Halt = "permanent" | "maxAttempts" | null;

export interface UploadJob {
  version: 1;
  seq: number;
  sessionId: string; // the recording's folder id
  submissionId: string; // uuid sent to the server: makes every step idempotent
  ownerUserId: string; // uploads are attributed server-side to whoever is signed in, so only the owner uploads
  ownerEmail: string;
  queuedAt: number;
  allowCellular: boolean; // this recording may use mobile data (the recorder confirmed the size)
  paused: boolean;
  attempts: number;
  nextAttemptAt: number;
  lastError: string | null;
  halt: Halt;
  sizeBytes: number;
  assetId: string | null; // set once the file is confirmed in storage; later retries skip straight to submitting
  serverId: string | null; // set once the server accepted the submission = done
  serverStatus: string | null;
  submittedAt: number | null;
}

export const MAX_AUTO_ATTEMPTS = 10;
const BACKOFF_SEC = [15, 30, 60, 120, 300, 600, 1200, 1800];

export function newJob(a: {
  sessionId: string;
  submissionId: string;
  ownerUserId: string;
  ownerEmail: string;
  sizeBytes: number;
  allowCellular: boolean;
  now: number;
}): UploadJob {
  return {
    version: 1,
    seq: 0,
    sessionId: a.sessionId,
    submissionId: a.submissionId,
    ownerUserId: a.ownerUserId,
    ownerEmail: a.ownerEmail,
    queuedAt: a.now,
    allowCellular: a.allowCellular,
    paused: false,
    attempts: 0,
    nextAttemptAt: 0,
    lastError: null,
    halt: null,
    sizeBytes: a.sizeBytes,
    assetId: null,
    serverId: null,
    serverStatus: null,
    submittedAt: null,
  };
}

export const backoffMs = (attempts: number): number =>
  (BACKOFF_SEC[Math.min(Math.max(attempts, 1), BACKOFF_SEC.length) - 1] ??
    1800) * 1000;

export type ErrorClass =
  | { kind: "login" } // not signed in: wait, do not count an attempt
  | { kind: "retry"; delayMs: number }
  | { kind: "restart"; delayMs: number } // forget the stored file and upload again from the start
  | { kind: "permanent" }; // needs a person (fix the details), not another try

export function classify(
  status: number,
  step: Step,
  attempts: number,
): ErrorClass {
  const back = backoffMs(attempts + 1);
  if (status === 401) return { kind: "login" };
  if (status === 403)
    return step === "put"
      ? { kind: "restart", delayMs: 5_000 }
      : { kind: "retry", delayMs: 10 * 60_000 }; // put: expired link; else: not approved
  if (status === 404)
    return step === "confirm" || step === "submit"
      ? { kind: "restart", delayMs: 5_000 }
      : { kind: "retry", delayMs: back };
  if (status === 400) {
    if (step === "confirm") return { kind: "restart", delayMs: 5_000 }; // size or type did not match what R2 holds
    if (step === "put") return { kind: "retry", delayMs: back };
    return { kind: "permanent" };
  }
  if (status === 409) return { kind: "retry", delayMs: 30_000 };
  if (status === 429) return { kind: "retry", delayMs: Math.max(back, 60_000) };
  if (status === 0 || status >= 500) return { kind: "retry", delayMs: back };
  return { kind: "permanent" };
}

/** Records a failed attempt and decides what happens next. */
export function afterFailure(
  job: UploadJob,
  status: number,
  step: Step,
  message: string,
  now: number,
): UploadJob {
  const c = classify(status, step, job.attempts);
  if (c.kind === "login")
    return { ...job, lastError: "Sign in to upload.", nextAttemptAt: 0 };
  const attempts = job.attempts + 1;
  if (c.kind === "permanent")
    return { ...job, attempts, halt: "permanent", lastError: message };
  const base: UploadJob = {
    ...job,
    attempts,
    lastError: message,
    assetId: c.kind === "restart" ? null : job.assetId,
  };
  if (attempts >= MAX_AUTO_ATTEMPTS) return { ...base, halt: "maxAttempts" };
  return { ...base, nextAttemptAt: now + c.delayMs };
}

export const isDue = (j: UploadJob, now: number): boolean =>
  !j.paused && j.halt === null && j.serverId === null && j.nextAttemptAt <= now;
export const retryNow = (j: UploadJob): UploadJob => ({
  ...j,
  halt: null,
  paused: false,
  attempts: 0,
  nextAttemptAt: 0,
  lastError: null,
});

export function parseJob(text: string): UploadJob | null {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof j !== "object" || j === null) return null;
  const o = j as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : null);
  const n = (k: string) =>
    typeof o[k] === "number" && Number.isFinite(o[k]) ? (o[k] as number) : null;
  if (
    o.version !== 1 ||
    n("seq") === null ||
    !s("sessionId") ||
    !s("submissionId") ||
    !s("ownerUserId") ||
    n("queuedAt") === null ||
    n("sizeBytes") === null
  )
    return null;
  const halt: Halt =
    o.halt === "permanent" || o.halt === "maxAttempts" ? o.halt : null;
  return {
    version: 1,
    seq: n("seq")!,
    sessionId: s("sessionId")!,
    submissionId: s("submissionId")!,
    ownerUserId: s("ownerUserId")!,
    ownerEmail: s("ownerEmail") ?? "",
    queuedAt: n("queuedAt")!,
    allowCellular: o.allowCellular === true,
    paused: o.paused === true,
    attempts: n("attempts") ?? 0,
    nextAttemptAt: n("nextAttemptAt") ?? 0,
    lastError: s("lastError"),
    halt,
    sizeBytes: n("sizeBytes")!,
    assetId: s("assetId"),
    serverId: s("serverId"),
    serverStatus: s("serverStatus"),
    submittedAt: n("submittedAt"),
  };
}

export const pickNewestJob = (c: (UploadJob | null)[]): UploadJob | null =>
  c.reduce<UploadJob | null>(
    (b, x) => (x && (!b || x.seq > b.seq) ? x : b),
    null,
  );

export interface JobView {
  label: string;
  tone: Tone;
  detail: string | null;
  done: boolean;
  needsAction: boolean; // the Retry button makes sense
}

export interface ViewContext {
  verdict: "ok" | "offline" | "waitingWifi";
  progressPct: number | null; // only for the job being sent right now
  now: number;
  currentUserId: string | null;
  signedIn: boolean;
}

export function describeJob(j: UploadJob, c: ViewContext): JobView {
  const v = (
    label: string,
    tone: Tone,
    detail: string | null = null,
    needsAction = false,
  ): JobView => ({ label, tone, detail, done: false, needsAction });
  if (j.serverId)
    return {
      label: "Uploaded",
      tone: "good",
      detail: "Sent for review.",
      done: true,
      needsAction: false,
    };
  if (j.ownerUserId !== c.currentUserId)
    return v(
      "Belongs to another account",
      "muted",
      `Sign in as ${j.ownerEmail || "the account that recorded it"} to upload.`,
    );
  if (j.halt === "permanent")
    return v("Needs attention", "bad", j.lastError, true);
  if (j.halt === "maxAttempts")
    return v(
      "Upload failed",
      "bad",
      j.lastError ? `${j.lastError} Tap Retry.` : "Tap Retry.",
      true,
    );
  if (j.paused) return v("Paused", "muted");
  if (c.progressPct !== null) return v(`Uploading ${c.progressPct}%`, "info");
  if (!c.signedIn)
    return v(
      "Sign in to upload",
      "warn",
      "The recording is safe. It will upload after you sign in.",
    );
  if (c.verdict === "offline") return v("Waiting for internet", "info");
  if (c.verdict === "waitingWifi" && !j.allowCellular)
    return v(
      "Waiting for Wi-Fi",
      "info",
      "Uploads use Wi-Fi only. You can send this one over mobile data.",
    );
  if (j.nextAttemptAt > c.now && j.lastError) {
    const mins = Math.max(1, Math.round((j.nextAttemptAt - c.now) / 60000));
    return v(`Retrying in ${mins} min`, "warn", j.lastError, true);
  }
  return v("Queued", "info");
}
