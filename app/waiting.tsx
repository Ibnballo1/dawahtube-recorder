import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Body, Btn, Card, Muted, Notice, Screen, Title } from "@/core/ui";
import { useAccountContext } from "@/features/auth/AccountContext";
import { signOut } from "@/features/auth/signOut";

export default function Waiting() {
  const queryClient = useQueryClient();
  const { cache, refetch } = useAccountContext();
  const [error, setError] = useState<string | null>(null);

  return (
    <Screen edges={["top", "bottom", "left", "right"]}>
      <Card>
        <Title>Waiting for approval</Title>
        <Body>Your account {cache?.email ?? ""} is signed in but has not been approved for recording yet.</Body>
        <Muted>An admin needs to give it the recorder role. Tap "Check again" after they have.</Muted>
      </Card>
      <Btn label="Check again" onPress={refetch} />
      <Btn label="Sign out" kind="quiet" onPress={() => signOut(queryClient).catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not sign out."))} />
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Screen>
  );
}
