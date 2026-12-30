import type { Labels } from "./labels";

const dictionaries: Partial<Record<string, () => Promise<{ default: Labels }>>> = {
  "de": () => import("./messagesDe"),
  "es": () => import("./messagesEs"),
  "fr": () => import("./messagesFr"),
  "pt-BR": () => import("./messagesPt"),
  "vi": () => import("./messagesVi"),
  "ru": () => import("./messagesRu"),
  "ar": () => import("./messagesAr"),
};

const original: Labels = {};

export async function scholarMessages(language: string): Promise<Labels> {
  const get = Object.hasOwn(dictionaries, language) && dictionaries[language];
  return get ? (await get()).default : original;
}
