import { currentDateEra, yearPart } from "./calendarSystem";
import { useSyncExternalStore } from "react";

export const languageOptions = [
  ["ko", "한국어"], ["en", "English"], ["ja", "日本語"],
  ["zh-Hans", "简体中文"], ["zh-Hant", "繁體中文"],
  ["de", "Deutsch"], ["es", "Español"], ["fr", "Français"],
  ["pt-BR", "Português (Brasil)"], ["vi", "Tiếng Việt"], ["ru", "Русский"], ["ar", "العربية"],
] as const;
export type Language = typeof languageOptions[number][0];
const storageKey = "calix-language";
const listeners = new Set<() => void>();
const locales: Record<Language, string> = {
  ko: "ko-KR", en: "en-US", ja: "ja-JP", "zh-Hans": "zh-CN", "zh-Hant": "zh-TW",
  de: "de-DE", es: "es-ES", fr: "fr-FR", "pt-BR": "pt-BR", vi: "vi-VN", ru: "ru-RU", ar: "ar-u-nu-latn",
};
function supportedLanguage(value: unknown): Language {
  return typeof value === "string" && Object.hasOwn(locales, value) ? value as Language : "ko";
}

function readLanguage(): Language {
  if (typeof window !== "undefined") {
    try {
      return supportedLanguage(localStorage.getItem(storageKey));
    } catch {
      // The app preference remains available when browser storage is disabled.
    }
  }
  return "ko";
}

let language: Language = readLanguage();
// Korean is already present in the components. Keep the bulk of the
// translation tables off the launch path for the main Korean window.
let translator: typeof import("./translations").translate | undefined;
let loading: Promise<void> | undefined;
const loaders = {
  "de": () => import("./messagesDe"),
  "es": () => import("./messagesEs"),
  "fr": () => import("./messagesFr"),
  "pt-BR": () => import("./messagesPt"),
  "vi": () => import("./messagesVi"),
  "ru": () => import("./messagesRu"),
  "ar": () => import("./messagesAr"),
} as const;
type Extended = keyof typeof loaders;
function extended(lang: string): lang is Extended {
  return Object.hasOwn(loaders, lang);
}
const tables: Partial<Record<Extended, Readonly<Record<string, string>>>> = {};
const pending: Partial<Record<Extended, Promise<void>>> = {};
function lookup(lang: Extended, key: string) {
  const table = tables[lang];
  return table && Object.hasOwn(table, key) ? table[key] : undefined;
}

export function prepareLanguage(value: unknown) {
  const lang = supportedLanguage(value);
  if (lang === "ko") return;
  if (extended(lang)) {
    if (tables[lang]) return;
    return pending[lang] ??= loaders[lang]().then(module => {
      tables[lang] = module.default;
    }).finally(() => { delete pending[lang]; });
  }
  if (translator) return;
  return loading ??= import("./translations").then(module => {
    translator = module.translate;
  }).catch(error => {
    loading = undefined;
    throw error;
  });
}

// Existing in-component dictionaries keep their wording and order. Extra
// locales share the same source keys as the main catalogue.
export function catalogName(lang: string, korean: string, fallback: string) {
  if (lang === "ko") return korean;
  if (!extended(lang)) return fallback;
  const direct = lookup(lang, korean);
  if (direct !== undefined) return direct;

  // Only built-in catalogue labels use edition + item. Both parts must exist.
  // Look up compound editions ("비 갠 뒤") before shorter prefixes.
  for (let at = korean.lastIndexOf(" "); at > 0; at = korean.lastIndexOf(" ", at - 1)) {
    const edition = lookup(lang, korean.slice(0, at));
    const item = edition && lookup(lang, korean.slice(at + 1));
    if (item) return item + " (" + edition + ")";
  }
  return fallback;
}

export function inlineText(lang: Language, ko: string, en: string, ja: string, cn: string, tw: string) {
  if (extended(lang)) return lookup(lang, ko) ?? en;
  switch (lang) {
    case "ko": return ko;
    case "en": return en;
    case "ja": return ja;
    case "zh-Hans": return cn;
    case "zh-Hant": return tw;
  }
}

// Tests switch locales synchronously. In production load only the selected
// catalogue, including in the timer, reminder and sign-in windows.
if (import.meta.env.SSR) await Promise.all(languageOptions.map(([code]) => prepareLanguage(code)));
export function mountLocalized(mount: () => void, initial: Language = language) {
  const ready = prepareLanguage(initial);
  if (ready) void ready.then(mount, mount);
  else mount();
}

export function currentLanguage() {
  return language;
}

export function setLanguage(value: unknown) {
  const next = supportedLanguage(value);
  if (typeof document !== "undefined") {
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  }
  if (language === next) return;
  language = next;
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    // The engine owns the saved setting.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useLanguage() {
  return useSyncExternalStore(subscribe, currentLanguage, currentLanguage);
}

export function locale() {
  return locales[language];
}

// Keep generated numeric spans in reading order inside RTL tooltips and accessible names.
export function isolateLtr(text: string) {
  return language === "ar" ? "\u2066" + text + "\u2069" : text;
}

const singularUnits: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  en: { "{0}학점": "1 credit", "{0}일": "1 day", "{0}개 분반": "1 section" },
  de: { "{0}일": "1 Tag", "{0}개 분반": "1 Gruppe", "{0}과목": "1 Kurs" },
  es: { "{0}학점": "1 crédito", "{0}일": "1 día", "{0}개 분반": "1 grupo", "{0}과목": "1 curso", "{0}쪽": "1 pág." },
  fr: { "{0}학점": "1 crédit", "{0}일": "1 jour", "{0}개 분반": "1 groupe", "{0}과목": "1 cours" },
  "pt-BR": { "{0}학점": "1 crédito", "{0}일": "1 dia", "{0}개 분반": "1 turma", "{0}과목": "1 disciplina", "{0}쪽": "1 pág." },
  ru: { "{0}개 분반": "1 группа", "{0}과목": "1 курс" },
  ar: { "{0}개 분반": "شعبة واحدة", "{0}과목": "مادة واحدة" },
};

export function t(key: string, values?: readonly (number | string)[]) {
  if (values && key[0] === "{" && language !== "ko") {
    const count = Number(values[0]);
    if (count === 1) {
      const singular = singularUnits[language]?.[key];
      if (typeof singular === "string") return singular;
    }
    if (language === "ar" && Number.isInteger(count) && count % 100 >= 3 && count % 100 <= 10) {
      if (key === "{0}일") return count + " أيام";
      if (key === "{0}쪽") return count + " صفحات";
    }
  }
  const message = language === "ko" ? key
    : extended(language) ? lookup(language, key) ?? key
    : translator?.(key, language) ?? key;
  return values ? message.replace(/\{(\d+)\}/g, (match, index) => String(values[Number(index)] ?? match)) : message;
}

export function semesterName(name: string): string {
  if (language === "ko" && currentDateEra() === "gregorian") return name;
  if (name.startsWith("대학원 ")) return t("대학원") + " " + semesterName(name.slice(4));
  const match = /^(\d{4})학년도 (1학기|2학기|여름 계절학기|겨울 계절학기)$/.exec(name);
  if (!match) return name;
  const month = match[2] === "1학기" ? "03" : match[2] === "2학기" ? "09" :
    match[2] === "여름 계절학기" ? "06" : "12";
  const y = yearPart(match[1] + "-" + month, locale(), t);
  if (language === "ko") return y + "학년도 " + match[2];
  if (language === "zh-Hans" || language === "zh-Hant") {
    const year = language === "zh-Hans" ? "学年" : "學年";
    return `${y} ${year} ${t(match[2])}`;
  }
  return language !== "ja" ? `${t(match[2])} ${y}` : `${y}年度 ${t(match[2])}`;
}

setLanguage(language);
