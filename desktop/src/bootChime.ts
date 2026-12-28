import signature from "./assets/calix-start.mp3";

// Device-local, like the 2.0 preference itself. A single atomic record keeps
// audio bytes and settings together, never a filesystem path or cloud field.
export type Chime = {
  choice: "calix" | "classic" | "file";
  enabled: boolean;
  volume: number;
  file?: {label: string; clip: Blob; seconds: number};
};
export const initialChime: Chime = {choice: "calix", enabled: true, volume: .5};
export const chimeMaxBytes = 10 * 1024 * 1024;
export const chimeMaxSeconds = 10;
const database = "calix-startup-audio";

export function readChimeRecord(value: unknown): Chime {
  if (value === undefined) return {...initialChime};
  if (!value || typeof value !== "object") throw Error("Invalid chime");
  const data = value as Chime;
  const valid = data.choice === "calix" || data.choice === "classic" || data.choice === "file";
  if (!valid || typeof data.enabled !== "boolean" || !Number.isFinite(data.volume) ||
      data.volume < 0 || data.volume > 1) throw Error("Invalid chime");
  const result: Chime = {enabled:data.enabled, choice:data.choice, volume:data.volume};
  const custom = data.file;
  if (custom && custom.clip instanceof Blob &&
      custom.clip.size > 0 && custom.clip.size <= chimeMaxBytes &&
      custom.clip.type.startsWith("audio/") && typeof custom.label === "string" &&
      Number.isFinite(custom.seconds) && custom.seconds > 0 && custom.seconds <= chimeMaxSeconds) {
    result.file = {clip:custom.clip, seconds:custom.seconds, label:custom.label.slice(0,120)};
  } else if (data.choice === "file") {
    throw Error("Local audio unavailable");
  }
  return result;
}

export function deviceChime(replace?: Chime): Promise<Chime> {
  return new Promise((resolve, reject) => {
    // Do not create an empty database on a fresh installation. Record the
    // presence of a local preference before writing, but keep the preference
    // itself (including mute and any replacement audio) in one transaction.
    if (replace) localStorage.setItem(database,"1");
    else if (!localStorage.getItem(database)) { resolve({...initialChime}); return; }
    const open = indexedDB.open(database, 1);
    open.onerror = () => reject(open.error);
    let blocked = false;
    open.onblocked = () => { blocked = true; reject(Error("Busy")); };
    open.onupgradeneeded = () => open.result.createObjectStore("tone");
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (blocked) return;
        const item = replace && readChimeRecord(replace);
        const tx = db.transaction("tone", item ? "readwrite" : "readonly");
        const table = tx.objectStore("tone");
        const result = item ? table.put(item, "active") : table.get("active");
        tx.oncomplete = () => {
          try { resolve(item ?? readChimeRecord(result.result)); }
          catch (e) { reject(e); }
        };
        tx.onabort = () => reject(tx.error);
      } catch (e) { reject(e); }
      finally { db.close(); }
    };
  });
}

export function chimeSource(v: Chime) {
  if (v.choice === "file") {
    if (!v.file) throw Error("No local audio");
    return URL.createObjectURL(v.file.clip);
  }
  return v.choice === "classic" ? "/assets/sound/logon.mp3" : signature;
}

export function releaseChime(audio: HTMLAudioElement) {
  const path = audio.getAttribute("src");
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  if (path?.startsWith("blob:")) URL.revokeObjectURL(path);
}

export function inspectChimeFile(file: File): Promise<NonNullable<Chime["file"]>> {
  if (!file.size || file.size > chimeMaxBytes) return Promise.reject(Error("size"));
  const suffix = file.name.split(".").at(-1)?.toLowerCase() || "";
  const mime: Record<string,string> = {
    mp3:"audio/mpeg", ogg:"audio/ogg", wav:"audio/wav", m4a:"audio/mp4",
    opus:"audio/ogg", webm:"audio/webm", flac:"audio/flac", aac:"audio/aac",
  };
  const type = file.type.startsWith("audio/") ? file.type : Object.hasOwn(mime, suffix) ? mime[suffix] : "";
  if (!type) return Promise.reject(Error("format"));
  // Strip the File object and retain only audio bytes and a short display name.
  const clip = file.slice(0, file.size, type);
  const label = file.name.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,"").trim().slice(0,120) || "Audio";
  return new Promise((resolve,reject) => {
    const audio = new Audio();
    const timer = window.setTimeout(() => fail("format"), 6000);
    function clear() {
      clearTimeout(timer);
      audio.onerror = audio.oncanplay = audio.onloadedmetadata = null;
      releaseChime(audio);
    }
    function fail(why: string) { clear(); reject(Error(why)); }
    audio.onerror = () => fail("format");
    audio.onloadedmetadata = () => {
      if (audio.duration > chimeMaxSeconds) fail("duration");
    };
    audio.oncanplay = () => {
      const seconds = audio.duration;
      if (!Number.isFinite(seconds) || seconds <= 0) return fail("format");
      if (seconds > chimeMaxSeconds) return fail("duration");
      clear();
      resolve({label,clip,seconds});
    };
    audio.preload = "auto";
    audio.src = URL.createObjectURL(clip);
  });
}

export function stopChime() {
  window.dispatchEvent(new Event("calix:stop-startup-sound"));
}
