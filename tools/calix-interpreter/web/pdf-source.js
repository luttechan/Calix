import { trn } from "./language-ui.js";
import {
  getDocument,
  GlobalWorkerOptions,
  PDFDataRangeTransport,
  TextLayer,
  PasswordResponses,
} from "./pdf.js";
const invoke = (...args) => window.__TAURI__.core.invoke(...args);
const asset = (key) => new URL("./" + key, import.meta.url).href;
GlobalWorkerOptions.workerSrc = asset("pdf.worker.js");
export { TextLayer, getDocument };
const block = 512 * 1024;
async function bytes(start, end) {
  const buffer = await invoke("read_range", { start, end });
  const data = new Uint8Array(buffer);
  if (data.length !== end - start) throw Error(trn("파일을 끝까지 읽을 수 없습니다."));
  return data;
}

class Ranges extends PDFDataRangeTransport {
  constructor(length, initial, onFail) {
    super(length, initial, true);
    this.onFail = onFail;
  }
  async requestDataRange(begin, end) {
    try {
      const data = new Uint8Array(end - begin);
      for (let i = begin; i < end && !this.done; i += block)
        data.set(await bytes(i, Math.min(end, i + block)), i - begin);
      if (!this.done) this.onDataRange(begin, data);
    } catch (error) {
      if (!this.done) this.onFail(error);
    }
  }
  abort() {
    this.done = true;
  }
}

const tasks = new WeakMap();
export async function closePDF(pdf) {
  const task = pdf && tasks.get(pdf);
  if (!task) return;
  tasks.delete(pdf);
  try {
    await task.destroy();
  } catch {
    /* Already torn down by a cancelled range request. */
  }
}
export async function openPDF(info, ask, warn) {
  const config = {
    cMapUrl: asset("cmaps/"),
    cMapPacked: true,
    wasmUrl: asset("wasm/"),
    iccUrl: asset("iccs/"),
    standardFontDataUrl: asset("standard_fonts/"),
    useWorkerFetch: true,
    isEvalSupported: false,
    verbosity: 0,
    enableXfa: false,
    useSystemFonts: true,
    canvasMaxAreaInBytes: 64000000,
    maxImageSize: 48000000,
  };
  let loading,
    cancelled = false;
  if (info.length <= 2 * 1024 * 1024) config.data = await bytes(0, info.length);
  else {
    config.range = new Ranges(info.length, await bytes(0, block), async () => {
      warn(trn("PDF 읽기 실패. 파일을 다시 여세요."));
      await loading?.destroy();
    });
    Object.assign(config, {
      length: info.length,
      rangeChunkSize: block,
      disableAutoFetch: true,
      disableStream: true,
    });
  }
  loading = getDocument(config);
  loading.onPassword = async (supply, reason) => {
    const password = await ask(reason === PasswordResponses.INCORRECT_PASSWORD);
    if (password === null) {
      cancelled = true;
      supply(Error("cancel"));
      return;
    }
    supply(password);
  };
  try {
    const pdf = await loading.promise;
    if (!pdf.numPages || pdf.numPages > 20000)
      throw Error(trn("문서당 최대 20,000쪽입니다."));
    tasks.set(pdf, loading);
    return pdf;
  } catch (e) {
    await loading.destroy().catch(() => {});
    if (cancelled) return null;
    if (e?.message === trn("문서당 최대 20,000쪽입니다.")) throw e;
    throw Error(trn("PDF를 열 수 없습니다. 파일이 손상됐거나 지원하지 않는 형식입니다."));
  }
}

export function dimensions(page) {
  const { width, height } = page.getViewport({ scale: 1 });
  if (![width, height].every((n) => Number.isFinite(n) && n >= 1 && n <= 100000))
    throw Error(trn("페이지 크기를 확인하세요."));
  return { width, height };
}

export function canvasFor(viewport, maxPixels, ratio = window.devicePixelRatio || 1) {
  const scale = Math.min(
    ratio,
    8192 / Math.max(viewport.width, viewport.height),
    Math.sqrt(maxPixels / (viewport.width * viewport.height)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width * scale));
  canvas.height = Math.max(1, Math.round(viewport.height * scale));
  const transform = [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0];
  return { canvas, transform, viewport };
}
export function pageView(page, scale, angle) {
  return page.getViewport({ scale, rotation: (page.rotate + angle) % 360 });
}
