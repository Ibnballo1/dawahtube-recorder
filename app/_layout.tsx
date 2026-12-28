import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { env } from "@/core/env";
import { colors, FullMessage } from "@/core/ui";
import { AccountContext } from "@/features/auth/AccountContext";
import { useAccount } from "@/features/auth/useAccount";
import { useUploadRunner } from "@/features/upload/useUploads";
import { useSettings } from "@/features/settings/settings";
import { installCrashLogger } from "@/features/diagnostics/crashLogger";
import { logEvent } from "@/features/diagnostics/diagLog";
import { listManifests } from "@/features/recording/sessionStore";

export default function RootLayout() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Gate />
    </QueryClientProvider>
  );
}

function Gate() {
  const account = useAccount();
  const { state } = account;
  const { onboardingDone } = useSettings();
  useEffect(() => {
    installCrashLogger();
  }, []);
  const kind = state.kind;
  useEffect(() => {
    if (kind !== "ready") return;
    try {
      // A recording that needs recovery at launch means the phone or the app stopped it: worth knowing for support.
      const unfinished = listManifests().filter(
        (m) => m.status !== "finalized",
      ).length;
      logEvent("app_ready", { unfinishedRecordings: unfinished });
    } catch (e) {
      console.warn("[diag] launch check failed", e);
    }
  }, [kind]);
  useUploadRunner({
    enabled: state.kind === "ready",
    userId: account.cache?.userId ?? null,
    email: account.cache?.email ?? "",
  });

  if (env.error)
    return <FullMessage title="The app is not configured" body={env.error} />;
  if (state.kind === "loading") {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator
          color={colors.gold}
          size="large"
          accessibilityLabel="Loading"
        />
      </View>
    );
  }
  if (state.kind === "error") {
    return (
      <FullMessage
        title="Can't check your account"
        body={`${account.errorMessage ?? "Check your internet connection and try again."} Once this phone has been approved, recording works without internet.`}
        actionLabel="Try again"
        onAction={account.refetch}
      />
    );
  }
  if (state.kind === "serverUnsupported") {
    return (
      <FullMessage
        title="Server update needed"
        body="The Da'wahTube server does not support the recorder app yet (GET /api/v1/recorder/me is missing). Ask the web team to deploy it."
        actionLabel="Try again"
        onAction={account.refetch}
      />
    );
  }

  return (
    <AccountContext.Provider value={account}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          statusBarStyle: "light",
        }}
      >
        <Stack.Protected guard={state.kind === "signedOut"}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        <Stack.Protected guard={state.kind === "waiting"}>
          <Stack.Screen name="waiting" />
        </Stack.Protected>
        <Stack.Protected guard={state.kind === "ready" && !onboardingDone}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={state.kind === "ready" && onboardingDone}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="lab" />
          <Stack.Screen name="recording" />
        </Stack.Protected>
        <Stack.Protected guard={state.kind === "ready"}>
          <Stack.Screen
            name="sound-check"
            options={{
              headerShown: true,
              title: "Sound check",
              headerStyle: { backgroundColor: colors.card },
              headerTintColor: colors.text,
            }}
          />
          <Stack.Screen
            name="handle-share"
            options={{
              headerShown: true,
              title: "Import",
              headerStyle: { backgroundColor: colors.card },
              headerTintColor: colors.text,
            }}
          />
        </Stack.Protected>
      </Stack>
    </AccountContext.Provider>
  );
}
