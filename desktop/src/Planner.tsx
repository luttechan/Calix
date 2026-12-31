import { useGuideSection } from "./MenuGuide";
import { Suspense, type ReactNode, useLayoutEffect, useState, useSyncExternalStore } from "react";
import {
  ChartNoAxesColumn,
  CalendarRange,
  HeartPulse,
  Layers,
  LibraryBig,
  StickyNote,
  Utensils,
  Target,
} from "lucide-react";
import { useCalix } from "./App";
import { PageHeading } from "./PageHeading";
import { HomeClock } from "./HomeClock";
import { Garden, type GardenAction } from "./DayGarden";
import { GardenHub, GardenTools } from "./GardenHub";
import { AnkiReview, HomeAnki } from "./AnkiReview";
import { TodayDesk, type DeskProps } from "./TodayDesk";
import { HomeAgenda } from "./HomeAgenda";
import { deferredPage } from "./deferredPage";
import { PageLoading } from "./PageLoading";
import { Daily, HomeDaily, QuickRecord } from "./PlannerDaily";
import { NutritionPage } from "./NutritionPage";
import { PlannerMemos } from "./PlannerMemos";
import { Goals, HomeGoal } from "./PlannerGoals";
import { Library, HomeBook } from "./PlannerBooks";
import { Insights, HomeFocus } from "./PlannerStats";
import { PlanError, PlanLoading } from "./PlannerControls";
import { usePlanner } from "./usePlanner";
import { type Planner, type PlannerTab, plannerTabs, type StudyLaunch, checkIn } from "./plannerData";
import { t, useLanguage } from "./i18n";
import "./planner.css";
import "./daily-log.css";
import "./planner-memos.css";
import "./planner-agenda.css";

const Agenda = deferredPage(() => import("./PlannerAgenda").then(m => m.Agenda));
export const preparePlanner = Agenda.prepare;

const tabDetails = {
  agenda: ["공부 계획", CalendarRange, "스터디 플래너 주간 계획표 시험 디데이 복습"],
  memos: ["메모장", StickyNote, "메모 포스트잇 고정 메모 책갈피"],
  goals: ["목표", Target, "방학 기간 목표 달성 체크리스트"],
  daily: [
    "생활 기록",
    HeartPulse,
    "취침 기상 수면 패턴 식사 메뉴 날씨 기분 습관 루틴 일지 약 복용 알림 음주 혈당 혈압 맥박",
  ],
  nutrition: ["식단", Utensils, "식사 칼로리 열량 영양성분 기초대사량 BMR"],
  insights: [
    "학습 통계",
    ChartNoAxesColumn,
    "공부량 월간 집중량 잔디 달력 종합 스터디 캘린더 사진 첨부 스토리 만들기",
  ],
  library: ["내 서재", LibraryBig, "독서 책갈피 좋아하는 구절"],
  anki: ["Anki", Layers, "안키 덱 복습 미결 밀린 카드 AnkiConnect"],
} as const;
export const plannerMenu = () =>
  plannerTabs.map((target) => {
    const [label, icon, alias] = tabDetails[target];
    return {
      id: "planner" as const,
      target,
      title: t(label),
      alias: [alias, t(alias), t("플래너")].join(" "),
      icon,
    };
  });
type WorkspaceProps = {
  today: string;
  initialDay?: string;
  study: StudyLaunch;
  open: (tab: PlannerTab, day?: string) => void;
};

type TaskDeskProps = Omit<DeskProps, "drafts" | "updateDraft" | "onDate">;

function TaskDesk({ plan, actions, ...props }: TaskDeskProps) {
  const inputs = useDrafts("task");
  const [selected, select] = useState<string>();
  const requested = selected === props.today ? undefined : selected;
  useLayoutEffect(() => {
    if (selected === props.today) select(undefined);
  }, [props.today, selected]);
  // Keep the last complete day in place while fetching a different date.
  // The clock and widgets above always use today's independent snapshot.
  const other = usePlanner(props.today, "selected-day", requested);
  const shown = requested && other.plan ? other : { plan, actions };
  const changing = !!requested && shown.plan?.day !== requested && !other.actions.error;
  const onDate = (day: string) => {
    if (day === requested && other.actions.error) void other.actions.retry();
    else select(day === props.today ? undefined : day);
  };
  return <>
    <TodayDesk {...props} {...inputs} {...shown} changing={changing} onDate={onDate}/>
    {requested && <PlanError actions={other.actions}/>}
  </>;
}

function useDrafts(scope: "task" | "plan") {
  const store = useCalix().entries[scope];
  const drafts = useSyncExternalStore(store.subscribe, store.read, store.read);
  return { drafts, updateDraft: (day: string, value: string) => store.edit(day, value, drafts[day]) };
}

export function HomeBoard({ children, today, open, study,seed,...links }: WorkspaceProps &
  Pick<DeskProps,"add"|"checklist"|"timetable"|"calendar">&{ children:ReactNode; seed?: Planner }) {
  const [garden,present]=useState<GardenAction>();
  const desk={...links,today,study:()=>study(),agenda:(day:string)=>open("agenda",day)};
  const { data } = useCalix();
  const { plan, actions } = usePlanner(today, true, undefined, seed);
  const anki = data.preferences.anki_sync;
  // The workspace already masks this first frame until the day is ready.
  // Avoid creating a clock, schedule and task list only to replace them.
  if (!plan && !actions.error) return <div className="home-start"><PlanLoading actions={actions} /></div>;
  return (
    <>
      <Garden plan={plan} actions={actions} custom={!!data.clockStyle && data.clockStyle.scene!=="auto"}
        onOpen={present} viewDaily={()=>open("daily")}>
        <div className="home-lead glass">
          <HomeClock day={today} weather={plan ? checkIn(plan).weather : ""} />
          {plan&&<HomeAgenda plan={plan} actions={actions} open={day=>open("agenda",day)} study={study}/>}
        </div>
        <div className="home-start-stats glass">
          {plan ? (
            <HomeFocus plan={plan} open={() => open("insights")} start={() => study()} />
          ) : (
            <PlanLoading actions={actions} />
          )}
          {children}
        </div>
      </Garden>
      {garden&&<GardenHub kind={garden} today={today} close={()=>present(undefined)}/>}
      {plan && (
        <>
          <PlanError actions={actions} />
          <div className="plan-widgets glass" data-anki={!!anki}>
            <HomeGoal plan={plan} actions={actions} open={() => open("goals")} />
            <HomeDaily plan={plan} actions={actions} open={() => open("daily")} />
            <HomeBook plan={plan} actions={actions} open={() => open("library")} />
            {anki && <HomeAnki open={() => open("anki")} />}
          </div>
        </>
      )}
      <TaskDesk {...desk} plan={plan} actions={actions}/>
    </>
  );
}
function Workspace({ today, tab, study, initialDay, open, remember }: WorkspaceProps & {
  tab: PlannerTab;
  remember: (date: string | undefined) => void;
}) {
  // Preserve the planner date across tab changes. A future agenda date must
  // never become the default for logging a meal, sleep or medical record.
  const [start] = useState(() => initialDay && tab !== "agenda" && initialDay > today ? today : initialDay);
  const { plan, actions } = usePlanner(today, true, start);
  // Keep unfinished quick entries on their original dates, including at midnight.
  const { drafts, updateDraft } = useDrafts("plan");
  useLayoutEffect(() => {
    if (plan) remember(plan.day === plan.today ? undefined : plan.day);
  }, [plan, remember]);
  // Keep one live planner between tabs. Future dates belong to the agenda only.
  const needsToday = !!plan && tab !== "agenda" && plan.day > plan.today;
  useLayoutEffect(() => {
    if (needsToday && !actions.busy && !actions.error) void actions.read(today);
  }, [needsToday, actions.busy, actions.error, actions.read, today]);
  if (!plan || needsToday) return <PlanLoading actions={actions} />;
  const Content =
    tab === "library" ? Library : tab === "insights" ? Insights : tab === "daily" ? Daily : tab === "nutrition" ? NutritionPage : Goals;
  return (
    <>
      <PlanError actions={actions} />
      <GardenTools day={plan.day} tab={tab} today={today}/>
      {tab === "agenda" ? (
        <Suspense fallback={<PageLoading />}><Agenda
          plan={plan}
          actions={actions}
          study={study}
          draft={drafts[plan.day] ?? ""}
          setDraft={(text) => updateDraft(plan.day, text)}
          openMemos={() => open("memos")}
        /></Suspense>
      ) : tab === "memos" ? (
        <PlannerMemos plan={plan} actions={actions} />
      ) : (
        <Content plan={plan} actions={actions} />
      )}
    </>
  );
}

export function PlannerPage({ today, tab, open, study, initialDay }: WorkspaceProps & { tab: PlannerTab }) {
  useLanguage();
  const [selection, remember] = useState(initialDay);
  useGuideSection("planner", tab === "agenda" ? undefined : tab);
  return (
    <section className="planner-page" data-tab={tab}>
      <PageHeading title={t("플래너")}>
        <div className="plan-tabs" role="group" aria-label={t("플래너")}>
          {plannerTabs.map((id) => {
            const [name, Icon] = tabDetails[id];
            return (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => open(id)}>
                <Icon size={16} aria-hidden="true" />
                {t(name)}
              </button>
            );
          })}
        </div>
        <QuickRecord key={tab} today={today} />
      </PageHeading>
      <div className="planner-content">
        {tab === "anki" ? (
          <AnkiReview expanded />
        ) : (
          <Workspace today={today} initialDay={selection} remember={remember} tab={tab} study={study} open={open} />
        )}
      </div>
    </section>
  );
}
