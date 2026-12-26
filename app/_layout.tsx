import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { env } from "@/core/env";
import { colors, FullMessage } from "@/core/ui";
import { AccountContext } from "@/features/auth/AccountContext";
import { useAccount } from "@/features/auth/useAccount";
import { useUploadRunner } from "@/features/upload/useUploads";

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
        <Stack.Protected guard={state.kind === "ready"}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="lab" />
          <Stack.Screen name="recording" />
        </Stack.Protected>
      </Stack>
    </AccountContext.Provider>
  );
}
