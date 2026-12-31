import type { Page } from "./types";
import { Wallet } from "lucide-react";
import {
  Home, CalendarDays, ListTodo, LayoutGrid, ListChecks, FileText, Video, ChartNoAxesColumn, Timer, NotebookTabs, AlarmClock, Microscope, Sprout, House, Calculator, ClipboardCheck, NotebookPen, Settings, CircleUserRound, Network, BookMarked, Utensils, Layers, CalendarPlus, ChartSpline, BookOpenText, Cloud, type LucideIcon,
} from "lucide-react";

// This describes a local exercise. Targets are optional, visible landmarks
// on the real page. They are highlighted on request and are never clicked.
type Lesson = {
  menu: string;
  icon: LucideIcon;
  title: string;
  landmark: string;
  steps: readonly string[];
  result: string;
};

export const lessons = {
  "home": {
    menu:"홈", icon:Home, title:"첫 일정 만들기",
    landmark:".topbar .workspace-add",
    steps:["일정 추가를 누르세요.","일정 이름을 입력하고 추가하세요."], result:"오늘 일정에 추가했습니다.",
  },
  "calendar": {
    menu:"달력", icon:CalendarDays, title:"날짜별 일정 보기",
    landmark:".calendar-panel .day-cell, .calendar-toolbar",
    steps:["표시가 있는 날짜를 고르세요.","일정을 열어 마감 시각을 확인하세요."], result:"마감 시각은 오후 6시입니다.",
  },
  "deadlines": {
    menu:"마감 보드", icon:ListTodo, title:"급한 과제 찾기",
    landmark:".deadline-kinds",
    steps:["유형에서 과제를 고르세요.","마감이 가장 가까운 과제를 여세요."], result:"가장 먼저 제출할 과제를 찾았습니다.",
  },
  "timetable": {
    menu:"시간표", icon:LayoutGrid, title:"시간표에 수업 넣기",
    landmark:".session-create",
    steps:["수업 추가를 누르세요.","비어 있는 교시를 고르세요."], result:"시간표에 수업을 넣었습니다.",
  },
  "checklist": {
    menu:"체크리스트", icon:ListChecks, title:"할 일 완료하기",
    landmark:"main[data-page=checklist] .page-heading-actions .primary",
    steps:["할 일 추가를 누르세요.","할 일을 입력하고 추가하세요.","할 일 앞의 칸을 누르세요."], result:"할 일 한 개를 마쳤습니다.",
  },
  "assignments": {
    menu:"과제", icon:FileText, title:"과제에 메모 남기기",
    landmark:".event-view-toolbar select,.event-list-search",
    steps:["통사론을 고르세요.","발표 과제를 여세요.","메모를 적고 저장하세요."], result:"과제에 메모를 저장했습니다.",
  },
  "videos": {
    menu:"영상", icon:Video, title:"덜 본 강의 찾기",
    landmark:".event-status-filters",
    steps:["미완료만 표시하세요.","남은 영상을 여세요."], result:"이어서 볼 강의를 찾았습니다.",
  },
  "courses": {
    menu:"과목별 현황", icon:ChartNoAxesColumn, title:"과목별 진도 확인",
    landmark:".overview-card,.overview-tools",
    steps:["미완료가 있는 과목만 표시하세요.","남은 일정 목록을 펼치세요."], result:"과제 한 건과 영상 한 편이 남았습니다.",
  },
  "study": {
    menu:"학습", icon:Timer, title:"집중 타이머 쓰기",
    landmark:".study-presets,.study-timer-buttons",
    steps:["개인 학습을 고르세요.","집중을 시작하세요.","타이머를 일시정지하세요."], result:"일시정지한 타이머는 이어서 쓸 수 있습니다.",
  },
  "planner": {
    menu:"플래너", icon:NotebookTabs, title:"공부 계획 세우기",
    landmark:".plan-tabs",
    steps:["공부 계획을 여세요.","공부할 일과 시작 시각을 정하세요."], result:"오늘의 계획을 세웠습니다.",
  },
  "practice": {
    menu:"실전 모의고사", icon:AlarmClock, title:"시험 시간 맞추기",
    landmark:".exam-library,.exam-tabs",
    steps:["연습할 시험을 고르세요.","쉬는 시간을 정하고 저장하세요."], result:"두 교시 사이에 쉬는 시간을 넣었습니다.",
  },
  "research": {
    menu:"연구실", icon:Microscope, title:"논문 서재 정리",
    landmark:".lab-paper-actions,.lab-tabs",
    steps:["논문 한 편을 고르세요.","별을 눌러 즐겨찾기에 넣으세요."], result:"즐겨찾기에서 논문을 다시 찾을 수 있습니다.",
  },
  "orchard": {
    menu:"별빛 과수원", icon:Sprout, title:"과일 돌보기",
    landmark:".hud-switch,.orchard-field-toolbar",
    steps:["돌보기를 여세요.","물을 주세요."], result:"오늘의 물 주기를 마쳤습니다.",
  },
  "orchard-home": {
    menu:"소꿉집", icon:House, title:"방 조명 바꾸기",
    landmark:".studio-light,.home-room-tabs",
    steps:["노을을 고르세요.","밤 조명으로 바꿔 보세요."], result:"창밖이 밤으로 바뀌었습니다.",
  },
  "grades": {
    menu:"학점", icon:Calculator, title:"평점 계산하기",
    landmark:".grade-toolbar-actions,.grades-toolbar",
    steps:["과목 추가를 누르세요.","3학점 과목의 성적을 정하고 저장하세요."], result:"두 과목의 평점평균을 계산했습니다.",
  },
  "attendance": {
    menu:"출결", icon:ClipboardCheck, title:"결석한 수업 찾기",
    landmark:".attendance-summary,.learning-toolbar",
    steps:["결석을 고르세요.","결석한 수업을 여세요."], result:"해당 수업의 날짜를 확인했습니다.",
  },
  ledger: {
    menu:"가계부", icon:Wallet, title:"퇴근과 연장근무 기록",
    landmark:".ledger-tabs [data-tab=workPay]",
    steps:["아르바이트 도우미를 여세요.","근무 완료를 누르세요.","한 시간 연장했어요. ‘예’를 고르세요."],
    result:"시급 12,000원에 1.5배를 적용해 연장 수당 18,000원을 더했습니다.",
  },
  "diary": {
    menu:"일기장", icon:NotebookPen, title:"일기 한 줄 쓰기",
    landmark:"main[data-page=diary] .page-heading-actions .primary,.journal-meta",
    steps:["새 일기를 누르세요.","오늘을 한 줄로 적고 저장하세요."], result:"목록에 새 일기가 생겼습니다.",
  },
  "settings": {
    menu:"설정", icon:Settings, title:"한 주의 시작 바꾸기",
    landmark:".settings-categories",
    steps:["일정 설정을 여세요.","일요일부터 보도록 바꾸세요."], result:"첫 칸이 일요일로 바뀌었습니다.",
  },
  "my-page": {
    menu:"마이페이지", icon:CircleUserRound, title:"닉네임 바꾸기",
    landmark:".my-page-edit",
    steps:["프로필 편집을 누르세요.","새 닉네임을 입력하고 저장하세요."], result:"홈 인사말을 확인하세요.",
  },
  "notes": {
    menu:"연결 노트", icon:Network, title:"노트끼리 연결하기",
    landmark:".lab-tabs",
    steps:["연결할 노트를 고르세요.","괄호 안의 제목을 눌러 이동하세요."], result:"연결한 노트가 열렸습니다.",
  },
  "books": {
    menu:"내 서재", icon:BookMarked, title:"읽던 쪽 기록하기",
    landmark:".plan-tabs",
    steps:["읽고 있는 책을 여세요.","읽은 쪽수를 입력하고 저장하세요."], result:"독서 진도를 기록했습니다.",
  },
  "meal": {
    menu:"식단", icon:Utensils, title:"끼니 기록하기",
    landmark:".plan-tabs",
    steps:["끼니를 고르세요.","사과의 무게를 입력하고 추가하세요."], result:"해당 끼니에 음식을 추가했습니다.",
  },
  "anki": {
    menu:"Anki", icon:Layers, title:"오늘 복습량 확인",
    landmark:".plan-tabs",
    steps:["복습할 덱을 고르세요.","내일의 복습량을 확인하세요."], result:"오늘 남은 분량과 내일 분량을 비교하세요.",
  },
  "enroll": {
    menu:"수강신청 계획표", icon:CalendarPlus, title:"시간 중복 피하기",
    landmark:".ep-entry",
    steps:["희망 과목을 추가하세요.","기존 수업과 겹치지 않는 분반을 고르세요."], result:"두 수업의 시간이 겹치지 않습니다.",
  },
  "scholar": {
    menu:"Calix Scholar", icon:ChartSpline, title:"함수 그리기",
    landmark:".scholar-open",
    steps:["그래프에 표시할 함수를 고르세요.","계수 슬라이더를 움직이세요."], result:"계수에 따라 그래프가 바뀝니다.",
  },
  "reader": {
    menu:"Calix Interpreter", icon:BookOpenText, title:"본문에 표시하기",
    landmark:".lab-paper-actions",
    steps:["강조할 구절을 선택하세요.","형광펜 색을 고르세요."], result:"표시한 구절을 주석 목록에서 찾을 수 있습니다.",
  },
  "cloud": {
    menu:"CalixCloud", icon:Cloud, title:"두 기기의 기록 비교",
    landmark:".topbar .cloud-shortcut",
    steps:["두 기기의 일정을 비교하세요.","동기화 결과를 확인하세요."], result:"겹치는 일정은 한 번만 표시합니다.",
  },
} as const satisfies Record<Page,Lesson> & Record<string,Lesson>;

export type LessonId=keyof typeof lessons;
export const sections:readonly {name:string; entries:readonly LessonId[]}[]=[
  {name:"일정",entries:["home","calendar","deadlines","timetable","checklist","enroll"]},
  {name:"학습",entries:["assignments","videos","courses","study","planner","practice","research"]},
  {name:"플래너",entries:["books","meal","anki"]},
  {name:"연구 도구",entries:["notes","scholar","reader"]},
  {name:"별빛 과수원",entries:["orchard","orchard-home"]},
  {name:"기록",entries:["grades","attendance","diary","ledger"]},
  {name:"설정",entries:["settings","my-page","cloud"]},
];
export const lessonOrder=sections.flatMap(s=>s.entries);
