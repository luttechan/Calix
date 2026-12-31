import {
  BookOpenCheck,
  BriefcaseBusiness,
  Calculator,
  CreditCard,
  HandCoins,
  Landmark,
  LayoutDashboard,
  ListFilter,
  PiggyBank,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const ledgerIcon = Wallet;
export const ledgerTabs = {
  overview: ["한눈에", LayoutDashboard, "자산 예산 잔액 가계부"],
  entries: ["수입과 지출", ListFilter, "거래 용돈 생활비 이체 정기 결제 구독 수입 지출 예산"],
  workPay: [
    "아르바이트 도우미",
    BriefcaseBusiness,
    "알바 급여 계산기 일급 월급 시급 주급 주휴 근로장학 최저임금 최저시급 연장근무 대타",
  ],
  awards: [
    "장학금",
    BookOpenCheck,
    "장학 재단 등록금 국가장학금 생활비 교내 교외 학비 한국장학재단 국장 국가근로 근로장학 주거안정장학금 다자녀",
  ],
  accounts: ["계좌와 카드", CreditCard, "현금 통장 카드 신용카드 체크카드 결제일"],
  loans: ["대출", Landmark, "학자금 금융 상환 부채 이자 원리금 거치"],
  savings: ["예금과 적금", PiggyBank, "저축 예금 적금 청년미래적금 만기 복리"],
  taxes: ["세금과 공제", Calculator, "소득세 세율 세금 3.3 부가세 세액 원천징수 환급 연말정산"],
  support: [
    "지원제도",
    HandCoins,
    "청년 제도 지원금 신청 장려금 주거 복지 부산 부산외대 월세 기숙사 희망사다리 햇살론 청약 지원 정책 장학금",
  ],
} as const satisfies Record<string, readonly [string, LucideIcon, string]>;
export type LedgerTab = keyof typeof ledgerTabs;
export const ledgerIds = Object.keys(ledgerTabs) as LedgerTab[];
export function ledgerTab(key: unknown): LedgerTab {
  return ledgerIds.find((id) => id === key) ?? "overview";
}
