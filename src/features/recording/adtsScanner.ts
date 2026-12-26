// Incremental ADTS reader: feed it chunks, it never needs the whole file in memory.
// (The lab's parseAdts needs the full buffer; recordings can be hours long.)

const RATES = [
  96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025,
  8000, 7350,
];

export interface ScanResult {
  frames: number;
  objectType: number;
  coreSampleRate: number;
  channels: number;
  durationSec: number;
  avgKbps: number;
  syncLosses: number;
  trailingBytes: number;
}

const isSync = (b: Uint8Array, p: number): boolean =>
  b[p] === 0xff && (b[p + 1] & 0xf0) === 0xf0;

export class AdtsScanner {
  private pending: Uint8Array = new Uint8Array(0);
  private seen = false;
  private skipping = false;
  private frames = 0;
  private validBytes = 0;
  private syncLosses = 0;
  private objectType = 0;
  private coreSampleRate = 0;
  private channels = 0;

  feed(chunk: Uint8Array): void {
    const buf = new Uint8Array(this.pending.length + chunk.length);
    buf.set(this.pending, 0);
    buf.set(chunk, this.pending.length);
    let pos = 0;
    while (pos + 7 <= buf.length) {
      if (!isSync(buf, pos)) {
        if (this.seen && !this.skipping) this.syncLosses++;
        this.skipping = true;
        pos++;
        continue;
      }
      const len =
        ((buf[pos + 3] & 3) << 11) | (buf[pos + 4] << 3) | (buf[pos + 5] >> 5);
      if (len < 7) {
        this.syncLosses++;
        this.skipping = true;
        pos++;
        continue;
      }
      if (pos + len > buf.length) break; // frame continues in the next chunk
      if (!this.seen) {
        const rate = RATES[(buf[pos + 2] >> 2) & 0xf];
        if (!rate) {
          pos++;
          continue;
        }
        this.objectType = ((buf[pos + 2] >> 6) & 3) + 1;
        this.coreSampleRate = rate;
        this.channels = ((buf[pos + 2] & 1) << 2) | (buf[pos + 3] >> 6);
        this.seen = true;
      }
      this.skipping = false;
      this.frames++;
      this.validBytes += len;
      pos += len;
    }
    this.pending = buf.slice(pos);
  }

  result(): ScanResult | null {
    if (!this.seen || this.frames === 0) return null;
    const durationSec = (this.frames * 1024) / this.coreSampleRate;
    return {
      frames: this.frames,
      objectType: this.objectType,
      coreSampleRate: this.coreSampleRate,
      channels: this.channels,
      durationSec,
      avgKbps: (this.validBytes * 8) / durationSec / 1000,
      syncLosses: this.syncLosses,
      trailingBytes: this.pending.length,
    };
  }
}
