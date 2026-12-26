import type { QueryClient } from "@tanstack/react-query";
import { authClient } from "./authClient";
import { clearAccountCache } from "./accountCache";

/**
 * Ends the session. Does NOT touch recordings or the upload queue (they live in
 * app storage, not in the session). Phase 4 adds the shared-phone re-login flow.
 */
export async function signOut(queryClient: QueryClient): Promise<void> {
  const { error } = await authClient.signOut();
  if (error) throw new Error(error.message ?? "Could not sign out. Check your connection and try again.");
  await clearAccountCache();
  queryClient.clear();
}
