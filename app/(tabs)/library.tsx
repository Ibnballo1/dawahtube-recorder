import { useCallback, useEffect, useMemo, useState } from "react";
import { Linking, Pressable } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { Body, Btn, Card, Muted, Notice, Row, Screen, Title } from "@/core/ui";
import { authClient } from "@/features/auth/authClient";
import {
  autoTitle,
  emptyMeta,
  readiness,
  type RecordingMeta,
} from "@/features/metadata/meta";
import { loadMeta } from "@/features/metadata/metaStore";
import { RecoveryCard } from "@/features/recording/components/RecoveryCard";
import { UploadChips } from "@/features/recording/components/UploadCard";
import { enqueue } from "@/features/upload/uploadRunner";
import { useUploadStore } from "@/features/upload/useUploads";
import {
  StatusChip,
  type Tone,
} from "@/features/recording/components/StatusChip";
import { formatHms } from "@/features/recording/diskGuide";
import type { SessionManifest } from "@/features/recording/manifest";
import { listManifests } from "@/features/recording/sessionStore";
import { stateLabel, type MineState } from "@/features/library/mine";
import { useMine } from "@/features/library/useMine";
import { useReference } from "@/features/reference/useReference";
import { importFile } from "@/features/import/importAudio";
import { t } from "@/features/i18n/useT";
import { newOutcomes, snapshot } from "@/features/library/mineChanges";
import { loadSeen, saveSeen } from "@/features/library/mineSeen";

interface Row_ {
  m: SessionManifest;
  meta: RecordingMeta;
}
const TONE: Record<MineState, Tone> = {
  pending: "info",
  approved: "good",
  published: "good",
  rejected: "bad",
  removed: "muted",
};

export default function LibraryTab() {
  const router = useRouter();
  const [rows, setRows] = useState<Row_[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const mine = useMine();
  useReference(); // keeps the offline scholar/series lists fresh whenever the library opens
  const signedIn = Boolean(authClient.getCookie());
  const up = useUploadStore();
  const [note, setNote] = useState<string | null>(null);
  const [sharedWaiting, setSharedWaiting] = useState(0);
  const [seen, setSeen] = useState<Record<string, MineState> | null>(null);
  useEffect(() => setSeen(loadSeen()), []);
  const { refetch } = mine;

  const refresh = useCallback(() => {
    try {
      setRows(
        listManifests().map((m) => ({
          m,
          meta: loadMeta(m.id) ?? emptyMeta(0),
        })),
      );
    } catch (e) {
      setMsg(`Could not read recordings: ${String(e)}`);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      refresh();
      setSharedWaiting(
        Sharing.getSharedPayloads().filter(
          (p) => p.shareType === "audio" || p.shareType === "file",
        ).length,
      );
      if (signedIn) void refetch();
    }, [refresh, refetch, signedIn]),
  );

  const local = rows.filter((r) => r.m.status === "finalized" && r.m.final);
  const unfinished = rows.filter(
    (r) => !(r.m.status === "finalized" && r.m.final),
  );

  const waiting = local.filter(
    (r) =>
      !up.jobs[r.m.id] &&
      readiness(r.meta, Math.round((r.m.final?.durationSec ?? 0) * 1000)) ===
        "ready",
  );
  const uploadAll = () => {
    const failed = waiting
      .map((r) => enqueue(r.m.id, false))
      .find((x) => !x.ok);
    setMsg(failed && !failed.ok ? failed.message : null);
  };

  // First run: remember the current review states silently. After that, announce only what is new.
  const decided = mine.data;
  useEffect(() => {
    if (decided && seen === null) {
      const s = snapshot(decided);
      saveSeen(s);
      setSeen(s);
    }
  }, [decided, seen]);
  const outcomes = useMemo(
    () => (decided && seen ? newOutcomes(seen, decided) : []),
    [decided, seen],
  );
  const acknowledge = () => {
    if (!decided) return;
    const s = snapshot(decided);
    saveSeen(s);
    setSeen(s);
  };

  const pickFiles = async () => {
    setNote(null);
    try {
      const r = await DocumentPicker.getDocumentAsync({
        type: ["audio/*", "application/ogg"],
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (r.canceled) return;
      const results = r.assets.map((a) => importFile(a.uri, a.name));
      const good = results.filter((x) => x.ok).length;
      const bad = results.flatMap((x) => (x.ok ? [] : [x.message]));
      const noUpload = results.some((x) => x.ok && !x.format.uploadSupported);
      setNote(
        [
          good > 0 ? t("import.summary", { count: good }) : "",
          noUpload ? t("import.noUpload") : "",
          ...bad,
        ]
          .filter(Boolean)
          .join(" "),
      );
      refresh();
    } catch (e) {
      setMsg(`Could not import: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <Screen>
      {outcomes.length > 0 ? (
        <Card>
          <Title>Review results</Title>
          {outcomes.map((c) => (
            <Notice key={c.id} tone={c.state === "rejected" ? "error" : "info"}>
              {`${c.title}: ${stateLabel(c.state)}${c.reason ? `. ${c.reason}` : ""}`}
            </Notice>
          ))}
          <Btn label="Got it" kind="quiet" onPress={acknowledge} />
        </Card>
      ) : null}
      {sharedWaiting > 0 ? (
        <Card>
          <Body>{t("share.waiting")}</Body>
          <Btn
            label={t("share.review")}
            onPress={() => router.push("/handle-share")}
          />
        </Card>
      ) : null}
      {note ? <Notice tone="info">{note}</Notice> : null}
      {msg ? <Notice tone="error">{msg}</Notice> : null}
      {unfinished.map((r) => (
        <RecoveryCard key={r.m.id} manifest={r.m} onChanged={refresh} />
      ))}

      <Btn
        label={t("import.button")}
        kind="quiet"
        onPress={() => void pickFiles()}
      />
      {waiting.length > 0 ? (
        <Btn
          label={`Upload ${waiting.length} ready recording${waiting.length === 1 ? "" : "s"}`}
          onPress={uploadAll}
        />
      ) : null}
      <Title>On this phone</Title>
      {local.length === 0 ? (
        <Card>
          <Body>No recordings yet. Recordings you save appear here.</Body>
        </Card>
      ) : null}
      {local.map(({ m, meta }) => {
        const f = m.final!;
        const ready =
          readiness(meta, Math.round(f.durationSec * 1000)) === "ready";
        return (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityLabel={`Open ${autoTitle(meta, m.createdAt)}`}
            onPress={() =>
              router.push({ pathname: "/recording/[id]", params: { id: m.id } })
            }
          >
            <Card>
              <Title>{autoTitle(meta, m.createdAt)}</Title>
              <Muted>{new Date(m.createdAt).toLocaleString()}</Muted>
              <Body>
                {formatHms(f.durationSec)}, {(f.sizeBytes / 1048576).toFixed(1)}{" "}
                MB, {f.avgKbps.toFixed(1)} kbps
              </Body>
              <Row>
                <StatusChip label="Saved on device" tone="muted" />
                <UploadChips sessionId={m.id} ready={ready} />
                {f.stopReason === "recovered" ? (
                  <StatusChip label="Recovered" tone="info" />
                ) : null}
                {m.source === "import" ? (
                  <StatusChip label="Imported" tone="info" />
                ) : null}
              </Row>
              <Muted>Tap to listen, add details and trim</Muted>
            </Card>
          </Pressable>
        );
      })}

      {signedIn ? (
        <>
          <Title>Submitted</Title>
          {mine.isError ? (
            <Muted>
              Could not load review status (no connection). It will update when
              you are online.
            </Muted>
          ) : null}
          {mine.data && mine.data.length === 0 ? (
            <Card>
              <Body>Nothing submitted yet.</Body>
            </Card>
          ) : null}
          {mine.data?.map((it) => (
            <Card key={it.id}>
              <Title>{it.title ?? it.speaker ?? "Recording"}</Title>
              <Muted>
                {it.createdAt ? new Date(it.createdAt).toLocaleString() : ""}
                {it.durationSecs ? `, ${formatHms(it.durationSecs)}` : ""}
              </Muted>
              <StatusChip label={stateLabel(it.state)} tone={TONE[it.state]} />
              {it.state === "rejected" ? (
                <Notice tone="error">
                  {it.rejectedReason ?? "No reason was given."}
                </Notice>
              ) : null}
              {it.lectureUrl ? (
                <Btn
                  label="Open on the website"
                  kind="quiet"
                  onPress={() => void Linking.openURL(it.lectureUrl!)}
                />
              ) : null}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
