import { dayStamp } from "./dateEra";
import { useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  CirclePlus,
  Flag,
  ListChecks,
  Minus,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { Modal } from "./App";
import { GoalIcon, GoalMark } from "./GoalIcons";
import { useGlassSettings } from "./glassTheme";
import { DateField } from "./ChecklistDeadline";
import { t } from "./i18n";
import { ColorPicker, ConfirmRemove, Meter, RequiredField, SaveRow, usePlannerDraft } from "./PlannerControls";
import {
  addDays,
  dayDiff,
  endOfMonth,
  featuredGoal,
  goalStatus,
  goalUnits,
  metrics,
  numberOf,
  percentage,
  remainingGoal,
  type Color,
  type Goal,
  type Metric,
  type PlanActions,
  type PlanView,
} from "./plannerData";

const defaults: Record<Metric, number> = {
  focus: 1800,
  studyDays: 20,
  review: 600,
  pages: 300,
  books: 3,
  count: 10,
  steps: 1,
};
const examples: Record<Metric, string> = {
  focus: "예: 방학 동안 전공 공부",
  studyDays: "예: 매일 책상에 앉기",
  review: "예: 시험 전 복습",
  pages: "예: 하루 열 쪽 읽기",
  books: "예: 겨울 독서 목록",
  count: "예: 모의고사 풀기",
  steps: "예: 자격증 준비",
};
type GoalDraft = Omit<Goal, "id"> & { id?: string };
export function GoalEditor({
  plan,
  actions,
  initial,
  close,
}: { initial?: GoalDraft; close: () => void } & PlanView) {
  const {enabled}=useGlassSettings();
  const [icon,setIcon]=useState(initial?.icon);
  const [why,setWhy]=useState(initial?.why??"");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [color, setColor] = useState<Color>(initial?.color ?? "mint");
  const [metric, setMetric] = useState<Metric>(initial?.metric ?? "focus");
  const [target, setTarget] = useState(String(initial?.target ?? defaults[metric]));
  const [start, setStart] = useState(initial?.start ?? plan.today);
  const [end, setEnd] = useState(initial?.end ?? addDays(plan.today, 29));
  const [pinned, setPinned] = useState(initial?.pinned ?? !plan.goals.some((g) => g.pinned));
  const [steps, setSteps] = useState(initial?.steps.length ? initial.steps : [{ done: false, text: "" }]);
  const [count, setCount] = useState(String(initial?.count ?? 0));
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [hours, setHours] = useState((initial?.target ?? defaults[metric]) % 60 === 0);
  const isTime = metric === "focus" || metric === "review";
  const multiplier = isTime && hours ? 60 : 1;
  const dayCount = dayDiff(start, end) + 1;
  const datesValid = start >= "1900-01-01" && end <= "2199-12-31" && dayCount > 0;
  const impossible = metric === "studyDays" && +target > dayCount;
  const targetValid = +target > 0 && +target <= 1000000 && Number.isInteger(+target);
  const valid =
    !!title.trim() &&
    datesValid &&
    !impossible &&
    (metric === "steps" ? steps.some((s) => !!s.text.trim()) : targetValid) &&
    (metric !== "count" || (Number.isInteger(+count) && +count >= 0 && +count <= 1000000));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    if (
      await actions.save("goal", {
        id: initial?.id,
        icon,why,
        title,
        metric,
        start,
        end,
        color,
        pinned,
        target: +target,
        unit,
        count: +count,
        steps: steps.filter((s) => s.text.trim()),
      })
    )
      close();
  };
  const exit = usePlannerDraft(close, actions.busy, [icon,why,title, color, metric, target, start, end, pinned, steps, count, unit]);
  return (
    <Modal title={t(initial?.id ? "목표 수정" : "목표 추가")} className="plan-modal" onClose={close} beforeClose={exit.beforeClose}>
      <form inert={actions.busy} className="plan-form goal-editor" onSubmit={submit}>
        <label>
          <RequiredField label="목표 이름" />
          <input
            aria-label={t("목표 이름")}
            autoFocus
            required
            value={title}
            maxLength={80}
            placeholder={t(examples[metric])}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {enabled&&<>
          <GoalMark icon={icon} change={setIcon}/>
          <label>
            <span>{t("이 목표를 세운 이유")}</span>
            <textarea maxLength={240} rows={2} value={why} onChange={e=>setWhy(e.target.value)}/>
          </label>
        </>}
        <div className="plan-inline">
          <ColorPicker color={color} choose={setColor} />
          {!initial?.archived && (
            <button
              type="button"
              className="plan-pin"
              aria-pressed={pinned}
              onClick={() => setPinned(!pinned)}
            >
              <Pin size={14} />
              {t("홈에 고정")}
            </button>
          )}
        </div>
        <div className="plan-label">
          {t("기간")}
          <div className="plan-filters">
            {(
              [
                ["이번 달", endOfMonth(plan.today)],
                ["2주", addDays(plan.today, 13)],
                ["한 달", addDays(plan.today, 29)],
                ["방학 8주", addDays(plan.today, 55)],
              ] as const
            ).map(([name, date]) => (
              <button
                type="button"
                key={name}
                aria-pressed={start === plan.today && end === date}
                onClick={() => {
                  setStart(plan.today);
                  setEnd(date);
                }}
              >
                {t(name)}
              </button>
            ))}
          </div>
        </div>
        <div className="plan-two">
          <div className="plan-input">
            <span>{t("시작일")}</span>
            <DateField label={t("시작일")} value={start} onChange={setStart} />
          </div>
          <div className="plan-input">
            <span>{t("종료일")}</span>
            <DateField label={t("종료일")} value={end} onChange={setEnd} />
          </div>
        </div>
        {!datesValid && <small role="alert">{t("날짜를 확인하세요.")}</small>}
        <div className="plan-two">
          <label>
            {t("달성 기준")}
            <select
              value={metric}
              onChange={(e) => {
                const value = e.target.value as Metric;
                setMetric(value);
                const next = value === initial?.metric ? initial.target : defaults[value];
                setTarget(String(next));
                setHours(next % 60 === 0);
              }}
            >
              {(Object.keys(metrics) as Metric[]).map((key) => (
                <option key={key} value={key}>
                  {t(metrics[key])}
                </option>
              ))}
            </select>
          </label>
          {metric !== "steps" && (
            <div className="plan-input">
              <RequiredField label="목표량" />
              <div className="planner-quantity">
                <input
                  aria-label={t("목표량")}
                  type="number"
                  min={1}
                  max={Math.floor(1000000 / multiplier)}
                  required
                  step="1"
                  value={target === "" ? "" : +target / multiplier}
                  onChange={(e) =>
                    setTarget(e.target.value === "" ? "" : String(e.target.valueAsNumber * multiplier))
                  }
                />
                {isTime ? (
                  <select
                    value={hours ? "h" : "m"}
                    aria-label={t("시간 단위")}
                    onChange={(e) => {
                      const asHours = e.target.value === "h";
                      setHours(asHours);
                      if (asHours && +target % 60) setTarget(String(Math.ceil(+target / 60) * 60));
                    }}
                  >
                    <option value="h">{t("시간")}</option>
                    <option value="m">{t("분")}</option>
                  </select>
                ) : (
                  <span>
                    {metric === "count"
                      ? unit || t("개")
                      : t(metric === "studyDays" ? "일" : metric === "books" ? "권" : "쪽")}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
        {impossible && <small role="alert">{t("목표 일수가 설정 기간보다 깁니다.")}</small>}
        {metric === "count" ? (
          <div className="plan-two">
            <label>
              {t("현재 수량")}
              <input
                type="number"
                min={0}
                max={1000000}
                placeholder="0"
                value={count}
                onChange={(e) => setCount(e.target.value)}
              />
            </label>
            <label>
              {t("단위")}
              <input
                value={unit}
                maxLength={12}
                placeholder={t("예: 문제, 강, 회")}
                onChange={(e) => setUnit(e.target.value)}
              />
            </label>
          </div>
        ) : metric === "steps" ? (
          <>
            <RequiredField label="단계" />
            <div className="plan-steps">
              {steps.map(({ text, done }, i) => (
                <div key={i}>
                  <button
                    type="button"
                    className="icon-button"
                    aria-pressed={done}
                    aria-label={t("{0}단계 완료", [i + 1])}
                    onClick={() => setSteps(steps.map((v, n) => (n === i ? { text, done: !done } : v)))}
                  >
                    {done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                  </button>
                  <input
                    value={text}
                    aria-label={t("{0}단계", [i + 1])}
                    placeholder={t("{0}단계", [i + 1])}
                    maxLength={96}
                    onChange={(e) =>
                      setSteps(steps.map((v, n) => (n === i ? { ...v, text: e.target.value } : v)))
                    }
                  />
                  <button
                    type="button"
                    className="icon-button"
                    title={t("단계 삭제")}
                    aria-label={t("단계 삭제")}
                    disabled={steps.length === 1}
                    onClick={() => setSteps(steps.filter((_, n) => n !== i))}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={steps.length >= 50}
                onClick={() => setSteps([...steps, { done: false, text: "" }])}
              >
                <Plus size={15} />
                {t("단계 추가")}
              </button>
            </div>
          </>
        ) : (
          <small className="plan-hint">
            {t(
              metric === "studyDays"
                ? "하루 10분 이상 집중한 날"
                : metric === "books"
                  ? "목표 기간에 완독한 책 수"
                  : metric === "pages"
                    ? "책 등록 후 읽은 쪽수 합계"
                    : metric === "review"
                      ? "학습 타이머로 기록한 복습 시간"
                      : "학습 타이머로 기록한 집중 시간",
            )}
          </small>
        )}
        {initial?.id &&
          initial.metric !== metric &&
          (initial.metric === "count" || initial.metric === "steps") && (
            <small role="alert">{t("기준을 변경하면 직접 입력한 진행 기록이 초기화됩니다.")} {t("되돌릴 수 없습니다.")}</small>
          )}
        <SaveRow actions={actions} close={exit.cancel} valid={valid}>
          {initial?.id && (
            <ConfirmRemove
              actions={actions}
              title={initial.title}
              remove={async () => {
                if (await actions.remove("goal", initial.id!)) {
                  close();
                  return true;
                }
              }}
            />
          )}
        </SaveRow>
      </form>
      {exit.confirmation}
    </Modal>
  );
}

function GoalProgress({ g, plan, actions, compact = false }: { g: Goal; compact?: boolean } & PlanView) {
  const left = Math.max(0, g.target - g.value);
  const days = Math.max(0, dayDiff(plan.today > g.start ? plan.today : g.start, g.end) + 1);
  const isManual = g.metric === "count" && !g.archived;
  const more = () => actions.save("goal", { id: g.id, count: g.count + 1 });
  const less = () => actions.save("goal", { id: g.id, count: g.count - 1 });
  const status = goalStatus(g, plan.today);
  return (
    <>
      <div className="plan-meter-label">
        <strong>
          {goalUnits(g, g.value)} <span>/ {goalUnits(g, g.target)}</span>
        </strong>
        <b>{percentage(g.value, g.target)}%</b>
      </div>
      <Meter value={g.value} target={g.target} label={g.title} />
      <div className="plan-foot">
        <span>
          {status === "complete" ? <Trophy size={14} /> : <CalendarRange size={14} />}
          {remainingGoal(g, plan.today)}
        </span>
        {isManual ? (
          <div className="goal-counter">
            <button
              type="button"
              aria-label={t("하나 빼기")}
              title={t("하나 빼기")}
              disabled={!g.value || actions.busy}
              onClick={() => void less()}
            >
              <Minus size={15} />
            </button>
            <button
              type="button"
              aria-label={t("하나 더하기")}
              title={t("하나 더하기")}
              disabled={g.value >= 1000000 || actions.busy}
              onClick={() => void more()}
            >
              <Plus size={16} />
            </button>
          </div>
        ) : !compact &&
          left > 0 &&
          days &&
          g.metric !== "steps" &&
          g.metric !== "books" &&
          g.metric !== "studyDays" &&
          !g.archived ? (
          <small>{t("하루 {0}", [goalUnits(g, Math.ceil(left / days))])}</small>
        ) : null}
      </div>
      {!compact && g.metric === "steps" && (
        <ul className="goal-tasks">
          {g.steps.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={s.done}
                disabled={actions.busy || g.archived}
                onClick={() =>
                  void actions.save("goal", {
                    id: g.id,
                    steps: g.steps.map((v, n) => (i === n ? { ...v, done: !v.done } : v)),
                  })
                }
              >
                {s.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                <span>{s.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
export function HomeGoal({ plan, actions, open }: PlanView & { open: () => void }) {
  const {enabled}=useGlassSettings();
  const g = featuredGoal(plan);
  const [edit, setEdit] = useState(false);
  const close = () => {
    setEdit(false);
    actions.clear();
  };
  return (
    <section className="glass plan-widget plan-goal-widget" data-tone={g?.color ?? "mint"}>
      <header>
        <button type="button" className="plan-jump" onClick={open}>
          {enabled?<GoalIcon icon={g?.icon}/>:<Target size={17} />}
          {t("나의 목표")}
          <ChevronRight size={14} />
        </button>
        {g && (
          <button
            type="button"
            className="icon-button"
            title={t("목표 수정")}
            aria-label={t("목표 수정")}
            onClick={() => setEdit(true)}
          >
            <Pencil size={15} />
          </button>
        )}
      </header>
      {g ? (
        <>
          <button type="button" className="plan-goal-name" onClick={open} title={g.title}>
            {g.title}
          </button>
          <GoalProgress g={g} plan={plan} actions={actions} compact />
        </>
      ) : (
        <button type="button" className="plan-new-widget" onClick={() => setEdit(true)}>
          <CirclePlus size={21} />
          {t("목표 추가")}
        </button>
      )}
      {edit && <GoalEditor plan={plan} actions={actions} initial={g} close={close} />}
    </section>
  );
}

const filters = { open: "진행 중", complete: "달성", past: "기간 종료", archive: "보관함" };
type Filter = keyof typeof filters;
export function Goals({ plan, actions }: PlanView) {
  const {enabled}=useGlassSettings();
  const [editor, setEditor] = useState<GoalDraft | null | undefined>(undefined);
  const [filter, select] = useState<Filter>("open");
  const groups: Record<Filter, Goal[]> = { open: [], complete: [], past: [], archive: [] };
  for (const g of plan.goals) {
    const status = goalStatus(g, plan.today);
    groups[status === "active" || status === "next" ? "open" : status].push(g);
  }
  const [notice, setNotice] = useState("");
  const changing: PlanActions = {
    ...actions,
    save: async (kind, item) => {
      const next = await actions.save(kind, item);
      if (next && kind === "goal") {
        const changed = next.goals.find((g) => g.id === next.changed);
        if (changed) {
          const status = goalStatus(changed, next.today);
          const group = status === "active" || status === "next" ? "open" : status;
          if (group !== filter) select(group);
          if (group === "complete" && filter !== "complete") setNotice(changed.title);
          else setNotice("");
        }
      }
      return next;
    },
  };
  const close = () => {
    setEditor(undefined);
    actions.clear();
  };
  const count = groups.complete.length + groups.open.length + groups.past.length;
  return (
    <>
      <div className="plan-tools">
        <div className="plan-filters">
          {(Object.keys(filters) as Filter[]).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === filter}
              onClick={() => {
                select(name);
                setNotice("");
              }}
            >
              {t(filters[name])} <span>{groups[name].length}</span>
            </button>
          ))}
        </div>
        <button className="primary" type="button" onClick={() => setEditor(null)}>
          <Plus size={16} />
          {t("목표 추가")}
        </button>
      </div>
      {notice && (
        <div className="plan-celebrate" role="status">
          <Trophy size={17} />
          {t("{0} 달성", [notice])}
          <button type="button" className="icon-button" aria-label={t("닫기")} onClick={() => setNotice("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {!groups[filter].length ? (
        plan.goals.length === 0 ? (
          <section className="glass plan-zero">
            <div>
              <Flag size={27} />
              <h2>{t("등록한 목표 없음")}</h2>

            </div>
            <div className="plan-starters">
              {(
                [
                  ["focus", 1800, "방학 동안 30시간 집중", 56],
                  ["studyDays", 5, "7일 중 5일 공부", 7],
                  ["books", 2, "한 달에 두 권 읽기", 30],
                  ["steps", 1, "단계별 목표", 30],
                ] as const
              ).map(([metric, target, title, length], index) => (
                <button
                  type="button"
                  key={metric}
                  data-tone={["mint", "sky", "rose", "iris"][index]}
                  onClick={() =>
                    setEditor({
                      title: metric === "steps" ? "" : t(title),
                      metric,
                      color: (["mint", "sky", "rose", "iris"] as const)[index],
                      target,
                      value: 0,
                      count: 0,
                      steps: [],
                      pinned: true,
                      archived: false,
                      unit: "",
                      start: plan.today,
                      end: addDays(plan.today, length - 1),
                    })
                  }
                >
                  <span>{metric === "steps" ? <ListChecks size={19} /> : <Target size={19} />}</span>
                  {t(title)}
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          </section>
        ) : (
          <div className="glass plan-empty">
            <Flag size={24} />
            {t("조건에 맞는 목표 없음")}
          </div>
        )
      ) : (
        <div className="plan-cards goals-cards">
          {groups[filter].map((g) => (
            <article key={g.id} className="glass goal-card" data-tone={g.color}>
              <header>
                <small>
                  {enabled?<GoalIcon icon={g.icon}/>:<Flag size={14} />}
                  {t(metrics[g.metric])}
                </small>
                {!g.archived && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-pressed={g.pinned}
                    disabled={actions.busy}
                    title={t(g.pinned ? "홈 고정 해제" : "홈에 고정")}
                    aria-label={t(g.pinned ? "홈 고정 해제" : "홈에 고정")}
                    onClick={() => void actions.save("goal", { id: g.id, pinned: !g.pinned })}
                  >
                    {g.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setEditor(g)}
                  title={t("목표 수정")}
                  aria-label={t("목표 수정")}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  disabled={actions.busy}
                  title={t(g.archived ? "보관 해제" : "보관")}
                  aria-label={t(g.archived ? "보관 해제" : "보관")}
                  onClick={() => void actions.save("goal", { id: g.id, archived: !g.archived })}
                >
                  {g.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                </button>
              </header>
              <h3>{g.title}</h3>
              {enabled&&g.why&&<blockquote className="goal-purpose">{g.why}</blockquote>}
              <p>
                <time dateTime={g.start}>{dayStamp(g.start)}</time> – <time dateTime={g.end}>{dayStamp(g.end)}</time>
              </p>
              <GoalProgress g={g} plan={plan} actions={changing} />
            </article>
          ))}
        </div>
      )}
      {!!count && (
        <div className="plan-score">
          <Check size={15} />
          {t("총 {0}개 중 {1}개 달성", [numberOf(count), numberOf(groups.complete.length)])}
        </div>
      )}
      {editor !== undefined && (
        <GoalEditor initial={editor ?? undefined} plan={plan} actions={changing} close={close} />
      )}
    </>
  );
}
