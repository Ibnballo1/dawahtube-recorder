import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "expo-router";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { parseAdts } from "@/lab/adts";
import { getDeviceInfo } from "@/lab/device";
import { addTake, listOrphans, loadTakes, logFile, newId, removeTake } from "@/lab/store";
import type { Take } from "@/lab/types";
import { Body, Btn, Card, Muted, Row, Screen, Title } from "@/lab/ui";

const mime = (name: string) => (name.endsWith(".aac") ? "audio/aac" : "audio/mp4");

export default function Takes() {
  const [takes, setTakes] = useState<Take[]>([]);
  const [orphans, setOrphans] = useState<File[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(() => {
    try {
      const t = loadTakes();
      setTakes(t);
      setOrphans(listOrphans(t));
    } catch (e) {
      setMsg(`Could not read takes: ${String(e)}`);
    }
  }, []);
  useFocusEffect(refresh);

  const share = async (uri: string, mimeType: string) => {
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device");
      await Sharing.shareAsync(uri, { mimeType });
    } catch (e) {
      setMsg(String(e instanceof Error ? e.message : e));
    }
  };

  const exportReport = async () => {
    try {
      const device = await getDeviceInfo();
      const f = new File(Paths.cache, `lab-report-${Date.now()}.json`);
      f.create();
      f.write(JSON.stringify({ device, takes: takes.map(({ uri: _u, ...rest }) => rest) }, null, 1));
      await share(f.uri, "application/json");
    } catch (e) {
      setMsg(String(e));
    }
  };

  const adopt = async (f: File) => {
    try {
      const adts = f.name.endsWith(".aac") ? parseAdts(await f.bytes()) : null;
      const dur = adts?.durationSec ?? 0;
      addTake({
        id: newId(),
        createdAt: f.lastModified ?? Date.now(),
        scenario: "recovered",
        preset: null,
        fileName: f.name,
        uri: f.uri,
        sizeBytes: f.size,
        durationSec: dur,
        fileKbps: dur > 0 ? (f.size * 8) / dur / 1000 : 0,
        adts,
        peakDb: null,
        meanDb: null,
        note: adts ? `recovered after interruption, ${adts.frames} intact frames, ${adts.trailingBytes} trailing bytes` : "recovered, container not parseable here",
      });
      refresh();
    } catch (e) {
      setMsg(String(e));
    }
  };

  const confirmDelete = (t: Take) =>
    Alert.alert("Delete take?", t.fileName, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => { removeTake(t); refresh(); } },
    ]);

  return (
    <Screen>
      {msg ? <Body>{msg}</Body> : null}
      <Btn label="Export report (JSON)" onPress={exportReport} disabled={takes.length === 0} />
      {orphans.length > 0 ? (
        <Card>
          <Title>Unfinished recordings found</Title>
          <Muted>Files on disk that no take points to. This is what a crash or force-kill leaves. If it plays, the container survived.</Muted>
          {orphans.map((f) => (
            <Row key={f.uri}>
              <Body>{f.name} ({(f.size / 1024).toFixed(0)} KB)</Body>
              <Btn label="Add to takes" kind="quiet" onPress={() => adopt(f)} />
              <Btn label="Play elsewhere" kind="quiet" onPress={() => share(f.uri, mime(f.name))} />
            </Row>
          ))}
        </Card>
      ) : null}
      {takes.length === 0 ? <Muted>No takes yet. Record some first.</Muted> : null}
      {takes.map((t) => (
        <Card key={t.id}>
          <Title>{t.preset?.label ?? "Recovered file"}</Title>
          <Muted>{t.scenario}, {new Date(t.createdAt).toLocaleString()}</Muted>
          <Body>
            {t.durationSec.toFixed(1)} s, {(t.sizeBytes / 1024).toFixed(0)} KB, real {t.fileKbps.toFixed(1)} kbps
            {t.preset ? ` (asked ${t.preset.bitRate / 1000})` : ""}
          </Body>
          {t.adts ? (
            <Muted>
              ADTS core {t.adts.coreSampleRate / 1000} kHz, ch {t.adts.channels}, AOT {t.adts.objectType}, resyncs {t.adts.syncLosses}, tail {t.adts.trailingBytes} B
            </Muted>
          ) : null}
          {t.peakDb != null ? <Muted>peak {t.peakDb.toFixed(0)} dB, mean {t.meanDb?.toFixed(0)} dB</Muted> : null}
          {t.note ? <Muted>{t.note}</Muted> : null}
          <Row>
            <Btn label="Share audio" kind="quiet" onPress={() => share(t.uri, mime(t.fileName))} />
            {logFile(t.id).exists ? <Btn label="Share log" kind="quiet" onPress={() => share(logFile(t.id).uri, "application/json")} /> : null}
            <Btn label="Delete" kind="danger" onPress={() => confirmDelete(t)} />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
