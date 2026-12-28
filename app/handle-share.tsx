import { useState } from "react";
import { useRouter } from "expo-router";
import { useIncomingShare } from "expo-sharing";
import { Body, Btn, Card, Muted, Notice, Screen, Title } from "@/core/ui";
import { importFile, type ImportResult } from "@/features/import/importAudio";
import { t } from "@/features/i18n/useT";

export default function HandleShare() {
  const router = useRouter();
  const { resolvedSharedPayloads, isResolving, error, clearSharedPayloads } =
    useIncomingShare();
  const [results, setResults] = useState<
    { name: string; r: ImportResult }[] | null
  >(null);

  const files = resolvedSharedPayloads.flatMap((p) =>
    p.contentUri && (p.contentType === "audio" || p.contentType === "file")
      ? [{ uri: p.contentUri, name: p.originalName }]
      : [],
  );

  const run = () => {
    const out = files.map((f) => ({
      name: f.name ?? "audio file",
      r: importFile(f.uri, f.name),
    }));
    setResults(out);
    clearSharedPayloads();
  };

  return (
    <Screen>
      <Title>{t("share.title")}</Title>
      {isResolving ? <Muted>{t("share.resolving")}</Muted> : null}
      {error ? <Notice tone="error">{error.message}</Notice> : null}
      {!isResolving && !results && files.length === 0 ? (
        <Body>{t("share.none")}</Body>
      ) : null}
      {!results
        ? files.map((f, i) => (
            <Card key={i}>
              <Body>{f.name ?? "audio file"}</Body>
            </Card>
          ))
        : null}
      {!results && files.length > 0 ? (
        <Btn label={t("share.import", { count: files.length })} onPress={run} />
      ) : null}
      {results?.map((x, i) => (
        <Card key={i}>
          <Body>{x.name}</Body>
          {x.r.ok ? (
            <>
              <Muted>{`Imported, ${Math.round(x.r.durationSec)} s (${x.r.format.label}).`}</Muted>
              {!x.r.format.uploadSupported ? (
                <Notice tone="info">{t("import.noUpload")}</Notice>
              ) : null}
            </>
          ) : (
            <Notice tone="error">{x.r.message}</Notice>
          )}
        </Card>
      ))}
      {results ? (
        <Btn
          label={t("share.done")}
          onPress={() => router.replace("/library")}
        />
      ) : null}
    </Screen>
  );
}
