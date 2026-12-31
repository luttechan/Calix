import { trn, messageFor } from "./language-ui.js";
import { icon } from "./icons.js";
export const $ = (id) => document.getElementById(id);
export const invoke = (...args) => window.__TAURI__.core.invoke(...args);
export const el = (tag, cls = "", text = "") => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};
export function label(title, control) {
  const node = el("label", "field");
  node.append(el("span", "", title), control);
  return node;
}
export function button(txt, fn, cls = "", image = "") {
  const node = el("button", cls);
  node.type = "button";
  if (image) {
    const gly = el("span", "gly");
    icon(gly, image);
    node.append(gly);
  }
  if (txt) node.append(txt);
  node.onclick = fn;
  return node;
}
export function glyph(name, title, fn) {
  const b = button("", fn);
  icon(b, name);
  b.title = title;
  b.ariaLabel = title;
  return b;
}
export function select(options, key) {
  const node = el("select");
  for (const [value, name] of options) node.add(new Option(name, value));
  if (key !== undefined) node.value = key;
  return node;
}
export function row(...children) {
  const node = el("div", "row");
  node.append(...children);
  return node;
}
export function input(placeholder, value = "", type = "text") {
  const node = el("input");
  node.type = type;
  node.autocomplete = "off";
  node.placeholder = placeholder;
  node.value = value;
  return node;
}
export function check(title, value = false) {
  const box = el("label", "check");
  const c = input("", "", "checkbox");
  c.checked = value;
  box.append(c, title);
  return box;
}
export function fieldset() {
  return el("div", "fields");
}
export function define(node, name) {
  node.id = name;
  return node;
}
export function reason(e, fallback = trn("요청을 완료하지 못했습니다.")) {
  const message = typeof e === "string" ? e : e?.message;
  return messageFor(message, fallback);
}
export function fitText(node, limit = 340) {
  node.style.height = "auto";
  node.style.height = Math.min(limit, Math.max(92, node.scrollHeight + 4)) + "px";
}
export async function copyText(text, hint) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    hint(trn("복사 완료"));
  } catch {
    hint(trn("클립보드 접근 권한을 확인하세요."));
  }
}
export function busy(title) {
  if (!$("busy").hidden) throw Error(trn("진행 중인 작업이 끝난 후 다시 시도하세요."));
  const signal = new AbortController();
  const box = $("busy"),
    message = box.querySelector('[role="status"]');
  box.hidden = false;
  message.textContent = title;
  $("abort-job").disabled = false;
  $("abort-job").onclick = () => {
    signal.abort();
    $("abort-job").disabled = true;
    message.textContent = trn("중단 중");
  };
  return {
    signal: signal.signal,
    update(text) {
      message.textContent = text;
    },
    finish() {
      box.hidden = true;
      $("abort-job").onclick = null;
    },
  };
}
export class Desk {
  panes = new Map();
  constructor(beforeShow) {
    this.beforeShow = beforeShow;
    $("desk-close").onclick = () => this.close();
  }
  add(key, title, image, build) {
    const page = el("section", "desk-page");
    page.id = "tool-" + key;
    page.hidden = true;
    const b = button(title, () => this.show(key), "", image);
    b.title = title;
    this.panes.set(key, { b, page, build });
    $("desk-tabs").append(b);
    $("desk-content").append(page);
  }
  show(key) {
    const current = this.panes.get(key);
    if (!current) return;
    this.beforeShow?.();
    this.current = key;
    $("desk").hidden = false;
    for (const [id, { b, page }] of this.panes) {
      const same = id === key;
      page.hidden = !same;
      b.classList.toggle("active", same);
      b.setAttribute("aria-pressed", same);
    }
    current.b.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (current.build) {
      current.refresh = current.build(current.page);
      current.build = null;
    }
    current.refresh?.();
    $("study-toggle").classList.add("active");
    $("study-toggle").setAttribute("aria-pressed", true);
  }
  close() {
    this.current = null;
    $("desk").hidden = true;
    $("study-toggle").classList.remove("active");
    $("study-toggle").setAttribute("aria-pressed", false);
    $("scroll").focus({ preventScroll: true });
  }
}
