import { useSyncExternalStore } from "react";

export const languageOptions = [
  ["ko", "한국어"], ["en", "English"], ["ja", "日本語"],
  ["zh-Hans", "简体中文"], ["zh-Hant", "繁體中文"],
] as const;
export type Language = typeof languageOptions[number][0];
const storageKey = "calix-language";
const listeners = new Set<() => void>();
const locales: Record<Language, string> = {
  ko: "ko-KR", en: "en-US", ja: "ja-JP", "zh-Hans": "zh-CN", "zh-Hant": "zh-TW",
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
export function prepareLanguage(value: unknown) {
  if (supportedLanguage(value) === "ko" || translator) return;
  return loading ??= import("./translations").then(module => {
    translator = module.translate;
  }).catch(error => {
    loading = undefined;
    throw error;
  });
}

// Keep the shared component graph synchronous. Secondary windows receive the
// host's language after mounting, so prepare their catalogue up front.
if (import.meta.env.SSR) await prepareLanguage("en");
export function mountLocalized(mount: () => void, initial: Language = "en") {
  const ready = prepareLanguage(initial);
  if (ready) void ready.then(mount, mount);
  else mount();
}

export function currentLanguage() {
  return language;
}

export function setLanguage(value: unknown) {
  const next = supportedLanguage(value);
  if (typeof document !== "undefined") document.documentElement.lang = next;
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

export function t(key: string, values?: readonly (number | string)[]) {
  if (language === "en" && Number(values?.[0]) === 1) {
    if (key === "{0}학점") return "1 credit";
    if (key === "{0}일") return "1 day";
    if (key === "{0}개 분반") return "1 section";
  }
  const message = language === "ko" ? key : translator?.(key, language) ?? key;
  return values ? message.replace(/\{(\d+)\}/g, (match, index) => String(values[Number(index)] ?? match)) : message;
}

export function semesterName(name: string): string {
  if (language === "ko") return name;
  if (name.startsWith("대학원 ")) return t("대학원") + " " + semesterName(name.slice(4));
  const match = /^(\d{4})학년도 (1학기|2학기|여름 계절학기|겨울 계절학기)$/.exec(name);
  if (!match) return name;
  if (language === "zh-Hans" || language === "zh-Hant") {
    const year = language === "zh-Hans" ? "学年" : "學年";
    return `${match[1]} ${year} ${t(match[2])}`;
  }
  return language === "en" ? `${t(match[2])} ${match[1]}` : `${match[1]}年度 ${t(match[2])}`;
}

setLanguage(language);
