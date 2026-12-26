import * as SecureStore from "expo-secure-store";
import type { AccountCache } from "./accountState";

const KEY = "dawahtube-recorder.account.v1";

function isCache(v: unknown): v is AccountCache {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.userId === "string" && typeof o.email === "string" && (typeof o.name === "string" || o.name === null) && typeof o.canRecord === "boolean" && typeof o.checkedAt === "number";
}

export async function loadAccountCache(): Promise<AccountCache | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isCache(parsed) ? parsed : null;
  } catch (e) {
    console.error("[auth] account cache unreadable", e);
    return null;
  }
}

export const saveAccountCache = (c: AccountCache): Promise<void> => SecureStore.setItemAsync(KEY, JSON.stringify(c));
export const clearAccountCache = (): Promise<void> => SecureStore.deleteItemAsync(KEY);
