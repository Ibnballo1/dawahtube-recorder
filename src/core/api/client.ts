import { env } from "@/core/env";
import { authClient } from "@/features/auth/authClient";
import { ApiError, isApiError, parseEnvelope } from "./envelope";

interface Options {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
}

/** Calls /api/v1/*. Never touches the database or R2 directly. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const controller = new AbortController(); // AbortSignal.any / .timeout are not available on Hermes
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? 15_000);

  try {
    const cookie = await authClient.getCookie();
    const res = await fetch(`${env.apiUrl}${path}`, {
      method: opts.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "omit", // a manually set Cookie header needs this
      signal: controller.signal,
    });
    return parseEnvelope<T>(res.status, await res.text());
  } catch (e) {
    if (isApiError(e)) throw e;
    throw new ApiError(
      timedOut
        ? "The server took too long to respond."
        : "No connection to the server.",
      0,
    );
  } finally {
    clearTimeout(timer);
  }
}
