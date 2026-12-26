// Pure. For a single (non-multipart) PUT, R2's ETag is the MD5 of the body, so the phone can check that
// the bytes R2 stored are the bytes on the phone, without the server computing anything.

export function etagFrom(headers: Record<string, string>): string | null {
  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === "etag") {
      const v = headers[k];
      return v
        ? v.replace(/^W\//, "").replace(/"/g, "").trim().toLowerCase()
        : null;
    }
  }
  return null;
}

export type EtagCheck = "match" | "mismatch" | "unknown";

export function etagMatchesMd5(
  etag: string | null,
  md5: string | null,
): EtagCheck {
  if (!etag || !md5) return "unknown";
  if (!/^[0-9a-f]{32}$/.test(etag)) return "unknown"; // multipart ETags look like "<hex>-<n>"
  return etag === md5.toLowerCase() ? "match" : "mismatch";
}
