import { RecordingPresets, type RecordingOptions } from "expo-audio";
import type { PresetSnapshot } from "./manifest";

export type Quality = "smallest" | "balanced" | "best";

export interface QualityPreset extends PresetSnapshot {
  label: string;
}

// Decision (Phase 2): default is "smallest" (16 kbps AAC-LC, 16 kHz mono).
// Evidence so far is quiet-room English plus a few hall takes on one TECNO: widen the listening tests
// (Arabic recitation, Hausa, Yoruba, hall/PA) before treating 16 kbps as final.
export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  smallest: {
    label: "Smallest, 16 kbps (about 7.6 MB per hour)",
    container: "aac_adts",
    encoder: "aac",
    source: "mic",
    sampleRate: 16000,
    bitRate: 16000,
  },
  balanced: {
    label: "Balanced, 32 kbps (about 14.8 MB per hour)",
    container: "aac_adts",
    encoder: "aac",
    source: "mic",
    sampleRate: 16000,
    bitRate: 32000,
  },
  best: {
    label: "Best, 64 kbps (about 30 MB per hour)",
    container: "aac_adts",
    encoder: "aac",
    source: "mic",
    sampleRate: 44100,
    bitRate: 64000,
  },
};

export function buildOptions(p: PresetSnapshot): RecordingOptions {
  return {
    ...RecordingPresets.HIGH_QUALITY, // supplies the ios/web blocks the type requires; Android only for now
    extension: ".aac",
    sampleRate: p.sampleRate,
    numberOfChannels: 1,
    bitRate: p.bitRate,
    directory: "document", // never the cache: Android may clear it when storage is low
    isMeteringEnabled: true,
    android: {
      extension: ".aac",
      outputFormat: p.container,
      audioEncoder: p.encoder,
      audioSource: p.source as "mic" | "unprocessed" | "voice_recognition",
      sampleRate: p.sampleRate,
    },
  };
}
