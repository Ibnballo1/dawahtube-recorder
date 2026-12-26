import { File } from "expo-file-system";
import { sessionDir } from "@/features/recording/sessionStore";
import { parseJob, pickNewestJob, type UploadJob } from "./uploadJob";

// Same two-slot technique as the recording journal: a torn write can only damage the older copy.
export function loadJob(sessionId: string): UploadJob | null {
  const dir = sessionDir(sessionId);
  const read = (slot: number): UploadJob | null => {
    try {
      const f = new File(dir, `upload.${slot}.json`);
      return f.exists ? parseJob(f.textSync()) : null;
    } catch (e) {
      console.error("[upload] job unreadable", sessionId, e);
      return null;
    }
  };
  return pickNewestJob([read(0), read(1)]);
}

export function saveJob(job: UploadJob): UploadJob {
  const next: UploadJob = { ...job, seq: job.seq + 1 };
  const f = new File(
    sessionDir(job.sessionId, true),
    `upload.${next.seq % 2}.json`,
  );
  f.create({ overwrite: true });
  f.write(JSON.stringify(next));
  return next;
}

export function deleteJobFiles(sessionId: string): void {
  const dir = sessionDir(sessionId);
  for (const slot of [0, 1]) {
    const f = new File(dir, `upload.${slot}.json`);
    if (f.exists) f.delete();
  }
}
