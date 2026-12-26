import { describe, expect, it } from "vitest";
import {
  MAX_AUTO_ATTEMPTS,
  afterFailure,
  backoffMs,
  classify,
  describeJob,
  isDue,
  newJob,
  parseJob,
  pickNewestJob,
  retryNow,
  type UploadJob,
  type ViewContext,
} from "./uploadJob";

const job = (o: Partial<UploadJob> = {}): UploadJob => ({
  ...newJob({
    sessionId: "s1",
    submissionId: "u1",
    ownerUserId: "me",
    ownerEmail: "me@x.com",
    sizeBytes: 1000,
    allowCellular: false,
    now: 100,
  }),
  ...o,
});
const ctx = (o: Partial<ViewContext> = {}): ViewContext => ({
  verdict: "ok",
  progressPct: null,
  now: 1000,
  currentUserId: "me",
  signedIn: true,
  ...o,
});

describe("backoff", () => {
  it("grows then caps at 30 minutes", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 20].map(backoffMs)).toEqual([
      15000, 30000, 60000, 120000, 300000, 600000, 1200000, 1800000, 1800000,
      1800000,
    ]);
  });
});

describe("classify", () => {
  it("no response or server trouble: retry with backoff", () => {
    expect(classify(0, "put", 0)).toEqual({ kind: "retry", delayMs: 15000 });
    expect(classify(503, "submit", 2)).toEqual({
      kind: "retry",
      delayMs: 60000,
    });
  });
  it("401 waits for sign-in without using up an attempt", () => {
    expect(classify(401, "presign", 0).kind).toBe("login");
  });
  it("403 on the storage upload means an expired link: start over; elsewhere it means not approved: wait long", () => {
    expect(classify(403, "put", 0).kind).toBe("restart");
    expect(classify(403, "presign", 0)).toEqual({
      kind: "retry",
      delayMs: 600000,
    });
  });
  it("a file the server cannot see or measure is uploaded again", () => {
    expect(classify(404, "confirm", 0).kind).toBe("restart");
    expect(classify(404, "submit", 0).kind).toBe("restart");
    expect(classify(400, "confirm", 0).kind).toBe("restart");
  });
  it("bad details are permanent until the person fixes them", () => {
    expect(classify(400, "submit", 0).kind).toBe("permanent");
    expect(classify(400, "presign", 0).kind).toBe("permanent");
    expect(classify(422, "submit", 0).kind).toBe("permanent");
  });
  it("409 is a short wait; 429 waits at least a minute", () => {
    expect(classify(409, "submit", 0)).toEqual({
      kind: "retry",
      delayMs: 30000,
    });
    expect(classify(429, "presign", 0)).toEqual({
      kind: "retry",
      delayMs: 60000,
    });
  });
});

describe("afterFailure", () => {
  it("counts the attempt and schedules the next one", () => {
    const j = afterFailure(job(), 0, "put", "No connection", 1000);
    expect(j.attempts).toBe(1);
    expect(j.nextAttemptAt).toBe(16000);
    expect(j.lastError).toBe("No connection");
    expect(j.halt).toBeNull();
  });
  it("login failures never count and never schedule", () => {
    const j = afterFailure(
      job({ attempts: 2 }),
      401,
      "submit",
      "Authentication required",
      1000,
    );
    expect(j.attempts).toBe(2);
    expect(j.nextAttemptAt).toBe(0);
  });
  it("restart forgets the stored asset, retry keeps it", () => {
    expect(
      afterFailure(job({ assetId: "a1" }), 404, "submit", "x", 0).assetId,
    ).toBeNull();
    expect(
      afterFailure(job({ assetId: "a1" }), 503, "submit", "x", 0).assetId,
    ).toBe("a1");
  });
  it("permanent halts at once, and the job stops retrying after too many attempts", () => {
    expect(
      afterFailure(job(), 400, "submit", "Scholar not found", 0).halt,
    ).toBe("permanent");
    expect(
      afterFailure(job({ attempts: MAX_AUTO_ATTEMPTS - 1 }), 503, "put", "x", 0)
        .halt,
    ).toBe("maxAttempts");
  });
});

describe("isDue / retryNow", () => {
  it("is due only when idle, not halted, not done, and the wait is over", () => {
    expect(isDue(job(), 1000)).toBe(true);
    expect(isDue(job({ nextAttemptAt: 5000 }), 1000)).toBe(false);
    expect(isDue(job({ paused: true }), 1000)).toBe(false);
    expect(isDue(job({ halt: "permanent" }), 1000)).toBe(false);
    expect(isDue(job({ serverId: "rec_1" }), 1000)).toBe(false);
  });
  it("retryNow clears everything that blocked it but keeps the uploaded asset", () => {
    const r = retryNow(
      job({
        halt: "maxAttempts",
        attempts: 10,
        lastError: "x",
        nextAttemptAt: 9e9,
        assetId: "a1",
      }),
    );
    expect(isDue(r, 1)).toBe(true);
    expect(r.attempts).toBe(0);
    expect(r.assetId).toBe("a1");
  });
});

describe("persistence", () => {
  it("round-trips and rejects damage", () => {
    const j = job({ assetId: "a1", attempts: 3, lastError: "boom" });
    expect(parseJob(JSON.stringify(j))).toEqual(j);
    expect(parseJob('{"version":1')).toBeNull();
    expect(parseJob("[]")).toBeNull();
    expect(parseJob(JSON.stringify({ ...j, version: 2 }))).toBeNull();
  });
  it("keeps the newest of two slot files", () => {
    expect(pickNewestJob([job({ seq: 4 }), job({ seq: 5 }), null])?.seq).toBe(
      5,
    );
    expect(pickNewestJob([null, null])).toBeNull();
  });
});

describe("describeJob", () => {
  it("done wins over everything", () => {
    expect(
      describeJob(job({ serverId: "rec_1" }), ctx({ verdict: "offline" }))
        .label,
    ).toBe("Uploaded");
  });
  it("another person's recording is not uploaded under this account", () => {
    expect(describeJob(job({ ownerUserId: "other" }), ctx()).label).toBe(
      "Belongs to another account",
    );
  });
  it("halted jobs ask for action", () => {
    const p = describeJob(
      job({ halt: "permanent", lastError: "Scholar not found" }),
      ctx(),
    );
    expect([p.label, p.needsAction, p.detail]).toEqual([
      "Needs attention",
      true,
      "Scholar not found",
    ]);
    expect(describeJob(job({ halt: "maxAttempts" }), ctx()).needsAction).toBe(
      true,
    );
  });
  it("shows progress while sending, before waiting states", () => {
    expect(
      describeJob(job(), ctx({ progressPct: 42, verdict: "waitingWifi" }))
        .label,
    ).toBe("Uploading 42%");
  });
  it("explains waiting: sign-in, internet, Wi-Fi", () => {
    expect(describeJob(job(), ctx({ signedIn: false })).label).toBe(
      "Sign in to upload",
    );
    expect(describeJob(job(), ctx({ verdict: "offline" })).label).toBe(
      "Waiting for internet",
    );
    expect(describeJob(job(), ctx({ verdict: "waitingWifi" })).label).toBe(
      "Waiting for Wi-Fi",
    );
    expect(
      describeJob(job({ allowCellular: true }), ctx({ verdict: "waitingWifi" }))
        .label,
    ).toBe("Queued");
  });
  it("retry countdown and queued", () => {
    const r = describeJob(
      job({
        nextAttemptAt: 1000 + 120000,
        lastError: "No connection",
        attempts: 2,
      }),
      ctx(),
    );
    expect(r.label).toBe("Retrying in 2 min");
    expect(describeJob(job(), ctx()).label).toBe("Queued");
    expect(describeJob(job({ paused: true }), ctx()).label).toBe("Paused");
  });
});
