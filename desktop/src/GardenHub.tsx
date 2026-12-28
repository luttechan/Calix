import { useState, Suspense } from "react";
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
export function GardenHub({ today, close, kind, initial }: Open) {
  const [action, select] = useState(kind);
  const { plan, actions } = usePlanner(
    today,
    false,
    initial && initial <= today ? initial : today,
  );
  const closeAll = () => {
    close();
    requestAnimationFrame(() => window.dispatchEvent(new Event("calix:quick-logged")));
  };
  const pending = (
    <Modal title={t(paths.find(([key]) => key === action)?.[1] || "플래너")}
      className="garden-world garden-pending" onClose={close}>
      <PlanLoading actions={actions} />
    </Modal>
  );
  return (
    <Suspense fallback={pending}>
      {action === "breath" ? <Breathing close={closeAll} /> :
        !plan ? pending :
        action === "life" ? (
          <Balance
            plan={plan}
            close={closeAll}
            breathe={() => select("breath")}
            openDay={(day) => {
              if (day !== plan.day) actions.read(day);
              select("today");
            }}
          />
        ) : action === "week" ? (
          <WeekLog key={plan.day} plan={plan} actions={actions} close={closeAll} />
        ) : (
          <LifeEntry
            key={plan.day}
            plan={plan}
            actions={actions}
            close={closeAll}
            photo={action === "photos"}
            setPhoto={(yes) => select(yes ? "photos" : "today")}
          />
        )}
    </Suspense>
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
