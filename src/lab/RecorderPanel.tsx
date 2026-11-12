import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import {
  AudioModule,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingStatus,
} from "expo-audio";
import { File } from "expo-file-system";
import { parseAdts } from "./adts";
import { buildOptions } from "./presets";
import { addTake, appendLog, labDir, newId } from "./store";
import type { Preset, Take } from "./types";
import { Btn, Card, Muted, Body, colors } from "./ui";

interface Props {
  preset: Preset;
  scenario: string;
  targetSec: number; // 0 = manual stop
  onSaved: (t: Take) => void;
}

const meterPct = (db: number | undefined): number => Math.max(0, Math.min(1, ((db ?? -60) + 60) / 60));
const clock = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Mount with key={preset.id}: one recorder instance per fixed option set. */
export function RecorderPanel({ preset, scenario, targetSec, onSaved }: Props) {
  const options = useMemo(() => buildOptions(preset), [preset]);
  const takeId = useRef("");
  const finalizing = useRef(false);
  const stats = useRef({ peak: -160, sum: 0, n: 0, lastMs: 0 });
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<Take | null>(null);

  const finalize = useRef<(uri: string | null) => void>(() => undefined);

  const recorder = useAudioRecorder(options, (st: RecordingStatus) => {
    if (takeId.current) appendLog(takeId.current, { t: Date.now(), ev: "status", err: st.error, fin: st.isFinished });
    if (st.hasError) setError(st.error ?? "Recorder reported an error");
    if (st.isFinished) finalize.current(st.url);
  });
  const state = useAudioRecorderState(recorder, 250);

  useEffect(() => {
    if (!active) return;
    stats.current.lastMs = state.durationMillis;
    if (state.isRecording && state.metering != null) {
      stats.current.peak = Math.max(stats.current.peak, state.metering);
      stats.current.sum += state.metering;
      stats.current.n += 1;
    }
  }, [active, state.durationMillis, state.isRecording, state.metering]);

  // Heartbeat: gaps in these lines after a screen-off test are data too.
  useEffect(() => {
    if (!active) return;
    const hb = setInterval(() => {
      const st = recorder.getStatus();
      let size = -1;
      try {
        const u = st.url ?? recorder.uri;
        if (u) size = new File(u).size;
      } catch {
        size = -2;
      }
      appendLog(takeId.current, { t: Date.now(), ev: "hb", rec: st.isRecording, ms: st.durationMillis, size, app: AppState.currentState, db: st.metering ?? null });
    }, 5000);
    const sub = AppState.addEventListener("change", (a) => appendLog(takeId.current, { t: Date.now(), ev: "app", app: a }));
    return () => {
      clearInterval(hb);
      sub.remove();
    };
  }, [active, recorder]);

  finalize.current = (uri: string | null) => {
    if (finalizing.current) return;
    finalizing.current = true;
    setActive(false);
    void (async () => {
      try {
        if (!uri) throw new Error("Recorder returned no file");
        let file = new File(uri);
        if (!file.exists) throw new Error(`Recording file missing: ${uri}`);
        let note: string | null = null;
        const ext = preset.container === "aac_adts" ? ".aac" : ".m4a";
        try {
          file.rename(`${takeId.current}${ext}`);
          file.moveSync(labDir());
        } catch (e) {
          note = `could not move into lab dir: ${String(e)}`;
        }
        const bytes = preset.container === "aac_adts" ? await file.bytes() : null;
        const adts = bytes ? parseAdts(bytes) : null;
        const durationSec = adts?.durationSec ?? stats.current.lastMs / 1000;
        const { peak, sum, n } = stats.current;
        const take: Take = {
          id: takeId.current,
          createdAt: Date.now(),
          scenario,
          preset,
          fileName: file.name,
          uri: file.uri,
          sizeBytes: file.size,
          durationSec,
          fileKbps: durationSec > 0 ? (file.size * 8) / durationSec / 1000 : 0,
          adts,
          peakDb: n > 0 ? peak : null,
          meanDb: n > 0 ? sum / n : null,
          note,
        };
        addTake(take);
        setLast(take);
        onSaved(take);
      } catch (e) {
        console.error("[lab] finalize failed", e);
        setError(`Could not save take: ${String(e)}`);
      }
    })();
  };

  const start = async () => {
    setError(null);
    setLast(null);
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) throw new Error("Microphone permission denied. Enable it in Android settings.");
      try {
        await requestNotificationPermissionsAsync(); // recording notification (Android 13+)
      } catch (e) {
        console.warn("[lab] notification permission request failed", e);
      }
      // doNotMix: without audio focus Android never tells us about calls/alarms.
      await setAudioModeAsync({ allowsRecording: true, allowsBackgroundRecording: true, playsInSilentMode: true, interruptionMode: "doNotMix" });
      takeId.current = newId();
      finalizing.current = false;
      stats.current = { peak: -160, sum: 0, n: 0, lastMs: 0 };
      appendLog(takeId.current, { t: Date.now(), ev: "start", preset: preset.id, scenario, targetSec });
      await recorder.prepareToRecordAsync();
      recorder.record(targetSec > 0 ? { forDuration: targetSec } : undefined);
      setActive(true);
    } catch (e) {
      console.error("[lab] start failed", e);
      setError(String(e instanceof Error ? e.message : e));
    }
  };

  const stop = async () => {
    try {
      await recorder.stop();
      finalize.current(recorder.uri);
    } catch (e) {
      console.error("[lab] stop failed", e);
      setError(String(e instanceof Error ? e.message : e));
    }
  };

  const clipping = state.metering != null && state.metering > -1;

  return (
    <Card>
      <Text style={s.timer} accessibilityLabel="Elapsed time">
        {clock(state.durationMillis)}
        {targetSec > 0 ? ` / ${clock(targetSec * 1000)}` : ""}
      </Text>
      <View style={s.meterBg} accessibilityLabel="Input level">
        <View style={[s.meterFill, { width: `${meterPct(state.metering) * 100}%`, backgroundColor: clipping ? colors.rec : colors.gold }]} />
      </View>
      {clipping ? <Muted>Clipping: move the phone further from the sound.</Muted> : null}
      <Btn label={active ? "Stop and save take" : "Start take"} kind={active ? "danger" : "primary"} onPress={active ? stop : start} />
      {error ? <Text style={s.err}>{error}</Text> : null}
      {last ? (
        <View style={{ gap: 4 }}>
          <Body>Saved {last.fileName}</Body>
          <Muted>
            Asked {preset.bitRate / 1000} kbps / {preset.sampleRate / 1000} kHz. Got {last.fileKbps.toFixed(1)} kbps
            {last.adts ? ` / core ${last.adts.coreSampleRate / 1000} kHz, ${last.adts.frames} frames` : ""}, {last.durationSec.toFixed(1)} s,{" "}
            {(last.sizeBytes / 1024).toFixed(0)} KB, peak {last.peakDb?.toFixed(0) ?? "?"} dB
          </Muted>
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  timer: { color: colors.text, fontSize: 44, fontWeight: "700", textAlign: "center", fontVariant: ["tabular-nums"] },
  meterBg: { height: 14, borderRadius: 7, backgroundColor: colors.bg, overflow: "hidden" },
  meterFill: { height: 14 },
  err: { color: colors.rec, fontSize: 14 },
});
