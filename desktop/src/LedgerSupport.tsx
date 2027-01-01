import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { t } from "./i18n";
import { Choices } from "./WorkPayTerms";
import { Jump } from "./LedgerUI";
import { Source, type SourceId } from "./LedgerSource";
import { ledgerTabs, type LedgerTab } from "./ledgerMenu";

const groupNames = {
  all: "전체",
  college: "장학금과 학자금",
  home: "생활과 주거",
  finance: "저축과 금융",
  work: "근로와 세금",
};
type Group = keyof typeof groupNames;
type Policy = [Exclude<Group, "all">, string, string, SourceId, LedgerTab];
export const policies: Policy[] = [
  [
    "college",
    "국가장학금 Ⅰ유형",
    "2027년 1학기 1차 신청은 1월 7일 18시, 서류 제출과 가구원 동의는 1월 14일 18시 마감입니다.",
    "national",
    "awards",
  ],
  [
    "college",
    "국가장학금 Ⅱ유형",
    "대학별로 자체 선발합니다. 해당 학기 참여 대학과 교내 공지를 확인하세요.",
    "national2",
    "awards",
  ],
  [
    "college",
    "다자녀 국가장학금",
    "지원 한도는 자녀 수와 출생 순서, 학자금 지원구간에 따라 다릅니다.",
    "family",
    "awards",
  ],
  [
    "college",
    "국가근로장학금",
    "2026년 교내 시급 10,320원, 교외 12,790원. 대학별 선발과 인정 시간, 예외 기준을 따릅니다.",
    "studentWork",
    "workPay",
  ],
  [
    "college",
    "교내외 장학금",
    "부산외국어대학교 성적 장학금, 생활비 지원, 외부 재단 장학 공고",
    "bufs",
    "awards",
  ],
  [
    "college",
    "인문100년장학금",
    "2026년 공고 기준 국내 4년제 대학 인문사회계열 1학년과 3학년 대상. 유형에 따라 등록금과 생활비를 지원합니다.",
    "humanities",
    "awards",
  ],
  [
    "college",
    "지역인재장학금",
    "비수도권 고교 및 대학 이력, 참여 대학과 신입생 선발 기준을 확인하세요. 계속 지원은 별도 심사합니다.",
    "regional",
    "awards",
  ],
  [
    "college",
    "대통령과학장학금",
    "자연과학 및 공학계열 대상. 2026년 선발 기준 국내 1학년과 3학년, 해외 1학년 전형이 있습니다.",
    "science",
    "awards",
  ],
  [
    "college",
    "국가우수장학금 이공계",
    "국내 4년제 자연과학 및 공학계열 대학 추천 전형. 신입생과 3학년 대상 유형을 구분합니다.",
    "stem",
    "awards",
  ],
  [
    "college",
    "예술체육비전장학금",
    "국내 4년제 예체능계열 대상. 전공별 실적과 대학 선발 절차는 공고에서 확인하세요.",
    "art",
    "awards",
  ],
  [
    "college",
    "희망사다리 Ⅰ유형",
    "중소기업과 중견기업 취업이나 창업을 준비하는 학생 대상. 졸업 후 의무종사와 반환 조건이 있습니다.",
    "ladder",
    "awards",
  ],
  [
    "college",
    "희망사다리 Ⅱ유형",
    "고졸 후학습자 장학금. 최종 학력, 재직 기간, 기업 유형과 직전 학기 성적을 심사합니다.",
    "returning",
    "awards",
  ],
  [
    "college",
    "대학생 청소년교육지원장학금",
    "초중고 학생 교육 지원 활동. 연간 최소 활동 시간과 근로장학 중복 참여 제한이 있습니다.",
    "mentor",
    "awards",
  ],
  [
    "college",
    "학자금 중복지원",
    "동일 학기의 등록금성 장학금과 등록금 대출이 등록금을 초과하는지 대조합니다. 예외는 재단 기준을 따릅니다.",
    "duplicate",
    "awards",
  ],
  [
    "college",
    "일반 상환 학자금대출",
    "거치 기간과 상환 기간을 정해 분할 상환합니다. 2026년 2학기 고정금리는 연 1.7%입니다.",
    "tuition",
    "loans",
  ],
  [
    "college",
    "취업 후 상환 학자금대출",
    "소득에 따라 의무 상환이 시작됩니다. 자발적 상환과 의무 상환의 조건을 구분하세요.",
    "incomeLoan",
    "loans",
  ],
  [
    "college",
    "부산시 학자금대출 이자 지원",
    "2026년 공고의 거주지, 재학 및 졸업 요건과 대상 대출 기간을 확인하세요.",
    "loanAid",
    "loans",
  ],
  [
    "home",
    "주거안정장학금",
    "원거리 진학 등 요건에 맞는 대학생의 실제 주거비를 월 20만 원 한도에서 지원합니다.",
    "residence",
    "awards",
  ],
  [
    "home",
    "청년전용 버팀목전세자금",
    "무주택, 소득과 자산, 임차보증금과 대상 주택 조건을 확인하세요.",
    "housingLoan",
    "loans",
  ],
  [
    "home",
    "청년 주택드림 청약통장",
    "납입 인정, 우대금리, 비과세와 소득공제는 각각 대상과 기간이 다릅니다.",
    "home",
    "savings",
  ],
  [
    "finance",
    "청년미래적금",
    "2026년 기준 월 최대 50만 원, 만기 3년. 일반형 6%, 우대형 12%의 정부 기여금은 요건 충족 시 적용합니다.",
    "future",
    "savings",
  ],
  [
    "finance",
    "부산청년 기쁨두배통장",
    "2026년 공고 기준 월 10만 원을 24개월 또는 36개월 저축하고 조건을 충족하면 부산시가 같은 금액을 지원합니다.",
    "busan",
    "savings",
  ],
  [
    "finance",
    "햇살론유스",
    "대학생, 미취업 청년 등을 위한 보증부 대출. 자금 용도에 따라 한도와 서류가 달라집니다.",
    "youthLoan",
    "loans",
  ],
  [
    "finance",
    "예금자보호",
    "보호 대상 상품은 원금과 소정 이자를 합산해 1인당 금융회사별 1억 원 한도를 적용합니다.",
    "protection",
    "savings",
  ],
  [
    "work",
    "최저임금",
    "근무일 기준 고시 시급을 적용합니다. 미고시 연도는 시급을 직접 입력합니다.",
    "minimum",
    "workPay",
  ],
  [
    "work",
    "주휴수당",
    "4주 평균 주 소정근로시간과 소정근로일 개근, 근로관계 유지 여부가 기준입니다.",
    "holiday",
    "workPay",
  ],
  [
    "work",
    "연장근로",
    "가산 조건은 근무 시간과 사업장 규모, 근로계약에 따라 다릅니다. 연장 구간과 배율은 수정할 수 있습니다.",
    "extra",
    "workPay",
  ],
  [
    "work",
    "퇴직급여",
    "계속근로 1년과 4주 평균 주 소정근로 15시간 요건, 평균임금에서 제외할 기간을 확인하세요.",
    "eligible",
    "taxes",
  ],
  ["work", "근로장려금", "가구 구성과 소득과 재산 요건, 정기 및 반기 신청 대상을 확인하세요.", "eic", "taxes"],
  [
    "work",
    "교육비 세액공제",
    "근로자 본인과 기본공제 대상 대학생의 공제 한도가 다릅니다. 공제 대상 교육비의 15%를 계산합니다.",
    "salary",
    "taxes",
  ],
  [
    "work",
    "인적용역 원천징수",
    "사업소득세 3%와 개인지방소득세 0.3%를 먼저 낸 경우 종합소득세 정산 때 반영합니다.",
    "withhold",
    "taxes",
  ],
  [
    "work",
    "종합소득세 신고",
    "일반적인 신고 기간은 소득이 발생한 다음 해 5월입니다. 신고 예외와 기한 연장 여부를 확인하세요.",
    "filing",
    "taxes",
  ],
  [
    "work",
    "부가가치세",
    "일반과세 매출의 공급가액과 부가세를 구분합니다. 면세, 영세율, 간이과세는 별도입니다.",
    "vat",
    "taxes",
  ],
];
const tags: Partial<Record<SourceId, string>> = {
  national: "국장 1유형 학비 등록금",
  national2: "국장 2유형 학비 등록금",
  family: "국장 셋째 학비 등록금",
  studentWork: "국근 교내알바 교외알바 근로장학 시급",
  bufs: "부산외대 BUFS 교내장학 교외장학",
  tuition: "등록금 학비 생활비 대출",
  incomeLoan: "든든학자금 학비 대출",
  loanAid: "이자환급",
  residence: "월세 기숙사 관리비 자취",
  housingLoan: "월세 보증금 자취",
  home: "주택청약",
  future: "매칭 정부기여금",
  busan: "부기통장 매칭저축 두배 적금",
  youthLoan: "생활비",
  minimum: "알바 아르바이트 최저시급",
  holiday: "알바 아르바이트 주휴",
  extra: "알바 아르바이트 초과근무 연장근무",
  eligible: "퇴직금 알바",
  salary: "학비 등록금 연말정산",
  withhold: "3.3% 프리랜서 알바",
  filing: "종소세 5월 프리랜서",
  vat: "부가세",
};
const normalize = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·-]/g, "")
    .replace(/ii유형/g, "2유형")
    .replace(/i유형/g, "1유형");
const searchText = policies.map(([, title, body, id]) =>
  normalize(title + " " + body + " " + (tags[id] ?? "")),
);
export type AwardPreset = { source: SourceId; title: string };
export function Support({ startAward }: { startAward: (preset: AwardPreset) => void }) {
  const [selected, set] = useState<Group>("all");
  const [q, search] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  function clearFilters() {
    search("");
    set("all");
    searchInput.current?.focus();
  }
  const terms = q.trim().split(/\s+/).map(normalize);
  const filtered = policies.filter(
    ([group], index) =>
      (selected === "all" || selected === group) && terms.every((part) => searchText[index].includes(part)),
  );
  return (
    <>
      <div className="wp-top">
        <Choices
          label="지원 분야"
          value={selected}
          choose={set}
          items={Object.entries(groupNames) as [Group, string][]}
        />
        <label className="lg-policy-search">
          <Search size={15} />
          <input
            ref={searchInput} type="search"
            value={q}
            aria-label={t("지원제도 검색")}
            onChange={(e) => search(e.target.value)}
            placeholder={t("제도명 또는 키워드")}
          />
        </label>
      </div>
      <div className="wp-inline">
        <small>{t("국내 제도 (2026. 12. 31. 기준)")}</small>
        <div className="lg-wrap">
          <small role="status" aria-atomic="true">
            {filtered.length ? <bdi dir="ltr">{filtered.length} / {policies.length}</bdi> : t("검색 결과 없음")}
          </small>
          <button type="button" disabled={selected === "all" && !q.trim()} className="text-button" onClick={clearFilters}>
            {t("필터 초기화")}
          </button>
        </div>
      </div>
      <div className="lg-policies">
        {filtered.map(([group, title, body, id, tab]) => {
          const Icon = ledgerTabs[tab][1];
          return (
            <article key={id} className="glass lg-panel lg-policy">
              <span className="lg-wrap">
                <Icon size={15} />
                {t(groupNames[group])}
              </span>
              <h2>{t(title)}</h2>
              <p>{t(body)}</p>
              <div className="wp-inline">
                <Source id={id} />
                {(tab === "awards" && id !== "duplicate") || id === "studentWork" ? (
                  <button
                    type="button"
                    className="text-button lg-jump"
                    onClick={() => startAward({ source: id, title })}
                  >
                    {t("장학금 기록")}
                  </button>
                ) : (
                  <Jump label={ledgerTabs[tab][0]} tab={tab} />
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
