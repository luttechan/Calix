// Only bundled interface strings are translated. Never traverse document text or the editor.
const dictionaries = {
  de: () => import("./ui-de.js"), es: () => import("./ui-es.js"),
  fr: () => import("./ui-fr.js"), "pt-BR": () => import("./ui-pt-BR.js"),
  vi: () => import("./ui-vi.js"), ru: () => import("./ui-ru.js"), ar: () => import("./ui-ar.js"),
};
let dictionary;
let language = "ko";
let calendarCode = "gregorian";
let dateCode = "ko";
if (typeof window !== "undefined" && window.__TAURI_INTERNALS__ && window.__TAURI__?.core?.invoke) {
  try {
    const [code, era] = await window.__TAURI__.core.invoke("window_locale");
    if (["japanese", "dangi", "buddhist"].includes(era)) calendarCode = era;
    if (code) dateCode = code;
    if (typeof code === "string" && Object.hasOwn(dictionaries, code)) {
      dictionary = (await dictionaries[code]()).default;
      language = code;
    }
  } catch { /* Standalone installations can predate Aurora's language preference. */ }
}
export const calendarEra = calendarCode;
export const dateLocale = dateCode === "ar" ? "ar-u-nu-latn" : dateCode;
export const uiLocale = language === "ar" ? "ar-u-nu-latn" : language;
export const pageDigits = (str) => str.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
export const defaultTarget = language === "pt-BR" ? "PT" : language.toUpperCase();
export function trn(key, ...args) {
  const value = dictionary && Object.hasOwn(dictionary, key) ? dictionary[key] : key;
  return args.length ? value.replace(/\{(\d+)\}/g, (original, i) => String(args[i] ?? original)) : value;
}

// Show known native errors, but keep unreviewed engine messages out of the reader.
let safeMessages;
export function messageFor(message, fallback) {
  if (!message || typeof message !== "string") return fallback;
  if (dictionary) {
    if (Object.hasOwn(dictionary, message)) return dictionary[message];
    safeMessages ??= new Set(Object.values(dictionary));
    if (safeMessages.has(message)) return message;
    // Local range errors are templates, not arbitrary native text.
    const number = message.length <= 300 && message.match(/[0-9]{1,5}/g)?.at(-1);
    if (number && [
      "1쪽부터 {0}쪽까지 지정하세요. 범위는 작은 쪽부터 입력하세요.",
      "이동할 첫 쪽은 1~{0} 사이입니다.",
    ].some(key => trn(key, number) === message))
      return message;
    return fallback;
  }
  return /[가-힣]/.test(message) ? message : fallback;
}
export function setUpLabels() {
  if (!dictionary || document.body?.dataset.phase !== "launch") return;
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const key = node.nodeValue.trim();
    if (key && Object.hasOwn(dictionary, key)) {
      node.nodeValue = node.nodeValue.replace(key, () => dictionary[key]);
    }
  }
  for (const node of document.querySelectorAll("[title],[placeholder],[aria-label]")) {
    for (const attribute of ["title", "placeholder", "aria-label"]) {
      const text = node.getAttribute(attribute);
      if (!text) continue;
      const label = text.split(/\s{2,}(?=(?:Ctrl|Alt|F\d|Shift)\b)/)[0];
      if (Object.hasOwn(dictionary, label)) node.setAttribute(attribute, dictionary[label] + text.slice(label.length));
      else if (Object.hasOwn(dictionary, text)) node.setAttribute(attribute, dictionary[text]);
    }
  }
}
