export type Container = "aac_adts" | "mpeg4";
export type Encoder = "aac" | "he_aac";
export type Source = "mic" | "unprocessed" | "voice_recognition";

export interface Preset {
  id: string;
  label: string;
  container: Container;
  encoder: Encoder;
  source: Source;
  sampleRate: number;
  bitRate: number; // bits per second
}

export interface AdtsInfo {
  frames: number;
  objectType: number; // 2 = AAC-LC. HE-AAC (SBR) is signalled implicitly: NOT visible here.
  coreSampleRate: number;
  channels: number;
  durationSec: number;
  avgKbps: number;
  syncLosses: number;
  trailingBytes: number; // partial last frame (normal after a crash)
}

export interface Take {
  id: string;
  createdAt: number;
  scenario: string;
  preset: Preset | null; // null = recovered orphan
  fileName: string;
  uri: string;
  sizeBytes: number;
  durationSec: number;
  fileKbps: number; // sizeBytes*8/durationSec: what we really paid
  adts: AdtsInfo | null;
  peakDb: number | null;
  meanDb: number | null;
  note: string | null;
}

export interface BlindResultRow {
  label: string;
  takeId: string;
  presetLabel: string;
  requestedKbps: number | null;
  fileKbps: number;
  intelligibility: number | null;
  comfort: number | null;
  words: "all" | "most" | "lost" | null;
}

export interface BlindSession {
  id: string;
  createdAt: number;
  rater: string;
  listeningOn: "headphones" | "phone speaker";
  scenario: string;
  rows: BlindResultRow[];
}
