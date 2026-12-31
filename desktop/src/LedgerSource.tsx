import { ExternalLink } from "lucide-react";
import { useCalix } from "./App";
import { rpc } from "./bridge";
import { t } from "./i18n";

export const sources = {
  bufs: "부산외대 장학공지",
  humanities: "한국장학재단",
  mentor: "한국장학재단",
  academic: "성적 및 수혜 기준",
  national2: "대학별 선발 기준",
  ladder: "재단 안내",
  regional: "신규 및 계속 지원",
  returning: "재직 요건",
  science: "재단 안내",
  stem: "대학 추천 기준",
  art: "재단 안내",
  national: "재단 공지",
  bands: "구간 개편표",
  aid26: "2026년 지원표",
  aid27: "Ⅰ유형 지원표",
  family: "다자녀 지원표",
  residence: "한국장학재단",
  duplicate: "중복지원 기준",
  studentWork: "근로장학 안내",
  rate27: "2027년 예시 단가",
  tuition: "일반 상환 기준",
  incomeLoan: "취업 후 상환 기준",
  loanAid: "부산시 공고",
  youthLoan: "서민금융진흥원",
  housingLoan: "주택도시기금",
  home: "주택도시기금",
  protection: "예금보호 기준",
  busan: "부산청년플랫폼",
  future: "금융위원회",
  eic: "근로장려금 요건",
  salary: "근로소득 안내",
  withhold: "원천징수 안내",
  income: "소득세법 제55조",
  filing: "신고 기한",
  vat: "부가가치세 안내",
  minimum: "최저임금위원회",
  holiday: "주휴수당 기준",
  extra: "연장근로 안내",
  severance: "퇴직금 산정",
  eligible: "퇴직급여 요건",
};
export type SourceId = keyof typeof sources;
export function Source({ id, label }: { id: SourceId; label?: string }) {
  const { data, notify } = useCalix();
  async function visit() {
    try {
      await rpc("ledger.source", { context: data.plannerContext, key: id });
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <button type="button" className="text-button lg-source" onClick={visit}>
      {t(label ?? sources[id])}
      <ExternalLink size={13} />
    </button>
  );
}
