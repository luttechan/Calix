import bankUrl from "../assets/orchard-companion-menu.mp3?url";
import workshopUrl from "../assets/workshop.mp3?url";
import { menuClips, workshopStart, type MenuCue } from "./menuClips";

export const menuVolumeKey = "calix.companion.menu-volume";
const defaultVolume = 60;
const maxWait = 150;
const previewWait = 650;
const idleDelay = 20_000;
type Output = { context: AudioContext; master: GainNode };
type Voice = { node: AudioBufferSourceNode; envelope: GainNode };

type WorkshopResult = "success" | "stay" | "downgrade" | "break";

export function supportsWorkshop(version?: string) {
  const match = version?.match(/^(\d+)\.(\d+)\.(\d+)$/);
  return !!match && (+match[1] > 1 || (+match[1] === 1 && (+match[2] > 0 || +match[3] >= 4)));
}

export function menuPreference(raw: string | null, quiet: boolean) {
  // A negative level remembers the volume before the mute button was pressed.
  if (raw !== null && /^-?[0-9]{1,3}$/.test(raw) && Math.abs(Number(raw)) <= 100)
    return Number(raw) || -defaultVolume;
  return quiet ? -defaultVolume : defaultVolume;
}

function initialLevel() {
  try {
    return menuPreference(localStorage.getItem(menuVolumeKey),
      localStorage.getItem("calix.companion.dialogue-sound") === "off");
  } catch { return defaultVolume; }
}

function unavailable() {
  return typeof OfflineAudioContext==="undefined" || typeof AudioContext==="undefined" ||
    document.hidden || document.documentElement.hasAttribute("data-public");
}

// Owned by the Companion window, not by the individual views. A new route
// replaces its contents immediately, while the short tap can finish playing.
export class MenuAudio {
  constructor(private readonly workshopOnly = false) {}

  private workshopId = 0;
  private enabled = false;
  private level?: number;
  private listeners = new Set<() => void>();
  private loading?: AbortController;
  private buffer?: AudioBuffer;
  private output?: Output;
  private voice?: Voice;
  private pending?: { id: MenuCue; time: number };
  private idle?: number;
  private last?: { id: MenuCue; time: number };

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  volume = () => this.level ??= initialLevel();

  setVolume(value: number) {
    if (!Number.isFinite(value)) return;
    const previous = this.volume();
    const level = Math.min(100, Math.max(0, Math.round(value))) || -Math.abs(previous);
    if (level === previous) return;
    this.level = level;
    if (level < 0) this.clear();
    else {
      if (this.output) {
        const { context, master } = this.output;
        master.gain.setTargetAtTime(level / 100, context.currentTime, .008);
      }
      this.prepare();
    }
    this.listeners.forEach(fn => fn());
  }

  save() {
    try { localStorage.setItem(menuVolumeKey, String(this.volume())); }
    catch { /* Session-only preferences are enough when storage is disabled. */ }
  }

  toggle() {
    this.setVolume(this.volume() > 0 ? 0 : -this.volume());
    this.save();
    if (this.volume() > 0 && !this.workshopOnly) this.play("on");
  }

  enter() {
    this.enabled = true;
    const level = initialLevel();
    if (this.level !== level) {
      this.level = level;
      this.listeners.forEach(fn => fn());
    }
    // Let the host update its privacy flag before warming the bank.
    queueMicrotask(() => this.prepare());
  }

  leave() {
    this.enabled = false;
    const returning = this.last?.id === "back" && !unavailable();
    this.clear(returning);
  }

  private prepare() {
    if (!this.enabled || this.volume() <= 0 || unavailable() || this.buffer || this.loading) return;
    const task = new AbortController();
    this.loading = task;
    // Decode once without opening a sound device while the user is browsing.
    void this.load(task.signal).then(buffer => {
      if (this.loading !== task) return;
      this.loading = undefined;
      this.buffer = buffer;
      this.flush();
      if (!this.output && navigator.userActivation?.hasBeenActive && window.requestIdleCallback) {
        // WebView2 may synchronously initialise the audio device on the first gesture.
        window.requestIdleCallback(() => {
          if (this.output || this.buffer!==buffer || !this.enabled || unavailable() || this.volume()<=0) return;
          try { this.openOutput(); } catch { this.releaseOutput(); }
        });
      }
    }, () => {
      if (this.loading !== task) return;
      this.loading = undefined;
      this.pending = undefined;
      this.releaseOutput();
    });
  }

  private async load(signal: AbortSignal) {
    const response = await fetch(this.workshopOnly ? workshopUrl : bankUrl, { signal, credentials: "omit" });
    if (!response.ok) throw new Error("Menu sound unavailable");
    const data = await response.arrayBuffer();
    signal.throwIfAborted();
    const decoder = new OfflineAudioContext(1, 1, 32000);
    return decoder.decodeAudioData(data);
  }

  private openOutput() {
    if (!this.output) {
      const context = new AudioContext({ latencyHint: "interactive" });
      const master = context.createGain();
      master.gain.value = this.volume() / 100;
      master.connect(context.destination);
      this.output = { context, master };
    }
    window.clearTimeout(this.idle);
    this.idle = window.setTimeout(() => this.releaseOutput(), idleDelay);
  }

  startWorkshop(action: "fuse" | "star_up", animate: boolean) {
    if (!this.enabled || this.volume() <= 0 || unavailable()) return;
    const ticket = ++this.workshopId;
    if (animate) this.play(action === "fuse" ? "charge" : "quickCharge");
    else this.activate();
    return (result?: WorkshopResult) => {
      if (ticket !== this.workshopId) return;
      if (!result) { this.cancelWorkshop(); return; }
      ++this.workshopId;
      this.play(result === "success" ? "rise" : result);
    };
  }

  cancelWorkshop() {
    ++this.workshopId;
    if (this.last && menuClips[this.last.id][0] >= workshopStart) {
      this.last = this.pending = undefined;
      this.fade();
    }
  }

  play(id: MenuCue) {
    if (!this.enabled || this.volume() <= 0 || unavailable()) return;
    const time = performance.now();
    if (this.last?.id === id && time - this.last.time < 48) return;
    this.last = this.pending = { id, time };
    this.activate();
  }

  private activate() {
    try {
      this.prepare();
      this.openOutput();
      if(!this.output)return;
      // Starting the output device may block on the first tap. Measure network lag separately.
      if(this.pending)this.pending.time=performance.now();
      const { context } = this.output;
      if (context.state !== "running") void context.resume().catch(() => {
        if (this.output?.context === context) this.releaseOutput();
      });
      // Schedule during the gesture, before a heavy view can block the UI thread.
      this.flush(true);
    } catch { this.releaseOutput(); }
  }

  private flush(direct = false) {
    if (!this.pending || !this.output || !this.buffer || this.output.context.state === "closed") return;
    const { id, time } = this.pending;
    this.pending = undefined;
    const [start, duration] = menuClips[id];
    const offset = start - (this.workshopOnly ? workshopStart : 0);
    if (offset < 0 || offset + duration > this.buffer.duration * 1000 + 1) return;
    const wait = id === "sample" || id === "on" || start >= menuClips.rise[0] ? previewWait : maxWait;
    if (!this.enabled || unavailable() || this.volume() <= 0 || (!direct && performance.now() - time > wait)) return;
    const { context, master } = this.output;
    try {
      this.fade();
      const node = context.createBufferSource();
      const envelope = context.createGain();
      if (id === "quickCharge") {
        envelope.gain.setValueAtTime(0, context.currentTime);
        envelope.gain.linearRampToValueAtTime(1, context.currentTime + .006);
      }
      node.buffer = this.buffer;
      node.connect(envelope).connect(master);
      node.onended = () => {
        node.disconnect();
        envelope.disconnect();
        if (this.voice?.node === node) this.voice = undefined;
      };
      node.start(0, offset / 1000, duration / 1000);
      this.voice = { node, envelope };
    } catch { this.releaseOutput(); }
  }

  private fade() {
    if (!this.output || !this.voice) return;
    const { node, envelope } = this.voice;
    this.voice = undefined;
    const now = this.output.context.currentTime;
    envelope.gain.setValueAtTime(1, now);
    envelope.gain.linearRampToValueAtTime(0, now + .008);
    node.stop(now + .009);
  }

  private releaseOutput(tail = false) {
    window.clearTimeout(this.idle);
    this.pending = undefined;
    if (!this.output) return;
    const { context } = this.output;
    if (!tail) this.fade();
    this.output = this.voice = undefined;
    window.setTimeout(() => { void context.close().catch(() => {}); }, tail ? menuClips.back[1] + 24 : 20);
  }

  private clear(tail = false) {
    ++this.workshopId;
    this.last = undefined;
    this.loading?.abort();
    this.loading = this.buffer = undefined;
    this.releaseOutput(tail);
  }
}
