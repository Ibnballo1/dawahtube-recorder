import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import Constants from "expo-constants";
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import { Paths } from "expo-file-system";
import {
  AudioModule,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";

import {
  AUTO_STOP_SECONDS,
  batteryLevel,
  MIN_START_SECONDS,
  remainingSeconds,
  storageLevel,
  formatRoomLeft,
  type BatteryLevel,
  type StorageLevel,
} from "./diskGuide";
import { assess, CLIP_DB, initialHealth } from "./health";
import { finalizeSession } from "./finalize";
import type { Marker, SessionManifest, StopReason } from "./manifest";
import { buildOptions, type QualityPreset } from "./presets";
import {
  INITIAL_STATE,
  isActive,
  transition,
  type SessionEvent,
  type SessionState,
} from "./sessionMachine";
import { logEvent } from "@/features/diagnostics/diagLog";
import { newId, removeSession, sizeOf, writeManifest } from "./sessionStore";

class Friendly extends Error {}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const nameOf = (uri: string): string => uri.split("/").pop() ?? uri;
const messageOf = (e: unknown): string =>
  e instanceof Friendly
    ? e.message
    : e instanceof Error
      ? e.message
      : String(e);

export interface RecordingSession {
  state: SessionState;
  elapsedMs: number;
  meterDb: number | null;
  clipping: boolean;
  silent: boolean;
  storage: StorageLevel;
  battery: BatteryLevel;
  batteryPct: number | null;
  roomLeftText: string;
  canStart: boolean;
  micName: string | null;
  markers: Marker[];
  lastSaved: SessionManifest | null;
  start: () => Promise<void>;
  pause: () => void;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  addMarker: (label: string) => void;
  reset: () => void;
}

/**
 * Drives expo-audio. Everything that must survive a crash goes through the manifest journal
 * (sessionStore), written before audio starts and updated as the session changes.
 * Pause is the recorder's own pause; if the recorder refuses to resume (or the phone took the
 * microphone), a NEW PART is started and parts are joined when the session is saved.
 */
export function useRecordingSession(wanted: QualityPreset): RecordingSession {
  // The recorder is built from the preset locked at the start of a session: changing quality in Settings never touches a live recording.
  const [preset, setPreset] = useState(wanted);
  const [state, setState] = useState<SessionState>(INITIAL_STATE);
  const stateRef = useRef<SessionState>(INITIAL_STATE);
  const apply = useCallback((e: SessionEvent) => {
    const next = transition(stateRef.current, e);
    stateRef.current = next;
    setState(next);
  }, []);
  useEffect(() => {
    if (!isActive(stateRef.current.phase)) setPreset(wanted);
  }, [wanted, state.phase]);

  const options = useMemo(() => buildOptions(preset), [preset]);
  const recorder = useAudioRecorder(options, (st) => {
    if (st.hasError) console.error("[recording] recorder error:", st.error);
  });
  const rec = useAudioRecorderState(recorder, 250);

  const manifestRef = useRef<SessionManifest | null>(null);
  const partUriRef = useRef<string | null>(null);
  const doneMsRef = useRef(0); // total of parts already closed
  const partMsRef = useRef(0); // length of the part being recorded
  const healthRef = useRef(initialHealth(0));
  const lastJournalRef = useRef(0);
  const [silent, setSilent] = useState(false);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [lastSaved, setLastSaved] = useState<SessionManifest | null>(null);
  const [micName, setMicName] = useState<string | null>(null);

  // ── storage and battery, polled while the screen is mounted ──────────────────
  const [freeBytes, setFreeBytes] = useState(() => Paths.availableDiskSpace);
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [charging, setCharging] = useState(false);
  const batteryRef = useRef<number | null>(null);
  batteryRef.current = batteryPct;
  const lastHbRef = useRef(0);
  const silentRef = useRef(false);
  useEffect(() => {
    const poll = () => {
      setFreeBytes(Paths.availableDiskSpace);
      Battery.getBatteryLevelAsync()
        .then((l) => setBatteryPct(l >= 0 ? Math.round(l * 100) : null))
        .catch((e: unknown) =>
          console.error("[recording] battery level failed", e),
        );
      Battery.getBatteryStateAsync()
        .then((s) =>
          setCharging(
            s === Battery.BatteryState.CHARGING ||
              s === Battery.BatteryState.FULL,
          ),
        )
        .catch((e: unknown) =>
          console.error("[recording] battery state failed", e),
        );
    };
    poll();
    const id = setInterval(poll, 30_000);
    return () => clearInterval(id);
  }, []);
  const remaining = remainingSeconds(freeBytes, preset.bitRate);

  // ── journal ───────────────────────────────────────────────────────────────────
  const persist = useCallback((patch: Partial<SessionManifest>) => {
    const m = manifestRef.current;
    if (!m) return;
    const merged: SessionManifest = { ...m, ...patch };
    try {
      manifestRef.current = writeManifest(merged);
    } catch (e) {
      console.error(
        "[recording] journal write failed (recording continues)",
        e,
      );
      manifestRef.current = merged;
    }
    lastJournalRef.current = Date.now();
  }, []);

  const totalMs = useCallback(() => doneMsRef.current + partMsRef.current, []);

  const registerPart = useCallback(
    (uri: string) => {
      const m = manifestRef.current;
      if (!m || m.parts.some((p) => p.uri === uri)) return;
      persist({
        parts: [
          ...m.parts,
          { uri, fileName: nameOf(uri), startedAt: Date.now() },
        ],
      });
    },
    [persist],
  );

  const beginPart = useCallback(async () => {
    await recorder.prepareToRecordAsync();
    recorder.record();
    let uri: string | null = null;
    for (let i = 0; i < 10 && !uri; i++) {
      uri = recorder.uri ?? recorder.getStatus().url;
      if (!uri) await sleep(150);
    }
    if (!uri) throw new Error("The recorder did not create a file.");
    partUriRef.current = uri;
    partMsRef.current = 0;
    registerPart(uri);
    persist({ status: "recording" });
    try {
      const input = await recorder.getCurrentInput();
      setMicName(input.name);
    } catch (e) {
      console.warn("[recording] could not read the current input", e);
    }
  }, [recorder, registerPart, persist]);

  const closePart = useCallback(async () => {
    try {
      doneMsRef.current += partMsRef.current;
      partMsRef.current = 0;
      await recorder.stop();
    } catch (e) {
      console.warn(
        "[recording] stop on a recorder that had already stopped",
        e,
      );
    }
  }, [recorder]);

  // ── actions ───────────────────────────────────────────────────────────────────
  const start = useCallback(async () => {
    if (stateRef.current.phase !== "idle") return;
    apply({ type: "START" });
    let createdId: string | null = null;
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted)
        throw new Friendly(
          "The microphone is blocked. Open Android Settings, Apps, Da'wahTube Recorder, Permissions, and allow Microphone.",
        );
      const room = remainingSeconds(Paths.availableDiskSpace, preset.bitRate);
      if (room < MIN_START_SECONDS)
        throw new Friendly(
          `Not enough free storage to record safely (room for about ${formatRoomLeft(room)}). Free some space and try again.`,
        );
      try {
        await requestNotificationPermissionsAsync(); // Android 13+: the "Recording audio" notification
      } catch (e) {
        console.warn("[recording] notification permission request failed", e);
      }
      await setAudioModeAsync({
        allowsRecording: true,
        allowsBackgroundRecording: true,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
      });

      const id = newId();
      createdId = id;
      manifestRef.current = writeManifest({
        version: 1,
        seq: 0,
        id,
        createdAt: Date.now(),
        preset: {
          container: preset.container,
          encoder: preset.encoder,
          source: preset.source,
          sampleRate: preset.sampleRate,
          bitRate: preset.bitRate,
        },
        status: "recording",
        parts: [],
        markers: [],
        durationMs: 0,
        appVersion: Constants.expoConfig?.version ?? "unknown",
        deviceModel: Device.modelName,
        final: null,
      });
      doneMsRef.current = 0;
      partMsRef.current = 0;
      setMarkers([]);
      setSilent(false);
      setLastSaved(null);
      await beginPart();
      healthRef.current = initialHealth(Date.now());
      apply({ type: "STARTED" });
      logEvent("rec_start", {
        session: manifestRef.current?.id,
        bitRate: preset.bitRate,
        sampleRate: preset.sampleRate,
        freeMb: Math.round(Paths.availableDiskSpace / 1048576),
      });
    } catch (e) {
      console.error("[recording] start failed", e);
      logEvent("rec_start_failed", { message: messageOf(e) });
      if (
        createdId &&
        manifestRef.current &&
        manifestRef.current.parts.every((p) => sizeOf(p.uri) === 0)
      )
        removeSession(createdId);
      manifestRef.current = null;
      apply({ type: "FAIL", message: messageOf(e) });
    }
  }, [apply, beginPart, preset]);

  const pause = useCallback(() => {
    if (stateRef.current.phase !== "recording") return;
    try {
      recorder.pause();
      logEvent("rec_pause", { session: manifestRef.current?.id });
      apply({ type: "PAUSE" });
      persist({ status: "paused", durationMs: totalMs() });
    } catch (e) {
      console.error("[recording] pause failed", e);
      logEvent("rec_pause_failed", { message: messageOf(e) });
      apply({
        type: "INTERRUPT",
        message:
          "Pause did not work on this phone. Tap Continue to keep recording.",
      });
    }
  }, [apply, persist, recorder, totalMs]);

  const resume = useCallback(async () => {
    const phase = stateRef.current.phase;
    if (phase !== "paused" && phase !== "interrupted") return;
    try {
      if (phase === "paused") {
        const before = partUriRef.current;
        recorder.record(); // resumes the same file
        await sleep(700);
        const st = recorder.getStatus();
        const now = recorder.uri ?? st.url ?? before;
        if (!st.isRecording) {
          // The recorder would not resume: close this part and start a new one.
          logEvent("rec_resume_new_part", { session: manifestRef.current?.id });
          await closePart();
          await beginPart();
        } else if (now && now !== before) {
          partUriRef.current = now; // the library started a new file on its own
          doneMsRef.current += partMsRef.current;
          partMsRef.current = 0;
          registerPart(now);
        }
      } else {
        await setAudioModeAsync({
          allowsRecording: true,
          allowsBackgroundRecording: true,
          playsInSilentMode: true,
          interruptionMode: "doNotMix",
        });
        await beginPart(); // new part: the previous one was already closed
      }
      persist({ status: "recording" });
      healthRef.current = initialHealth(Date.now());
      logEvent("rec_resume", { session: manifestRef.current?.id, from: phase });
      apply({ type: "RESUME" });
    } catch (e) {
      console.error("[recording] resume failed", e);
      logEvent("rec_resume_failed", { message: messageOf(e) });
      apply({
        type: "INTERRUPT",
        message:
          "Could not continue yet. If a call is still active, finish it and try again.",
      });
    }
  }, [apply, beginPart, closePart, persist, recorder, registerPart]);

  const stop = useCallback(
    async (reason: StopReason = "user") => {
      const phase = stateRef.current.phase;
      if (
        phase !== "recording" &&
        phase !== "paused" &&
        phase !== "interrupted"
      )
        return;
      apply({ type: "STOP" });
      if (phase !== "interrupted") await closePart(); // an interrupted part was already closed
      const m = manifestRef.current;
      if (!m) {
        apply({ type: "FAIL", message: "The recording journal is missing." });
        return;
      }
      try {
        const done = finalizeSession({ ...m, durationMs: totalMs() }, reason);
        manifestRef.current = done;
        logEvent("rec_saved", {
          session: done.id,
          reason,
          durationSec: done.final?.durationSec,
          sizeBytes: done.final?.sizeBytes,
          parts: done.parts.length,
        });
        setLastSaved(done);
        apply({ type: "STOPPED" });
      } catch (e) {
        console.error("[recording] finalize failed", e);
        logEvent("rec_finalize_failed", {
          session: manifestRef.current?.id,
          message: messageOf(e),
        });
        apply({
          type: "FAIL",
          message: `Your audio is safe on this phone but could not be finished (${messageOf(e)}). Open the Library tab and tap Recover.`,
        });
      }
    },
    [apply, closePart, totalMs],
  );

  const interrupt = useCallback(
    async (message: string) => {
      if (stateRef.current.phase !== "recording") return;
      apply({ type: "INTERRUPT", message });
      logEvent("rec_interrupt", {
        session: manifestRef.current?.id,
        message,
        atMs: totalMs(),
      });
      await closePart();
      persist({ status: "interrupted", durationMs: totalMs() });
    },
    [apply, closePart, persist, totalMs],
  );

  const addMarker = useCallback(
    (label: string) => {
      const m = manifestRef.current;
      if (!m || !isActive(stateRef.current.phase)) return;
      const marker: Marker = { atMs: totalMs(), label };
      setMarkers((x) => [...x, marker]);
      persist({ markers: [...m.markers, marker] });
    },
    [persist, totalMs],
  );

  const reset = useCallback(() => {
    apply({ type: "RESET" });
    setSilent(false);
  }, [apply]);

  // ── watchdog ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (state.phase !== "recording" && state.phase !== "paused") return;
    const tick = () => {
      const st = recorder.getStatus();
      partMsRef.current = st.durationMillis;
      const expect = stateRef.current.phase === "recording";
      const { next, signals } = assess(
        healthRef.current,
        {
          t: Date.now(),
          isRecording: st.isRecording,
          fileBytes: partUriRef.current ? sizeOf(partUriRef.current) : 0,
          meterDb: st.metering ?? null,
        },
        expect,
      );
      healthRef.current = next;
      setSilent(signals.includes("silence"));
      const nowSilent = signals.includes("silence");
      if (nowSilent && !silentRef.current)
        logEvent("rec_silence", { session: manifestRef.current?.id });
      silentRef.current = nowSilent;
      if (signals.includes("stalled"))
        void interrupt(
          "Recording was interrupted (a call, another app, or a headset disconnecting). Your audio so far is saved.",
        );
      else if (signals.includes("noGrowth"))
        void interrupt(
          "The phone stopped saving the recording. Your audio so far is saved.",
        );

      const free = Paths.availableDiskSpace;
      setFreeBytes(free);
      if (
        expect &&
        remainingSeconds(free, preset.bitRate) < AUTO_STOP_SECONDS
      ) {
        logEvent("rec_storage_stop", { freeMb: Math.round(free / 1048576) });
        void stop("storage");
      }
      // One line a minute: the evidence for soak tests (is the file still growing with the screen off?)
      if (Date.now() - lastHbRef.current >= 60_000) {
        lastHbRef.current = Date.now();
        logEvent("hb", {
          session: manifestRef.current?.id,
          state: stateRef.current.phase,
          ms: totalMs(),
          partBytes: partUriRef.current ? sizeOf(partUriRef.current) : 0,
          app: AppState.currentState,
          battery: batteryRef.current,
          freeMb: Math.round(free / 1048576),
          meterDb: st.metering ?? null,
        });
      }
      if (Date.now() - lastJournalRef.current > 15_000)
        persist({ durationMs: totalMs() });
    };
    const id = setInterval(tick, 2000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") tick();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [
    state.phase,
    recorder,
    interrupt,
    stop,
    persist,
    totalMs,
    preset.bitRate,
  ]);

  const live = state.phase === "recording" || state.phase === "paused";
  const elapsedMs = live ? doneMsRef.current + rec.durationMillis : totalMs();
  const meterDb = rec.metering ?? null;
  const level = storageLevel(remaining);

  return {
    state,
    elapsedMs,
    meterDb,
    clipping:
      state.phase === "recording" && meterDb !== null && meterDb > CLIP_DB,
    silent,
    storage: level,
    battery: batteryLevel(batteryPct, charging),
    batteryPct,
    roomLeftText: formatRoomLeft(remaining),
    canStart: remaining >= MIN_START_SECONDS,
    micName,
    markers,
    lastSaved,
    start,
    pause,
    resume,
    stop: () => stop("user"),
    addMarker,
    reset,
  };
}
