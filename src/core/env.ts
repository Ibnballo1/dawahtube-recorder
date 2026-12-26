// EXPO_PUBLIC_* values are inlined by Metro when it starts. They must be read
// as literal `process.env.EXPO_PUBLIC_X` (no destructuring, no dynamic keys).

function readApiOrigin(): { origin: string; error: null } | { origin: ""; error: string } {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!raw || raw.includes("YOUR-DOMAIN")) {
    return { origin: "", error: "EXPO_PUBLIC_API_URL is not set. Copy .env.example to .env, set it, then restart Metro with: pnpm start" };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { origin: "", error: `EXPO_PUBLIC_API_URL is not a valid URL: ${raw}` };
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && __DEV__)) {
    return { origin: "", error: "EXPO_PUBLIC_API_URL must be https (plain http is only allowed in development builds)." };
  }
  return { origin: url.origin, error: null };
}

const api = readApiOrigin();

export const env = {
  apiUrl: api.origin,
  error: api.error,
  enableLab: process.env.EXPO_PUBLIC_ENABLE_LAB === "1",
  assumeApproved: __DEV__ && process.env.EXPO_PUBLIC_DEV_ASSUME_APPROVED === "1",
} as const;
