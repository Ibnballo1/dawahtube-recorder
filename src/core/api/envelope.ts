// Pure: no React Native imports, unit-tested. API contract:
//   success { ok: true, data }   error { ok: false, error: "message" }  (error is a STRING)

export class ApiError extends Error {
  readonly status: number; // 0 = no response (offline, timeout)
  readonly fromServer: boolean;

  constructor(message: string, status: number, fromServer = false) {
    super(message);
    Object.setPrototypeOf(this, ApiError.prototype); // safe under transpiled classes
    this.name = "ApiError";
    this.status = status;
    this.fromServer = fromServer;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return (
    typeof e === "object" &&
    e !== null &&
    (e as { name?: unknown }).name === "ApiError"
  );
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

export function parseEnvelope<T>(status: number, text: string): T {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiError(
      status >= 500
        ? "The server had a problem. Try again later."
        : "Unexpected response from the server.",
      status,
      false, // non-JSON / proxy / HTML response
    );
  }
  if (isRecord(json)) {
    if (json.ok === true && "data" in json) return json.data as T; // trust boundary: shape owned by the server
    if (json.ok === false && typeof json.error === "string")
      throw new ApiError(json.error, status, true); // matches your API error contract
  }
  throw new ApiError("Unexpected response from the server.", status, false);
}
