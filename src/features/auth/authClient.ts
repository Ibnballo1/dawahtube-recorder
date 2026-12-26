import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";
import { env } from "@/core/env";

// better-auth and @better-auth/expo are pinned EXACTLY to the web app's version.
export const authClient = createAuthClient({
  baseURL: env.apiUrl || "https://invalid.invalid", // the root layout stops on env.error before any call
  plugins: [
    expoClient({
      scheme: "dawahtube-recorder", // must also be in trustedOrigins on the server
      storagePrefix: "dawahtube-recorder",
      storage: SecureStore,
    }),
  ],
});
