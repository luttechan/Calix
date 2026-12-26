import { createContext, useContext } from "react";
import { t } from "./i18n";

export const OmniumRealm = createContext(false);

const stageLabels = new Map([
  ["별빛 과수원", "창세의 성역"],
  ["별빛 과수원 최대화", "창세의 성역 최대화"],
  ["소꿉집", "영겁의 서고"],
  ["소꿉집으로", "영겁의 서고로"],
  ["과수원으로", "창세의 성역으로"],
  ["소꿉집 성장 보너스", "영겁의 서고 성장 보너스"],
  ["소꿉집 보너스 +{0}%", "영겁의 서고 보너스 +{0}%"],
  ["소꿉집 이름", "영겁의 서고 이름"],
  ["소꿉집 이름 정하기", "영겁의 서고 이름 정하기"],
  ["소꿉집 이름 변경", "영겁의 서고 이름 변경"],
  ["과수원 도움말", "창세의 성역 도움말"],
]);

export function realmLabel(label: string, active: boolean, values?: readonly (string | number)[]) {
  return t(active ? stageLabels.get(label) ?? label : label, values);
}

export function useRealmLabel() {
  const active = useContext(OmniumRealm);
  return (label: string, values?: readonly (string | number)[]) => realmLabel(label, active, values);
}
