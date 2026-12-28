import { useCallback, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Body,
  Btn,
  Card,
  Muted,
  Notice,
  Screen,
  Title,
  colors,
} from "@/core/ui";
import { useAccountContext } from "@/features/auth/AccountContext";
import { formatHms } from "@/features/recording/diskGuide";
import { HoldToStop } from "@/features/recording/components/HoldToStop";
import { LevelMeter } from "@/features/recording/components/LevelMeter";
import { LockOverlay } from "@/features/recording/components/LockOverlay";
import { RecoveryCard } from "@/features/recording/components/RecoveryCard";
import type { SessionManifest } from "@/features/recording/manifest";
import { QUALITY_PRESETS } from "@/features/recording/presets";
import { isActive } from "@/features/recording/sessionMachine";
import { listManifests, recoveryFor } from "@/features/recording/sessionStore";
import {
  setRecordingActive,
  setRecordingLocked,
} from "@/features/recording/activity";
import { BatteryHint } from "@/features/diagnostics/BatteryGuideCard";
import {
  hapticError,
  hapticLight,
  hapticSuccess,
  hapticTap,
  hapticWarning,
} from "@/core/haptics";
import { useRecordingSession } from "@/features/recording/useRecordingSession";
import { useSettings } from "@/features/settings/settings";

const MARKERS = ["Q&A starts", "Important point"] as const;

export default function RecordTab() {
  const router = useRouter();
  const { state: account } = useAccountContext();
  const { quality } = useSettings();
  const s = useRecordingSession(QUALITY_PRESETS[quality]);
  const phase = s.state.phase;
  const active = isActive(phase);
  const [locked, setLocked] = useState(false);

  // Tell the rest of the app a recording is running (the library turns off playback and deleting).
  useEffect(() => {
    setRecordingActive(active);
    return () => setRecordingActive(false);
  }, [active]);
  // Feedback you can feel and hear (TalkBack) without looking at the phone.
  useEffect(() => {
    const say = (m: string) => AccessibilityInfo.announceForAccessibility(m);
    if (phase === "recording") {
      hapticTap();
      say("Recording");
    } else if (phase === "paused") {
      hapticLight();
      say("Paused");
    } else if (phase === "interrupted") {
      hapticWarning();
      say("Recording interrupted. Your audio so far is saved.");
    } else if (phase === "saved") {
      hapticSuccess();
      say("Recording saved");
    } else if (phase === "failed") {
      hapticError();
      say("Recording problem");
    }
  }, [phase]);
  useEffect(() => {
    setRecordingLocked(locked);
    return () => setRecordingLocked(false);
  }, [locked]);
  const [unfinished, setUnfinished] = useState<SessionManifest[]>([]);

  const refreshUnfinished = useCallback(() => {
    try {
      setUnfinished(
        listManifests().filter((m) => recoveryFor(m).kind !== "done"),
      );
    } catch (e) {
      console.error("[record] could not list unfinished sessions", e);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (!active) refreshUnfinished();
    }, [active, refreshUnfinished]),
  );
  useEffect(() => {
    if (phase === "saved" || phase === "idle") refreshUnfinished();
  }, [phase, refreshUnfinished]);
  useEffect(() => {
    if (!active) setLocked(false);
  }, [active]);

  // Android back button must never end or hide a recording by accident.
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      Alert.alert(
        "Recording in progress",
        "Recording keeps running if you leave the app. To finish, hold the stop button.",
        [{ text: "Keep recording", style: "cancel" }],
      );
      return true;
    });
    return () => sub.remove();
  }, [active]);

  const banners = (
    <>
      {account.kind === "ready" && account.banner === "sessionExpired" ? (
        <Notice tone="warn">
          You are signed out. You can still record. Sign in again to upload.
        </Notice>
      ) : null}
      {account.kind === "ready" && account.banner === "offline" ? (
        <Notice tone="info">
          No connection. Recording works offline; uploads wait for internet.
        </Notice>
      ) : null}
    </>
  );

  if (
    phase === "idle" ||
    phase === "starting" ||
    phase === "failed" ||
    phase === "saved"
  ) {
    const saved = s.lastSaved?.final;
    return (
      <Screen>
        {banners}
        <BatteryHint />
        {phase === "failed" ? (
          <Notice tone="error">{s.state.message}</Notice>
        ) : null}
        {phase === "saved" && saved ? (
          <Card>
            <Title>Saved on this phone</Title>
            <Body>
              {formatHms(saved.durationSec)} recorded,{" "}
              {(saved.sizeBytes / 1048576).toFixed(1)} MB
              {s.markers.length
                ? `, ${s.markers.length} marker${s.markers.length > 1 ? "s" : ""}`
                : ""}
              .
            </Body>
            <Btn
              label="Open library"
              kind="quiet"
              onPress={() => router.push("/library")}
            />
          </Card>
        ) : null}
        {unfinished.map((m) => (
          <RecoveryCard key={m.id} manifest={m} onChanged={refreshUnfinished} />
        ))}
        <View style={st.center}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              phase === "starting" ? "Starting" : "Start recording"
            }
            accessibilityState={{
              disabled: !s.canStart || phase === "starting",
            }}
            disabled={!s.canStart || phase === "starting"}
            onPress={phase === "idle" ? s.start : s.reset}
            style={[
              st.rec,
              (!s.canStart || phase === "starting") && { opacity: 0.4 },
            ]}
          >
            <Text style={st.recText}>
              {phase === "starting" ? "..." : phase === "idle" ? "REC" : "OK"}
            </Text>
          </Pressable>
          <Body>
            {phase === "idle"
              ? "Tap to start recording"
              : phase === "starting"
                ? "Starting..."
                : "Tap to continue"}
          </Body>
          <Muted>{QUALITY_PRESETS[quality].label}</Muted>
        </View>
        <Card>
          <Body>
            {s.canStart
              ? `Room for about ${s.roomLeftText} of recording`
              : `Not enough free storage (about ${s.roomLeftText} left). Free some space.`}
          </Body>
          <Muted>
            {s.batteryPct != null
              ? `Battery ${s.batteryPct}%`
              : "Battery unknown"}
          </Muted>
        </Card>
        {s.battery !== "ok" ? (
          <Notice tone="warn">
            Battery is low. Plug in the phone before a long recording.
          </Notice>
        ) : null}
      </Screen>
    );
  }

  const label =
    phase === "recording"
      ? "Recording"
      : phase === "paused"
        ? "Paused"
        : phase === "interrupted"
          ? "Interrupted"
          : "Saving...";
  return (
    <View style={{ flex: 1 }}>
      <Screen>
        {banners}
        <View style={st.center}>
          <Text
            style={[
              st.status,
              { color: phase === "recording" ? colors.rec : colors.gold },
            ]}
            accessibilityLiveRegion="polite"
          >
            {label}
          </Text>
          <Text
            style={st.timer}
            accessibilityLabel={`Recording time ${formatHms(s.elapsedMs / 1000)}`}
          >
            {formatHms(s.elapsedMs / 1000)}
          </Text>
        </View>
        <LevelMeter db={s.meterDb} clipping={s.clipping} />
        {s.clipping ? (
          <Notice tone="warn">
            Too loud. Move the phone a little further from the speaker.
          </Notice>
        ) : null}
        {s.silent ? (
          <Notice tone="warn">
            No sound is being picked up. Is the microphone covered or muted?
          </Notice>
        ) : null}
        {phase === "interrupted" ? (
          <Notice tone="error">{s.state.message}</Notice>
        ) : null}
        {s.storage !== "ok" ? (
          <Notice tone={s.storage === "critical" ? "error" : "warn"}>
            Storage is{" "}
            {s.storage === "critical" ? "almost full" : "getting low"}: about{" "}
            {s.roomLeftText} of recording left.
          </Notice>
        ) : null}
        {s.battery !== "ok" ? (
          <Notice tone={s.battery === "critical" ? "error" : "warn"}>
            Battery is {s.battery === "critical" ? "almost empty" : "low"}. Plug
            in the phone if you can.
          </Notice>
        ) : null}

        {phase === "recording" ? <Btn label="Pause" onPress={s.pause} /> : null}
        {phase === "paused" ? (
          <Btn label="Resume" onPress={() => void s.resume()} />
        ) : null}
        {phase === "interrupted" ? (
          <Btn label="Continue recording" onPress={() => void s.resume()} />
        ) : null}

        <View style={st.row}>
          {MARKERS.map((m) => (
            <View key={m} style={{ flex: 1 }}>
              <Btn
                label={m}
                kind="quiet"
                disabled={phase === "stopping"}
                onPress={() => {
                  s.addMarker(m);
                  hapticLight();
                  AccessibilityInfo.announceForAccessibility("Marker added");
                }}
              />
            </View>
          ))}
        </View>
        {s.markers.length > 0 ? (
          <Muted>
            {s.markers.length} marker{s.markers.length > 1 ? "s" : ""} added.
            Last: {s.markers[s.markers.length - 1]?.label} at{" "}
            {formatHms((s.markers[s.markers.length - 1]?.atMs ?? 0) / 1000)}
          </Muted>
        ) : null}

        <Card>
          <Muted>Microphone: {s.micName ?? "built-in"}</Muted>
          <Muted>
            Room left: about {s.roomLeftText}
            {s.batteryPct != null ? `, battery ${s.batteryPct}%` : ""}
          </Muted>
        </Card>

        <Btn
          label="Lock screen (pocket mode)"
          kind="quiet"
          disabled={phase === "stopping"}
          onPress={() => setLocked(true)}
        />
        <HoldToStop
          onStop={() => void s.stop()}
          disabled={phase === "stopping"}
        />
        {s.markers.length === 0 ? (
          <Muted>Markers are saved with the recording for the reviewer.</Muted>
        ) : null}
      </Screen>
      {locked ? <LockOverlay onUnlock={() => setLocked(false)} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  center: { alignItems: "center", gap: 10, paddingVertical: 24 },
  rec: {
    width: 176,
    height: 176,
    borderRadius: 88,
    backgroundColor: colors.rec,
    alignItems: "center",
    justifyContent: "center",
  },
  recText: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 2,
  },
  status: { fontSize: 20, fontWeight: "800", letterSpacing: 1 },
  timer: {
    color: colors.text,
    fontSize: 64,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  row: { flexDirection: "row", gap: 8 },
});
