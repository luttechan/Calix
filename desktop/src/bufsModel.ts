// BUFS 2026-2 학사안내 pp. 22–41, 60. A curriculum year can differ from
// the admission cohort. Never apply another student's report as a preset.
export const years = Array.from({ length: 11 }, (_, i) => 2016 + i);
export const fields = {
  total: "총학점",
  general: "교양 합계",
  experience: "인성체험교양",
  chapel: "채플",
  growth: "자기계발",
  psc: "신입생 PSC 세미나",
  civic: "세계시민",
  leader: "리더십과 기업가정신",
  service: "사회봉사",
  basic: "기초교양",
  writing: "글쓰기",
  reading: "독서와 토론",
  digital: "AI 및 IT 활용",
  balance: "인성체험 및 균형교양",
  global: "글로벌소통역량",
  career: "진로탐색",
  explore: "전공탐색",
  job: "취업커뮤니티",
  major: "제1전공 합계",
  elective: "전공선택",
  core: "전공기본",
  advanced: "전공심화",
  teaching: "교직전공",
  second: "제2전공 합계",
  minor: "부전공",
  minor2: "부전공 2",
  double: "복수전공",
  double2: "복수전공 2",
  design: "학생설계전공",
  micro: "마이크로전공",
  free: "자유선택",
  transfer: "인정학점",
};
export const checks = {
  primary: "주전공 졸업시험",
  double: "복수전공 졸업시험",
  linked: "연계전공 졸업시험",
  design: "학생설계전공 졸업시험",
  startup: "기업가정신",
  service: "사회봉사 인증",
  points: "비교과 지수 40점",
  language: "어학 졸업인증",
  returning: "복학 / 재입학 적용 연도 확인",
  exempt: "제2전공 면제 승인",
  term: "등록 학기 충족",
  credit: "인정학점 확인",
};
export const types = {
  standard: "일반",
  foreign: "외국인 유학생",
  transfer: "3학년 편입",
  fourth: "4학년 편입",
  overseas: "외국인 편입",
  adult: "성인학습자 지정 과정",
};
export const paths = {
  single: "단일전공",
  minor: "부전공",
  double: "복수전공",
  fusion: "융합전공",
  micro: "마이크로전공",
  exempt: "제2전공 면제",
};
export const bonuses = {
  normal: "일반",
  ocu: "OCU",
  service: "사회봉사 / 서비스러닝",
  counsel: "진로탐색 / 진로설정 / 취업커뮤니티",
  intern: "진로탐색학기제",
};
export const limits = {
  normal: "일반",
  linked: "학석사 연계 6~7학기",
  teaching: "교직 복수전공",
  rotc: "학군사관후보생",
  dual: "지정 복수학위 27학점",
  gle: "GLE 평점 3.5 이상",
};
export type AreaKey = keyof typeof fields;
export type Check = keyof typeof checks;
export type Measure = [number | null, number, number | null];
export type Report = {
  term: string;
  cells: Partial<Record<AreaKey, Measure>>;
  flags: Partial<Record<Check, boolean>>;
  // Only current ungraded course codes are needed for double-count prevention.
  pending: string[];
  pendingCredits: number;
  unclassified: boolean;
};
export const priorGrades = [
  "",
  "A+",
  "A",
  "B+",
  "B",
  "C+",
  "C",
  "D+",
  "D",
  "F",
  "P",
  "NP",
];
export type SchoolCourse = {
  area: AreaKey;
  bonus: keyof typeof bonuses;
  prior: string;
  included: boolean;
};
export type Policy = {
  cohort: number;
  basis: number;
  kind: keyof typeof types;
  major: string;
  need: number | null;
  path: keyof typeof paths;
  mode: "rules" | "pdf";
  enabled: boolean;
  reports: Partial<Record<number, Report>>;
  scores: Partial<Record<AreaKey, number>>;
  status: Partial<Record<Check, "yes" | "no" | "exempt">>;
  quota: keyof typeof limits;
  previous: number | null;
  gpa: number | null;
  carry: boolean;
  caution: boolean;
  special: number | null;
  seasonal: number;
  repeated: number;
  ocu: number;
};
export function newPolicy(cohort: number): Policy {
  return {
    cohort,
    basis: cohort,
    kind: "standard",
    major: "",
    need: null,
    path: cohort <= 2021 ? "single" : "double",
    mode: "rules",
    enabled: true,
    reports: {},
    scores: {},
    status: {},
    quota: "normal",
    previous: null,
    gpa: null,
    carry: false,
    caution: false,
    special: null,
    seasonal: 0,
    repeated: 0,
    ocu: 0,
  };
}
export function fieldName(key: AreaKey, year: number) {
  if (key === "global" && year <= 2022) return "글로벌소통역량 (기초교양)";
  if (year >= 2017 && year <= 2020) {
    if (key === "basic") return "아르케기초";
    if (key === "balance") return "아르케 / 프라그마교양";
  }
  if (year < 2024 && key === "major") return "주전공 합계";
  if (year < 2024 && key === "second") return "다전공 합계";
  return fields[key];
}
export const majors: Record<string, number> = Object.fromEntries(
  [
    [
      30,
      "프랑스어 중국어 중국지역통상 태국어 인도네시아/말레이시아 미얀마어 인도어 터키어 외교 글로벌문화비즈니스 경제금융 국제비서사무 국제사무 글로벌창업융합 빅데이터 스마트융합보안 스마트에너지/환경",
    ],
    [
      36,
      "영어 영어통번역 독일어 스페인어 포르투갈(브라질)어 이탈리아어 러시아어 유럽지역통상 한일문화콘텐츠 비즈니스일본어 일본IT 상담심리 국제개발협력 사이버경찰 국제마케팅 국제무역 국제문화관광 호텔/컨벤션 영상콘텐츠융합 글로벌웹툰콘텐츠 컴퓨터공학 소프트웨어 전자/인공지능융합",
    ],
    [
      42,
      "베트남어 아랍 사회복지 한국어교육 경찰행정 사회체육 스포츠재활 경영 회계 항공서비스 K문화교육",
    ],
  ].flatMap(([n, s]) =>
    String(s)
      .split(" ")
      .map((name) => [name + "전공", Number(n)]),
  ),
);
Object.assign(majors, {
  "Global Studies": 30,
  시민영어교육학과: 30,
  "사회복지/평생교육트랙": 30,
  운동건강관리트랙: 30,
});
export function majorPoints(p: Policy) {
  if (p.major === "Global Studies" && p.kind === "foreign") return 72;
  return Object.hasOwn(majors, p.major) ? majors[p.major] : p.need;
}
export const isTransfer = (p: Policy) =>
  ["transfer", "fourth", "overseas"].includes(p.kind);
export function pathChoices(p: Policy): Policy["path"][] {
  const y = p.cohort;
  const a: Policy["path"][] = [];
  if (p.kind === "adult") return ["single", "double", "micro"];
  if (isTransfer(p) || y <= 2021 || p.kind === "foreign") a.push("single");
  if (y <= 2023) a.push("minor");
  a.push("double", "fusion");
  a.push("micro");
  if (!isTransfer(p) && y >= 2022 && p.kind === "standard") a.push("exempt");
  return a;
}
export const dualPoints = (y: number) =>
  y === 2016 ? 36 : y <= 2021 ? 33 : y === 2023 ? 27 : 30;
export const minorPoints = (y: number) =>
  y === 2016 ? 21 : y === 2022 ? 15 : 18;
export const legacySources: Record<string, string> = {
  handbook: "2026-2 학사안내",
  bylaws: "학칙",
  program: "교과과정 적용",
  registration: "수강신청규정",
  exams: "성적 규정",
  minors: "제2전공",
  summer: "계절학기",
  transfers: "편입학점",
  early: "조기졸업",
  season: "동계 계절학기",
  classes: "이수구분 변경",
};
export type Goal = { key: AreaKey; target: number | null };
export function catalogue(p: Policy, term: string) {
  const { basis: y, cohort: c, kind } = p,
    transfer = isTransfer(p),
    international = kind === "foreign",
    adult = kind === "adult";
  const future = Number(term.match(/(\d{4})학년도/)?.[1]) >= 2027;
  const goals: Goal[] = [];
  const add = (key: AreaKey, target: number | null) => {
    goals.push({ key, target });
  };
  // Article 42, supplementary provisions 2022-12-30 and 2026-10-30.
  add("total", future ? (adult ? 110 : 120) : c <= 2022 ? 130 : 120);
  if (!transfer && !adult) {
    const gs = y >= 2024 && international && p.major === "Global Studies";
    add(
      "general",
      gs ? 15 : y === 2016 ? 35 : y <= 2020 ? 43 : y <= 2022 ? 40 : 30,
    );
    if (y >= 2017) {
      if (y >= 2024) {
        add("experience", 9);
        add("chapel", 2);
        add("psc", 2);
        add("civic", 2);
        add("leader", 2);
        add("service", 1);
        add("basic", 6);
        add("writing", 2);
        add("reading", 2);
        add("digital", 2);
        if (!gs) add("balance", 15);
      } else {
        if (international) add("experience", y === 2023 ? 4 : 5);
        else {
          add("chapel", 2);
          add("service", 1);
        }
        // 대학생활과 미래설계 미이수 면제. The overall liberal arts requirement remains.
        add("basic", y === 2023 ? 8 : 14);
        add("balance", y <= 2020 ? 24 : y <= 2022 ? 21 : 18);
      }
      if (y >= 2023) add("global", 6);
      if (y >= 2024 && !international) add("career", 2);
    }
  } else if (c >= 2017 && c <= 2023 && kind !== "overseas")
    add("job", kind === "fourth" ? 0.5 : 1);
  add(
    "major",
    adult
      ? 30
      : transfer
        ? c <= 2021
          ? dualPoints(c)
          : c === 2023
            ? 27
            : 30
        : y >= 2024
          ? majorPoints(p)
          : 36,
  );
  if (p.path === "minor") add("minor", minorPoints(c));
  if (p.path === "micro") add("micro", 9);
  if (p.path === "double" || p.path === "fusion") add("double", dualPoints(c));
  return goals;
}
export function requirements(p: Policy): Check[] {
  const c = p.cohort;
  const list: Check[] = ["term"];
  if (c !== p.basis) list.push("returning");
  if (isTransfer(p)) list.push("credit");
  if (p.path === "exempt") list.push("exempt");
  if (c < 2024 || isTransfer(p)) {
    list.push("primary");
    if (["double", "fusion"].includes(p.path)) list.push("double");
  }
  if (p.kind === "standard" && c >= 2017 && c <= 2023)
    list.push("startup", "points");
  if (p.kind === "foreign" && c >= 2021) list.push("language");
  return list;
}
