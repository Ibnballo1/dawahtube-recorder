import { describe, expect, it } from "vitest";
import { ApiError, isApiError, parseEnvelope } from "./envelope";

const fail = (status: number, text: string): ApiError => {
  try {
    parseEnvelope(status, text);
  } catch (e) {
    if (isApiError(e)) return e;
    throw e;
  }
  throw new Error("expected parseEnvelope to throw");
};

describe("parseEnvelope", () => {
  it("returns data from { ok: true, data }", () => {
    expect(parseEnvelope<{ id: string }>(200, '{"ok":true,"data":{"id":"x"}}')).toEqual({ id: "x" });
  });
  it("throws the server's string error with the HTTP status", () => {
    const e = fail(403, '{"ok":false,"error":"Your account has not been approved to record yet"}');
    expect(e.message).toBe("Your account has not been approved to record yet");
    expect(e.status).toBe(403);
  });
  it("handles an HTML or empty body without crashing", () => {
    expect(fail(502, "<html>Bad gateway</html>").status).toBe(502);
    expect(fail(200, "").message).toBe("Unexpected response from the server.");
  });
  it("rejects a non-string error field (the contract says error is a string)", () => {
    expect(fail(400, '{"ok":false,"error":{"message":"x"}}').message).toBe("Unexpected response from the server.");
  });
  it("is recognised by isApiError", () => {
    expect(isApiError(new ApiError("x", 0))).toBe(true);
    expect(isApiError(new Error("x"))).toBe(false);
  });
});
