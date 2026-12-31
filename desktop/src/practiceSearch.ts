import { searchText } from "./quickFind";
import { currentLanguage, t } from "./i18n";
import { categories, papers } from "./practiceCatalogue";
import type { Published } from "./practiceModel";

function normalize(s: string) {
  return searchText(s).replace(/[^\p{L}\p{N}]/gu, "");
}

const index = papers.map(p => {
  const labels = [p.family, p.option, categories[p.category], p.keywords, ...p.stages.map(x => x.name)];
  return { p, labels, source: normalize(labels.join(" ")) };
});
let localized: { language: string; terms: string[] } | undefined;

export function matches(text: string, category: string) {
  const terms = text.split(/\s+/).map(normalize).filter(Boolean);
  const language = currentLanguage();
  if (terms.length && language !== "ko" && localized?.language !== language) {
    localized = { language, terms: index.map(({ labels }) => normalize(labels.map(s => t(s)).join(" "))) };
  }
  const translated = localized?.language === language ? localized.terms : undefined;
  const groups = new Map<string, Published[]>();
  for (let i = 0; i < index.length; i++) {
    const { p, source } = index[i];
    if (category && p.category !== category) continue;
    if (terms.some(word => !source.includes(word) && !translated?.[i]?.includes(word))) continue;
    const group = groups.get(p.family);
    if (group) group.push(p);
    else groups.set(p.family, [p]);
  }
  return groups;
}
