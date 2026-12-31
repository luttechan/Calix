import { Suspense, useEffect, useRef, useState, type Ref } from "react";
import { CalendarRange, ChartNoAxesColumn, Heart, Images, Wind } from "lucide-react";
import { t } from "./i18n";
import { usePlanner } from "./usePlanner";
import { type PlannerTab } from "./plannerData";
import { PlanLoading } from "./PlannerControls";
import { useGlassSettings } from "./glassTheme";
import { Modal } from "./App";
import { type GardenAction } from "./DayGarden";
import { deferredPage } from "./deferredPage";
import "./garden-journal.css";

const Balance = deferredPage(() => import("./GardenBalance").then(m => m.Balance));
const Breathing = deferredPage(() => import("./GardenBalance").then(m => m.Breathing));
const LifeEntry = deferredPage(() => import("./GardenLife").then(m => m.LifeEntry));
const WeekLog = deferredPage(() => import("./GardenWeek").then(m => m.WeekLog));

type Action = GardenAction | "breath" | "photos";
const paths = [
  ["today", "하루 기록", Heart],
  ["photos", "사진 일기", Images],
  ["life", "생활 균형", ChartNoAxesColumn],
  ["week", "주간 회고", CalendarRange],
  ["breath", "호흡 타이머", Wind],
] as const;
type Open = { today: string; close: () => void; kind: Action; initial?: string };
const frames = {
  today: "day-log", photos: "day-log photo-log", life: "garden-metrics",
  week: "week-log", breath: "calm-log",
} as const;

type Journal = Exclude<Action, "breath">;
const sections = { today: LifeEntry, photos: LifeEntry, week: WeekLog, life: Balance };
function JournalPage({ today, initial, action, select, close, guard }: Omit<Open, "kind"> & {
  action: Journal; select: (next: Journal) => void; guard: Ref<() => boolean>;
}) {
  const { plan, actions } = usePlanner(today, false, initial && initial <= today ? initial : today);
  const [requested, request] = useState<string>();
  useEffect(() => {
    // Fetch the view code while the journal is being read.
    void sections[action].prepare().catch(() => {});
  }, [action]);
  useEffect(() => {
    if (requested && plan?.day === requested) request(undefined);
  }, [requested, plan?.day]);
  if (!plan || (requested && requested !== plan.day)) {
    return <div className="garden-pending"><PlanLoading actions={actions} /></div>;
  }
  if (action === "life") return (
    <Balance plan={plan} openDay={day => {
      if (day !== plan.day) {
        request(day);
        actions.read(day);
      }
      select("today");
    }} />
  );
  const props = { plan, actions, close, guard };
  return action === "week" ? <WeekLog key={plan.day} {...props} /> :
    <LifeEntry key={plan.day} {...props} photo={action === "photos"} />;
}

export function GardenHub({ today, close, kind, initial }: Open) {
  const [action, select] = useState(kind);
  const guard = useRef<(() => boolean) | null>(null);
  const closeAll = () => {
    close();
    if (action !== "life" && action !== "breath")
      requestAnimationFrame(() => window.dispatchEvent(new Event("calix:quick-logged")));
  };
  const header = action === "life" ? (
    <button type="button" className="garden-breathe" onClick={() => select("breath")}>
      <Wind size={15} />
      {t("호흡 타이머")}
    </button>
  ) : action === "today" || action === "photos" ? (
    <div className="garden-segment">
      {(["today", "photos"] as const).map(id => (
        <button type="button" key={id} aria-pressed={action === id} onClick={() => select(id)}>
          {t(id === "today" ? "하루 기록" : "사진 일기")}
        </button>
      ))}
    </div>
  ) : undefined;
  // Loading, switching dates and retrying all share one native dialog and
  // one focus trap. Only the editor within it owns the unsaved draft.
  return (
    <Modal title={t(paths.find(([key]) => key === action)?.[1] || "플래너")}
      className={"garden-world " + frames[action]} headerActions={header}
      onClose={closeAll} beforeClose={() => guard.current?.() ?? true}>
      <Suspense fallback={<div className="garden-pending" role="status" aria-label={t("불러오는 중")}/>}>
        {action === "breath" ? <Breathing close={close} /> :
          <JournalPage today={today} initial={initial} action={action}
            select={select} close={closeAll} guard={guard} />}
      </Suspense>
    </Modal>
  );
}
export function GardenTools({
  today,
  tab,
  day,
}: {
  today: string;
  tab: PlannerTab;
  day: string;
}) {
  const [kind, select] = useState<Action>();
  const { enabled } = useGlassSettings();
  if (!enabled || !["daily", "insights", "goals"].includes(tab)) return null;
  return (
    <div className="garden-strip">
      {paths
        .filter(([key]) => tab !== "goals" || key === "week" || key === "life")
        .map(([key, label, Icon]) => (
          <button type="button" key={key} onClick={() => select(key)}>
            <Icon size={15} />
            {t(label)}
          </button>
        ))}
      {kind && (
        <GardenHub kind={kind} today={today} initial={day} close={() => select(undefined)} />
      )}
    </div>
  );
}
