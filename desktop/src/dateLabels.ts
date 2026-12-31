import { currentLanguage, locale, t, type Language } from "./i18n";
import type { Snapshot } from "./types";

type Dates = Pick<Snapshot, "holidays" | "personalHolidays" | "specialDates">;

function translated(name: string) {
  const suffix = " 대체 휴일";
  return name.split(" / ").map(part => part.endsWith(suffix)
    ? t("{0} 대체 휴일", [t(part.slice(0, -suffix.length))])
    : t(part)).join(" / ");
}

export function holidayLabels(dates: Dates) {
  const own = new Set(dates.personalHolidays);
  const entries = { ...dates.specialDates, ...dates.holidays };
  return Object.fromEntries(Object.entries(entries).map(([key, name]) =>
    [key, own.has(key) ? name : translated(name)]));
}

export function dayHeading(iso: string) {
  return new Intl.DateTimeFormat(locale(), { month: "long", day: "numeric" })
    .format(new Date(iso + "T12:00:00"));
}

const nickname: Record<Language, string> = {
  ko: "{닉네임}", en: "{nickname}", ja: "{ニックネーム}",
  "zh-Hans": "{昵称}", "zh-Hant": "{暱稱}",
  de: "{Spitzname}", es: "{apodo}", fr: "{pseudo}", "pt-BR": "{apelido}",
  vi: "{biệt danh}", ru: "{имя}", ar: "{اللقب}",
};

export function nicknameField() {
  return nickname[currentLanguage()];
}

// Preserve the on-disk token across language changes and sync with older clients.
export function greetingStorage(message: string) {
  return message.replaceAll(nicknameField(), nickname.ko);
}

export function greetingEditor(message: string) {
  const text = message === "{닉네임}님, 오셨군요!" ? t(message) : message;
  return text.replaceAll(nickname.ko, nicknameField());
}

export function welcomeText(message: string, name: string) {
  return greetingEditor(message).replaceAll(nicknameField(), () => name || t("나"));
}
