import { useState } from "react";
import { Body, Card, Chip, Muted, Row, Screen, Title } from "@/lab/ui";
import { RecorderPanel } from "@/lab/RecorderPanel";
import { PRESETS } from "@/lab/presets";

const LANGS = ["en", "ar-quran", "ar-lecture", "ha", "yo", "fr"] as const;
const SETUPS = ["quiet", "hall", "outdoor", "pa"] as const;
const DURATIONS: { label: string; sec: number }[] = [
  { label: "30 s", sec: 30 },
  { label: "60 s", sec: 60 },
  { label: "2 min", sec: 120 },
  { label: "10 min", sec: 600 },
  { label: "30 min", sec: 1800 },
  { label: "Manual", sec: 0 },
];

export default function Capture() {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [lang, setLang] = useState<string>(LANGS[0]);
  const [setup, setSetup] = useState<string>(SETUPS[0]);
  const [sec, setSec] = useState(60);
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  const scenario = `${lang}-${setup}`;

  return (
    <Screen>
      <Card>
        <Title>Scenario: {scenario}</Title>
        <Muted>Takes with the same scenario are compared in the blind test.</Muted>
        <Row>{LANGS.map((l) => <Chip key={l} label={l} active={l === lang} onPress={() => setLang(l)} />)}</Row>
        <Row>{SETUPS.map((x) => <Chip key={x} label={x} active={x === setup} onPress={() => setSetup(x)} />)}</Row>
        <Row>{DURATIONS.map((d) => <Chip key={d.label} label={d.label} active={d.sec === sec} onPress={() => setSec(d.sec)} />)}</Row>
      </Card>
      <Card>
        <Title>Preset</Title>
        {PRESETS.map((p) => (
          <Chip key={p.id} label={p.label} active={p.id === presetId} onPress={() => setPresetId(p.id)} />
        ))}
      </Card>
      <Body>{preset.label}</Body>
      <RecorderPanel key={preset.id} preset={preset} scenario={scenario} targetSec={sec} onSaved={() => undefined} />
    </Screen>
  );
}
