import { trn } from "./language-ui.js";
import { invoke, reason } from "./ui.js";
import { getDocument, canvasFor, pageView, dimensions } from "./pdf-source.js";
const chunk = 1024 * 1024;
export const size = (bytes) =>
  bytes >= 1048576
    ? (bytes / 1048576).toFixed(2) + " MB"
    : bytes >= 1024
      ? (bytes / 1024).toFixed(1) + " KB"
      : bytes + " B";
export const stem = (name = "document") =>
  name
    .replace(/\.[^.]+$/, "")
    .replace(/[/\\:*?"<>|\u0000-\u001F]+/g, "-")
    .slice(0, 86)
    .trim() || "document";
export const textData = (text) => new TextEncoder().encode(text);
export const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const blobBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());
export const canvasBytes = (canvas, type = "image/png", quality = 0.92) =>
  new Promise((ok, fail) =>
    canvas.toBlob(
      (b) => (b ? ok(blobBytes(b)) : fail(Error(trn("이미지를 만들 수 없습니다.")))),
      type,
      quality,
    ),
  );
export async function saveNew(name, bytes, signal) {
  const extension = name.split(".").at(-1).toLowerCase();
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 512 * 1024 * 1024)
    throw Error(trn("파일 크기를 확인하세요. 최대 512 MB입니다."));
  if (!(await invoke("export_start", { name, extension, length: bytes.length }))) return null;
  try {
    for (let i = 0; i < bytes.length; i += chunk) {
      signal?.throwIfAborted();
      await invoke("export_append", bytes.slice(i, Math.min(bytes.length, i + chunk)));
    }
    signal?.throwIfAborted();
    return await invoke("export_finish");
  } catch (e) {
    await invoke("export_cancel").catch(() => {});
    throw e;
  }
}
export async function readSelected(info, command = "read_range") {
  const data = new Uint8Array(info.length);
  for (let start = 0; start < data.length; start += chunk) {
    const end = Math.min(start + chunk, data.length);
    const part = new Uint8Array(await invoke(command, { start, end }));
    if (part.length !== end - start) throw Error(trn("파일을 다시 선택하세요."));
    data.set(part, start);
  }
  return data;
}
export async function extraPDF(available) {
  const info = await invoke("pick_source");
  if (!info) return;
  let loading;
  try {
    if (info.length > available)
      throw Error(trn("병합할 파일의 합계가 작업 메모리 한도를 넘습니다. 범위를 나누세요."));
    const bytes = await readSelected(info, "source_range");
    loading = getDocument({ data: bytes.slice(), ...localOptions() });
    const pdf = await loading.promise;
    if (!pdf.numPages || pdf.numPages > 20000)
      throw Error(trn("이 문서는 한 번에 병합하기에 너무 깁니다."));
    return { name: info.name, length: bytes.length, pdf, bytes, loading };
  } catch (e) {
    await loading?.destroy().catch(() => {});
    throw Error(reason(e, trn("손상되거나 잠긴 문서는 병합할 수 없습니다.")));
  } finally {
    await invoke("source_close").catch(() => {});
  }
}
const asset = (k) => new URL("./" + k, import.meta.url).href;
export function localOptions() {
  return {
    isEvalSupported: false,
    enableXfa: false,
    verbosity: 0,
    maxImageSize: 48000000,
    cMapUrl: asset("cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: asset("standard_fonts/"),
    wasmUrl: asset("wasm/"),
    iccUrl: asset("iccs/"),
    useWorkerFetch: true,
    useSystemFonts: true,
  };
}
export async function raster(pdf, n, angle = 0, scale = 2, max = 8000000, signal) {
  const page = await pdf.getPage(n);
  signal?.throwIfAborted();
  dimensions(page);
  const view = pageView(page, scale, angle);
  const opts = canvasFor(view, max, 1);
  const job = page.render(opts);
  const cancel = () => job.cancel();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await job.promise;
    return { ...opts, page };
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
export async function checkPDF(bytes, count, signal, onPage) {
  const loading = getDocument({ data: bytes.slice(), ...localOptions(), stopAtErrors: true });
  try {
    const pdf = await loading.promise;
    if (pdf.numPages !== count) throw Error(trn("미리보기와 실제 쪽수가 다릅니다."));
    for (let n = 1; n <= count; n++) {
      signal?.throwIfAborted();
      const { page, canvas } = await raster(pdf, n, 0, 0.2, 60000, signal);
      canvas.width = canvas.height = 0;
      page.cleanup();
      onPage?.(n);
    }
  } finally {
    await loading.destroy();
  }
}
