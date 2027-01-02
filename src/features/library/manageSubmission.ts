import { api } from "@/core/api/client";
import { isApiError } from "@/core/api/envelope";

const base = (id: string) =>
  `/api/v1/recorder/recordings/${encodeURIComponent(id)}`;

const NEEDS_UPDATE =
  "The Da'wahTube server does not support this yet. Ask the web team to deploy it.";

/**
 * Withdraws or deletes one of the caller's submissions. The server saying "not found" means it is already gone (done).
 * A 404 that did NOT come from the server's own JSON error is a missing route: never treat that as done.
 */
export async function deleteSubmission(id: string): Promise<void> {
  try {
    await api<unknown>(base(id), { method: "DELETE" });
  } catch (e) {
    if (isApiError(e) && e.status === 404) {
      if (e.fromServer) return;
      throw new Error(NEEDS_UPDATE);
    }
    throw e;
  }
}

/** Asks an admin to remove an approved or published lecture. The recorder cannot delete live content directly. */
export async function requestRemoval(
  id: string,
  reason: string,
): Promise<void> {
  const r = reason.trim().slice(0, 500);
  try {
    await api<unknown>(`${base(id)}/removal-request`, {
      method: "POST",
      body: r ? { reason: r } : {},
    });
  } catch (e) {
    if (isApiError(e) && e.status === 404 && !e.fromServer)
      throw new Error(NEEDS_UPDATE);
    throw e;
  }
}
