import { useSyncExternalStore } from "react";
import { messages } from "./messages";
import { messagesZh } from "./messagesZh";
import { academicMessages } from "./academicMessages";
import { nutritionMessages } from "./nutritionMessages";
import { researchMessages } from "./researchMessages";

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
  const chinese = language === "zh-Hans" || language === "zh-Hant";
  const catalogue = chinese ? messagesZh : messages;
  let message = key;
  if (language !== "ko") {
    const column = language === "en" || language === "zh-Hans" ? 0 : 1;
    if (Object.hasOwn(catalogue, key)) message = catalogue[key][column];
    else if (Object.hasOwn(academicMessages, key)) message = academicMessages[key][column + (chinese ? 2 : 0)];
    else if (Object.hasOwn(researchMessages, key)) message = researchMessages[key][column + (chinese ? 2 : 0)];
    else if (Object.hasOwn(nutritionMessages, key)) message = nutritionMessages[key][column + (chinese ? 2 : 0)];
  }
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
