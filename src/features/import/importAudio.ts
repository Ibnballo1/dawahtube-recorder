import Constants from "expo-constants";
import * as Device from "expo-device";
import { File, FileMode, Paths } from "expo-file-system";
import { RESERVE_BYTES } from "../recording/diskGuide";
import { scanFile } from "@/features/recording/finalize";
import {
  newId,
  removeSession,
  sessionDir,
  writeManifest,
} from "@/features/recording/sessionStore";
import { t } from "@/features/i18n/useT";
import { detectFormat, type ImportFormat } from "./importFormats";
import { mp4DurationSec } from "./mp4";
import { oggOpusDurationSec } from "./ogg";

export type ImportResult =
  | { ok: true; id: string; format: ImportFormat; durationSec: number }
  | { ok: false; message: string };

function readRange(file: File, offset: number, length: number): Uint8Array {
  const h = file.open(FileMode.ReadOnly);
  try {
    h.offset = offset;
    return h.readBytes(Math.max(0, Math.min(length, file.size - offset)));
  } finally {
    h.close();
  }
}

/** Copies a picked or shared audio file into app storage as a new library entry. Never changes the original. */
export function importFile(
  srcUri: string,
  originalName: string | null,
): ImportResult {
  let id: string | null = null;
  try {
    const src = new File(srcUri);
    if (!src.exists || src.size === 0)
      return { ok: false, message: t("import.empty") };
    if (Paths.availableDiskSpace < src.size * 1.2 + RESERVE_BYTES)
      return { ok: false, message: t("import.storage") };
    const format = detectFormat(readRange(src, 0, 16));
    if (!format) return { ok: false, message: t("import.badFormat") };

    id = newId();
    const dir = sessionDir(id, true);
    src.copy(dir);
    const copied = new File(dir, src.name);
    copied.rename(`original.${format.ext}`);
    const file = new File(dir, `original.${format.ext}`);

    let durationSec: number | null = null;
    let frames = 0;
    if (format.probe === "adts") {
      const scan = scanFile(file);
      durationSec = scan?.durationSec ?? null;
      frames = scan?.frames ?? 0;
    } else if (format.probe === "mp4") {
      durationSec = mp4DurationSec((o, l) => readRange(file, o, l), file.size);
    } else {
      durationSec = oggOpusDurationSec(
        readRange(file, 0, 4096),
        readRange(file, Math.max(0, file.size - 65536), 65536),
      );
    }
    if (!durationSec || durationSec < 1) {
      removeSession(id);
      return { ok: false, message: t("import.length") };
    }

    writeManifest({
      version: 1,
      seq: 0,
      id,
      createdAt: Date.now(),
      // placeholder: an imported file was not made with one of the app's recording presets
      preset: {
        container: "aac_adts",
        encoder: "aac",
        source: "import",
        sampleRate: 0,
        bitRate: 0,
      },
      status: "finalized",
      parts: [],
      markers: [],
      durationMs: Math.round(durationSec * 1000),
      appVersion: Constants.expoConfig?.version ?? "unknown",
      deviceModel: Device.modelName,
      source: "import",
      final: {
        fileName: `original.${format.ext}`,
        mime: format.mime,
        originalName: originalName ?? src.name,
        sizeBytes: file.size,
        durationSec,
        frames,
        avgKbps: (file.size * 8) / durationSec / 1000,
        finalizedAt: Date.now(),
        stopReason: "user",
      },
    });

    try {
      src.delete(); // the cache copy made by the picker or the share handler
    } catch (e) {
      console.warn("[import] could not delete the temporary copy", e);
    }
    return { ok: true, id, format, durationSec };
  } catch (e) {
    console.error("[import] failed", e);
    if (id) {
      try {
        removeSession(id);
      } catch (cleanup) {
        console.error("[import] cleanup failed", cleanup);
      }
    }
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
