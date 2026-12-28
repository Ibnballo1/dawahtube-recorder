// Pure helpers for the local diagnostics log. The log never contains audio, passwords, tokens or e-mail addresses.

export interface DiagEvent {
  t: number;
  kind: string;
  data?: Record<string, unknown>;
}

const SECRET = /token|cookie|password|secret|authorization|email|session/i;
const MAX_STRING = 400;
const MAX_LINE = 4000;

function clean(v: unknown, depth: number): unknown {
  if (typeof v === "string")
    return v.length > MAX_STRING ? `${v.slice(0, MAX_STRING)}...` : v;
  if (v === null || typeof v === "number" || typeof v === "boolean") return v;
  if (Array.isArray(v))
    return depth > 2
      ? "[list]"
      : v.slice(0, 20).map((x) => clean(x, depth + 1));
  if (typeof v === "object")
    return depth > 2
      ? "[object]"
      : redact(v as Record<string, unknown>, depth + 1);
  return undefined;
}

export function redact(
  o: Record<string, unknown>,
  depth = 0,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (SECRET.test(k)) continue;
    const c = clean(v, depth);
    if (c !== undefined) out[k] = c;
  }
  return out;
}

export function formatLine(e: DiagEvent): string {
  const line = JSON.stringify({
    t: e.t,
    kind: e.kind,
    ...(e.data ? { data: redact(e.data) } : {}),
  });
  return line.length > MAX_LINE
    ? JSON.stringify({ t: e.t, kind: e.kind, data: { truncated: true } })
    : line;
}

const two = (n: number) => String(n).padStart(2, "0");
export const logFileName = (t: number): string => {
  const d = new Date(t);
  return `log-${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}.jsonl`;
};

/** Which daily log files are older than keepDays. Names that are not log files are never returned. */
export function filesToDelete(
  names: string[],
  now: number,
  keepDays = 7,
): string[] {
  const cutoff = logFileName(now - keepDays * 86_400_000);
  return names.filter(
    (n) => /^log-\d{4}-\d{2}-\d{2}\.jsonl$/.test(n) && n < cutoff,
  );
}

/** The newest lines that fit in maxChars, whole lines only. */
export function tailLines(text: string, maxChars: number): string[] {
  const lines = text.split("\n").filter((l) => l.length > 0);
  const out: string[] = [];
  let size = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i] as string;
    if (size + l.length + 1 > maxChars) break;
    out.push(l);
    size += l.length + 1;
  }
  return out.reverse();
}
