import { useState } from "react";
import { Body, Btn, Card, Muted, Notice, Title } from "@/core/ui";
import { formatHms } from "../diskGuide";
import { finalizeSession } from "../finalize";
import type { SessionManifest } from "../manifest";
import { recoveryFor, removeSession } from "../sessionStore";

/** An unfinished session found on disk: what a crash, force-kill or dead battery leaves behind. */
export function RecoveryCard({
  manifest,
  onChanged,
}: {
  manifest: SessionManifest;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const r = recoveryFor(manifest);
  if (r.kind === "done") return null;

  const when = new Date(manifest.createdAt).toLocaleString();
  const recover = () => {
    setError(null);
    try {
      finalizeSession(manifest, "recovered");
      onChanged();
    } catch (e) {
      console.error("[recovery] failed", e);
      setError(
        e instanceof Error ? e.message : "Could not recover this recording.",
      );
    }
  };
  const remove = () => {
    try {
      removeSession(manifest.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove it.");
    }
  };

  return (
    <Card>
      <Title>
        {r.kind === "recoverable"
          ? "Unfinished recording found"
          : "Empty recording attempt"}
      </Title>
      <Muted>{when}</Muted>
      {r.kind === "recoverable" ? (
        <>
          <Body>
            About {formatHms(manifest.durationMs / 1000)} was saved before the
            app or phone stopped. Recover it to keep the audio.
          </Body>
          <Btn label="Recover this recording" onPress={recover} />
        </>
      ) : (
        <>
          <Body>No audio was saved for this attempt.</Body>
          <Btn label="Remove" kind="quiet" onPress={remove} />
        </>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Card>
  );
}
