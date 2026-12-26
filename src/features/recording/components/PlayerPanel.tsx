import { useEffect, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { trimProblem } from "@/features/metadata/meta";
import { formatHms } from "../diskGuide";
import type { Marker } from "../manifest";
import { Btn, Card, Chip, Muted, Notice, Row, Title, colors } from "@/core/ui";

interface Props {
  uri: string;
  durationMs: number; // from the saved file (exact); the player cannot always tell us for raw .aac
  markers: Marker[];
  trimStartMs: number | null;
  trimEndMs: number | null;
  onTrim: (start: number | null, end: number | null) => void;
}

const RATES = [0.75, 1, 1.25, 1.5, 2] as const;
const SEEK_NOTE =
  "This phone could not jump inside this file. Play from the start to reach a spot. (Seeking will work after the server converts the file.)";

export function PlayerPanel({
  uri,
  durationMs,
  markers,
  trimStartMs,
  trimEndMs,
  onTrim,
}: Props) {
  const player = useAudioPlayer(uri);
  const st = useAudioPlayerStatus(player);
  const [rate, setRate] = useState<(typeof RATES)[number]>(1);
  const [note, setNote] = useState<string | null>(null);
  const [barW, setBarW] = useState(1);
  const [previewing, setPreviewing] = useState(false);
  const posMs = Math.round(st.currentTime * 1000);

  // Preview of the trim stops by itself at the end mark.
  useEffect(() => {
    if (previewing && trimEndMs !== null && posMs >= trimEndMs) {
      player.pause();
      setPreviewing(false);
    }
  }, [previewing, posMs, trimEndMs, player]);

  const play = () => {
    try {
      player.setPlaybackRate(rate);
      player.play();
    } catch (e) {
      console.error("[player] play failed", e);
      setNote("Could not play this recording.");
    }
  };

  const seek = async (ms: number): Promise<boolean> => {
    const target = Math.max(0, Math.min(durationMs, ms));
    try {
      await player.seekTo(target / 1000);
    } catch (e) {
      console.warn("[player] seek failed", e);
      setNote(SEEK_NOTE);
      return false;
    }
    await new Promise<void>((r) => setTimeout(r, 700));
    const moved = Math.abs(player.currentTime * 1000 - target) < 3000;
    setNote(moved ? null : SEEK_NOTE);
    return moved;
  };

  const setStart = () => {
    const p = trimProblem(posMs, trimEndMs, durationMs);
    if (p) setNote(p);
    else {
      setNote(null);
      onTrim(posMs, trimEndMs);
    }
  };
  const setEnd = () => {
    const p = trimProblem(trimStartMs, posMs, durationMs);
    if (p) setNote(p);
    else {
      setNote(null);
      onTrim(trimStartMs, posMs);
    }
  };
  const preview = async () => {
    if (await seek(trimStartMs ?? 0)) {
      setPreviewing(true);
      play();
    }
  };

  const pct = (ms: number) =>
    `${Math.max(0, Math.min(100, (ms / Math.max(1, durationMs)) * 100))}%` as const;
  const onBar = (x: number) => void seek((x / barW) * durationMs);

  return (
    <Card>
      <Title>Listen</Title>
      <Text
        style={s.time}
        accessibilityLabel={`Position ${formatHms(posMs / 1000)} of ${formatHms(durationMs / 1000)}`}
      >
        {formatHms(posMs / 1000)} / {formatHms(durationMs / 1000)}
      </Text>

      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position. Tap to jump."
        onLayout={(e: LayoutChangeEvent) =>
          setBarW(e.nativeEvent.layout.width || 1)
        }
        onPress={(e) => onBar(e.nativeEvent.locationX)}
        style={s.barHit}
      >
        <View style={s.bar}>
          {trimStartMs !== null || trimEndMs !== null ? (
            <View
              style={[
                s.trim,
                {
                  left: pct(trimStartMs ?? 0),
                  width: pct((trimEndMs ?? durationMs) - (trimStartMs ?? 0)),
                },
              ]}
            />
          ) : null}
          <View style={[s.fill, { width: pct(posMs) }]} />
          {markers.map((m, i) => (
            <View
              key={`${m.atMs}-${i}`}
              style={[s.tick, { left: pct(m.atMs) }]}
            />
          ))}
        </View>
      </Pressable>

      <Row>
        <Btn
          label="Back 15 s"
          kind="quiet"
          onPress={() => void seek(posMs - 15000)}
        />
        <Btn
          label={st.playing ? "Pause" : "Play"}
          onPress={() => (st.playing ? player.pause() : play())}
        />
        <Btn
          label="Forward 15 s"
          kind="quiet"
          onPress={() => void seek(posMs + 15000)}
        />
      </Row>

      <Muted>Speed</Muted>
      <Row>
        {RATES.map((r) => (
          <Chip
            key={r}
            label={`${r}x`}
            active={rate === r}
            onPress={() => {
              setRate(r);
              try {
                player.setPlaybackRate(r);
              } catch (e) {
                console.warn("[player] rate failed", e);
              }
            }}
          />
        ))}
      </Row>

      <Muted>
        Trim (saved with the recording and applied on the server; your original
        is never changed)
      </Muted>
      <Row>
        <Btn label="Start here" kind="quiet" onPress={setStart} />
        <Btn label="End here" kind="quiet" onPress={setEnd} />
        <Btn
          label="Clear trim"
          kind="quiet"
          disabled={trimStartMs === null && trimEndMs === null}
          onPress={() => {
            setNote(null);
            onTrim(null, null);
          }}
        />
      </Row>
      <Muted>
        {trimStartMs === null && trimEndMs === null
          ? "No trim set"
          : `Keep ${formatHms((trimStartMs ?? 0) / 1000)} to ${formatHms((trimEndMs ?? durationMs) / 1000)}`}
      </Muted>
      {trimStartMs !== null || trimEndMs !== null ? (
        <Btn label="Preview trim" kind="quiet" onPress={() => void preview()} />
      ) : null}

      {markers.length > 0 ? (
        <>
          <Muted>Markers</Muted>
          {markers.map((m, i) => (
            <Btn
              key={`${m.atMs}-${i}`}
              label={`${formatHms(m.atMs / 1000)}  ${m.label}`}
              kind="quiet"
              onPress={() => void seek(m.atMs)}
            />
          ))}
        </>
      ) : null}
      {note ? <Notice tone="warn">{note}</Notice> : null}
    </Card>
  );
}

const s = StyleSheet.create({
  time: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  barHit: { paddingVertical: 14 },
  bar: {
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  fill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.gold,
    opacity: 0.85,
  },
  trim: {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: colors.primary,
  },
  tick: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: colors.text,
  },
});
