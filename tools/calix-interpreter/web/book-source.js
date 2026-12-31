import { trn } from "./language-ui.js";
import { readSelected } from "./files.js";
import { markdownRows, plainRuns, prefixFor } from "./writer-markdown.js";
const fail = (message) => {
  throw Error(message);
};
const damaged = trn("문서의 본문을 읽을 수 없습니다. 파일이 손상되었거나 지원하지 않는 형식입니다.");
const blank = trn("읽을 수 있는 본문이 없습니다.");
const idle = () => new Promise((resolve) => setTimeout(resolve, 0));

export function contents(kind, bytes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./unpack.js", import.meta.url), { type: "module" });
    const fail = () => {
      worker.terminate();
      reject(Error(damaged));
    };
    const timer = setTimeout(fail, 30000);
    worker.onmessage = ({ data }) => {
      worker.terminate();
      clearTimeout(timer);
      if (data.error) reject(Error(data.error));
      else resolve(new Map(data.entries));
    };
    worker.onerror = (e) => {
      e.preventDefault();
      clearTimeout(timer);
      fail();
    };
    worker.postMessage({ kind, bytes }, [bytes.buffer]);
  });
}
function decode(bytes, plain = false) {
  if (!bytes) fail(damaged);
  let label =
    bytes[0] === 255 && bytes[1] === 254
      ? "utf-16le"
      : bytes[0] === 254 && bytes[1] === 255
        ? "utf-16be"
        : "utf-8";
  let value;
  try {
    value = new TextDecoder(label, { fatal: true }).decode(bytes);
  } catch {
    if (!plain) fail(damaged);
    try {
      value = new TextDecoder("euc-kr", { fatal: true }).decode(bytes);
    } catch {
      fail(trn("문자 인코딩을 읽을 수 없습니다. UTF-8로 저장해 다시 여세요."));
    }
  }
  if (/[\u0000-\u0008\u000B\u000E-\u001A\u001C-\u001F]/u.test(value)) fail(damaged);
  return value;
}
export function xml(bytes) {
  let text = decode(bytes);
  // Do not resolve entities, stylesheets or DTDs. EPUB 2 often uses a public
  // XHTML doctype. Removing that inert header retains the book's text.
  if (/<!ENTITY\b|<!DOCTYPE[^>]*\[|<\?xml-stylesheet/iu.test(text)) fail(damaged);
  text = text
    .replace(/<!DOCTYPE[^>]*>/giu, "")
    .replace(/&nbsp;/g, "&#160;")
    .replace(
      /&(?:mdash|ndash|hellip|lsquo|rsquo|ldquo|rdquo|copy|shy);/g,
      (s) =>
        "&#" +
        {
          mdash: 8212,
          ndash: 8211,
          hellip: 8230,
          lsquo: 8216,
          rsquo: 8217,
          ldquo: 8220,
          rdquo: 8221,
          copy: 169,
          shy: 173,
        }[s.slice(1, -1)] +
        ";",
    );
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (
    doc.getElementsByTagNameNS("*", "parsererror").length ||
    doc.getElementsByTagName("*").length > 280000
  )
    fail(damaged);
  return doc;
}
const elements = (node, name) => node.getElementsByTagNameNS("*", name);
const first = (node, name) => elements(node, name)[0];
const tidy = (s) => s?.replace(/\s+/gu, " ").trim() || "";
function internal(parent, href) {
  if (typeof href !== "string" || href.length > 1800 || !href.trim()) fail(damaged);
  let value;
  try {
    value = decodeURIComponent(href.split("#")[0]);
  } catch {
    fail(damaged);
  }
  if (!value || /[\\:\0?]/u.test(value) || value.startsWith("/")) fail(damaged);
  const path = parent.split("/").slice(0, -1);
  for (const part of value.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!path.length) fail(damaged);
      path.pop();
    } else path.push(part);
  }
  return path.join("/");
}
const heading =
  /^(?:#{1,4}\s+.+|(?:chapter|part|section)\s+(?:[0-9]+|[ivxlcdm]+)\b.*|(?:제\s*)?[0-9一二三四五六七八九十]+\s*[장부編章回部](?:\s|[.:：\-]|$).*)$/iu;

function builder() {
  const chapters = [];
  let current,
    total = 0,
    count = 0;
  function start(title) {
    current = { title: tidy(title).slice(0, 160), items: [], chars: 0 };
  }
  // Stable chunks bound the number of paragraphs mounted at once. They never
  // depend on the screen width or font size.
  function add(text, level = 0, block) {
    text = text.replace(/\r\n?/g, "\n").trim();
    if (!text) return;
    if (!current) start("");
    let from = 0;
    while (from < text.length) {
      if (current.items.length >= 450 || current.chars >= 56000) {
        const suffix = "  " + trn("(계속)");
        start(current.title && !current.title.endsWith(suffix) ? current.title + suffix : current.title || "");
      }
      let to = Math.min(from + 6200, text.length);
      if (to < text.length) {
        const split = text.lastIndexOf(" ", to);
        if (split > from + 5000) to = split + 1;
        if (/[\uDC00-\uDFFF]/u.test(text[to])) to--;
      }
      const str = text.slice(from, to);
      if (!current.items.length) {
        if (!current.title) current.title = tidy(str).slice(0, 58);
        chapters.push(current);
      }
      total += str.length;
      count++;
      if (total > 12500000 || count > 180000 || chapters.length > 9000)
        fail(trn("본문이 너무 깁니다. 문서를 나눠서 여세요."));
      current.items.push({ str, hasEOL: true, from: current.chars, level, block });
      current.chars += str.length;
      from = to;
    }
  }
  function section(text, level, block) {
    const top = level === 1 || (!level && text.length <= 90 && heading.test(text));
    if (top) start(text);
    add(text, top ? 1 : level, block);
  }
  return { chapters, start, add, section };
}
function plain(doc, text) {
  if (text.length > 14000000) fail(trn("본문이 너무 깁니다. 문서를 나눠서 여세요."));
  for (const line of text.matchAll(/[^\n\f]+|\f/g)) {
    if (line[0] === "\f") {
      doc.start("");
      continue;
    }
    const s = line[0].trim();
    if (s) doc.section(s, 0);
  }
}
function markdown(doc, text) {
  let count = null;
  for (const row of markdownRows(text)) {
    count = row.block === "ol" ? (count===null ? row.start : count+1) : null;
    const value = prefixFor(row,count)+plainRuns(row.runs);
    const level = /^h[1-6]$/.test(row.block) ? Number(row.block[1]) : 0;
    if (!value.trim()) continue;
    if (level) doc.section(value,level,row.block);
    else doc.add(value,0,row.block);
  }
}
function docx(doc, parts) {
  const root = xml(parts.get("word/document.xml"));
  const body = first(root, "body");
  if (root.documentElement.localName !== "document" || !body || !parts.has("[Content_Types].xml"))
    fail(damaged);
  const attr = (el) => el?.getAttribute("w:val") || el?.getAttribute("val");
  for (const p of elements(body, "p")) {
    if (p.closest("del")) continue;
    const style = attr(first(p, "pStyle")) || "";
    const depth = attr(first(p, "outlineLvl"));
    const level =
      Number(/^(?:Heading|제목|見出し)\s*([1-6])$/iu.exec(style)?.[1] || 0) ||
      (depth != null && Number(depth) < 6 ? 1 + Number(depth) : 0);
    const text = [];
    function walk(el, n) {
      if (n > 100) fail(damaged);
      for (const node of el.children) {
        switch (node.localName) {
          case "t":
            text.push(node.textContent);
            break;
          case "tab":
            text.push("\t");
            break;
          case "br":
          case "cr":
            text.push("\n");
            break;
          case "del":
          case "moveFrom":
          case "pPr":
          case "instrText":
          case "drawing":
          case "p":
            break;
          default:
            walk(node, n + 1);
        }
      }
    }
    walk(p, 0);
    doc.section(text.join(""), level);
  }
}
async function epub(doc, parts) {
  const path = internal(
    "",
    first(xml(parts.get("META-INF/container.xml")), "rootfile")?.getAttribute("full-path"),
  );
  const pkg = xml(parts.get(path)),
    manifest = first(pkg, "manifest"),
    spine = first(pkg, "spine");
  if (!manifest || !spine) fail(damaged);
  const refs = new Map();
  for (const item of elements(manifest, "item")) {
    if (!/^(?:application\/xhtml\+xml|text\/html)$/i.test(item.getAttribute("media-type")))
      continue;
    refs.set(item.getAttribute("id"), item.getAttribute("href"));
  }
  const seen = new Set();
  for (const item of elements(spine, "itemref")) {
    const id = item.getAttribute("idref");
    if (item.getAttribute("linear") === "no" || !refs.has(id)) continue;
    const name = internal(path, refs.get(id));
    if (seen.has(name)) continue;
    seen.add(name);
    const chapter = xml(parts.get(name)),
      body = first(chapter, "body");
    if (!body) continue;
    const title =
      tidy(first(body, "h1")?.textContent) ||
      tidy(first(body, "h2")?.textContent) ||
      tidy(first(chapter, "title")?.textContent);
    doc.start(title);
    let block = [],
      level = 0;
    function flush() {
      doc.add(tidy(block.join("")), level);
      block = [];
    }
    function walk(parent, n) {
      if (n > 100) fail(damaged);
      for (const node of parent.childNodes) {
        if (node.nodeType === 3 || node.nodeType === 4) {
          block.push(node.nodeValue);
          continue;
        }
        if (node.nodeType !== 1) continue;
        const tag = node.localName.toLowerCase();
        if (
          /^(?:nav|script|style|object|iframe|svg|audio|video|img|canvas|noscript|template|form|rt|rp|embed|link|head|input)$/u.test(
            tag,
          ) ||
          node.hasAttribute("hidden") ||
          node.getAttribute("aria-hidden") === "true"
        )
          continue;
        if (tag === "br") {
          block.push(" ");
          continue;
        }
        const structural =
          /^(?:h[1-6]|header|p|li|ol|ul|section|main|article|div|blockquote|td|th|pre|figure|figcaption|aside|hr|dd|dt|dl|address|table)$/u.test(
            tag,
          );
        const old = level;
        if (structural) {
          flush();
          level = /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0;
        }
        walk(node, n + 1);
        if (structural) {
          flush();
          level = old;
        }
      }
    }
    walk(body, 0);
    flush();
    if (seen.size % 6 === 0) await idle();
  }
}
export async function openBook(info) {
  const suffix = info.name.split(".").at(-1).toLowerCase();
  const kind = suffix === "markdown" ? "md" : suffix;
  if (!["epub", "docx", "txt", "md"].includes(kind) || info.length > 64 * 1024 * 1024) fail(damaged);
  const bytes = await readSelected(info);
  const doc = builder();
  let source;
  if (kind === "txt" || kind === "md") {
    source = decode(bytes, true).replace(/\r\n?/g,"\n");
    if (source.length > 14000000) fail(trn("본문이 너무 깁니다. 문서를 나눠서 여세요."));
    if (kind === "md") markdown(doc, source);
    else plain(doc, source);
    if (!doc.chapters.length && source.trim()) plain(doc, source);
  }
  else {
    const parts = await contents(kind, bytes);
    if (kind === "docx") docx(doc, parts);
    else await epub(doc, parts);
  }
  if (!doc.chapters.length) fail(blank);
  return { numPages: doc.chapters.length, chapters: doc.chapters, kind, source };
}
