import { isTauri, invoke } from "@tauri-apps/api/core";
import maiden from "../../asset/sound/maiden.mp3?url";
import west from "../../asset/sound/west.mp3?url";
import type { Clip } from "./practiceTime";

const resources = import.meta.glob<string>("../../asset/sound/korean_sat/*.mp3", {
  eager: true,
  import: "default",
  query: "?url",
});
const broadcastUrls = new Map<number, string>();
for (const [path, url] of Object.entries(resources)) {
  const id = path.match(/\/(\d{3})\.mp3$/)?.[1];
  if (id) broadcastUrls.set(Number(id), url);
}
export const broadcastCount = () => broadcastUrls.size;
export const slotIds = ["english", ...Array.from({ length: 10 }, (_, i) => "slot" + (i + 1))] as const;
export type SoundPrefs = { volume: number; muted: boolean };
export const initialSound: SoundPrefs = { volume: 35, muted: false };
export type LocalFile = { name: string; file: Blob };
const settingKey = (profile: string) => "calix:exam-sound:" + profile;
export function readSound(profile: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(settingKey(profile)) ?? "null");
    if (
      saved &&
      typeof saved.muted === "boolean" &&
      typeof saved.volume === "number" &&
      saved.volume >= 0 &&
      saved.volume <= 100
    )
      return { volume: saved.volume, muted: saved.muted } as SoundPrefs;
  } catch {
    /* Use the session default without storage access. */
  }
  return initialSound;
}
export function saveSound(profile: string, value: SoundPrefs) {
  if (!profile) return;
  try {
    localStorage.setItem(settingKey(profile), JSON.stringify(value));
  } catch {
    /* Settings are also held for the session. */
  }
}
function slot<T>(
  profile: string,
  mode: IDBTransactionMode,
  request: (obj: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!profile) {
      reject(new Error("시험 음원을 불러오지 못했습니다."));
      return;
    }
    const open = indexedDB.open("calix-exam-" + profile, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("cues");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction("cues", mode);
        const read = request(tx.objectStore("cues"));
        tx.oncomplete = () => {
          db.close();
          resolve(read.result);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      } catch (e) {
        db.close();
        reject(e);
      }
    };
  });
}
export function localCue(profile: string, id: string): Promise<LocalFile | undefined> {
  return slot(profile, "readonly", (store) => store.get(id));
}
export async function listCues(profile: string) {
  const entries = await Promise.all(
    slotIds.map(async (id) => [id, (await localCue(profile, id))?.name || ""] as const),
  );
  return Object.fromEntries(entries);
}
export async function saveCue(profile: string, id: string, file?: File) {
  if (!slotIds.includes(id)) throw new Error("시험 음원을 확인하세요.");
  if (!file) {
    await slot(profile, "readwrite", (db) => db.delete(id));
    return;
  }
  if (
    file.size < 1 ||
    file.size > (id === "english" ? 180 : 24) * 1024 * 1024 ||
    !/\.(mp3|wav|m4a|ogg|aac)$/i.test(file.name)
  )
    throw new Error(
      id === "english" ? "음원은 180MB 이하만 등록할 수 있습니다." : "음원은 24MB 이하만 등록할 수 있습니다.",
    );
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      const test = new Audio();
      const stop = (ok: boolean) => {
        window.clearTimeout(guard);
        test.onloadedmetadata = test.onerror = null;
        test.removeAttribute("src");
        test.load();
        if (ok) resolve();
        else reject(new Error("재생할 수 없는 오디오 파일입니다."));
      };
      const guard = window.setTimeout(() => stop(false), 8000);
      test.preload = "metadata";
      test.onloadedmetadata = () => stop(true);
      test.onerror = () => stop(false);
      test.src = url;
    });
    const copy = new Blob([await file.arrayBuffer()], { type: file.type || "audio/mpeg" });
    await slot(profile, "readwrite", (db) => db.put({ name: file.name, file: copy }, id));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function clipData(profile: string, clip: Clip): Promise<Blob | null> {
  if (clip === "english" || (typeof clip === "string" && clip.startsWith("slot"))) {
    const user = await localCue(profile, clip);
    if (!user && clip === "english") return null;
    if (!user) throw new Error("선택한 종료음을 찾지 못했습니다.");
    return user.file;
  }
  const index = clip === "maiden" ? 0 : clip === "west" ? 32 : typeof clip === "number" ? clip : -1;
  const src = index === 0 ? maiden : index === 32 ? west : broadcastUrls.get(index);
  if (!src) throw new Error("시험 음원을 확인하세요.");
  if (isTauri()) {
    const bytes = await invoke<ArrayBuffer>("practice_broadcast", {
      clip: index,
      path: new URL(src, location.href).pathname,
    });
    return new Blob([bytes], { type: "audio/mpeg" });
  }
  const response = await fetch(src);
  if (!response.ok) throw new Error("시험 음원을 불러오지 못했습니다.");
  return new Blob([await response.arrayBuffer()], { type: "audio/mpeg" });
}

// Matching integrated K-weighted loudness at -20 LUFS. No system volume changes.
// Both normalized sample peaks stay below -11 dBFS, even before the user fader.
export function cueGain(clip: Clip) {
  const measured = clip === "maiden" ? -22.184 : clip === "west" ? -28.535 : null;
  return measured === null ? 1 : 10 ** ((-20 - measured) / 20);
}

export class ExamPlayer {
  private context?: AudioContext;
  private volume?: GainNode;
  private track?: HTMLAudioElement;
  private path?: string;
  private gain?: GainNode;
  private seq = 0;
  private paused = false;
  private disposed = false;
  private finish?: (ok: boolean) => void;
  private prefs: SoundPrefs = initialSound;
  private prepared = new Map<Clip, Promise<Blob | null>>();
  constructor(private profile: string) {}
  set(value: SoundPrefs) {
    this.prefs = value;
    if (this.volume && this.context)
      this.volume.gain.setTargetAtTime(value.muted ? 0 : value.volume / 100, this.context.currentTime, 0.014);
  }
  unlock() {
    if (this.disposed || this.prefs.muted || !this.prefs.volume) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.volume = this.context.createGain();
      this.volume.gain.value = this.prefs.volume / 100;
      this.volume.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume().catch(() => {});
  }
  prime(clip: Clip) {
    if (
      this.disposed ||
      clip === "bell" ||
      clip === "silent" ||
      clip === "auto" ||
      this.prefs.muted ||
      !this.prefs.volume
    )
      return;
    if (this.prepared.has(clip)) return;
    if (this.prepared.size >= 2) this.prepared.clear();
    const next = clipData(this.profile, clip);
    this.prepared.set(clip, next);
    void next.catch(() => this.prepared.delete(clip));
  }
  invalidate() {
    this.prepared.clear();
  }
  private clear() {
    this.seq++;
    if (this.track) {
      this.track.onended = null;
      this.track.onerror = null;
      this.track.pause();
      this.track.removeAttribute("src");
      this.track.load();
      this.track = undefined;
    }
    if (this.path) {
      URL.revokeObjectURL(this.path);
      this.path = undefined;
    }
    this.gain?.disconnect();
    this.gain = undefined;
    const cb = this.finish;
    this.finish = undefined;
    cb?.(true);
  }
  stop() {
    this.clear();
    this.paused = false;
  }
  pause() {
    this.paused = true;
    this.track?.pause();
    if (this.context?.state === "running") void this.context.suspend().catch(() => {});
  }
  resume() {
    this.paused = false;
    this.unlock();
    if (this.track?.paused && this.track.src) void this.track.play().catch(() => {});
  }
  close() {
    this.disposed = true;
    this.clear();
    this.invalidate();
    void this.context?.close().catch(() => {});
  }
  private ring(dest: GainNode, token: number) {
    const context = this.context!;
    const at = context.currentTime;
    for (const [start, hz] of [
      [0, 784],
      [0.27, 659.25],
    ]) {
      const tone = context.createOscillator(),
        gain = context.createGain();
      tone.frequency.value = hz;
      gain.gain.setValueAtTime(0, at + start);
      gain.gain.linearRampToValueAtTime(0.22, at + start + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + start + 1.3);
      tone.connect(gain).connect(dest);
      if (start)
        tone.onended = () => {
          if (token === this.seq) this.clear();
        };
      tone.start(at + start);
      tone.stop(at + start + 1.4);
    }
  }
  async play(clip: Clip, onFinish?: (ok: boolean) => void) {
    this.stop();
    if (this.disposed || clip === "silent" || this.prefs.muted || !this.prefs.volume) {
      onFinish?.(true);
      return true;
    }
    this.finish = onFinish;
    const token = this.seq;
    const fail = () => {
      if (token !== this.seq) return true;
      const cb = this.finish;
      this.finish = undefined;
      this.clear();
      cb?.(false);
      return false;
    };
    try {
      this.unlock();
      const ctx = this.context!;
      const line = ctx.createGain();
      line.gain.value = cueGain(clip);
      line.connect(this.volume!);
      this.gain = line;
      if (clip === "bell" || clip === "auto") {
        this.ring(line, token);
        return true;
      }
      const prepared = this.prepared.get(clip);
      this.prepared.delete(clip);
      const blob = await (prepared ?? clipData(this.profile, clip));
      if (token !== this.seq) return true;
      if (!blob) {
        this.clear();
        return true;
      }
      const element = new Audio();
      this.track = element;
      this.path = URL.createObjectURL(blob);
      ctx.createMediaElementSource(element).connect(line);
      element.onended = () => {
        if (this.seq === token) this.clear();
      };
      element.onerror = () => {
        fail();
      };
      element.src = this.path;
      if (!this.paused) await element.play();
      return true;
    } catch {
      return this.paused || fail();
    }
  }
}

// One IndexedDB transaction, including removals. No partially replaced playlist.
export async function restoreCues(profile:string, files:Record<string,LocalFile>) {
  await slot(profile,"readwrite",store=>{
    for (const key of slotIds) {
      if (files[key]) store.put(files[key],key);
      else store.delete(key);
    }
    return store.count();
  });
}
