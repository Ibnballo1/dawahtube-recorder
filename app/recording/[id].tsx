import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Switch, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import {
  Body,
  Btn,
  Card,
  Chip,
  Muted,
  Notice,
  Row,
  Screen,
  TextField,
  Title,
  colors,
} from "@/core/ui";
import { PlayerPanel } from "@/features/recording/components/PlayerPanel";
import {
  SearchPicker,
  type PickItem,
} from "@/features/recording/components/SearchPicker";
import { mimeOf } from "@/features/import/importFormats";
import { StatusChip } from "@/features/recording/components/StatusChip";
import {
  UploadCard,
  UploadChips,
} from "@/features/recording/components/UploadCard";
import { removeFromQueue } from "@/features/upload/uploadRunner";
import { useJobView } from "@/features/upload/useUploads";
import { useRecordingActive } from "@/features/recording/activity";
import { formatHms } from "@/features/recording/diskGuide";
import type { SessionManifest } from "@/features/recording/manifest";
import {
  finalFile,
  readManifest,
  removeSession,
  sessionDir,
} from "@/features/recording/sessionStore";
import {
  autoTitle,
  emptyMeta,
  LANGUAGE_CODES,
  problemsForUpload,
  type LanguageCode,
  type RecordingMeta,
} from "@/features/metadata/meta";
import {
  loadDefaults,
  loadMeta,
  saveDefaults,
  saveMeta,
} from "@/features/metadata/metaStore";
import {
  FALLBACK_LANGUAGES,
  searchByName,
  searchScholars,
  seriesFor,
} from "@/features/reference/reference";
import { useReference } from "@/features/reference/useReference";

export default function RecordingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const busy = useRecordingActive();
  const ref = useReference();
  const jobState = useJobView(id ?? "");
  const uploaded = jobState.job?.serverId != null;

  const [manifest, setManifest] = useState<SessionManifest | null | undefined>(
    undefined,
  );
  const [meta, setMeta] = useState<RecordingMeta | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = useRef(false);
  const metaRef = useRef<RecordingMeta | null>(null);
  metaRef.current = meta;

  useEffect(() => {
    if (!id) return;
    try {
      const m = readManifest(sessionDir(id));
      setManifest(m);
      if (!m) return;
      const stored = loadMeta(id);
      if (stored) {
        setMeta(stored);
      } else {
        // First time here: start from the last scholar, series and language. Consent is never prefilled.
        const d = loadDefaults();
        const fresh: RecordingMeta = {
          ...emptyMeta(),
          scholarId: d.scholarId,
          scholarLabel: d.scholarLabel,
          seriesId: d.seriesId,
          seriesLabel: d.seriesLabel,
          language: d.language,
        };
        saveMeta(id, fresh);
        setMeta(fresh);
      }
    } catch (e) {
      console.error("[recording] load failed", e);
      setMsg(
        `Could not open this recording: ${e instanceof Error ? e.message : String(e)}`,
      );
      setManifest(null);
    }
  }, [id]);

  const flush = useCallback(() => {
    if (!id || !dirty.current || !metaRef.current) return;
    try {
      saveMeta(id, metaRef.current);
      dirty.current = false;
      setSaved(true);
    } catch (e) {
      console.error("[recording] could not save details", e);
      setMsg("Could not save your changes. Is the phone's storage full?");
    }
  }, [id]);

  // Autosave 0.6 s after the last change, and once more when leaving the screen.
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(flush, 600);
    return () => clearTimeout(t);
  }, [meta, flush]);
  useEffect(() => flush, [flush]);

  const update = (patch: Partial<RecordingMeta>) => {
    dirty.current = true;
    setSaved(false);
    setMeta((m) => (m ? { ...m, ...patch } : m));
  };

  if (manifest === undefined)
    return (
      <Screen>
        <Muted>Loading...</Muted>
      </Screen>
    );
  if (!manifest || !manifest.final || !meta) {
    return (
      <Screen>
        {msg ? (
          <Notice tone="error">{msg}</Notice>
        ) : (
          <Card>
            <Title>Recording not found</Title>
            <Body>
              It may have been deleted, or it has not been finished yet. Open
              the Library tab.
            </Body>
          </Card>
        )}
        <Btn label="Back" kind="quiet" onPress={() => router.back()} />
      </Screen>
    );
  }

  const fin = manifest.final;
  const file = finalFile(manifest);
  const durationMs = Math.round(fin.durationSec * 1000);
  const problems = problemsForUpload(meta, durationMs);
  const languages = (ref.data?.languages ?? FALLBACK_LANGUAGES).filter((l) =>
    (LANGUAGE_CODES as readonly string[]).includes(l.code),
  );

  const scholarItems = (q: string): PickItem[] =>
    searchScholars(ref.data?.scholars ?? [], q).map((s) => ({
      id: s.id,
      label: s.displayName,
      sub: s.arabicName ?? undefined,
    }));
  const seriesItems = (q: string): PickItem[] =>
    searchByName(
      seriesFor(ref.data?.series ?? [], meta.scholarId),
      (s) => s.title,
      q,
    ).map((s) => ({ id: s.id, label: s.title }));
  const categoryItems = (q: string): PickItem[] =>
    searchByName(ref.data?.categories ?? [], (c) => c.name, q).map((c) => ({
      id: c.id,
      label: c.name,
    }));

  const share = async () => {
    try {
      if (!file || !file.exists) throw new Error("The audio file is missing.");
      if (!(await Sharing.isAvailableAsync()))
        throw new Error("Sharing is not available on this phone.");
      await Sharing.shareAsync(file.uri, {
        mimeType: mimeOf(manifest.final?.mime),
      });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const doDelete = () => {
    try {
      dirty.current = false;
      removeFromQueue(manifest.id);
      removeSession(manifest.id);
      router.back();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not delete.");
    }
  };

  const confirmDelete = () =>
    uploaded
      ? Alert.alert(
          "Delete the copy on this phone?",
          "This recording was uploaded for review. The reviewer keeps their copy; only the copy on this phone is deleted.",
          [
            { text: "Keep it", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: doDelete },
          ],
        )
      : Alert.alert(
          "Delete this recording?",
          "It has NOT been uploaded. If you delete it, the audio is gone for good.",
          [
            { text: "Keep it", style: "cancel" },
            {
              text: "Continue",
              style: "destructive",
              onPress: () =>
                Alert.alert("Are you sure?", "This cannot be undone.", [
                  { text: "Keep it", style: "cancel" },
                  {
                    text: "Delete forever",
                    style: "destructive",
                    onPress: doDelete,
                  },
                ]),
            },
          ],
        );

  return (
    <Screen>
      <Card>
        <Title>{autoTitle(meta, manifest.createdAt)}</Title>
        <Muted>{new Date(manifest.createdAt).toLocaleString()}</Muted>
        <Body>
          {formatHms(fin.durationSec)}, {(fin.sizeBytes / 1048576).toFixed(1)}{" "}
          MB, {fin.avgKbps.toFixed(1)} kbps
        </Body>
        <Row>
          <StatusChip label="Saved on device" tone="muted" />
          {manifest.source === "import" ? (
            <StatusChip label="Imported" tone="info" />
          ) : null}
          <UploadChips sessionId={manifest.id} ready={problems.length === 0} />
        </Row>
        <Muted>
          {saved ? "All changes saved" : "Changes save automatically"}
        </Muted>
      </Card>

      {problems.length > 0 ? (
        <Notice tone="warn">{problems.join("\n")}</Notice>
      ) : null}
      {msg ? <Notice tone="error">{msg}</Notice> : null}

      {busy ? (
        <Notice tone="info">
          Playback is turned off while a recording is running.
        </Notice>
      ) : file ? (
        <PlayerPanel
          uri={file.uri}
          durationMs={durationMs}
          markers={manifest.markers}
          trimStartMs={meta.trimStartMs}
          trimEndMs={meta.trimEndMs}
          onTrim={(a, b) => update({ trimStartMs: a, trimEndMs: b })}
        />
      ) : null}

      <Card>
        <Title>Details</Title>
        <TextField
          label="Title (optional)"
          value={meta.title}
          onChangeText={(t) => update({ title: t })}
          placeholder={autoTitle({ ...meta, title: "" }, manifest.createdAt)}
          maxLength={255}
        />

        <SearchPicker
          label="Scholar"
          selectedId={meta.scholarId}
          selectedLabel={meta.scholarLabel}
          search={scholarItems}
          emptyText={
            ref.data
              ? "No scholar matches. Type the speaker's name below instead."
              : "The scholar list has not been downloaded yet. Connect to the internet once, or type the speaker's name below."
          }
          onSelect={(it) => {
            update({
              scholarId: it?.id ?? null,
              scholarLabel: it?.label ?? null,
              speakerName: it ? null : meta.speakerName,
            });
            if (it) saveDefaults({ scholarId: it.id, scholarLabel: it.label });
          }}
        />
        {!meta.scholarId ? (
          <TextField
            label="Speaker's name (if not in the list)"
            value={meta.speakerName ?? ""}
            onChangeText={(t) =>
              update({ speakerName: t.length > 0 ? t : null })
            }
            maxLength={255}
          />
        ) : null}
        <Muted>
          {ref.data
            ? `Lists updated ${new Date(ref.data.fetchedAt).toLocaleString()}${ref.refreshing ? " (refreshing...)" : ""}`
            : ref.refreshing
              ? "Downloading scholar lists..."
              : "Lists not downloaded yet"}
        </Muted>

        <SearchPicker
          label="Series"
          selectedId={meta.seriesId}
          selectedLabel={meta.seriesLabel}
          search={seriesItems}
          emptyText="No series found."
          onSelect={(it) => {
            update({
              seriesId: it?.id ?? null,
              seriesLabel: it?.label ?? null,
              episodeNumber: it ? meta.episodeNumber : null,
            });
            if (it) saveDefaults({ seriesId: it.id, seriesLabel: it.label });
          }}
        />
        {meta.seriesId ? (
          <TextField
            label="Episode number"
            value={
              meta.episodeNumber === null ? "" : String(meta.episodeNumber)
            }
            keyboardType="number-pad"
            maxLength={3}
            onChangeText={(t) => {
              const d = t.replace(/\D/g, "");
              update({ episodeNumber: d ? parseInt(d, 10) : null });
            }}
          />
        ) : null}

        <SearchPicker
          label="Category"
          selectedId={meta.categoryId}
          selectedLabel={meta.categoryLabel}
          search={categoryItems}
          emptyText="No category found."
          onSelect={(it) =>
            update({
              categoryId: it?.id ?? null,
              categoryLabel: it?.label ?? null,
            })
          }
        />

        <Muted>Language</Muted>
        <Row>
          {languages.map((l) => (
            <Chip
              key={l.code}
              label={l.name}
              active={meta.language === l.code}
              onPress={() => {
                const next =
                  meta.language === l.code ? null : (l.code as LanguageCode);
                update({ language: next });
                if (next) saveDefaults({ language: next });
              }}
            />
          ))}
        </Row>

        <TextField
          label="Venue (optional)"
          value={meta.venue}
          onChangeText={(t) => update({ venue: t })}
          maxLength={255}
        />
        <TextField
          label="Notes for the reviewer (optional)"
          value={meta.notes}
          onChangeText={(t) => update({ notes: t })}
          multiline
          maxLength={1000}
          style={{ minHeight: 90, textAlignVertical: "top" }}
        />
      </Card>

      <Card>
        <View style={s.consent}>
          <Switch
            accessibilityLabel="The speaker agreed to this recording being published"
            value={meta.consent}
            onValueChange={(v) =>
              update({ consent: v, consentAt: v ? Date.now() : null })
            }
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.text}
          />
          <View style={{ flex: 1 }}>
            <Body>The speaker agreed to this recording being published.</Body>
          </View>
        </View>
        <Muted>Required before the recording can be uploaded.</Muted>
      </Card>

      <UploadCard
        sessionId={manifest.id}
        ready={problems.length === 0}
        sizeBytes={fin.sizeBytes}
        mime={fin.mime}
      />

      <Btn label="Share audio file" kind="quiet" onPress={() => void share()} />
      <Btn
        label="Delete recording"
        kind="danger"
        disabled={busy || jobState.uploading}
        onPress={confirmDelete}
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  consent: { flexDirection: "row", alignItems: "center", gap: 12 },
});
