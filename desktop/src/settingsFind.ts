import { Bell, CalendarDays, CalendarRange, Download, Languages, Link2, Palette, ShieldCheck,
  SlidersHorizontal, Terminal, UserRound, Sparkles } from "lucide-react";
import { t } from "./i18n";
import { quickFind, searchHints } from "./quickFind";

export const categories = [
  ["profile", "내 프로필", UserRound],
  ["appearance", "화면", Palette],
  ["general", "언어 및 달력", Languages],
  ["alarms", "알림과 소리", Bell],
  ["calendar", "일정", CalendarDays],
  ["semester", "학기", CalendarRange],
  ["menus", "메뉴 활성화", SlidersHorizontal],
  ["security", "비밀번호와 잠금", ShieldCheck],
  ["devices", "기기 연동", Link2],
  ["app", "앱 관리", Download],
  ["dev", "개발자 모드", Terminal],
  ["assistant", "어시스턴트", Sparkles],
] as const;

export const appLinks = [
  ["updates", "업데이트 확인"],
  ["backup", "개인 자료 백업"],
  ["restore", "백업 복원"],
  ["focus-study", "학습 기록"],
  ["focus-growth", "육성 기록"],
  ["credits", "앱 정보"],
] as const;

export type SettingJump = {
  category: typeof categories[number][0]; label: string;
  target?: string; alarm?: "rules" | "sound" | "boot"; keywords?: string;
};

const entries: SettingJump[] = [
  { category:"devices", label:"Discord 활동 상태 표시", target:"[data-setting=discord]", keywords:"디스코드 활동 이미지 문구 Rich Presence RPC" },
  { category:"assistant",label:"짝꿍 과일",target:"[data-setting=assistant]",keywords:"Companion 동료 클로네 짝꿍 공공장소 모드 companion partner" },
  { category: "profile", label: "프로필 사진 변경", target: ".profile-photo-editor", keywords: "프사 프로필사진 아바타 avatar" },
  { category: "profile", label: "닉네임", target: "[data-setting=nickname]", keywords: "이름 사용자명 nickname" },
  { category: "profile", label: "학과", target: ".academic-profile-fields > label", keywords: "학업 정보" },
  { category: "profile", label: "졸업 예정", target: ".academic-graduation-date", keywords: "졸업연도 졸업예정일" },
  { category: "profile", label: "홈 문구", target: "[data-setting=greeting]", keywords: "인사말" },
  { category: "appearance", label: "홈 시계", target: "[data-setting=clock]", keywords: "날짜 닉시관 공항 플립 시계 테마 아날로그 clock nixie flip" },
  { category: "appearance", label: "Calix 2.0 Beta", target: "[data-setting=lens]", keywords: "글라스 글래스 유리 베타 테마 효과 전환 모션 배경 사진 blur glass motion look テーマ ガラス 主题 主題 玻璃" },
  { category: "appearance", label: "테마 선택", target: "[data-setting=theme]", keywords: "다크모드 라이트모드 색상 dark light" },
  { category: "appearance", label: "성능 모드", target: "[data-setting=performance]", keywords: "저사양 저전력 균형 기본 메모리 3.5GB 램 성능 속도 로딩 RAM low memory balanced performance 省メモリ 低内存 低記憶體" },
  { category: "appearance", label: "글래스", target: "[data-setting=glass]", keywords: "반투명 블러" },
  { category: "appearance", label: "모션 줄이기", target: "[data-setting=motion]", keywords: "애니메이션 움직임" },
  { category: "appearance", label: "글꼴", target: "[data-setting=font]", keywords: "폰트 font" },
  { category: "general", label: "언어", target: ".language-options", keywords: "language 한국어 영어 일본어 중국어 English 日本語 中文 러시아어 베트남어 프랑스어 독일어 스페인어 포르투갈어 아랍어 Deutsch Español Français Português Brasil Tiếng Việt Русский العربية" },
  { category: "general", label: "날짜 표기", target: "[data-setting=era]", keywords: "연호" },
  { category: "alarms", label: "마감 알림", target: "[data-setting=deadline]", alarm: "rules", keywords: "기한 알람" },
  { category: "alarms", label: "알림 대상", target: "[data-setting=notify]", alarm: "rules" },
  { category: "alarms", label: "부팅음", target: "[data-setting=startup-sound]", alarm: "boot", keywords: "시작 시작음 시작 소리 음량 무음 효과음 부팅 시작 사운드 startup boot chime login 開始音 起動音 启动声 啟動聲" },
  { category: "alarms", label: "알림 소리", target: ".alarm-sound-header", alarm: "sound", keywords: "알림음 알람 벨소리" },
  { category: "alarms", label: "음량", target: ".alarm-volume", alarm: "sound", keywords: "볼륨" },
  { category: "alarms", label: "동기화 완료음", target: "[data-setting=sync-sound]", alarm: "sound" },
  { category:"calendar", label:"주 시작 요일", target:"[data-setting=week-start] button[aria-pressed=true]", keywords:"일요일 월요일 달력 설정 일월화 월화수 Sunday Monday week" },
  { category: "calendar", label: "내 일정 카테고리", target: "[data-setting=event-type]" },
  { category: "calendar", label: "공휴일 등록", target: "[data-setting=holiday]", keywords: "휴일" },
  { category: "calendar", label: "특수 일정 등록", target: "[data-setting=special]" },
  { category: "menus", label: "출결", target: "[data-setting=attendance_visible]", keywords: "출석 메뉴 표시" },
  { category: "menus", label: "출결 동기화", target: "[data-setting=attendance_sync]" },
  { category: "app", label: "자동 저장 주기", target: ".settings-autosave", keywords: "자동저장 간격 autosave" },
  { category: "app", label: "Anki 동기화", target: "[data-setting=anki]", keywords: "안키 AnkiConnect 설치 덱 복습 자동 기록 학습 시간 타이머" },
  { category: "app", label: "처음 여는 메뉴에 안내 표시", target: "[data-setting=menu-guide]", keywords: "도움말 메뉴 안내 건너뛰기 다시 보기 화살표 F1" },
  { category: "app", label: "버그 제보", target: "[data-setting=report-bug]", keywords: "오류 신고 문의 기술 지원 고객지원 bug report" },
  { category: "app", label: "사용 설명서", target: "[data-setting=guide]", keywords: "도움말 매뉴얼 가이드" },
  { category: "app", label: "재시작", target: "[data-setting=restart]", keywords: "다시 시작" },
  ...appLinks.map(([mode, label]) => ({ category: "app" as const, label, target: "[data-setting=" + mode + "]",
    keywords: mode === "credits" ? "저작권 크레딧 버전" : mode === "restore" ? "복구" : "" })),
];

const aliases: Partial<Record<SettingJump["category"], string>> = {
  general: "일반 설정 General 一般 常规 常規",
  security: "보안 암호 자동잠금 잠금시간 PIN", devices: "Calix Account 계정 가입 로그인 클라우드 동기화 업로드 내려받기 Vesper 베스퍼 연결 페어링 QR", semester: "학기 설정", dev: "개발자 dev kit",
};

// Search only locates a control. Opening backup, reset or other actions still requires a separate click.
export function findSettings(query: string, splitOrchard: boolean, legacyLabel?: string) {
  const matches = quickFind(query);
  const results: (SettingJump & { group: string; icon: typeof UserRound })[] = [];
  for (const [category, group, icon] of categories) {
    const title = t(group);
    if (!query || matches(title, group, searchHints(aliases[category]))) {
      results.push({ category, group: title, icon, label: title });
    }
    if (!query) continue;
    const fields = entries.filter(item => item.category === category);
    if (category === "app" && legacyLabel) {
      fields.push({ category, label: legacyLabel, target: "[data-setting=legacy]",
        keywords: "1.x 1.0 2.0 구버전 이전 버전 데이터 이관 가져오기 전환 복사 import migrate 以前の記録 导入 匯入" });
    }
    if (category === "app" && splitOrchard) {
      fields.push({ category, label: "과수원 콘텐츠", target: ".setting-row:has(.orchard-content-status)", keywords: "과수원 설치" });
    }
    for (const entry of fields) {
      const label = t(entry.label);
      const hints = searchHints(entry.keywords);
      if (matches(label, entry.label, hints) ||
          (query.trim().includes(" ") && matches(title + " " + label, hints) && !matches(title))) {
        results.push({ ...entry, group: title, icon, label });
      }
    }
  }
  return results;
}
