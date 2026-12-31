import { execFileSync } from "node:child_process";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
import { readFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, resolve, extname, basename } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const repo = fileURLToPath(new URL("../../../", import.meta.url));
const root = resolve(repo, "desktop/.build/interpreter-qa");
const web = resolve(repo, "desktop/.build/interpreter-ui");
const out = resolve(root, "tauri-pdf");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH || undefined,
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  permissions: ["clipboard-write", "clipboard-read"],
});
const origin = "http://127.0.0.1:31888/";
const allowed = new Set([
  "학습 데이터 분석 보고서.pdf",
  "password.pdf",
  "reflow.pdf",
  "mixed.pdf",
  "review.pdf",
  "protected.pdf",
  "scan.pdf",
  "raster.pdf",
  "damaged.pdf",
  "book.docx",
  "novel.epub",
  "memo.txt",
  "writer.markdown",
  "writer.md",
  "writer.txt",
  "writer.docx",
  "writer.epub",
]);
const errors = [];
let current = null,
  direct = null,
  fetches = 0;
function choose(file, page = 0, rename) {
  if (!file) {
    current = null;
    direct = null;
    return;
  }
  assert(allowed.has(file));
  current = readFileSync(
    join(
      root,
      file.endsWith("flow.pdf") || file === "mixed.pdf" ? "tauri-pdf" : "interpreter",
      file,
    ),
  );
  direct = {
    id: createHash("sha256").update(current).digest("hex"),
    name: rename || file,
    page,
    length: current.length,
  };
}
await context.route("**/*", async (route) => {
  const url = route.request().url();
  if (!url.startsWith(origin)) {
    errors.push("Unexpected request: " + url.slice(0, 100));
    return route.abort();
  }
  const pathname = decodeURIComponent(new URL(url).pathname).slice(1);
  if (pathname === "initial") {
    return route.fulfill({ json: direct });
  }
  if (pathname === "read") {
    const { start, end } = JSON.parse(route.request().postData());
    assert(end > start && end <= current.length && end - start <= 2097152);
    fetches++;
    return route.fulfill({
      body: current.subarray(start, end),
      contentType: "application/octet-stream",
    });
  }
  if (pathname === "favicon.ico") return route.fulfill({ status: 204 });
  const file = resolve(web, pathname || "index.html");
  if (!file.startsWith(join(web, "./")) || !existsSync(file) || !statSync(file).isFile()) {
    console.log("Missing", pathname);
    errors.push("Missing " + pathname);
    return route.fulfill({ status: 404 });
  }
  const contentType =
    {
      ".js": "application/javascript",
      ".css": "text/css",
      ".html": "text/html",
      ".woff2": "font/woff2",
      ".svg": "image/svg+xml",
      ".wasm": "application/wasm",
    }[extname(file)] || "application/octet-stream";
  const headers =
    extname(file) === ".html"
      ? {
          "Content-Security-Policy": JSON.parse(
            readFileSync(join(repo, "tools/calix-interpreter/tauri.conf.json")),
          ).app.security.csp,
        }
      : {};
  return route.fulfill({ path: file, contentType, headers });
});
await context.addInitScript(() => {
  const noop = async () => false;
  const testLanguage = new URL(location.href).searchParams.get("locale");
  if (testLanguage) window.__TAURI_INTERNALS__ = {};
  const records = new Map();
  window.calls = [];
  window.translations = [];
  window.recent = [];
  window.dropped = false;
  window.printProof = null;
  const orig = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) {
    if (window.failWrite) throw new DOMException("simulated", "QuotaExceededError");
    return orig.apply(this, a);
  };
  window.__TAURI__ = {
    core: {
      invoke: async (method, args) => {
        if (testLanguage) {
          if (method === "window_locale") return [testLanguage, new URL(location.href).searchParams.get("era")];
          if (method === "window_theme") return null;
          if (method === "reader_study_status") return { migrate:false, hidden:false };
          if (method === "reader_record") return {record: structuredClone(records.get(args.key)), version:0};
          if (method === "save_reader_record") {
            records.set(args.key,structuredClone(args.edit));
            return true;
          }
        }
        if (method === "open_pending" || method === "pick_pdf")
          return (await fetch("./initial")).json();
        if (method === "read_range")
          return (
            await fetch("./read", { method: "POST", body: JSON.stringify(args) })
          ).arrayBuffer();
        if (method === "forget_handle" || method === "remember_document") return;
        if (method === "list_recent") return window.recent;
        if (method === "reading_position")
          return window.positionRpc ? window.positionRpc(args.change) : [];
        if (method === "reading_inbox") return window.inbox || {};
        if (method === "identify_document")
          return (await fetch("./initial")).json().then((doc) => doc.id);
        if (method === "translate") {
          window.calls.push(args);
          return new Promise((resolve, reject) => window.translations.push({ resolve, reject }));
        }
        if (method === "cancel_language") {
          window.canceled = args.ticket;
          return;
        }
        if (method === "open_recent") {
          throw "파일을 찾을 수 없습니다.";
        }
        if (window.altInvoke) return window.altInvoke(method, args);
        throw Error(method);
      },
    },
    event: {
      listen: async (n, cb) => {
        (window.events ??= {})[n] = cb;
      },
    },
    window: {
      getCurrentWindow: () => ({
        isMaximized: noop,
        isFullscreen: noop,
        minimize: noop,
        setTitle: async (t) => {
          document.title = t;
        },
        destroy: async () => {
          window.closedOK = true;
        },
        onCloseRequested: (cb) => (window.closer = cb),
      }),
    },
  };
  window.print = () => {
    window.printProof = [...document.querySelectorAll("#print-pages>div")].map((b) =>
      Number(b.dataset.printPage),
    );
  };
});
const page = await context.newPage();
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log("ERR", e.message);
});
page.on("console", (msg) => {
  if (["warning", "error"].includes(msg.type()))
    console.log("console", msg.type(), msg.text().slice(0, 235));
});
page.setDefaultTimeout(11000);
const id = (n) => page.locator("#" + n);
const click = (n) => id(n).click();
const key = (k) => page.keyboard.press(k);
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => {
  await wait(250);
  await page.screenshot({ path: join(out, name + ".png") });
};
const info = () =>
  page.evaluate(() => ({
    phase: document.body.dataset.phase,
    body: document.body.innerText.slice(0, 305),
    title: document.title,
    drawn: [...document.querySelectorAll(".sheet")].map((x) => [
      x.dataset.page,
      x.innerText.length,
    ]),
    text: [...document.querySelectorAll(".textLayer")].map((t) => t.textContent.length),
  }));
async function ready(n) {
  await page.waitForFunction(
    (n) =>
      document.querySelector("#page").value === String(n) &&
      document.querySelector('.sheet[data-page="' + n + '"] .textLayer span'),
    n,
  );
  await wait(250);
}
async function open(file, n, rename) {
  choose(file, n, rename);
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
}
const expectHit = async (text) => {
  await page.waitForFunction((s) => document.querySelector("#matches").textContent === s, text);
  await page.waitForSelector(".hit");
  await wait(120);
};
const title = "scan.pdf";

async function chooseText(start, end, first = 0, last = 0, n = 1) {
  const txt = await page.evaluate(
    ({ start, end, first, last, n }) => {
      const texts = [
        ...document.querySelectorAll('.sheet[data-page="' + n + '"] .textLayer span'),
      ].filter((t) => t.textContent.trim());
      const a = texts.find((x) => x.textContent.includes(start))?.firstChild,
        b = texts.find((x) => x.textContent.includes(end))?.firstChild;
      if (!a || !b) throw Error("fixture line missing");
      const r = new Range();
      r.setStart(a, a.textContent.indexOf(start) + first);
      r.setEnd(b, b.textContent.indexOf(end) + end.length - last);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      return sel.toString().trim();
    },
    { start, end, first, last, n },
  );
  await wait(180);
  return txt;
}
async function nextDoc(file, n = 1, rename) {
  await open(file, n, rename);
  await ready(n);
  await page.waitForFunction(
    () => !document.querySelector("#status").textContent.includes("문서 확인 중"),
  );
}
async function doPrint(range, include = false) {
  await key("Control+p");
  await id("print-mode").selectOption("range");
  for (const bad of ["", "5-1", "0,1", "1-80000", "1,,3", "3..4"]) {
    await id("print-range").fill(bad);
    assert(await id("accept").isDisabled(), "bad range " + bad);
  }
  await id("print-range").fill(range);
  if (include) await id("print-marks").check();
  await click("accept");
  await page.waitForFunction(() => window.printProof);
  const result = await page.evaluate(() => window.printProof);
  await page.evaluate(() =>
    Promise.all([...document.querySelectorAll("#print-pages img")].map((i) => i.decode())),
  );
  await page.pdf({
    path: join(out, include ? "marked-print.pdf" : "range-print.pdf"),
    format: "A4",
    printBackground: true,
  });
  const output = execFileSync(
    "pdfinfo",
    [join(out, include ? "marked-print.pdf" : "range-print.pdf")],
    { encoding: "utf8" },
  );
  assert.equal(Number(output.match(/^Pages:\s*(\d+)/m)?.[1]), result.length, "Print output pages");
  await page.evaluate(() => {
    window.dispatchEvent(new Event("afterprint"));
    window.printProof = null;
  });
  assert.equal(await page.locator("#print-pages img").count(), 0);
  return result;
}

export {
  assert,
  chromium,
  readFileSync,
  join,
  createHash,
  web,
  root,
  out,
  browser,
  context,
  page,
  errors,
  origin,
  choose,
  id,
  click,
  key,
  wait,
  shot,
  info,
  ready,
  open,
  expectHit,
  chooseText,
  nextDoc,
  doPrint,
  fetches,
};
