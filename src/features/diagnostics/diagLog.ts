import { Directory, File, Paths } from "expo-file-system";
import { filesToDelete, formatLine, logFileName, tailLines } from "./diag";

const MAX_FILE_BYTES = 2 * 1024 * 1024; // a day's log never grows past this
let pruned = false;

function dir(): Directory {
  const d = new Directory(Paths.document, "diagnostics");
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

function logFiles(): File[] {
  return dir()
    .list()
    .filter((x): x is File => x instanceof File);
}

function prune(now: number): void {
  const files = logFiles();
  const gone = new Set(
    filesToDelete(
      files.map((f) => f.name),
      now,
    ),
  );
  for (const f of files) if (gone.has(f.name)) f.delete();
}

/** Appends one line to today's log. Logging must NEVER break recording, so every failure is swallowed (and printed). */
export function logEvent(kind: string, data?: Record<string, unknown>): void {
  try {
    const now = Date.now();
    const f = new File(dir(), logFileName(now));
    if (!f.exists) f.create();
    else if (f.size > MAX_FILE_BYTES) return;
    f.write(`${formatLine({ t: now, kind, data })}\n`, { append: true });
    if (!pruned) {
      pruned = true;
      prune(now);
    }
  } catch (e) {
    console.warn("[diag] could not write the log", e);
  }
}

/** Newest log lines first-in-time order, up to maxChars. */
export function readRecentLogs(maxChars: number): string[] {
  const files = logFiles().sort((a, b) => (a.name < b.name ? 1 : -1)); // newest day first
  let budget = maxChars;
  const chunks: string[][] = [];
  for (const f of files) {
    if (budget <= 0) break;
    const lines = tailLines(f.textSync(), budget);
    budget -= lines.reduce((n, l) => n + l.length + 1, 0);
    chunks.unshift(lines);
  }
  return chunks.flat();
}
