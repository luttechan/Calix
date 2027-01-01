import touch from "../assets/orchard-companion-fx-touch.mp3?url";
import room from "../assets/orchard-companion-fx-room.mp3?url";
import consoleBank from "../assets/orchard-companion-fx-console.mp3?url";
import place from "../assets/orchard-companion-fx-place.mp3?url";
import { sounds } from "./soundIndex";
import { LetterSounds } from "./letterSounds";
import { spoken } from "./typewriter";

const files = { touch, room, console: consoleBank, place };
type Bank = keyof typeof files;
export type Sound = keyof typeof sounds;
export type Spot = Sound | readonly [Sound, number, number?];
type Voice = { source: AudioBufferSourceNode; gain: GainNode };

const setting = "calix.companion.dialogue-sound";
export function soundEnabled() {
  try { return localStorage.getItem(setting) !== "off"; }
  catch { return true; }
}
export function rememberSound(on: boolean) {
  try { localStorage.setItem(setting, on ? "on" : "off"); }
  catch { /* Keep the current choice in memory if preferences are read-only. */ }
}

// A reader owns one short-lived track. Genesis supplies its own audio graph
// so these sounds follow its existing volume, compressor and pause controls.
export class DialogueTrack {
  private cache = new Map<Bank, Promise<AudioBuffer>>();
  private readonly requests = new AbortController();
  private epoch = 0;
  private alarm = false;
  private voice?: Voice;

  readonly letters: LetterSounds;
  constructor(private readonly ctx: AudioContext, private readonly output: AudioNode) {
    this.letters = new LetterSounds(ctx, output);
  }

  private async decode(bank: Bank) {
    const { signal } = this.requests;
    const response = await fetch(files[bank], { signal, credentials: "omit" });
    if (!response.ok) throw new Error("Audio bank unavailable");
    const data = await response.arrayBuffer();
    signal.throwIfAborted();
    return this.ctx.decodeAudioData(data);
  }

  private buffer(bank: Bank) {
    const found = this.cache.get(bank);
    if (found) this.cache.delete(bank);
    const data = found ?? this.decode(bank).catch(error => {
      if (this.cache.get(bank) === data) this.cache.delete(bank);
      throw error;
    });
    this.cache.set(bank, data);
    if (this.cache.size > 2) this.cache.delete(this.cache.keys().next().value!);
    return data;
  }

  silence(fade = .016) {
    this.letters.stop();
    ++this.epoch;
    this.alarm = false;
    const voice = this.voice;
    this.voice = undefined;
    if (!voice || this.ctx.state === "closed") return;
    const t = this.ctx.currentTime;
    const { gain, source } = voice;
    gain.gain.cancelAndHoldAtTime(t);
    gain.gain.linearRampToValueAtTime(0, t + fade);
    source.stop(t + fade + .002);
  }

  // Called even for lines without a sound. Fast skips invalidate pending
  // decodes. The alarm is one sample-accurate loop across several lines.
  next(spot?: Spot) {
    if (this.requests.signal.aborted) return;
    if (document.hidden || this.ctx.state === "closed") { this.silence(); return; }
    const [name, volume = 1, rate = 1] = typeof spot === "string" ? [spot] : spot ?? [];
    if (name === "alarm" && this.alarm) return;
    this.silence(name || this.alarm ? .025 : .085);
    if (!name) return;
    this.alarm = name === "alarm";
    const id = this.epoch;
    const started = performance.now();
    const [bank, start, length] = sounds[name];
    void this.buffer(bank).then(buffer => {
      if (id !== this.epoch) return;
      if (document.hidden || this.ctx.state !== "running" ||
          (!this.alarm && performance.now() - started > 450)) {
        this.alarm = false;
        return;
      }
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.value = volume;
      source.connect(gain).connect(this.output);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.voice?.source === source) this.voice = undefined;
      };
      if (this.alarm) {
        source.loop = true;
        source.loopStart = start / 1000;
        source.loopEnd = (start + length) / 1000;
        source.start(0, start / 1000);
      } else {
        source.start(0, start / 1000, length / 1000);
      }
      this.voice = { source, gain };
    }).catch(() => {
      if (id === this.epoch) this.alarm = false;
    });
  }

  dispose() {
    this.silence();
    this.requests.abort();
    this.cache.clear();
  }
}

// For readers without a soundtrack. No AudioContext is allocated on the
// title, in silent scenes, or when the reader is muted.
export class DialoguePlayer {
  private active?: { ctx: AudioContext; track: DialogueTrack };

  private prepare() {
    if (!this.active) {
      const ctx = new AudioContext({ sampleRate: 32000 });
      this.active = { ctx, track: new DialogueTrack(ctx, ctx.destination) };
    }
    if (this.active.ctx.state === "suspended") void this.active.ctx.resume().catch(() => {});
    return this.active.track;
  }

  lettersReady() {
    if (document.hidden || document.documentElement.hasAttribute("data-public")) return true;
    try { return (this.active?.track ?? this.prepare()).letters.ready(); }
    catch { return true; }
  }

  tick(speaker: string, unit: string, ordinal: number, level = 1) {
    if (!(level > 0) || !spoken(unit) || document.hidden || document.documentElement.hasAttribute("data-public")) return;
    try {
      const letters = this.prepare().letters;
      if (letters.ready()) letters.tick(speaker, ordinal, level);
    }
    catch { /* Continue displaying the text without an output device. */ }
  }

  stopLetters() { this.active?.track.letters.stop(); }

  next(spot?: Spot) {
    if (document.hidden) { this.silence(); return; }
    try {
      const track = spot ? this.prepare() : this.active?.track;
      track?.next(spot);
    } catch { /* The reader must also work without an output device. */ }
  }

  silence() { this.active?.track.silence(); }

  close() {
    if (!this.active) return;
    const { ctx, track } = this.active;
    this.active = undefined;
    track.dispose();
    window.setTimeout(() => { void ctx.close().catch(() => {}); }, 35);
  }
}
