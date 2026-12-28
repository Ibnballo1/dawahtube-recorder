import { useCallback, useEffect, useState } from "react";
import { Alert, AppState, Switch, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { Paths } from "expo-file-system";
import { env } from "@/core/env";
import {
  Body,
  Btn,
  Card,
  Chip,
  Muted,
  Notice,
  Row,
  Screen,
  Title,
  colors,
} from "@/core/ui";
import { useAccountContext } from "@/features/auth/AccountContext";
import { signOut } from "@/features/auth/signOut";
import { QUALITY_PRESETS, type Quality } from "@/features/recording/presets";
import { listManifests } from "@/features/recording/sessionStore";
import { updateSettings, useSettings } from "@/features/settings/settings";
import { useUploadStore } from "@/features/upload/useUploads";
import { BatteryGuideCard } from "@/features/diagnostics/BatteryGuideCard";
import { PinGate, SecurityCard } from "@/features/security/PinUi";
import { lockNow, usePin } from "@/features/security/pinStore";
import { exportDiagnostics } from "@/features/diagnostics/exportDiagnostics";

const QUALITIES: { id: Quality; name: string }[] = [
  { id: "smallest", name: "Smallest" },
  { id: "balanced", name: "Balanced" },
  { id: "best", name: "Best" },
];

function SettingsContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { cache } = useAccountContext();
  const { quality, wifiOnly, haptics } = useSettings();
  const up = useUploadStore();
  const jobs = Object.values(up.jobs);
  const uploadedCount = jobs.filter((j) => j.serverId).length;
  const waitingCount = jobs.length - uploadedCount;
  const [error, setError] = useState<string | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);
  const [diagMsg, setDiagMsg] = useState<string | null>(null);
  const [storage, setStorage] = useState<{
    count: number;
    bytes: number;
    free: number;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      try {
        const done = listManifests().filter((m) => m.final);
        setStorage({
          count: done.length,
          bytes: done.reduce((n, m) => n + (m.final?.sizeBytes ?? 0), 0),
          free: Paths.availableDiskSpace,
        });
      } catch (e) {
        console.error("[settings] storage summary failed", e);
      }
    }, []),
  );

  const confirmSignOut = () =>
    Alert.alert(
      "Sign out?",
      "Recordings on this phone are kept. You will need to sign in again to upload.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: () => {
            setError(null);
            signOut(queryClient).catch((e: unknown) =>
              setError(e instanceof Error ? e.message : "Could not sign out."),
            );
          },
        },
      ],
    );

  return (
    <Screen>
      <Card>
        <Title>Recording quality</Title>
        <Row>
          {QUALITIES.map((q) => (
            <Chip
              key={q.id}
              label={q.name}
              active={quality === q.id}
              onPress={() => updateSettings({ quality: q.id })}
            />
          ))}
        </Row>
        <Body>{QUALITY_PRESETS[quality].label}</Body>
        <Muted>
          Applies to the next recording. A recording already in progress is not
          changed.
        </Muted>
      </Card>
      <Card>
        <Title>Storage</Title>
        {storage ? (
          <>
            <Body>
              {storage.count} recording{storage.count === 1 ? "" : "s"} on this
              phone, {(storage.bytes / 1048576).toFixed(1)} MB
            </Body>
            <Muted>
              Free space on the phone: {(storage.free / 1073741824).toFixed(1)}{" "}
              GB
            </Muted>
            <Muted>
              To free space, delete a recording from its page in the Library
              (only after it has been uploaded).
            </Muted>
          </>
        ) : (
          <Muted>Calculating...</Muted>
        )}
      </Card>
      <Card>
        <Title>Uploads</Title>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Switch
            accessibilityLabel="Upload on Wi-Fi only"
            value={wifiOnly}
            onValueChange={(v) => updateSettings({ wifiOnly: v })}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.text}
          />
          <View style={{ flex: 1 }}>
            <Body>Upload on Wi-Fi only</Body>
          </View>
        </View>
        <Muted>
          A phone hotspot counts as mobile data. You can still send one
          recording over mobile data when you choose to.
        </Muted>
        <Muted>
          {waitingCount} waiting, {uploadedCount} uploaded
        </Muted>
      </Card>
      <SecurityCard />
      <Card>
        <Title>Help</Title>
        <Btn
          label="Do a sound check"
          kind="quiet"
          onPress={() => router.push("/sound-check")}
        />
        <Btn
          label="Show the first-use tips again"
          kind="quiet"
          onPress={() => updateSettings({ onboardingDone: false })}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Switch
            accessibilityLabel="Vibration feedback"
            value={haptics}
            onValueChange={(v) => updateSettings({ haptics: v })}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.text}
          />
          <View style={{ flex: 1 }}>
            <Body>Short vibrations for start, pause, stop and markers</Body>
          </View>
        </View>
      </Card>
      <BatteryGuideCard />
      <Card>
        <Title>Support</Title>
        <Muted>
          If something went wrong, export the diagnostics and send the file to
          the Da'wahTube team. It has no audio, passwords or e-mail addresses.
        </Muted>
        <Btn
          label={diagBusy ? "Preparing..." : "Export diagnostics"}
          kind="quiet"
          disabled={diagBusy}
          onPress={() => {
            setDiagBusy(true);
            setDiagMsg(null);
            exportDiagnostics({
              userId: cache?.userId ?? null,
              canRecord: cache?.canRecord ?? null,
            })
              .catch((e: unknown) =>
                setDiagMsg(
                  e instanceof Error ? e.message : "Could not export.",
                ),
              )
              .finally(() => setDiagBusy(false));
          }}
        />
        {diagMsg ? <Notice tone="error">{diagMsg}</Notice> : null}
      </Card>
      <Card>
        <Title>Account</Title>
        <Body>{cache?.name ?? cache?.email ?? "Signed out"}</Body>
        {cache?.name ? <Muted>{cache.email}</Muted> : null}
        <Btn label="Sign out" kind="quiet" onPress={confirmSignOut} />
        {error ? <Notice tone="error">{error}</Notice> : null}
      </Card>
      <Card>
        <Title>About</Title>
        <Muted>Version {Constants.expoConfig?.version ?? "unknown"}</Muted>
        <Muted>Server {env.apiUrl}</Muted>
      </Card>
      {env.enableLab ? (
        <Card>
          <Title>Developer</Title>
          <Btn
            label="Codec lab"
            kind="quiet"
            onPress={() => router.push("/lab")}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

/** Settings is locked behind the PIN (when one is set) and locks again when the app goes to the background. */
export default function SettingsTab() {
  const pin = usePin();
  useEffect(() => {
    const sub = AppState.addEventListener("change", (a) => {
      if (a === "background") lockNow();
    });
    return () => sub.remove();
  }, []);
  if (!pin.loaded) return null;
  if (pin.isSet && !pin.unlocked) return <PinGate />;
  return <SettingsContent />;
}
