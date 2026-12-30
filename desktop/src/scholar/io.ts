import { scholarLocale, tx } from "./labels";
import { invoke } from "@tauri-apps/api/core";
import Papa from "papaparse";
import type { Workspace } from "./model";
import { empty, decode, human, workspaceText } from "./model";

export function alertUser(text: string, failure = false) {
  window.dispatchEvent(
    new CustomEvent("scholar:notice", { detail: { text, failure } }),
  );
}
export function report(e: unknown) {
  alertUser(human(e), true);
}
export const limit = 24 * 1024 * 1024;
export function serialise(w: Workspace) {
  const data = workspaceText(w);
  if (new Blob([data]).size > limit)
    throw Error(
      tx("저장 한도 24 MiB를 넘었습니다. 프로젝트를 내보낸 뒤 일부 자료를 정리하세요."),
    );
  return data;
}
export async function loadData(previous = false) {
  const {data, revision} = await invoke<{data: string | null; revision: string}>("read_scholar", {previous});
  if (!data && previous) throw Error(tx("이전 저장본이 없습니다."));
  return { state: data == null ? empty() : decode(data), revision };
}
export async function saveData(
  data: string,
  revision: string,
  recovery = false,
) {
  return invoke<string>("save_scholar", { data, revision, recovery });
}
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    alertUser(tx("복사했습니다."));
  } catch {
    alertUser(tx("클립보드에 접근할 수 없습니다."), true);
  }
}
export async function download(
  stem: string,
  ext: string,
  data: string | Blob | Uint8Array,
) {
  try {
    const bytes =
      typeof data === "string"
        ? new TextEncoder().encode(data)
        : data instanceof Blob
          ? new Uint8Array(await data.arrayBuffer())
          : data;
    if (!bytes.length || bytes.length > 64 * 1024 * 1024)
      throw Error(tx("내보내는 파일은 1바이트 이상 64 MiB 이하여야 합니다."));
    const safe =
      Array.from(
        stem
          .normalize("NFC")
          .replace(/[^\p{Letter}\p{Number}_-]+/gu, "-")
          .replace(/^-+|-+$/g, ""),
      )
        .slice(0, 48)
        .join("") || "results";
    const name = Array.from(new TextEncoder().encode(safe), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const saved = await invoke<boolean>("export_scholar", bytes, {
      headers: { "x-name-utf8": name, "x-extension": ext },
    });
    if (!saved) return false;
    alertUser(tx("파일을 내보냈습니다."));
    return true;
  } catch (e) {
    report(e);
    return false;
  }
}
export function asCSV(
  rows: (string | number | undefined | null | boolean)[][],
) {
  return (
    "\ufeff" +
    rows
      .map((r) =>
        r
          .map((cell) => {
            if (typeof cell === "number")
              return Number.isFinite(cell) ? String(cell) : "";
            const s = cell == null ? "" : String(cell);
            const numeric =
              /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) &&
              Number.isFinite(Number(s));
            const prefix =
              !numeric && /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/.test(s)
                ? "'"
                : "";
            return '"' + prefix + s.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
export type Cell = string | number | undefined | null | boolean;
export function csv(name: string, rows: Cell[][]) {
  return download(name, "csv", asCSV(rows));
}
export function readCSV(s: string, delimiter?: string, cap = 100000) {
  if (s.length > 12_000_000)
    throw Error(tx("1회 입력 한도는 1,200만 자입니다."));
  const { data, errors } = Papa.parse<string[]>(s.replace(/^\ufeff/, ""), {
    delimiter,
    delimitersToGuess: [",", "\t", ";"],
    skipEmptyLines: "greedy",
    preview: cap + 1,
  });
  const error = errors.find((e) => e.code !== "UndetectableDelimiter");
  if (error)
    throw Error(
      tx("구분자나 따옴표를 확인하세요. {0}행", (error.row ?? 0) + 1),
    );
  if (data.length > cap)
    throw Error(tx("1회 입력 한도는 {0}행입니다.", cap.toLocaleString(scholarLocale())));
  if (!data.length) throw Error(tx("자료가 비어 있습니다."));
  if (!data.every((r) => r.length === data[0].length))
    throw Error(tx("행마다 열 수가 다릅니다."));
  return data;
}
export async function readText(f: File, mb = 10, encoding = "utf-8") {
  if (f.size > mb * 1048576)
    throw Error(tx("파일을 {0} MiB 이하로 나눠 주세요.", mb));
  try {
    return new TextDecoder(encoding, { fatal: true })
      .decode(await f.arrayBuffer())
      .replace(/^\ufeff/, "");
  } catch {
    throw Error(tx("문자 인코딩을 확인하세요."));
  }
}
export async function digest(data: string | ArrayBuffer) {
  const sha = await crypto.subtle.digest(
    "SHA-256",
    typeof data === "string" ? new TextEncoder().encode(data) : data,
  );
  return Array.from(new Uint8Array(sha), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function savePNG(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
  if (!blob) throw Error(tx("그림을 저장할 수 없습니다."));
  return download(name, "png", blob);
}
const exportNames = new Set([
  "svg",
  "g",
  "defs",
  "clipPath",
  "rect",
  "line",
  "circle",
  "path",
  "text",
  "polyline",
  "polygon",
  "title",
  "desc",
]);
const exportAttrs = new Set(
  "width height viewBox rx ry x y x1 x2 y1 y2 cx cy r stroke-width stroke-opacity fill-opacity opacity points stroke-dasharray stroke-linecap stroke-linejoin font-size font-family font-weight text-anchor id clip-path fill stroke d".split(
    " ",
  ),
);
export async function saveVector(
  node: SVGSVGElement,
  name: string,
  format: "png" | "svg" = "png",
) {
  const snap = node.cloneNode(true) as SVGSVGElement;
  snap.removeAttribute("xmlns");
  const width = node.viewBox.baseVal.width || node.clientWidth,
    height = node.viewBox.baseVal.height || node.clientHeight;
  if (!width || !height) throw Error(tx("그림 크기를 확인하세요."));
  snap.setAttribute("width", String(width));
  snap.setAttribute("height", String(height));
  for (const el of [snap, ...Array.from(snap.querySelectorAll("*"))]) {
    if (!exportNames.has(el.localName))
      throw Error(tx("이 그림에는 지원하지 않는 도형이 있습니다."));
    for (const attr of Array.from(el.attributes)) {
      if (!exportAttrs.has(attr.name)) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (attr.name === "stroke" || attr.name === "fill") {
        const rgb = attr.value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
        if (rgb)
          el.setAttribute(
            attr.name,
            "#" +
              rgb
                .slice(1)
                .map((x) => Number(x).toString(16).padStart(2, "0"))
                .join(""),
          );
        else if (
          !/^(?:#[0-9a-f]{3,8}|white|black|none|transparent)$/i.test(attr.value)
        )
          throw Error(tx("지원하지 않는 그림 색상입니다."));
      }
      if (
        attr.name === "clip-path" &&
        !/^url\(#clip[A-Za-z0-9]+\)$/.test(attr.value)
      )
        throw Error(tx("그림을 다시 생성하세요."));
    }
  }
  const xml = new XMLSerializer()
    .serializeToString(snap)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  if (format === "svg") return download(name, "svg", xml);
  const svg = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
  try {
    const pic = new Image();
    pic.src = svg;
    await pic.decode();
    const out = document.createElement("canvas"),
      scale = Math.min(
        3,
        8000 / width,
        8000 / height,
        Math.sqrt(20_000_000 / (width * height)),
      );
    out.width = width * scale;
    out.height = height * scale;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(pic, 0, 0, out.width, out.height);
    return await savePNG(out, name);
  } finally {
    URL.revokeObjectURL(svg);
  }
}
