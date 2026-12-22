import { type GridPage, type Import, parseReport, formFor } from "./bufsReport";
import { years } from "./bufsModel";

// Local text extraction only. Never return the PDF, student number or filename
// to the engine. Names are only used in the pending import dialog.
export async function readReports(
  files: File[],
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  if (!files.length || files.length > 6) throw Error("사정표 PDF 최대 6개");
  if (files.some((f) => !f.size || f.size > 12 * 1024 * 1024))
    throw Error("빈 파일 또는 12MB 초과");
  const lib = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  let owner = "";
  const values: Import[] = [];
  for (const file of files
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }))) {
    signal.throwIfAborted();
    progress(values.length + 1);
    const data = new Uint8Array(await file.arrayBuffer());
    signal.throwIfAborted();
    const task = lib.getDocument({
      data,
      stopAtErrors: true,
      disableFontFace: true,
      useSystemFonts: false,
      enableXfa: false,
      useWasm: false,
      verbosity: 0,
    });
    let locked = false,
      expired = false;
    const abort = () => {
      void task.destroy().catch(() => {});
    };
    const timer = window.setTimeout(() => {
      expired = true;
      abort();
    }, 25000);
    signal.addEventListener("abort", abort, { once: true });
    task.onPassword = () => {
      locked = true;
      abort();
    };
    const pages: GridPage[] = [];
    let matches = true;
    try {
      const doc = await task.promise;
      if (!doc.numPages || doc.numPages > 24) throw Error();
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        const p = await doc.getPage(i);
        try {
          const v = p.getViewport({ scale: 1 });
          const { items } = await p.getTextContent();
          if (items.length > 20000) throw Error();
          const list: GridPage["items"] = [];
          for (const item of items) {
            if (!("str" in item) || !item.str.trim()) continue;
            const [x, y] = v.convertToViewportPoint(
              item.transform[4],
              item.transform[5],
            );
            const s = item.str.trim();
            if (y > v.height * 0.105 && y < v.height * 0.215) {
              if (/^\d{7,12}$/.test(s)) {
                if (owner && owner !== s) matches = false;
                owner = s;
              }
              continue;
            }
            list.push({ x, y, s, w: item.width });
          }
          pages.push({ width: v.width, height: v.height, items: list });
        } finally {
          p.cleanup();
        }
      }
    } catch {
      if (locked) throw Error("암호 설정된 PDF / 조회용 원본 필요");
      if (expired) throw Error("사정표 읽기 시간 초과");
      throw Error("PDF 읽기 실패 / 포털 원본 필요");
    } finally {
      signal.removeEventListener("abort", abort);
      window.clearTimeout(timer);
      await task.destroy().catch(() => {});
    }
    signal.throwIfAborted();
    if (!matches) throw Error("학번 불일치");
    const { form, report } = parseReport(pages);
    const name = file.name;
    const explicit = Number(
      name.match(/(?:^|[^\d])(20(?:2[1-6]))(?:[^\d]|$)/)?.[1],
    );
    const available = years.filter(
      (y) => formFor(y) === form && !values.some((m) => m.basis === y),
    );
    const basis = available.includes(explicit)
      ? explicit
      : available.length === 1
        ? available[0]
        : files.length === 6
          ? (available[0] ?? 0)
          : 0;
    values.push({ form, name, report, basis });
  }
  return values;
}
