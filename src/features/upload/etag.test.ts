import { describe, expect, it } from "vitest";
import { etagFrom, etagMatchesMd5 } from "./etag";

describe("etag", () => {
  it("reads the header whatever its case and strips quotes", () => {
    expect(etagFrom({ ETag: '"ABCDEF0123456789abcdef0123456789"' })).toBe(
      "abcdef0123456789abcdef0123456789",
    );
    expect(etagFrom({ etag: 'W/"abc"' })).toBe("abc");
    expect(etagFrom({ "content-type": "x" })).toBeNull();
  });
  it("matches, mismatches, or says unknown", () => {
    const md5 = "0123456789abcdef0123456789abcdef";
    expect(etagMatchesMd5(md5, md5.toUpperCase())).toBe("match");
    expect(etagMatchesMd5("f".repeat(32), md5)).toBe("mismatch");
    expect(etagMatchesMd5(null, md5)).toBe("unknown");
    expect(etagMatchesMd5(md5, null)).toBe("unknown");
    expect(etagMatchesMd5(`${md5}-3`, md5)).toBe("unknown"); // multipart ETag is not an MD5
  });
});
