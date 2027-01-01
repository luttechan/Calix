import { useState, useRef, useMemo, useEffect, type ReactNode } from "react";
import {
  ArchiveRestore,
  Check,
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  Copy,
  ChevronDown,
  CircleCheck,
  X,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Clock3,
  ChevronUp,
} from "lucide-react";
import { t } from "./i18n";
import { addDays, formatDate, weekday } from "./plannerData";
import { weekdays } from "./dates";
import { displayMonth } from "./dateEra";
import {
  formatMinutes,
  lastDay,
  overlap,
  paid,
  reasonLabels,
  shiftLabel,
  shiftTag,
  shiftTags,
  shiftParts,
  termsOn,
  won,
  newShift,
  type Shift,
  type WorkData,
  type Range,
  type Job,
} from "./workPay";
import { type WorkStore } from "./useWorkPay";
import { Choices, rateText } from "./WorkPayTerms";
import { inPeriod, type PeriodState } from "./FinancePeriod";
import {
  defaultWorkQuery,
  filterWork,
  grossPreview,
  onDay,
  selectKeys,
  selectRows,
  totalTime,
  workFilters,
  workOrders,
  workScope,
  resetCandidates,
  type WorkQuery,
  type WorkMode,
} from "./workBatch";
import { WorkMonth } from "./WorkMonth";
import { WorkBatchDialog, type BatchAction } from "./WorkBatchDialog";
import { WorkFeedback } from "./WorkFeedback";

type Props = { store: WorkStore; data: WorkData; site: string; period: PeriodState; children: ReactNode };
type Draft = { action: BatchAction; rows: Shift[]; scope: string; rev: string };
function selectedTitle(dates: string[]) {
  if (!dates.length) return t("근무일 선택");
  if (dates.length === 1) return formatDate(dates[0], "long");
  return t("{0}일 선택", [dates.length]);
}

function DaySummary({
  store,
  data,
  days,
  monthRows,
  site,
  today,
  clear,
  unpick,
  openDay,
  complete,
}: {
  store: WorkStore;
  data: WorkData;
  days: string[];
  monthRows: Shift[];
  site: string;
  today: string;
  clear: () => void;
  unpick: (day: string) => void;
  openDay: (day: string) => void;
  complete: (targets: Shift[]) => void;
}) {
  const jobs = data.jobs.filter((j) => !j.archived);
  const [choice, choose] = useState(site);
  const owner = jobs.find((j) => j.id === (site || choice)) ?? jobs[0];
  const preview = useMemo(
    () =>
      owner &&
      grossPreview(
        data,
        days.map((day) => newShift(owner, day, "")),
      ),
    [data, owner, days],
  );
  const done = days.filter((day) => day <= today).length;
  const actual = monthRows.filter((s) => s.done),
    whole = totalTime(monthRows),
    past = totalTime(actual);
  const n = onDay(monthRows).size;
  const [all, show] = useState(false);
  const create = (record: boolean) =>
    store.open({ kind: "add", day: days[0] ?? today, days, job: owner?.id, record });
  const booked = useMemo(() => {
    const scope = new Set(days);
    return days.length ? data.shifts.filter((s) => !s.reason && s.job === owner?.id && scope.has(s.day)) : [];
  }, [days, data.shifts, owner?.id]);
  const pending = booked.filter((s) => !s.done);
  const sample =
    days.length === 1
      ? data.shifts.filter((r) => !r.reason && r.day === days[0] && (!site || r.job === site))
      : [];
  return (
    <aside className="wp-day-card">
      {days.length === 0 ? (
        <div className="wp-daily-overview">
          <span className="wp-side-label">
            <Clock3 size={16} />
            {t("이달 근무 시간")}
          </span>
          <strong className="wp-total-hours">{formatMinutes(whole)}</strong>
          <div className="wp-time-progress" role="img" aria-label={t("완료 {0}", [formatMinutes(past)])}>
            <span style={{ width: (whole ? (100 * past) / whole : 0) + "%" }} />
          </div>
          <dl className="wp-side-stats">
            <div>
              <dt>
                <i data-state="done" />
                {t("완료")}
              </dt>
              <dd>{formatMinutes(past)}</dd>
            </div>
            <div>
              <dt>
                <i data-state="planned" />
                {t("예정")}
              </dt>
              <dd>{formatMinutes(whole - past)}</dd>
            </div>
            <div>
              <dt>{t("근무일")}</dt>
              <dd>{t("{0}일", [n])}</dd>
            </div>
            <div>
              <dt>{t("근무 횟수")}</dt>
              <dd>{t("{0}회", [monthRows.length])}</dd>
            </div>
          </dl>
          <button type="button" className="primary" disabled={store.busy} onClick={() => openDay(today)}>
            <Plus size={16} />
            {t("오늘 근무 기록")}
          </button>
        </div>
      ) : (
        <>
          <div className="wp-inline">
            <strong aria-live="polite">{selectedTitle(days)}</strong>
            <button
              className="icon-button"
              type="button"
              onClick={clear}
              title={t("선택 해제")}
              aria-label={t("선택 해제")}
            >
              <X size={15} />
            </button>
          </div>
          {days.length > 1 && (
            <div className="wp-day-bag">
              {(all ? days : days.slice(0, 6)).map((d) => (
                <button
                  key={d}
                  type="button"
                  title={formatDate(d, "long")}
                  aria-label={t("{0} 제외", [formatDate(d, "long")])}
                  onClick={() => unpick(d)}
                >
                  {formatDate(d, "small")}
                  <X size={12} />
                </button>
              ))}
              {days.length > 6 && (
                <button type="button" aria-expanded={all} onClick={() => show(!all)}>
                  {all ? t("접기") : "+" + (days.length - 6)}
                </button>
              )}
            </div>
          )}
          {sample.length > 0 && (
            <div className="wp-day-sample">
              {sample.map((s) => {
                const source = data.jobs.find((j) => j.id === s.job),
                  tag = shiftTag(s, source);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => store.open({ kind: "edit", day: s.day, shift: s.id })}
                  >
                    <small className="wp-duty" data-duty={tag}>
                      {t(shiftTags[tag])}
                    </small>
                    <span>{source?.name}</span>
                    <bdi dir="ltr">{shiftLabel(s)}</bdi>
                    <Pencil size={13} />
                  </button>
                );
              })}
            </div>
          )}
          {owner && (
            <>
              <span className="wp-side-label">{t("근무지")}</span>
              <select
                aria-label={t("근무 기록 근무지")}
                value={owner.id}
                disabled={!!site || jobs.length === 1}
                onChange={(e) => choose(e.target.value)}
              >
                {jobs.map((j) => (
                  <option value={j.id} key={j.id}>
                    {j.name}
                  </option>
                ))}
              </select>
              {preview && (
                <dl className="wp-side-stats">
                  <div>
                    <dt>{t("기본 시간")}</dt>
                    <dd>{formatMinutes(preview.minutes)}</dd>
                  </div>
                  {preview.gross !== undefined && (
                    <div>
                      <dt>{t("기본급")}</dt>
                      <dd>{won(preview.gross)}</dd>
                    </div>
                  )}
                </dl>
              )}
            </>
          )}
          <div className="wp-day-acts">
            {pending.length > 0 && (
              <button
                type="button"
                className="wp-quick-finish"
                disabled={store.busy}
                onClick={() => complete(pending)}
              >
                <CircleCheck size={15} />
                {t("기존 근무 {0}건 완료", [pending.length])}
              </button>
            )}
            <small>{t("완료 {0}일 / 예정 {1}일", [done, days.length - done])}</small>
            <button
              type="button"
              className="primary wp-record"
              disabled={store.busy}
              onClick={() => create(true)}
            >
              <Check size={17} />
              {t("근무 기록")}
            </button>
            {done > 0 && (
              <button type="button" disabled={store.busy} onClick={() => create(false)}>
                {t("모두 예정으로 등록")}
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function SelectionPanel({
  edit,
  rows,
  value,
  set,
  open,
  removed,
  close,
  busy,
}: {
  edit: boolean;
  rows: Shift[];
  value: Set<string>;
  set: (next: Set<string>) => void;
  open: (a: BatchAction) => void;
  removed: boolean;
  close: () => void;
  busy: boolean;
}) {
  const chosen = rows.filter((r) => value.has(r.id));
  const all = rows.length > 0 && chosen.length === rows.length;
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = chosen.length > 0 && !all;
  }, [all, chosen.length]);
  if (!edit) return null;
  const locked = !chosen.length || busy;
  return (
    <aside className="wp-day-card wp-select-card">
      <div className="wp-inline">
        <strong>{t("선택한 근무")}</strong>
        <button className="icon-button" type="button" aria-label={t("수정 마치기")} onClick={close}>
          <X size={16} />
        </button>
      </div>
      <strong className="wp-total-hours" aria-live="polite">
        {t("{0}건", [chosen.length])}
        <small>{formatMinutes(totalTime(chosen))}</small>
      </strong>
      <div className="wp-select-all">
        <label>
          <input
            type="checkbox"
            ref={box}
            checked={all}
            disabled={!rows.length || busy}
            onChange={() => set(new Set(all ? [] : rows.map((r) => r.id)))}
          />
          {t("전체 선택")} ({rows.length})
        </label>
        <button
          type="button"
          disabled={!rows.length || busy}
          onClick={() => set(new Set(rows.filter((r) => !value.has(r.id)).map((r) => r.id)))}
        >
          {t("선택 반전")}
        </button>
      </div>
      {removed ? (
        <button className="primary" type="button" disabled={locked} onClick={() => open("restore")}>
          <ArchiveRestore size={15} />
          {t("선택 복구")}
        </button>
      ) : (
        <div className="wp-multi-actions">
          <button className="primary" type="button" disabled={locked} onClick={() => open("edit")}>
            <Pencil size={15} />
            {t("일괄 수정")}
          </button>
          <button type="button" disabled={locked} onClick={() => open("copy")}>
            <Copy size={15} />
            {t("복사")}
          </button>
          <button type="button" disabled={locked || chosen.every((r) => r.done)} onClick={() => open("done")}>
            <CircleCheck size={15} />
            {t("완료 처리")}
          </button>
          <button
            type="button"
            disabled={locked || chosen.every((r) => !r.done)}
            onClick={() => open("plan")}
          >
            {t("예정으로 변경")}
          </button>
          <button type="button" disabled={locked} onClick={() => open("sick")}>
            {t("병가")}
          </button>
          <button type="button" disabled={locked} onClick={() => open("cancel")}>
            {t("근무 취소")}
          </button>
          <button
            className="danger wp-delete-checked"
            type="button"
            disabled={locked}
            onClick={() => open("remove")}
          >
            <Trash2 size={15} />
            {t("선택 삭제")}
          </button>
        </div>
      )}
    </aside>
  );
}
export function WorkAgenda({ store, data, site, period, children }: Props) {
  const { today, day, range } = period;
  const [query, setQuery] = useState(defaultWorkQuery);
  const [browse, turn] = useState(period.month);
  const [folded, fold] = useState(false);
  const [limit, show] = useState(40);
  const [picks, pick] = useState(new Set<string>());
  const [checked, check] = useState(new Set<string>());
  const [edit, toggle] = useState(false);
  const [draft, prepare] = useState<Draft>();
  const anchor = useRef<string | undefined>(undefined);
  const mode = query.mode,
    removed = mode === "removed";
  const scoped = useMemo(() => workScope(data, site, range), [data, site, range]);
  const owners = useMemo(() => new Map(data.jobs.map((j) => [j.id, j])), [data.jobs]);
  const rows = useMemo(() => filterWork(scoped, owners, today, query), [scoped, owners, today, query]);
  const selected = useMemo(() => rows.filter((r) => checked.has(r.id)), [rows, checked]);
  const active = useMemo(
    () => data.shifts.filter((r) => !r.reason && (!site || site === r.job)),
    [data.shifts, site],
  );
  const index = useMemo(() => onDay(edit ? rows : active), [rows, edit, active]);
  const dates = useMemo(() => [...picks].sort(), [picks]);
  const hidden = scoped.filter((s) => s.reason).length;
  const month = period.mode === "month" ? period.month : browse;
  const go = (m: string) => {
    if (period.mode === "month") period.move(m);
    turn(m);
  };
  const monthRows = useMemo(() => active.filter((r) => r.day.startsWith(month)), [active, month]);
  const archived = !!site && owners.get(site)?.archived;
  const clearChecked = () => {
    check((old) => (old.size ? new Set() : old));
    anchor.current = undefined;
  };
  const clearDays = () => pick((old) => (old.size ? new Set() : old));
  const changeEdit = (next: boolean) => {
    clearChecked();
    toggle(next);
    if (next) fold(false);
  };
  const updateQuery = (delta: Partial<WorkQuery>) => {
    setQuery((v) => ({ ...v, ...delta }));
    clearChecked();
    show(40);
  };
  const switchTab = (next: WorkMode) => updateQuery({ mode: next, filter: "any" });
  useEffect(() => {
    clearChecked();
    show(40);
  }, [range?.from, range?.to, site]);
  useEffect(() => {
    if (period.mode === "range" && range) turn(range.from.slice(0, 7));
  }, [period.mode, range?.from]);
  useEffect(() => {
    clearDays();
  }, [site, period.mode]);
  useEffect(() => {
    clearChecked();
    clearDays();
    prepare(undefined);
  }, [data.rev]);
  const name = site ? owners.get(site)?.name : t("모든 근무지");
  const launch = (action: BatchAction, targets = selected, scope = name ?? "") => {
    if (store.busy || !targets.length) return;
    prepare({ action, rows: targets, scope, rev: data.rev });
  };
  const filtered =
    !!query.search.trim() || query.filter !== "any" || query.mode !== "all" || period.mode === "range";
  const resetRows = useMemo(() => resetCandidates(rows, month, picks, range), [rows, month, picks, range]);
  const resetTitle = filtered
    ? t("조회한 근무 초기화")
    : t(picks.size ? "이달 선택 날짜 초기화" : "이달 근무 초기화");
  const reset = () =>
    launch(
      "reset",
      resetRows,
      [
        name,
        displayMonth(month),
        picks.size ? t("선택한 날짜") : "",
        filtered ? t("조회 결과") : picks.size ? "" : t("한 달 전체"),
      ]
        .filter(Boolean)
        .join(" / "),
    );
  const openDay = (date: string) => store.open({ kind: "add", day: date, record: true, job: site });
  const setChecked = (value: Set<string>) => {
    anchor.current = undefined;
    check(value);
  };
  const selectOne = (id: string, shift: boolean) => {
    check(
      selectRows(
        checked,
        rows.map((s) => s.id),
        id,
        shift ? anchor.current : undefined,
      ),
    );
    if (!shift || !anchor.current) anchor.current = id;
  };
  const count = selected.length;
  const affected = mode === "removed" ? t("제외 내역") : t("근무 내역");
  const controls = (
    <button
      type="button"
      className="wp-edit"
      disabled={store.busy}
      aria-pressed={edit}
      onClick={() => changeEdit(!edit)}
    >
      <CheckSquare size={15} />
      {t(edit ? "수정 마치기" : "수정")}
    </button>
  );
  return (
    <>
      <section className="glass wp-visual" aria-label={t("근무 달력")}>
        <header className="wp-inline">
          <h2>
            <CalendarDays size={18} />
            {t("근무 달력")}
          </h2>
          <div className="wp-actions-sm">
            {edit ? (
              <small>
                {affected} / {rows.length}
              </small>
            ) : (
              <button
                type="button"
                className="wp-reset"
                onClick={reset}
                title={removed ? t("제외 내역") : resetTitle}
                disabled={store.busy || !resetRows.length}
              >
                <RotateCcw size={15} />
                {t("초기화")}
                {filtered && !removed && <small>{t("{0}건", [resetRows.length])}</small>}
              </button>
            )}
            {controls}
            <button
              className="icon-button"
              type="button"
              aria-label={t(folded ? "달력 펼치기" : "달력 접기")}
              aria-expanded={!folded}
              onClick={() => fold(!folded)}
            >
              {folded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
            </button>
          </div>
        </header>
        {!folded && (
          <div className="wp-split">
            <WorkMonth
              key={edit ? "edit-" + query.mode + query.filter + query.search + site : "record-" + site}
              month={month}
              today={today}
              go={go}
              rows={index}
              owners={owners}
              edit={edit}
              value={edit ? checked : picks}
              setValue={edit ? setChecked : pick}
              disabled={store.busy}
              quick={
                edit
                  ? undefined
                  : (date, items) => {
                      if (items.length === 1) store.open({ kind: "edit", day: date, shift: items[0].id });
                      else if (items.length > 1) {
                        go(date.slice(0, 7));
                        pick(new Set([date]));
                      } else if (!archived) openDay(date);
                    }
              }
            />
            {edit ? (
              <SelectionPanel
                edit
                rows={rows}
                value={checked}
                set={setChecked}
                open={launch}
                removed={removed}
                close={() => changeEdit(false)}
                busy={store.busy}
              />
            ) : archived ? (
              <aside className="wp-day-card">
                <strong>{name}</strong>
                <small>{t("근무 종료")}</small>
                <button type="button" onClick={() => store.open({ kind: "job", job: site, day })}>
                  {t("근무지 수정")}
                </button>
              </aside>
            ) : (
              <DaySummary
                store={store}
                data={data}
                days={dates}
                monthRows={monthRows}
                site={site}
                today={today}
                complete={(targets) => launch("done", targets, owners.get(targets[0].job)?.name)}
                clear={clearDays}
                unpick={(day) => pick(selectKeys(picks, [day], false))}
                openDay={openDay}
              />
            )}
          </div>
        )}
      </section>
      <WorkFeedback store={store} />
      <div className="wp-layout">
        <section className="wp-section glass wp-records">
          <div className="wp-inline">
            <h2>
              {t("근무 내역")} <small>{rows.length}</small>
            </h2>
            <Choices
              label="근무 내역"
              value={mode}
              choose={switchTab}
              items={[
                ["all", "전체"],
                ["planned", "예정"],
                ["done", "완료"],
                ["removed", t("제외 내역") + (hidden ? " " + hidden : "")],
              ]}
            />
          </div>
          <div className="wp-find">
            <div role="search">
              <Search size={15} />
              <input
                type="search"
                autoComplete="off"
                placeholder={t("근무지, 날짜, 시간, 메모")}
                aria-label={t("근무 검색")}
                value={query.search}
                onChange={(e) => updateQuery({ search: e.target.value })}
              />
            </div>
            <select
              aria-label={t("근무 구분 필터")}
              value={query.filter}
              onChange={(e) => updateQuery({ filter: e.target.value as WorkQuery["filter"] })}
            >
              {Object.entries(workFilters)
                .filter(([k]) =>
                  ["sick", "deleted", "cancelled"].includes(k) ? removed : !(removed && k === "late"),
                )
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {t(v)}
                  </option>
                ))}
            </select>
            <select
              aria-label={t("근무 정렬")}
              value={query.sort}
              onChange={(e) => updateQuery({ sort: e.target.value as WorkQuery["sort"] })}
            >
              {Object.entries(workOrders).map(([k, v]) => (
                <option key={k} value={k}>
                  {t(v)}
                </option>
              ))}
            </select>
            {(query.search || query.filter !== "any" || query.sort !== "regular" || query.mode !== "all") && (
              <button
                type="button"
                className="icon-button"
                title={t("필터 초기화")}
                aria-label={t("필터 초기화")}
                onClick={() => updateQuery(defaultWorkQuery)}
              >
                <RotateCcw size={15} />
              </button>
            )}
            {controls}
          </div>
          {edit && (
            <div className="wp-list-tools">
              <label>
                <input
                  type="checkbox"
                  disabled={!rows.length || store.busy}
                  checked={!!rows.length && count === rows.length}
                  onChange={() => setChecked(new Set(count === rows.length ? [] : rows.map((r) => r.id)))}
                />
                {t("전체 선택")} ({rows.length})
              </label>
              <small aria-live="polite">
                {t("{0}건 선택", [count])} / {formatMinutes(totalTime(selected))}
              </small>
              {removed ? (
                <button
                  type="button"
                  className="primary"
                  disabled={!count || store.busy}
                  onClick={() => launch("restore")}
                >
                  {t("선택 복구")}
                </button>
              ) : (
                <>
                  <button type="button" disabled={!count || store.busy} onClick={() => launch("edit")}>
                    {t("일괄 수정")}
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={!count || store.busy}
                    onClick={() => launch("remove")}
                  >
                    <Trash2 size={14} />
                    {t("선택 삭제")}
                  </button>
                </>
              )}
            </div>
          )}
          {rows.length ? (
            <ul className="wp-list">
              {rows.slice(0, limit).map((row) => (
                <ShiftRow
                  key={row.id}
                  shift={row}
                  today={today}
                  store={store}
                  owner={owners.get(row.job)!}
                  long={
                    !range || !inPeriod(row.day, range) || range.from.slice(0, 7) !== range.to.slice(0, 7)
                  }
                  range={range}
                  edit={edit}
                  checked={checked.has(row.id)}
                  toggle={(shift) => selectOne(row.id, shift)}
                />
              ))}
              {(rows.length > limit || limit > 40) && (
                <li className="wp-more">
                  {rows.length > limit && (
                    <button type="button" onClick={() => show(limit + 40)}>
                      {t("더 보기")} ({rows.length - limit})
                    </button>
                  )}
                  {limit > 40 && (
                    <button type="button" onClick={() => show(40)}>
                      {t("접기")}
                    </button>
                  )}
                </li>
              )}
            </ul>
          ) : (
            <div className="wp-none">
              <CalendarPlus size={24} />
              <span>
                {t(
                  query.search || query.filter !== "any"
                    ? "검색 결과가 없습니다."
                    : removed
                      ? "제외된 근무가 없습니다."
                      : mode === "done"
                        ? "완료한 근무가 없습니다."
                        : "등록된 근무가 없습니다.",
                )}
              </span>
              {!removed && !archived && mode !== "done" && !edit && (
                <button
                  type="button"
                  onClick={() =>
                    store.open({
                      kind: "add",
                      day: range && !inPeriod(day, range) ? range.from : day,
                      job: site,
                    })
                  }
                >
                  <Plus size={15} />
                  {t("근무 추가")}
                </button>
              )}
            </div>
          )}
        </section>
        {children}
      </div>
      {draft && draft.rev === data.rev && (
        <WorkBatchDialog
          {...draft}
          store={store}
          data={data}
          close={(saved) => {
            prepare(undefined);
            if (saved) {
              clearChecked();
              if (draft.action === "reset") clearDays();
              if (draft.action === "restore") switchTab("all");
            }
          }}
        />
      )}
    </>
  );
}
function ShiftRow({
  shift: s,
  range,
  owner,
  store,
  long,
  today,
  edit,
  checked,
  toggle,
}: {
  shift: Shift;
  range?: Range;
  owner: Job;
  store: WorkStore;
  long: boolean;
  today: string;
  edit: boolean;
  checked: boolean;
  toggle: (range: boolean) => void;
}) {
  const term = termsOn(owner, s.day);
  const parts = shiftParts(owner, s, store.data!.rates).filter((p) => inPeriod(p.day, range));
  const amount = parts.some((p) => p.amount === undefined)
    ? undefined
    : parts.reduce((sum, p) => sum + (p.amount ?? 0), inPeriod(s.day, range) ? s.adjustment : 0);
  const [restoreError, setError] = useState("");
  async function restore() {
    const restored: Shift = { ...s, reason: "" };
    if (overlap(store.data!.shifts, [restored])) {
      setError("같은 시간에 다른 근무가 있습니다. 먼저 시간을 조정하세요.");
      return;
    }
    setError("");
    await store.save({ editShifts: [restored] });
  }
  return (
    <li
      className="wp-row"
      data-done={s.done}
      data-removed={!!s.reason}
      data-id={s.id}
      data-edit={edit}
      data-checked={checked}
      onClick={(e) => {
        if (edit && !store.busy && !(e.target as Element).closest("button,input,label")) toggle(e.shiftKey);
      }}
    >
      {edit && (
        <input
          className="wp-select-box"
          type="checkbox"
          disabled={store.busy}
          checked={checked}
          aria-label={t("{0} {1} {2} 선택", [formatDate(s.day, "long"), owner.name, shiftLabel(s)])}
          onChange={(e) => toggle(!!(e.nativeEvent as MouseEvent).shiftKey)}
        />
      )}

      <div className="wp-date" data-dow={weekday(s.day)}>
        <strong>{Number(s.day.slice(-2))}</strong>
        <small>{t(weekdays[weekday(s.day)])}</small>
      </div>
      <div className="wp-row-name">
        <strong>
          {s.day === today && !s.reason ? t("오늘") + " / " : long ? s.day.slice(0, 7) + " / " : ""}
          {owner.name}
        </strong>
        <div>
          <bdi dir="ltr">{shiftLabel(s)}</bdi>
          {range && s.day < range.from && <small className="wp-tag">{t("전날 시작")}</small>}
          {s.pause > 0 && <small>{t("휴게 {0}", [formatMinutes(s.pause)])}</small>}
          <small className="wp-tag" data-duty={shiftTag(s, owner)}>
            {t(shiftTags[shiftTag(s, owner)])}
          </small>
          {s.overtime && <small className="wp-tag">{t("연장 {0}", [formatMinutes(paid(s.overtime))])}</small>}
          {s.reason && <small>{t(reasonLabels[s.reason])}</small>}
        </div>
        {s.adjustment !== 0 && !s.reason && (
          <small className="wp-adjust">
            {t("조정액")} {s.adjustment > 0 ? "+" : ""}
            {won(s.adjustment)}
          </small>
        )}
        {s.note && <small className="wp-note">{s.note}</small>}
      </div>
      <div className="wp-row-pay">
        {!s.reason && (
          <strong>
            {term.basis === "hour"
              ? amount === undefined
                ? t("시급 미등록")
                : won(amount)
              : rateText(term, s.day, store.data!.rates)}
          </strong>
        )}
        <small>{formatMinutes(parts.reduce((sum, part) => sum + part.minutes, 0))}</small>
      </div>
      {!edit && (
        <div className="wp-row-buttons">
          {s.reason ? (
            <button type="button" onClick={() => void restore()} disabled={store.busy}>
              <ArchiveRestore size={15} />
              {t("복구")}
            </button>
          ) : (
            <>
              {s.done ? (
                <span className="wp-done">
                  <Check size={14} />
                  {t("완료")}
                </span>
              ) : (
                <button
                  type="button"
                  className="wp-checkout-btn"
                  onClick={() => store.open({ kind: "finish", shift: s.id, day: s.day })}
                >
                  {t("근무 완료")}
                </button>
              )}
              {!owner.archived && s.day < lastDay && (
                <button
                  type="button"
                  className="icon-button"
                  disabled={store.busy}
                  aria-label={t("근무 복사")}
                  title={t("근무 복사")}
                  onClick={() =>
                    store.open({ kind: "add", day: addDays(s.day, 1), job: s.job, copyOf: s.id })
                  }
                >
                  <Copy size={15} />
                </button>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label={t("근무 수정")}
                title={t("근무 수정")}
                onClick={() => store.open({ kind: "edit", shift: s.id, day: s.day })}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={t("근무 삭제")}
                title={t("근무 삭제")}
                onClick={() => store.open({ kind: "remove", shift: s.id, day: s.day })}
              >
                <Trash2 size={15} />
              </button>
            </>
          )}
        </div>
      )}
      {restoreError && (
        <small className="wp-warn" role="alert">
          {t(restoreError)}
        </small>
      )}
    </li>
  );
}
