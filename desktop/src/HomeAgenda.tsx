import { useState } from "react";
import { ArrowLeftRight, Flower2, Check, CheckCheck, RotateCcw, ListChecks, ChevronRight, Play, Plus } from "lucide-react";
import { useGlassSettings } from "./glassTheme";
import { todayHabits, toggleHabit } from "./DayGarden";
import { BlockEditor } from "./PlannerBlock";
import { t } from "./i18n";
import { sortedBlocks, type PlanView, type StudyLaunch } from "./plannerData";
import { countDone, examText, titleOf } from "./agendaLabels";

export function HomeAgenda({ plan, actions, open, study }: PlanView & { study: StudyLaunch; open: (day?: string) => void }) {
  const [editor, setEditor] = useState(false);
  const items = sortedBlocks(plan);
  const {enabled}=useGlassSettings();
  const [routine,pickRoutine]=useState(false);
  const habits=enabled?todayHabits(plan):[];
  const nextHabit=habits.find(h=>!h.lit);
  const [last,hold]=useState<string>();
  const lastCheck=habits.find(h=>h.habit.id===last&&h.lit);
  const habitsOn=routine&&habits.length>0;
  const switcher=enabled&&habits.length>0?<button className="widget-flip" type="button"
     title={t(habitsOn?"공부 계획 보기":"습관 보기")} aria-label={t(habitsOn?"공부 계획 보기":"습관 보기")}
     onClick={()=>pickRoutine(!routine)}><ArrowLeftRight size={15}/></button>:null;
  if(habitsOn)return <section className="home-agenda home-routine">
     <button type="button" className="plan-jump" onClick={()=>pickRoutine(false)}><Flower2 size={16}/>{t("습관")}<b>{habits.filter(h=>h.lit).length} / {habits.length}</b></button>
     {nextHabit?<button type="button" className="agenda-next" data-tone={nextHabit.habit.color}
       disabled={actions.busy} title={nextHabit.habit.title+" / "+t("완료")} onClick={()=>{
        toggleHabit({plan,actions},nextHabit.habit);hold(nextHabit.habit.id);
       }}><Check size={15}/><strong>{nextHabit.habit.title}</strong></button>
     :<span className="home-agenda-done"><CheckCheck size={15}/>{t("오늘 습관 완료")}</span>}
     {lastCheck&&<button type="button" className="icon-button" disabled={actions.busy} aria-label={t("실행 취소")}
       onClick={()=>{toggleHabit({plan,actions},lastCheck.habit);hold(undefined)}}><RotateCcw size={14}/></button>}
     {switcher}
  </section>;
  const current = items.find((b) => !b.done && b.priority) ?? items.find((b) => !b.done);
  const exam = plan.upcomingExams[0];
  return (
    <section className="home-agenda" data-next={!!current || undefined}>
      <button type="button" className="plan-jump" onClick={() => open()}>
        <ListChecks size={17} />
        {t("공부 계획")}
        {items.length > 0 && (
          <b>
            {countDone(items)} / {items.length}
          </b>
        )}
        <ChevronRight size={15} />
      </button>
      {current ? (
        <button
          type="button"
          className="agenda-next"
          data-tone={current.color}
          onClick={() => study(current)}
          title={t("학습 타이머로 열기")}
        >
          <Play size={13} />
          {current.at && <time>{current.at}</time>}
          <strong>{titleOf(current)}</strong>
        </button>
      ) : (
        items.length > 0 && (
          <span className="home-agenda-done">
            <CheckCheck size={15} />
            {t("오늘 계획 완료")}
          </span>
        )
      )}
      {exam && (
        <button type="button" onClick={() => open(exam.day)} className="home-exam" title={exam.title}>
          <b>{examText(plan.today, exam.day)}</b>
          <span>{exam.title}</span>
        </button>
      )}
      <button
        type="button"
        className="plan-text add-lesson"
        aria-label={t("계획 추가")}
        title={t("계획 추가")}
        onClick={() => setEditor(true)}
      >
        <Plus size={16} />
        <span>{t("계획 추가")}</span>
      </button>
      {switcher}
      {editor && (
        <BlockEditor
          plan={plan}
          actions={actions}
          close={() => {
            setEditor(false);
            actions.clear();
          }}
        />
      )}
    </section>
  );
}
