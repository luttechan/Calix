// Shared by the Scholar view and its isolated calculation workers.
// Only interface literals or controlled labels belong here, never a document or a cell.
export type Labels = Readonly<Record<string, string>>;

let labels: Labels = {};
let active = "ko";
let workerText = "";

export function selectLabels(language: string, next: Labels) {
  if (active === language && labels === next) return;
  labels = next;
  active = language;
  workerText = "";
}

// Korean counters and postpositions attach directly to a number or a symbol.
export function txSuffix(key: string) {
  const value = tx(key);
  return active !== "ko" && value !== key && !/^[,.;:%!?،؛؟]/u.test(value)
    ? " " + value
    : value;
}

// Accept the original project/CSV vocabulary as well as translated headings.
const headerNames: Record<string, string> = {
  "항목 id": "항목 ID", "주석 a": "주석 A", "주석 b": "주석 B",
  "시작 (utf-16)": "시작 (UTF-16)", "문서 id": "문서 ID",
};
export function localizedKey(key: string, value: string) {
  const normalized = value.trim().toLowerCase();
  return normalized === key || (active !== "ko" &&
    normalized === tx(headerNames[key] ?? key).toLowerCase());
}

export function scholarLocale() {
  return active === "ar" ? "ar-u-nu-latn" : active;
}

export function tx(key: string, ...values: unknown[]): string {
  const source = Object.hasOwn(labels, key) ? labels[key]
    : key === "관계 표지" ? "관계" : key === "공학 표기" ? "공학" : key === "현재 시제" ? "현재" : key === "완료 시제" ? "완료" : key;
  if (!values.length) return source;
  return source.replace(/\{(\d+)\}/g, (match, index) => {
    if (+index >= values.length) return match;
    const value = String(values[+index]);
    return active === "ar" ? "\u2068" + value + "\u2069" : value;
  });
}

// Prime a worker once, in message order. Repeated graph frames carry no dictionary.
// The language chunks and calculation bundles remain independent.
export function primeWorker(worker: Pick<Worker, "postMessage">) {
  if (active === "ko") return;
  workerText ||= JSON.stringify(labels);
  worker.postMessage({ scholarLanguage: active, scholarLabels: workerText });
}

export function acceptLabels(data: unknown): boolean {
  if (data === null || typeof data !== "object" ||
      !("scholarLanguage" in data) || typeof data.scholarLanguage !== "string" ||
      !("scholarLabels" in data) || typeof data.scholarLabels !== "string") return false;
  selectLabels(data.scholarLanguage, JSON.parse(data.scholarLabels));
  return true;
}
