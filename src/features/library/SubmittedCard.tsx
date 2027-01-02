import { useState } from "react";
import { Alert, Linking } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Btn, Card, Muted, Notice, TextField, Title } from "@/core/ui";
import {
  StatusChip,
  type Tone,
} from "@/features/recording/components/StatusChip";
import { formatHms } from "@/features/recording/diskGuide";
import { removeFromQueue } from "@/features/upload/uploadRunner";
import { deleteSubmission, requestRemoval } from "./manageSubmission";
import { stateLabel, type MineItem, type MineState } from "./mine";
import { actionFor } from "./submissionActions";

const TONE: Record<MineState, Tone> = {
  pending: "info",
  approved: "good",
  published: "good",
  rejected: "bad",
  removed: "muted",
};

/** One submitted recording, with what the recorder is allowed to do about it. `localSessionId` = the copy on this phone, if any. */
export function SubmittedCard({
  item,
  localSessionId,
}: {
  item: MineItem;
  localSessionId: string | null;
}) {
  const queryClient = useQueryClient();
  const action = actionFor(item.state, item.removalRequested === true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["recorder", "mine"] });
  const fail = (e: unknown) =>
    setMsg(e instanceof Error ? e.message : "Something went wrong. Try again.");

  const doDelete = () => {
    setBusy(true);
    setMsg(null);
    deleteSubmission(item.id)
      .then(() => {
        if (localSessionId) removeFromQueue(localSessionId); // the phone copy goes back to "ready to upload", so it can be fixed and sent again
        return refresh();
      })
      .catch(fail)
      .finally(() => setBusy(false));
  };

  const confirmDelete = () => {
    if (action.kind !== "delete") return;
    Alert.alert(action.title, action.body, [
      { text: "Keep it", style: "cancel" },
      { text: action.label, style: "destructive", onPress: doDelete },
    ]);
  };

  const sendRemoval = () => {
    setBusy(true);
    setMsg(null);
    requestRemoval(item.id, reason)
      .then(() => {
        setAsking(false);
        setReason("");
        return refresh();
      })
      .catch(fail)
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <Title>{item.title ?? item.speaker ?? "Recording"}</Title>
      <Muted>
        {item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}
        {item.durationSecs ? `, ${formatHms(item.durationSecs)}` : ""}
      </Muted>
      <StatusChip label={stateLabel(item.state)} tone={TONE[item.state]} />
      {item.state === "rejected" ? (
        <Notice tone="error">
          {item.rejectedReason ?? "No reason was given."}
        </Notice>
      ) : null}
      {item.lectureUrl ? (
        <Btn
          label="Open on the website"
          kind="quiet"
          onPress={() => void Linking.openURL(item.lectureUrl!)}
        />
      ) : null}

      {action.kind === "delete" ? (
        <Btn
          label={busy ? "Please wait..." : action.label}
          kind="quiet"
          disabled={busy}
          onPress={confirmDelete}
        />
      ) : null}
      {action.kind === "removalPending" ? <Muted>{action.label}</Muted> : null}
      {action.kind === "requestRemoval" && !asking ? (
        <Btn
          label={action.label}
          kind="quiet"
          onPress={() => setAsking(true)}
        />
      ) : null}
      {action.kind === "requestRemoval" && asking ? (
        <>
          <Muted>
            This recording is already with the Da'wahTube team, so only an admin
            can take it down. Say why (for example, the speaker asked for it to
            be removed).
          </Muted>
          <TextField
            label="Reason (optional)"
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={500}
            style={{ minHeight: 80, textAlignVertical: "top" }}
          />
          <Btn
            label={busy ? "Sending..." : "Send request"}
            disabled={busy}
            onPress={sendRemoval}
          />
          <Btn label="Cancel" kind="quiet" onPress={() => setAsking(false)} />
        </>
      ) : null}
      {msg ? <Notice tone="error">{msg}</Notice> : null}
    </Card>
  );
}
