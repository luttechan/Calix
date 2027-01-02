import type { Language } from "./i18n";

const koreanNames: Record<Language, string> = {
  ko: "한국어", en: "영어", ja: "일본어", "zh-Hans": "중국어(간체)", "zh-Hant": "중국어(번체)",
  de: "독일어", es: "스페인어", fr: "프랑스어", "pt-BR": "브라질 포르투갈어",
  vi: "베트남어", ru: "러시아어", ar: "아랍어",
};

const prompts: Record<Language, [string, string]> = {
  ko: ["언어를 {}로 바꿀까요?", "변경"],
  en: ["Switch to {}?", "Switch"],
  ja: ["表示言語を{}に変更しますか？", "変更"],
  "zh-Hans": ["将语言切换为{}吗？", "切换"],
  "zh-Hant": ["要將語言切換為{}嗎？", "切換"],
  de: ["Sprache auf {} umstellen?", "Umstellen"],
  es: ["¿Cambiar el idioma a {}?", "Cambiar"],
  fr: ["Changer de langue pour passer à « {} » ?", "Changer"],
  "pt-BR": ["Mudar o idioma para {}?", "Mudar"],
  vi: ["Đổi ngôn ngữ sang {}?", "Đổi"],
  ru: ["Сменить язык на «{}»?", "Сменить"],
  ar: ["هل تريد تغيير اللغة إلى {}؟", "تغيير"],
};

export function languageConfirmation(from: Language, to: Language, autonym: string) {
  const [question, confirm] = prompts[from];
  let name = autonym;
  if (from === "ko") name = koreanNames[to];
  else {
    try {
      name = new Intl.DisplayNames([from], { type: "language", fallback: "none" }).of(to) ?? autonym;
    } catch { /* A reduced WebView locale can still display the autonym. */ }
    if (from === "ar" || to === "ar") name = "⁨" + name + "⁩";
  }
  return { title: question.replace("{}", name), confirm };
}
