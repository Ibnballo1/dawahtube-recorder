import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Body, Btn, Card, Muted, Notice, Row, Title, colors } from "@/core/ui";
import {
  allowMobileData,
  enqueue,
  pauseJob,
  removeFromQueue,
  resumeJob,
  retryJob,
} from "@/features/upload/uploadRunner";
import { useJobView } from "@/features/upload/useUploads";
import { useSettings } from "@/features/settings/settings";
import { isUploadable } from "@/features/import/importFormats";
import { StatusChip } from "./StatusChip";

/** The status chips for one recording in lists: saved, then the upload state (or readiness before queuing). */
export function UploadChips({
  sessionId,
  ready,
}: {
  sessionId: string;
  ready: boolean;
}) {
  const { view } = useJobView(sessionId);
  if (view) return <StatusChip label={view.label} tone={view.tone} />;
  return (
    <StatusChip
      label={ready ? "Ready to upload" : "Needs details"}
      tone={ready ? "good" : "warn"}
    />
  );
}

interface Props {
  sessionId: string;
  ready: boolean;
  sizeBytes: number;
  mime?: string; // absent = recorded in the app (AAC)
}

export function UploadCard({ sessionId, ready, sizeBytes, mime }: Props) {
  const { job, view, uploading, pct } = useJobView(sessionId);
  const { wifiOnly } = useSettings();
  const [msg, setMsg] = useState<string | null>(null);
  const mb = (sizeBytes / 1048576).toFixed(1);

  const act = (r: { ok: true } | { ok: false; message: string }) =>
    setMsg(r.ok ? null : r.message);
  const confirmMobile = (go: () => void) =>
    Alert.alert(
      "Use mobile data?",
      `This recording is about ${mb} MB. Sending it will use that much of your mobile data.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: `Send (${mb} MB)`, onPress: go },
      ],
    );

  return (
    <Card>
      <Title>Upload for review</Title>

      {!job && !isUploadable(mime) ? (
        <Notice tone="info">
          This type of file cannot be uploaded yet: the Da'wahTube server needs
          an update first. It stays safely on this phone, and you can still add
          details and trim it.
        </Notice>
      ) : !job ? (
        ready ? (
          <>
            <Body>
              Size: {mb} MB. An admin reviews it before anything is published.
            </Body>
            <Btn
              label="Upload"
              onPress={() => act(enqueue(sessionId, false))}
            />
            {wifiOnly ? (
              <>
                <Muted>Uploads wait for Wi-Fi (change this in Settings).</Muted>
                <Btn
                  label={`Upload now using mobile data (${mb} MB)`}
                  kind="quiet"
                  onPress={() =>
                    confirmMobile(() => act(enqueue(sessionId, true)))
                  }
                />
              </>
            ) : null}
          </>
        ) : (
          <Muted>
            Fill in the details above first. What is missing is listed in the
            yellow box.
          </Muted>
        )
      ) : view ? (
        <>
          <View style={s.row}>
            <StatusChip label={view.label} tone={view.tone} />
          </View>
          {view.detail ? <Muted>{view.detail}</Muted> : null}
          {uploading ? <Progress pct={pct ?? 0} /> : null}
          {view.done ? (
            <Muted>
              The reviewer sees what you uploaded. Changes you make now are not
              sent.
            </Muted>
          ) : (
            <Row>
              {job.paused ? (
                <Btn label="Resume" onPress={() => resumeJob(sessionId)} />
              ) : (
                <Btn
                  label="Pause"
                  kind="quiet"
                  onPress={() => pauseJob(sessionId)}
                />
              )}
              {view.needsAction ? (
                <Btn label="Retry now" onPress={() => retryJob(sessionId)} />
              ) : null}
              {view.label === "Waiting for Wi-Fi" ? (
                <Btn
                  label={`Use mobile data (${mb} MB)`}
                  kind="quiet"
                  onPress={() =>
                    confirmMobile(() => allowMobileData(sessionId))
                  }
                />
              ) : null}
              <Btn
                label="Remove from queue"
                kind="quiet"
                onPress={() => removeFromQueue(sessionId)}
              />
            </Row>
          )}
        </>
      ) : null}

      {msg ? <Notice tone="error">{msg}</Notice> : null}
    </Card>
  );
}

function Progress({ pct }: { pct: number }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Upload progress"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={s.bg}
    >
      <View style={[s.fill, { width: `${pct}%` }]} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  bg: {
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  fill: { height: 12, backgroundColor: colors.gold },
});
