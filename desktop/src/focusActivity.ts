import { t } from "./i18n";
import { focusSources, type FocusSource, type FocusState } from "./focusState";

export type ActivityKind = FocusSource | "anki";
export function studyTitle(title:string, subject?:string, category?:string) {
  const label = category==="review" ? t("복습") : category==="exam" ? t("시험") : "";
  return [subject?.trim(), label, title.trim()].filter(Boolean).join(", ");
}
export function cleanActivity(title:string) {
  return [...title.replace(/[\p{C}\p{Z}]+/gu," ").trim()].slice(0,160).join("");
}
const study = { label:"공부", path:"M3 20h18M5 16v-4L16 1l4 4L9 16H5ZM14 3l4 4" };
const book = { label:"독서", path:"M12 6Q7 2 2 5v15q5-3 10 0 5-3 10 0V5Q17 2 12 6v14" };
export const activityIcons: Record<ActivityKind, {label:string;path:string}> = {
  checklist:{label:"공부",path:"M3 6l2 2 4-5m2 3h10M3 15l2 2 4-5m2 3h10M11 20h7"},
  calendar:{label:"공부",path:"M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-6"},
  timetable:{label:"수업",path:"M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-3v8"},
  planner:study, library:book, home:study,
  research:{label:"연구",path:"M6 2h12M9 2v7L3 19q-1 3 2 3h14q3 0 2-3L15 9V2M7 14h10"},
  assignment:{label:"과제",path:"M8 5H4v17h16V5h-4M8 2h8v5H8zM8 12h8M8 16h6"},
  anki:{label:"Anki",path:"M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"},
};

export function activityKind(state: FocusState | null): ActivityKind | undefined {
  return state?.anki ? "anki" : state?.source || undefined;
}
export function activityLabel(source: ActivityKind) {
  return source === "anki" ? "Anki" : t(activityIcons[source].label);
}
export function activeTitle(state:FocusState, privateMode=false) {
  const kind = activityKind(state);
  if (state.napping) return t("휴식 중");
  if (state.phase === "break") return t("휴식");
  if (!privateMode && state.activity?.trim()) return state.anki ? state.activity.trim().replace(/^Anki \/ /,"") : state.activity.trim();
  if (kind) return activityLabel(kind);
  return t(state.preset === "task" ? "과제" : state.mode === "free" ? "개인 학습" : "뽀모도로");
}

// Match the activity format in the study database without changing old records.
const historyKinds = new Map<string,ActivityKind>([
  ["Anki","anki"],
  ...Object.entries(focusSources).map(([key,label])=>[label,key] as [string,FocusSource]),
]);
export function historyActivity(raw:string) {
  const split=raw.indexOf(" / ");
  const kind=split>0 ? historyKinds.get(raw.slice(0,split)) : undefined;
  const title=kind ? raw.slice(split+3).trim() : "";
  return kind && title ? {kind,title} : null;
}
