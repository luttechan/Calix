import bank from "../assets/dialogue-blips.wav?url";

// Three original 32 ms sounds. The empty end of each 50 ms slot separates the attacks.
const parts = {
  clone:   { start: 0,    rate: 1,    gain: .36 },
  gana:    { start: .05,  rate: 1,    gain: .35 },
  lisette: { start: .10,  rate: 1,    gain: .39 },
  player:  { start: .05,  rate: 1.27, gain: .29 },
  other:   { start: .05,  rate: .84,  gain: .28 },
  prose:   { start: .05,  rate: 1.12, gain: .20 },
} as const;
const inflection = [1, 1.026, .972, 1.012, .985, 1.044, .99, 1.005];
export function timbre(speaker: string) {
  switch (speaker) {
    case "클로네": case "클로네 로랑": case "clone": return parts.clone;
    case "가나": case "gana": return parts.gana;
    case "리제": case "리제트": case "리제트 로셰": case "lisette": return parts.lisette;
    case "나": case "과거의 나": case "player": case "{PLAYER_NAME}": return parts.player;
    case "": return parts.prose;
    default: return parts.other;
  }
}

type Note = { source: AudioBufferSourceNode; gain: GainNode };
let buffer: AudioBuffer | undefined;
let pending: Promise<void> | undefined;
async function load(ctx: AudioContext) {
  const response = await fetch(bank, {credentials:"omit"});
  if (!response.ok) throw new Error("Dialogue sound unavailable");
  return ctx.decodeAudioData(await response.arrayBuffer());
}

export class LetterSounds {
  private active = new Set<Note>();
  private waitingSince?: number;
  private next = 0;
  private failed = false;

  constructor(private readonly ctx: AudioContext, private readonly bus: AudioNode) {}

  // Loading is separate from playback. A late decode must never play a backlog
  // of characters, and an unavailable output device must never block reading.
  ready() {
    const ctx = this.ctx;
    if (this.failed || ctx.state === "closed" || document.hidden ||
        document.documentElement.hasAttribute("data-public")) return true;
    if (buffer && ctx.state === "running") return true;
    if (this.waitingSince === undefined) {
      this.waitingSince = performance.now();
      if (!buffer) {
        pending ??= load(ctx).then(data => { buffer = data; }).finally(() => { pending = undefined; });
        void pending.catch(() => { this.failed = true; });
      }
    }
    return performance.now() - this.waitingSince >= 400;
  }

  tick(speaker: string, ordinal: number, level = 1) {
    const ctx = this.ctx;
    if (!buffer || this.failed || !(level > 0) || ctx.state !== "running" || document.hidden ||
        document.documentElement.hasAttribute("data-public")) return;
    try {
      const part = timbre(speaker);
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      const note = {source, gain};
      source.buffer = buffer;
      source.playbackRate.value = part.rate * inflection[ordinal % inflection.length];
      gain.gain.value = part.gain * Math.min(1, level);
      source.connect(gain).connect(this.bus);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        this.active.delete(note);
      };
      // At high text speeds two glyphs may be painted in a single frame.
      const at = Math.min(ctx.currentTime + .036, Math.max(this.next, ctx.currentTime));
      source.start(at, part.start, .036);
      this.active.add(note);
      this.next = at + .014;
    } catch { this.failed = true; }
  }

  stop() {
    this.next = 0;
    if (this.ctx.state !== "closed") {
      const now = this.ctx.currentTime;
      for (const {gain, source} of this.active) {
        gain.gain.cancelAndHoldAtTime(now);
        gain.gain.linearRampToValueAtTime(0, now + .004);
        source.stop(now + .005);
      }
    }
    this.active.clear();
  }
}
