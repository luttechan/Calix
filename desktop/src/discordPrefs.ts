import type { FocusState } from "./focusState";
import type { Language } from "./i18n";
import activity from "./discordActivity.json";

export const pictures = ["calix_logo", "clone", "gana", "lisette", "orchard"] as const;
export const messages = ["aurora", "study", "read", "clone", "gana", "lisette", "orchard"] as const;
export type Picture = typeof pictures[number];
export type Message = typeof messages[number];
export type Preference = {
  enabled: boolean;
  picture: Picture;
  message: Message | "custom";
  custom?: string;
  showTime: boolean;
  showLevel: boolean;
  showSubject: boolean;
};
type Kind = Exclude<FocusState["study_kind"], "" | undefined>;
export type Card = Pick<Preference, "picture" | "message" | "custom"> & {
  session: "focus" | "pomodoro" | null;
  language: Language;
  kind?: Kind;
  level?: number;
  since?: number;
  subject?: string;
};

export const defaults: Preference = {
  enabled: false, picture: "calix_logo", message: "aurora",
  showTime: true, showLevel: true, showSubject: false,
};

export const customByteLimit = 128;
export type CaptionProblem = "short" | "long" | "content";
const encoder = new TextEncoder();
const protectedCaptions = new Set(Object.values(activity).map(page => page.gana.toLowerCase()));
protectedCaptions.add("coding away at lutein studio ♡");

// Plain, user-written text only. No interpolation from the current task.
// Keep this in sync with Card::custom_details in the Windows sender.
export function checkCaption(raw: string) {
  const text = raw.normalize("NFC").trim().replace(/ {2,}/g, " ");
  const bytes = encoder.encode(text).length;
  let problem: CaptionProblem | undefined;
  if (bytes > customByteLimit) problem = "long";
  else if (Array.from(text).length < 2) problem = "short";
  else if (/[\p{Cc}\p{Cs}\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff@\\]|:\/\/|www\.|discord\.gg/iu.test(raw)
    || /[<>]/u.test(text.replaceAll("<3", "")) || !/[^\s\u200c\u200d\ufe0e\ufe0f]/u.test(text)
    || protectedCaptions.has(text.toLowerCase())) problem = "content";
  return {text, bytes, problem};
}

export function parsePreference(raw: string | null): Preference {
  try {
    const item = JSON.parse(raw ?? "null");
    if (typeof item?.enabled === "boolean" && pictures.includes(item.picture)) {
      const custom = item.message === "custom" && typeof item.custom === "string"
        ? checkCaption(item.custom) : null;
      if (custom ? custom.problem : !messages.includes(item.message)) return defaults;
      return {
        enabled:item.enabled, picture:item.picture, message:item.message, ...(custom ? {custom:custom.text} : {}),
        showTime: item.showTime === true, showLevel: item.showLevel === true, showSubject: item.showSubject === true,
      };
    }
  } catch { /* An unreadable preference never opts the user in. */ }
  return defaults;
}

export function visible(value: Preference, unlocked: boolean): Preference {
  if (unlocked) return value;
  return {
    ...value,
    picture: value.picture === "gana" ? "calix_logo" : value.picture,
    message: value.message === "gana" ? "aurora" : value.message,
  };
}

type Timer = Pick<FocusState, "running" | "finished" | "napping" | "phase" | "mode"
  | "anki" | "source" | "preset" | "study_subject" | "study_kind">;
type Growth = {tier: number; grape: boolean};
export function sessionFor(timer?: Timer | null): Card["session"] {
  if (!timer?.running || timer.finished || timer.napping || timer.phase !== "focus") return null;
  return timer.mode === "pomodoro" ? "pomodoro" : "focus";
}

function studyKind(timer: Timer): Kind | undefined {
  if (timer.anki) return "anki";
  switch (timer.study_kind) {
    case "exam": case "review": case "assignment": case "research":
    case "lecture": case "reading": case "anki": return timer.study_kind;
  }
  if (timer.source === "library") return "reading";
  if (timer.source === "research") return "research";
  if (timer.source === "timetable") return "lecture";
  if (timer.source === "assignment" || timer.preset === "task") return "assignment";
  return undefined;
}

function shortSubject(value?: string) {
  if (!value || /[\p{C}@\\<>|]|:\/\/|www\.|discord\.gg/iu.test(value)) return;
  const clean = value.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!clean) return;
  let result = "";
  for (const c of clean) {
    if (encoder.encode(result+c).length > 45) return result.trimEnd() + "…";
    result += c;
  }
  return result;
}

export function cardFor(pref: Preference, grant: boolean, timer: Timer | null, language: Language,
  growth?: Growth | null, since?: number, privateMode = false): Card {
  const {picture, message, custom} = visible(pref, grant);
  const card: Card = {picture, message, session: sessionFor(timer), language};
  if (message === "custom") {
    const checked = checkCaption(custom ?? "");
    if (checked.problem) card.message = "aurora";
    else card.custom = checked.text;
  }
  if (pref.showLevel && growth && Number.isInteger(growth.tier) && growth.tier >= 0
      && growth.tier + 1 < activity[language].ranks.length) {
    card.level = growth.tier === 0 && growth.grape ? 0 : growth.tier + 1;
  }
  if (card.session && timer) {
    if (pref.showTime && since && Number.isSafeInteger(since)) card.since = since;
    const kind = studyKind(timer);
    if (kind) card.kind = kind;
    // Never send activity, source_id, session_id, a title or a pasted note.
    if (pref.showSubject && !privateMode && kind !== "anki" && kind !== "reading") {
      const subject = shortSubject(timer.study_subject);
      if (subject) card.subject = subject;
    }
  }
  return card;
}

export function statusLine(card: Card) {
  const copy = activity[card.language];
  const label = card.session && copy[card.kind ?? card.session];
  const rank = card.level !== undefined && "Lv. " + Math.max(1,card.level) + " " + copy.ranks[card.level];
  return [[card.subject,label].filter(Boolean).join(" / "), rank].filter(Boolean).join("  |  ");
}
