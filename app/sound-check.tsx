import { useEffect, useMemo, useRef, useState } from "react";
import { File } from "expo-file-system";
import {
  AudioModule,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { Body, Btn, Card, Muted, Notice, Screen, Title } from "@/core/ui";
import { t } from "@/features/i18n/useT";
import { judgeLevels, type Judgement } from "@/features/onboarding/levelJudge";
import { useRecordingActive } from "@/features/recording/activity";
import { LevelMeter } from "@/features/recording/components/LevelMeter";
import { QUALITY_PRESETS, buildOptions } from "@/features/recording/presets";

const SECONDS = 10;

export default function SoundCheck() {
  const busy = useRecordingActive(); // never take the microphone from a running recording
  const options = useMemo(
    () => ({
      ...buildOptions(QUALITY_PRESETS.balanced),
      directory: "cache" as const,
    }),
    [],
  );
  const recorder = useAudioRecorder(options);
  const state = useAudioRecorderState(recorder, 200);
  const [phase, setPhase] = useState<"idle" | "recording" | "done">("idle");
  const [uri, setUri] = useState<string | null>(null);
  const [result, setResult] = useState<Judgement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const samples = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const player = useAudioPlayer(uri);
  const playing = useAudioPlayerStatus(player).playing;

  useEffect(() => {
    if (phase === "recording" && state.metering != null)
      samples.current.push(state.metering);
  }, [phase, state.metering]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      recorder.stop().catch(() => undefined); // already stopped is fine
    },
    [recorder],
  );
  useEffect(
    () => () => {
      if (uri) {
        try {
          const f = new File(uri);
          if (f.exists) f.delete();
        } catch (e) {
          console.warn("[sound-check] could not delete the test file", e);
        }
      }
    },
    [uri],
  );

  const finish = async () => {
    try {
      await recorder.stop();
    } catch (e) {
      console.warn("[sound-check] stop", e);
    }
    const j = judgeLevels(samples.current);
    setResult(j);
    setError(j ? null : t("soundcheck.tooShort"));
    setUri(recorder.uri);
    setPhase("done");
  };

  const start = async () => {
    setError(null);
    setResult(null);
    setUri(null);
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) throw new Error(t("soundcheck.noMic"));
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
      });
      samples.current = [];
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase("recording");
      timer.current = setTimeout(() => void finish(), SECONDS * 1000 + 300);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
  };

  const togglePlay = () => {
    if (playing) player.pause();
    else {
      void player.seekTo(0);
      player.play();
    }
  };

  return (
    <Screen>
      <Card>
        <Title>{t("soundcheck.title")}</Title>
        <Muted>{t("soundcheck.intro")}</Muted>
      </Card>
      {busy ? <Notice tone="warn">{t("soundcheck.busy")}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {phase === "recording" ? (
        <Card>
          <Body>{t("soundcheck.recording")}</Body>
          <LevelMeter
            db={state.metering ?? null}
            clipping={(state.metering ?? -160) > -1}
          />
        </Card>
      ) : null}
      {phase === "done" && result ? (
        <Card>
          <Title>{t(`soundcheck.verdict.${result.verdict}` as const)}</Title>
          <Muted>{`Speech about ${Math.round(result.speechDb)} dB, background about ${Math.round(result.floorDb)} dB`}</Muted>
          {uri ? (
            <Btn
              label={playing ? t("soundcheck.stop") : t("soundcheck.play")}
              kind="quiet"
              onPress={togglePlay}
            />
          ) : null}
        </Card>
      ) : null}
      <Btn
        label={phase === "idle" ? t("soundcheck.start") : t("soundcheck.again")}
        disabled={busy || phase === "recording"}
        onPress={() => void start()}
      />
    </Screen>
  );
}
