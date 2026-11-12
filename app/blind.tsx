import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from "expo-audio";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { addBlind, loadTakes, newId } from "@/lab/store";
import type { BlindResultRow, BlindSession, Take } from "@/lab/types";
import { Body, Btn, Card, Chip, Muted, Row, Screen, Title } from "@/lab/ui";

interface Item {
  label: string;
  take: Take;
  intel: number | null;
  comfort: number | null;
  words: "all" | "most" | "lost" | null;
}

const shuffle = <T,>(a: T[]): T[] => {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
};

export default function Blind() {
  const [takes, setTakes] = useState<Take[]>([]);
  const [scenario, setScenario] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [rater, setRater] = useState("");
  const [on, setOn] = useState<"headphones" | "phone speaker">("headphones");
  const [done, setDone] = useState<BlindSession | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState<string | null>(null);

  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  useFocusEffect(
    useCallback(() => {
      setTakes(loadTakes());
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: "doNotMix" }).catch((e: unknown) =>
        setMsg(String(e)),
      );
    }, []),
  );

  const scenarios = useMemo(() => {
    const m = new Map<string, number>();
    takes.forEach((t) => m.set(t.scenario, (m.get(t.scenario) ?? 0) + 1));
    return [...m.entries()].filter(([, n]) => n >= 2).map(([k]) => k);
  }, [takes]);

  const begin = (sc: string) => {
    const picked = shuffle(takes.filter((t) => t.scenario === sc));
    setItems(picked.map((take, i) => ({ label: String.fromCharCode(65 + i), take, intel: null, comfort: null, words: null })));
    setScenario(sc);
    setDone(null);
  };

  const play = (it: Item) => {
    try {
      if (now === it.label && status.playing) {
        player.pause();
        return;
      }
      player.replace({ uri: it.take.uri });
      player.play();
      setNow(it.label);
    } catch (e) {
      setMsg(String(e));
    }
  };

  const set = (label: string, patch: Partial<Item>) =>
    setItems((xs) => xs.map((x) => (x.label === label ? { ...x, ...patch } : x)));

  const complete = items.length > 0 && items.every((i) => i.intel != null && i.comfort != null && i.words != null);

  const finish = () => {
    if (!scenario) return;
    player.pause();
    const rows: BlindResultRow[] = items.map((i) => ({
      label: i.label,
      takeId: i.take.id,
      presetLabel: i.take.preset?.label ?? "recovered",
      requestedKbps: i.take.preset ? i.take.preset.bitRate / 1000 : null,
      fileKbps: Math.round(i.take.fileKbps * 10) / 10,
      intelligibility: i.intel,
      comfort: i.comfort,
      words: i.words,
    }));
    const session: BlindSession = { id: newId(), createdAt: Date.now(), rater: rater.trim() || "unnamed", listeningOn: on, scenario, rows };
    try {
      addBlind(session);
      setDone(session);
    } catch (e) {
      setMsg(`Could not save results: ${String(e)}`);
    }
  };

  const exportJson = async () => {
    if (!done) return;
    try {
      const f = new File(Paths.cache, `blind-${done.scenario}-${done.id}.json`);
      f.create();
      f.write(JSON.stringify(done, null, 1));
      await Sharing.shareAsync(f.uri, { mimeType: "application/json" });
    } catch (e) {
      setMsg(String(e));
    }
  };

  if (done) {
    return (
      <Screen>
        <Title>Results: {done.scenario}</Title>
        {[...done.rows].sort((a, b) => (b.intelligibility ?? 0) - (a.intelligibility ?? 0)).map((r) => (
          <Card key={r.label}>
            <Body>{r.label}: {r.presetLabel}</Body>
            <Muted>
              real {r.fileKbps} kbps, intelligibility {r.intelligibility}/5, comfort {r.comfort}/5, words: {r.words}
            </Muted>
          </Card>
        ))}
        <Btn label="Export results (JSON)" onPress={exportJson} />
        <Btn label="New session" kind="quiet" onPress={() => { setDone(null); setScenario(null); }} />
        {msg ? <Body>{msg}</Body> : null}
      </Screen>
    );
  }

  if (!scenario) {
    return (
      <Screen>
        <Card>
          <Title>Pick a scenario</Title>
          <Muted>Needs two or more takes with the same scenario. Labels are shuffled and settings stay hidden until you finish.</Muted>
          <Row>{scenarios.map((s) => <Chip key={s} label={s} active={false} onPress={() => begin(s)} />)}</Row>
          {scenarios.length === 0 ? <Body>No scenario has two takes yet.</Body> : null}
        </Card>
        <Card>
          <Title>Listener</Title>
          <Row>
            {(["headphones", "phone speaker"] as const).map((o) => <Chip key={o} label={o} active={on === o} onPress={() => setOn(o)} />)}
          </Row>
          <Muted>Rater name goes in the export. Type it in the field below.</Muted>
          <RaterInput value={rater} onChange={setRater} />
        </Card>
        {msg ? <Body>{msg}</Body> : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <Muted>
        Listen to each clip. 1 to 5 for how clear the words are, and 1 to 5 for how comfortable it is to listen to for an hour. Arabic: judge madd, ghunnah and the emphatic letters.
      </Muted>
      {items.map((it) => (
        <Card key={it.label}>
          <Row>
            <Title>Clip {it.label}</Title>
            <Btn label={now === it.label && status.playing ? "Pause" : "Play"} kind="quiet" onPress={() => play(it)} />
          </Row>
          <Muted>Clear words</Muted>
          <Row>{[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} active={it.intel === n} onPress={() => set(it.label, { intel: n })} />)}</Row>
          <Muted>Comfortable to listen</Muted>
          <Row>{[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={String(n)} active={it.comfort === n} onPress={() => set(it.label, { comfort: n })} />)}</Row>
          <Muted>Could you write down the words?</Muted>
          <Row>
            {(["all", "most", "lost"] as const).map((w) => (
              <Chip key={w} label={w === "all" ? "Every word" : w === "most" ? "Most" : "Lost words"} active={it.words === w} onPress={() => set(it.label, { words: w })} />
            ))}
          </Row>
        </Card>
      ))}
      <Btn label="Finish and reveal" disabled={!complete} onPress={finish} />
      {msg ? <Body>{msg}</Body> : null}
    </Screen>
  );
}

import { TextInput } from "react-native";
import { colors } from "@/lab/ui";
function RaterInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextInput
      accessibilityLabel="Rater name"
      value={value}
      onChangeText={onChange}
      placeholder="Name and languages you judge (e.g. Ibrahim, ar+ha)"
      placeholderTextColor={colors.muted}
      style={{ minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: colors.border, color: colors.text, paddingHorizontal: 12 }}
    />
  );
}
