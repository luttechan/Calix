import { createContext, useContext } from "react";
import { t } from "./i18n";

export const OmniumRealm = createContext(false);

const stageLabels = new Map([
  ["별빛 과수원", "창세의 성역"],
  ["별빛 과수원 최대화", "창세의 성역 최대화"],
  ["소꿉집", "영겁의 서고"],
  ["소꿉집으로", "영겁의 서고로"],
  ["과수원으로", "창세의 성역으로"],
]);

export function realmLabel(label: string, active: boolean) {
  return t(active ? stageLabels.get(label) ?? label : label);
}

export function useRealmLabel() {
  const active = useContext(OmniumRealm);
  return (label: string) => realmLabel(label, active);
}
