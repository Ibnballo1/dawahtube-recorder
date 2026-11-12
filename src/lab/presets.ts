import { RecordingPresets, type RecordingOptions } from "expo-audio";
import type { Container, Encoder, Preset, Source } from "./types";

const mk = (
  container: Container,
  encoder: Encoder,
  source: Source,
  sampleRate: number,
  kbps: number,
): Preset => {
  const c = container === "aac_adts" ? "adts" : "m4a";
  const e = encoder === "aac" ? "lc" : "he";
  return {
    id: `${c}-${e}-${source}-${sampleRate / 1000}k-${kbps}`,
    label: `${encoder === "aac" ? "AAC-LC" : "HE-AAC"} ${kbps} kbps, ${sampleRate / 1000} kHz, ${c}, ${source}`,
    container,
    encoder,
    source,
    sampleRate,
    bitRate: kbps * 1000,
  };
};

// Edit freely: this list IS the test matrix. Android only (decision: Android first).
export const PRESETS: Preset[] = [
  mk("aac_adts", "aac", "mic", 44100, 64), // quality ceiling
  ...[48, 32, 24, 16, 8].map((k) => mk("aac_adts", "aac", "mic", 16000, k)),
  ...[32, 24, 16].map((k) => mk("aac_adts", "he_aac", "mic", 24000, k)),
  mk("aac_adts", "he_aac", "mic", 16000, 8), // expected to fail
  mk("mpeg4", "aac", "mic", 16000, 32), // container comparison (crash test)
  mk("aac_adts", "aac", "unprocessed", 16000, 32), // source comparison
  mk("aac_adts", "aac", "voice_recognition", 16000, 32),
];

export function buildOptions(p: Preset): RecordingOptions {
  const ext = p.container === "aac_adts" ? ".aac" : ".m4a";
  return {
    // ios/web blocks are required by the type; unused (Android only).
    ...RecordingPresets.HIGH_QUALITY,
    extension: ext,
    sampleRate: p.sampleRate,
    numberOfChannels: 1,
    bitRate: p.bitRate,
    directory: "document",
    isMeteringEnabled: true,
    android: {
      extension: ext,
      outputFormat: p.container,
      audioEncoder: p.encoder,
      audioSource: p.source,
      sampleRate: p.sampleRate,
    },
  };
}
