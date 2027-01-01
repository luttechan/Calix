import { useEffect, useRef, useMemo, useState } from "react";
import {
  ArchiveRestore,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  Plus,
  Repeat2,
  Trash2,
  Undo2,
  X,
  RotateCcw,
  ListFilter,
  CheckSquare,
} from "lucide-react";
import { t } from "./i18n";
import { formatDate } from "./plannerData";
import { Choices, DateBox, NumberBox } from "./WorkPayTerms";
import { newId, won } from "./workPay";
import { PeriodSelect } from "./FinancePeriod";
import {
  accountKinds,
  accountsAt,
  categories,
  entryKinds,
  entryWrites,
  flow,
  ledgerEntry,
  newEntry,
  shownAmount,
  totals,
  type Account,
  type Entry,
  type Plan,
} from "./ledgerData";
import {
  AccountField,
  amt,
  BookDialog,
  CalendarLink,
  CashField,
  Edit,
  Metric,
  NoRows,
  OptionalDate,
  Panel,
  SelectField,
  Summary,
  Switch,
  TextField,
  useFormRow,
  useLedger,
} from "./LedgerUI";
import { Upcoming } from "./LedgerUpcoming";
import { displayMonth } from "./dateEra";
import { Modal } from "./App";
import { selectKeys, selectRows } from "./workBatch";
import {
  entryRows,
  entryOrigins,
  entryOrder,
  clearFilter,
  selectionStats,
  type SelectionOptions,
} from "./entrySelection";

export function EntryDialog({ initial, close }: { initial: Entry; close: () => void }) {
  const { data, today } = useLedger();
  const [e, patch] = useFormRow(initial);
  const [deleting, remove] = useState(false);
  const editing = data.entries.some((row) => row.id === e.id);
  const manual = e.origin === "manual",
    transfer = e.kind === "transfer";
  const options = e.kind === "in" ? categories.in : categories.out;
  const exact = e.kind === "save" || e.kind === "draw";
  const receipt = e.origin === "job" || e.origin === "award";
  const valid =
    !!e.title.trim() &&
    amt(e.amount) &&
    e.amount >= e.principal &&
    (!transfer || e.to !== e.account) &&
    (!receipt || e.day <= today);
  const record = { ...e, title: e.title.trim(), note: e.note.trim(), removed: deleting };
  const writes = entryWrites(data, deleting ? { ...initial, removed: true } : record);
  const balance = useMemo(() => {
    if (initial.origin !== "award") return 0;
    const amount = data.awards.find((a) => a.id === initial.ref)?.amount ?? 0;
    return (
      amount -
      data.entries.reduce(
        (sum, r) =>
          sum +
          (r.origin === "award" && !r.removed && r.ref === initial.ref && r.id !== initial.id ? r.amount : 0),
        0,
      )
    );
  }, [data, initial]);
  const title = deleting
    ? "거래 삭제"
    : editing
      ? "거래 수정"
      : e.origin === "card"
        ? "카드 대금 결제"
        : e.origin === "award"
          ? "장학금 입금"
          : e.origin === "job"
            ? "급여 입금"
            : e.origin === "product"
              ? entryKinds[e.kind]
              : e.origin === "rule"
                ? "정기 거래 확인"
                : "거래 추가";
  return (
    <BookDialog
      title={title}
      original={initial}
      current={e}
      valid={deleting || valid}
      writes={writes}
      close={close}
      save={deleting ? "삭제" : editing ? "저장" : manual ? "거래 추가" : "기록"}
      cancelRemoval={deleting ? () => remove(false) : undefined}
      left={editing && !deleting && (
        <button type="button" className="danger" onClick={() => remove(true)}>
          <Trash2 size={15} />
          {t("삭제")}
        </button>
      )}
    >
      {deleting ? (
        <>
          <strong>
            {initial.title} / {won(initial.amount)}
          </strong>
          <p>{t("잔액에서 제외됩니다. ‘수입과 지출’의 ‘삭제 내역’에서 복구할 수 있습니다.")}</p>
        </>
      ) : (
        <>
          {manual && (
            <Choices
              label="거래 유형"
              value={e.kind}
              items={[
                ["out", "지출"],
                ["in", "수입"],
                ["transfer", "이체"],
              ]}
              choose={(kind) =>
                patch({
                  kind,
                  category: kind === "in" ? "급여" : kind === "out" ? "식비" : "이체",
                  to:
                    kind === "transfer"
                      ? (data.accounts.find((a) => !a.archived && a.id !== e.account)?.id ?? "")
                      : "",
                  title: e.title === "계좌 이체" ? "" : e.title,
                })
              }
            />
          )}
          {e.origin === "job" && (
            <div className="wp-message">
              {displayMonth(e.stamp.slice(0, 7))} {t("근무분")} / {t("실제 입금액 기준")}
            </div>
          )}
          {e.origin === "card" && (
            <div className="wp-message">
              {displayMonth(e.stamp)} {t("결제분은 이체로 기록")}
            </div>
          )}
          <div className="wp-pair">
            <DateBox
              label={e.kind === "in" ? "입금일" : "거래일"}
              day={e.day}
              onChange={(day) => patch({ day })}
              max={receipt ? today : undefined}
            />
            {exact ? (
              <div className="wp-field">
                <span>{t("거래 금액")}</span>
                <strong className="wp-fixed">{won(e.amount)}</strong>
              </div>
            ) : (
              <CashField
                label={e.kind === "in" ? "입금액" : "금액"}
                value={e.amount}
                set={(amount) => patch({ amount })}
              />
            )}
          </div>
          {receipt && e.day > today && (
            <small role="alert" className="wp-warn">
              {t("미래 날짜에는 입금을 기록할 수 없습니다.")}
            </small>
          )}
          <TextField
            focus
            label="내용"
            placeholder={transfer ? "카드 대금, 통장 이체" : "거래처 또는 항목"}
            value={e.title}
            set={(title) => patch({ title })}
          />
          <div className="wp-pair">
            <AccountField
              value={e.account}
              set={(account) => patch({ account })}
              label={transfer ? "출금 계좌" : "계좌와 카드"}
            />
            {e.origin === "card" ? (
              <div className="wp-field">
                <span>{t("결제 카드")}</span>
                <strong className="wp-fixed">{data.accounts.find((a) => a.id === e.to)?.name}</strong>
              </div>
            ) : transfer ? (
              <AccountField value={e.to} set={(to) => patch({ to })} label="입금 계좌" />
            ) : manual ? (
              <SelectField
                label="분류"
                value={e.category}
                items={Object.fromEntries(options.map((c) => [c, c]))}
                set={(category) => patch({ category })}
              />
            ) : (
              <div className="wp-field">
                <span>{t("분류")}</span>
                <strong className="wp-fixed">{t(e.category)}</strong>
              </div>
            )}
          </div>
          {transfer && e.account === e.to && (
            <small className="wp-warn">{t("서로 다른 계좌를 선택하세요.")}</small>
          )}
          {e.amount < e.principal && (
            <small role="alert" className="wp-warn">
              {t("원금보다 작은 금액입니다.")}
            </small>
          )}
          {(e.kind === "redeem" || e.kind === "repay") && (
            <div className="wp-message">
              {t("원금")} {won(e.principal)} / {t(e.kind === "repay" ? "이자" : "세후 수익")}{" "}
              {won(e.amount - e.principal)}
            </div>
          )}
          {e.origin === "award" &&
            (!writes.length ? (
              <small role="alert" className="wp-warn">
                {t("선발액을 초과합니다. 장학금 내역에서 선발액을 확인하세요.")}
              </small>
            ) : (
              balance > 0 && (
                <div className="wp-inline wp-message">
                  <span>{t("이번 입금 후 남은 장학금")}</span>
                  <strong>{won(balance - (amt(e.amount) ? e.amount : 0))}</strong>
                </div>
              )
            ))}
          <TextField note label="메모" value={e.note} set={(note) => patch({ note })} />
        </>
      )}
    </BookDialog>
  );
}

export function EntryList({ rows, selection }: { rows: Entry[]; selection?: Selection }) {
  const { data, book, record } = useLedger();
  const accounts = new Map(data.accounts.map((a) => [a.id, a.name]));
  const [failed, error] = useState("");
  const name = (id: string) => accounts.get(id) ?? t("기본 지갑");
  async function restore(e: Entry) {
    if (e.origin !== "manual" && ledgerEntry(data, e.origin, e.ref, e.stamp)) {
      error(e.id);
      return;
    }
    const writes = entryWrites(data, { ...e, removed: false });
    if (!writes.length) {
      error(e.id);
      return;
    }
    if (await book.save({ writes })) error("");
  }
  if (!rows.length) return <NoRows>{t("거래 내역이 없습니다.")}</NoRows>;
  return (
    <ul className="lg-lines">
      {rows.map((e) => (
        <li key={e.id} className="lg-line" data-selected={selection?.checked.has(e.id)} data-entry={e.id}>
          {selection && (
            <input
              className="lg-entry-check"
              type="checkbox"
              disabled={book.busy}
              aria-label={t("{0} {1} 선택", [formatDate(e.day, "long"), e.title])}
              checked={selection.checked.has(e.id)}
              onChange={(ev) => selection.toggle(e.id, !!(ev.nativeEvent as MouseEvent).shiftKey)}
            />
          )}
          <button
            type="button"
            className="lg-row"
            aria-pressed={selection?.checked.has(e.id)}
            onClick={(ev) => (selection ? selection.toggle(e.id, ev.shiftKey) : record(e))}
            disabled={book.busy || (!selection && e.removed)}
          >
            <span
              className="lg-icon"
              data-tone={e.kind === "transfer" ? undefined : flow(e) > 0 ? "in" : "out"}
            >
              {e.kind === "transfer" ? (
                <ArrowLeftRight size={17} />
              ) : flow(e) > 0 ? (
                <ArrowDownLeft size={18} />
              ) : (
                <ArrowUpRight size={18} />
              )}
            </span>
            <span className="lg-name">
              <strong>{e.title}</strong>
              <small>
                {formatDate(e.day, "long")} / {t(e.category)} / {name(e.account)}
                {e.kind === "transfer" ? " → " + name(e.to) : ""}
              </small>
              {e.note && <small>{e.note}</small>}
            </span>
            <b data-tone={e.kind === "transfer" ? undefined : flow(e) > 0 ? "in" : "out"}>{shownAmount(e)}</b>
          </button>
          {!selection && e.removed && (
            <button type="button" disabled={book.busy} onClick={() => void restore(e)}>
              <ArchiveRestore size={14} />
              {t("복구")}
            </button>
          )}
          {failed === e.id && (
            <small role="alert" className="wp-warn">
              {t(
                e.origin === "award"
                  ? "지급 방식이나 남은 선발액을 확인하세요."
                  : "이미 기록했거나 지급 방식이 바뀐 거래입니다.",
              )}
            </small>
          )}
        </li>
      ))}
    </ul>
  );
}

function PlanDialog({ initial, close }: { initial: Plan; close: () => void }) {
  const [row, set] = useFormRow(initial);
  const options = categories[row.kind];
  return (
    <BookDialog
      title="정기 거래"
      original={initial}
      current={row}
      valid={!!row.name.trim() && amt(row.amount) && (!row.end || row.end >= row.start)}
      writes={[{ table: "plans", record: { ...row, name: row.name.trim() } }]}
      close={close}
    >
      <Choices
        label="거래 유형"
        value={row.kind}
        choose={(kind) => set({ kind, category: categories[kind][0] })}
        items={[
          ["out", "지출"],
          ["in", "수입"],
        ]}
      />
      <TextField
        label="항목"
        value={row.name}
        set={(name) => set({ name })}
        focus
        placeholder="월세, 용돈, 구독료"
      />
      <div className="wp-pair">
        <CashField label="금액" value={row.amount} set={(amount) => set({ amount })} />
        <SelectField
          label="분류"
          value={row.category}
          items={Object.fromEntries(options.map((c) => [c, c]))}
          set={(category) => set({ category })}
        />
        <AccountField value={row.account} set={(account) => set({ account })} />
        <NumberBox
          label="반복 주기"
          value={row.interval}
          onChange={(interval) => set({ interval })}
          min={1}
          max={12}
          unit="개월"
        />
        <DateBox label="첫 거래일" day={row.start} onChange={(start) => set({ start })} />
        <OptionalDate label="종료일" value={row.end} set={(end) => set({ end })} initial={row.start} />
      </div>
      {row.end && row.end < row.start && (
        <small className="wp-warn">{t("종료일이 첫 거래일보다 빠릅니다.")}</small>
      )}
      <Switch on={row.archived} toggle={(archived) => set({ archived })}>
        {t("반복 중단")}
      </Switch>
      <small>{t("달력에 예정일이 표시됩니다. 입출금을 확인한 건만 잔액에 반영합니다.")}</small>
    </BookDialog>
  );
}

type Selection = { checked: ReadonlySet<string>; toggle: (id: string, extend: boolean) => void };
type EntryUndo = { rev: string; ids: string[]; removed: boolean };

function EditableEntries({
  rows,
  removed,
  edit,
  limit,
  show,
  finish,
}: {
  rows: Entry[];
  removed: boolean;
  edit: boolean;
  limit: number;
  show: (n: number) => void;
  finish: () => void;
}) {
  const { book, data } = useLedger();
  const [checked, set] = useState(new Set<string>());
  const last = useRef<string | undefined>(undefined);
  const [confirm, ask] = useState(false);
  const visible = rows.slice(0, limit);
  const pending = useMemo(() => rows.filter((e) => checked.has(e.id)), [rows, checked]);
  const [cap, view] = useState(60);
  const count = pending.length;
  const [undo, remember] = useState<EntryUndo>();
  const snapshot = useMemo(() => selectionStats(pending), [pending]);
  const whole = count === rows.length && !!count;
  const master = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (master.current) master.current.indeterminate = !whole && count > 0;
  }, [count, whole, edit]);
  useEffect(() => {
    last.current = undefined;
    set(new Set());
    ask(false);
  }, [rows, edit]);
  const mark = (v: Set<string>) => {
    set(v);
    last.current = undefined;
  };
  const toggle = (id: string, shift: boolean) => {
    set(
      selectRows(
        checked,
        rows.map((e) => e.id),
        id,
        shift ? last.current : undefined,
      ),
    );
    if (!last.current || !shift) last.current = id;
  };
  async function apply(ids: string[], remove: boolean, back = false) {
    if (book.busy || !ids.length) return;
    if (
      await book.save({ entrySelection: { ids, removed: remove } }, (next) =>
        remember(back ? undefined : { ids, removed: remove, rev: next.rev }),
      )
    ) {
      set(new Set());
      ask(false);
      finish();
    }
  }
  const canUndo = undo && undo.rev === data.rev;
  const label = removed ? "선택 복구" : "선택 삭제";
  return (
    <>
      {canUndo && undo && (
        <div className="work-feedback" role="status">
          <span>{t(undo.removed ? "거래 {0}건 삭제" : "거래 {0}건 복구", [undo.ids.length])}</span>
          <button
            type="button"
            disabled={book.busy}
            onClick={() => void apply(undo.ids, !undo.removed, true)}
          >
            <Undo2 size={15} />
            {t("실행 취소")}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t("닫기")}
            onClick={() => remember(undefined)}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {edit && rows.length > 0 && (
        <div className="lg-select-tools">
          <div className="wp-inline">
            <label>
              <input
                ref={master}
                type="checkbox"
                disabled={book.busy || !rows.length}
                checked={whole}
                onChange={() => mark(new Set(whole ? [] : rows.map((e) => e.id)))}
              />
              {t("전체 선택")} ({rows.length})
            </label>
            {rows.length > limit && (
              <button
                type="button"
                onClick={() =>
                  mark(
                    selectKeys(
                      checked,
                      visible.map((e) => e.id),
                    ),
                  )
                }
              >
                {t("표시된 {0}건 선택", [visible.length])}
              </button>
            )}
            <button
              type="button"
              onClick={() => mark(new Set(rows.filter((r) => !checked.has(r.id)).map((r) => r.id)))}
              disabled={!rows.length}
            >
              {t("선택 반전")}
            </button>
            <button type="button" disabled={!count} onClick={() => mark(new Set())}>
              {t("선택 해제")}
            </button>
            <button
              type="button"
              disabled={book.busy || !count}
              className={removed ? "primary" : "danger"}
              onClick={() => ask(true)}
            >
              {removed ? <ArchiveRestore size={14} /> : <Trash2 size={14} />}
              {t(label)}
            </button>
          </div>
          <div className="lg-selection-sums" aria-live="polite">
            <strong>{t("{0}건 선택", [count])}</strong>
            <span>
              {t("수입")} {won(snapshot.received)}
            </span>
            <span>
              {t("지출")} {won(snapshot.spent)}
            </span>
            {snapshot.transfer > 0 && (
              <span>
                {t("이체")} {won(snapshot.transfer)}
              </span>
            )}
          </div>
        </div>
      )}
      {visible.length > 0 && <EntryList rows={visible} selection={edit ? { checked, toggle } : undefined} />}
      {rows.length > limit && (
        <button type="button" onClick={() => show(limit + 40)}>
          {t("더 보기")} ({rows.length - limit})
        </button>
      )}
      {limit > 40 && rows.length > 40 && (
        <button type="button" onClick={() => show(40)}>
          {t("접기")}
        </button>
      )}
      {confirm && edit && count > 0 && (
        <Modal
          title={t(label)}
          className="wp-dialog lg-dialog wp-batch"
          onClose={() => {
            if (!book.busy) ask(false);
          }}
        >
          <div className="wp-form">
            <strong>{t(removed ? "거래 {0}건을 복구할까요?" : "거래 {0}건을 삭제할까요?", [count])}</strong>
            {!removed && <small>{t("삭제 내역에서 복구할 수 있습니다.")}</small>}
            {!!snapshot.origins.length && (
              <small className="wp-warn">
                {t("함께 변경되는 내역")}　{snapshot.origins.map((o) => t(entryOrigins[o])).join(", ")}
              </small>
            )}
            <ul className="wp-changes">
              {pending.slice(0, cap).map((e) => (
                <li key={e.id}>
                  <div>
                    <strong>{e.title}</strong>
                    <small>
                      {formatDate(e.day, "long")} / {shownAmount(e)}
                    </small>
                  </div>
                  <button
                    className="icon-button"
                    type="button"
                    disabled={book.busy}
                    title={t("선택에서 제외")}
                    aria-label={t("{0} 선택에서 제외", [e.title])}
                    onClick={() => {
                      toggle(e.id, false);
                      if (count === 1) ask(false);
                    }}
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
              {count > cap && (
                <li>
                  <button type="button" onClick={() => view(cap + 60)}>
                    {t("더 보기")} ({count - cap})
                  </button>
                </li>
              )}
            </ul>
            {book.error && (
              <small role="alert" className="wp-warn">
                {t(book.error)}
              </small>
            )}
            <footer className="wp-actions">
              <span />
              <button type="button" disabled={book.busy} onClick={() => ask(false)}>
                {t("취소")}
              </button>
              <button
                type="button"
                className={removed ? "primary" : "danger"}
                disabled={book.busy}
                onClick={() =>
                  void apply(
                    pending.map((e) => e.id),
                    !removed,
                  )
                }
              >
                {t(removed ? "{0}건 복구" : "{0}건 삭제", [count])}
              </button>
            </footer>
          </div>
        </Modal>
      )}
    </>
  );
}

export function Entries() {
  const { period, data, day } = useLedger();
  const [options, apply] = useState(clearFilter);
  const searchInput = useRef<HTMLInputElement>(null);
  const { filter, account, query } = options;
  const [advanced, refine] = useState(false);
  const [multi, toggleEdit] = useState(false);
  const filterCount =
    Number(options.origin !== "*") +
    Number(options.category !== "*") +
    Number(!!options.min) +
    Number(!!options.max);
  const constrained = filterCount > 0 || !!query.trim() || account !== "*";
  const filtered = constrained || filter !== "all" || options.order !== "recent";
  const labels = useMemo(
    () => [...new Set(data.entries.map((e) => e.category))].sort((a, b) => a.localeCompare(b, "ko")),
    [data.entries],
  );
  const [limit, show] = useState(40);
  const [plan, edit] = useState<Plan>();
  const [stopped, toggle] = useState(false);
  const patch = (delta: Partial<SelectionOptions>) => {
    apply((opt) => ({ ...opt, ...delta }));
    show(40);
  };
  const rows = useMemo(() => entryRows(data, period.range, options), [data, period.range, options]);
  const snapshot = totals(rows);
  const plans = data.plans.filter((r) => stopped === r.archived);
  return (
    <>
      <div className="wp-top">
        <PeriodSelect period={period} />
        <button
          type="button"
          onClick={() =>
            edit({
              id: newId(),
              name: "",
              amount: 0,
              category: "구독",
              kind: "out",
              account: "",
              start: day,
              end: "",
              interval: 1,
              archived: false,
            })
          }
        >
          <Repeat2 size={16} />
          {t("정기 거래 추가")}
        </button>
      </div>
      {filter !== "removed" && (
        <Summary>
          <Metric label="수입" tone="in" amount={snapshot.received} />
          <Metric label="지출" tone="out" amount={snapshot.spent} />
          <Metric label="수입 − 지출" amount={snapshot.net} />
        </Summary>
      )}
      <div className="lg-board">
        <Panel
          title="거래 내역"
          action={
            <Choices
              label="유형"
              value={filter}
              choose={(value) => patch({ filter: value })}
              items={[
                ["all", "전체"],
                ["in", "수입"],
                ["out", "지출"],
                ["transfer", "자금 이동"],
                ["removed", "삭제 내역"],
              ]}
            />
          }
        >
          <div className="lg-search">
            <input
              type="search"
              ref={searchInput} aria-label={t("거래 검색")}
              value={query}
              placeholder={t("내용, 계좌, 날짜, 금액")}
              onChange={(e) => patch({ query: e.target.value })}
            />
            <select
              aria-label={t("계좌 필터")}
              value={account}
              onChange={(e) => patch({ account: e.target.value })}
            >
              <option value="*">{t("모든 계좌")}</option>
              <option value="">{t("기본 지갑")}</option>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="lg-refine"
              aria-expanded={advanced}
              onClick={() => refine(!advanced)}
            >
              <ListFilter size={15} />
              {t("상세 필터")}
              {filterCount > 0 ? " (" + filterCount + ")" : ""}
            </button>
            <button type="button" aria-pressed={multi} className="wp-edit" disabled={!multi && !rows.length} onClick={() => toggleEdit(!multi)}>
              <CheckSquare size={15} />
              {t(multi ? "수정 마치기" : "수정")}
            </button>
          </div>
          {advanced && (
            <div className="lg-refine-fields wp-form">
              <div className="wp-pair">
                <select
                  aria-label={t("거래 출처")}
                  value={options.origin}
                  onChange={(e) => patch({ origin: e.target.value as SelectionOptions["origin"] })}
                >
                  <option value="*">{t("모든 출처")}</option>
                  {Object.entries(entryOrigins).map(([id, name]) => (
                    <option key={id} value={id}>
                      {t(name)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t("거래 분류 필터")}
                  value={options.category}
                  onChange={(e) => patch({ category: e.target.value })}
                >
                  <option value="*">{t("모든 분류")}</option>
                  {labels.map((s) => (
                    <option key={s} value={s}>
                      {t(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="wp-pair">
                <NumberBox
                  label="최소 금액"
                  max={999999999999}
                  optional
                  value={options.min}
                  onChange={(min) => patch({ min })}
                />
                <NumberBox
                  label="최대 금액"
                  max={999999999999}
                  optional
                  value={options.max}
                  onChange={(max) => patch({ max })}
                />
              </div>
              {options.max > 0 && options.min > options.max && (
                <small role="alert" className="wp-warn">
                  {t("최대 금액이 최소 금액보다 작습니다.")}
                </small>
              )}
            </div>
          )}
          <div className="wp-inline lg-result-order">
            <small role="status">
              {rows.length
                ? t("거래 {0}건", [rows.length])
                : constrained
                  ? t("검색 결과 없음")
                  : filter === "removed"
                    ? t("삭제 내역이 없습니다.")
                    : t("거래 내역이 없습니다.")}
            </small>
            {filtered && (
              <button type="button" onClick={() => { patch(clearFilter); searchInput.current?.focus(); }}>
                <RotateCcw size={14} />
                {t("필터 초기화")}
              </button>
            )}
            <select
              aria-label={t("거래 정렬")}
              value={options.order}
              onChange={(e) => patch({ order: e.target.value as SelectionOptions["order"] })}
            >
              {Object.entries(entryOrder).map(([key, value]) => (
                <option key={key} value={key}>
                  {t(value)}
                </option>
              ))}
            </select>
          </div>
          <EditableEntries
            rows={rows}
            removed={filter === "removed"}
            edit={multi}
            limit={limit}
            show={show}
            finish={() => toggleEdit(false)}
          />
        </Panel>
        <div className="lg-stack">
          <Upcoming only="entries" />
          <Panel
            title="정기 거래"
            action={
              (stopped || data.plans.some((p) => p.archived)) && (
                <button type="button" className="text-button" onClick={() => toggle(!stopped)}>
                  {t(stopped ? "진행 중" : "중단 내역")}
                </button>
              )
            }
          >
            {!plans.length && (
              <NoRows>{t(stopped ? "중단한 거래 없음" : "정기 거래 없음")}</NoRows>
            )}
            {plans.map((p) => (
              <button key={p.id} className="lg-row" type="button" onClick={() => edit(p)}>
                <span className="lg-name">
                  <strong>{p.name}</strong>
                  <small>
                    {p.start} / {p.interval === 1 ? t("매월") : t("{0}개월마다", [p.interval])}
                  </small>
                </span>
                <b data-tone={p.kind}>
                  {p.kind === "in" ? "+" : "−"}
                  {won(p.amount)}
                </b>
              </button>
            ))}
          </Panel>
        </div>
      </div>
      {plan && <PlanDialog initial={plan} close={() => edit(undefined)} />}
    </>
  );
}

function AccountDialog({ initial, close }: { initial: Account; close: () => void }) {
  const { data } = useLedger();
  const [row, set] = useFormRow(initial);
  const duplicate = data.accounts.some((a) => a.name.trim() === row.name.trim() && a.id !== row.id);
  const card = row.kind === "credit";
  const fixed = data.entries.some((e) => e.origin === "card" && !e.removed && e.ref === row.id);
  return (
    <BookDialog
      title="계좌와 카드"
      original={initial}
      current={row}
      valid={!!row.name.trim() && !duplicate && Number.isInteger(row.opening) && (!card || row.opening <= 0)}
      writes={[{ table: "accounts", record: { ...row, name: row.name.trim() } }]}
      close={close}
    >
      {fixed ? (
        <small>{t("결제 내역이 있는 신용카드")}</small>
      ) : (
        <SelectField
          label="구분"
          items={accountKinds}
          value={row.kind}
          set={(kind) => set({ kind, opening: kind === "credit" ? -Math.abs(row.opening) : row.opening })}
        />
      )}
      <TextField
        label="별칭"
        value={row.name}
        set={(name) => set({ name })}
        focus
        placeholder="생활비 통장, 교통카드"
      />
      {duplicate && <small className="wp-warn">{t("이미 사용 중인 별칭입니다.")}</small>}
      <CashField
        label={card ? "최초 미결제액" : "시작 잔액"}
        value={card ? -row.opening : row.opening}
        zero
        negative={!card}
        set={(v) => set({ opening: card ? -v : v })}
      />
      {card && (
        <NumberBox
          label="매월 결제일"
          value={row.payday}
          onChange={(payday) => set({ payday })}
          min={1}
          max={31}
          unit="일"
        />
      )}
      <Switch on={row.archived} toggle={(archived) => set({ archived })}>
        {t("목록에서 숨기기 (잔액과 거래 유지)")}
      </Switch>
      <small>{t("계좌번호나 카드번호는 입력하지 마세요.")}</small>
    </BookDialog>
  );
}
export function Accounts() {
  const { data, today, record, period } = useLedger();
  const [selected, edit] = useState<Account>();
  const [all, toggle] = useState(false);
  const balances = accountsAt(data, today);
  const sum = [...balances.values()].reduce((s, v) => s + v, 0);
  const accounts: Account[] = [
    { id: "", name: t("기본 지갑"), opening: 0, kind: "cash", payday: 1, archived: false },
    ...data.accounts,
  ];
  const card = accounts.reduce(
    (n, a) => (a.kind === "credit" ? n + Math.max(0, -balances.get(a.id)!) : n),
    0,
  );
  return (
    <>
      {accounts.some((a) => a.kind === "credit") && (
        <div className="wp-top">
          <PeriodSelect period={period} monthly />
          <small>{t("카드 결제월")}</small>
        </div>
      )}
      <Summary>
        <Metric label="계좌와 지갑 순잔액" amount={sum} />
        <Metric label="카드 미결제" amount={card} tone="out" />
        <Metric label="기준일" amount={formatDate(today, "long")} />
      </Summary>
      <div className="lg-board">
        <Panel
          title="계좌와 카드"
          action={
            <button
              type="button"
              className="primary"
              onClick={() =>
                edit({ id: newId(), name: "", opening: 0, kind: "bank", payday: 15, archived: false })
              }
            >
              <Plus size={16} />
              {t("계좌 또는 카드 추가")}
            </button>
          }
        >
          {accounts
            .filter((a) => all || !a.archived)
            .map((a) => {
              const amount = balances.get(a.id)!;
              const bill = a.kind === "credit" ? ledgerEntry(data, "card", a.id, period.month) : undefined;
              return (
                <div className="lg-line lg-account" key={a.id}>
                  <span className="lg-icon">
                    <CreditCard size={17} />
                  </span>
                  <span className="lg-name">
                    <strong>{a.name}</strong>
                    <small>
                      {t(accountKinds[a.kind])}
                      {a.kind === "credit" && " / " + t("매월 {0}일 결제", [a.payday])}
                      {a.archived && " / " + t("숨김")}
                    </small>
                  </span>
                  <b data-tone={amount < 0 ? "out" : undefined}>{won(amount)}</b>
                  {accounts.length > 1 && (
                    <button
                      type="button"
                      disabled={a.archived}
                      onClick={() =>
                        record(
                          bill ?? {
                            ...newEntry(today, "transfer"),
                            ...(a.kind === "credit"
                              ? { origin: "card" as const, ref: a.id, stamp: period.month }
                              : {}),
                            title: a.kind === "credit" ? t("카드 대금") : t("계좌 이체"),
                            amount: a.kind === "credit" ? Math.max(0, -amount) : 0,
                            account: a.kind === "credit" ? "" : a.id,
                            to:
                              a.kind === "credit"
                                ? a.id
                                : a.id
                                  ? ""
                                  : (data.accounts.find((i) => !i.archived)?.id ?? ""),
                          },
                        )
                      }
                    >
                      {t(bill ? "결제 내역" : a.kind === "credit" ? "대금 결제" : "이체")}
                    </button>
                  )}
                  {a.id && <Edit title={a.name + " " + t("수정")} click={() => edit(a)} />}
                </div>
              );
            })}
          {accounts.some((a) => a.archived) && (
            <Switch on={all} toggle={toggle}>
              {t("숨긴 계좌 포함")}
            </Switch>
          )}
        </Panel>
        <div className="lg-stack">
          <Upcoming only="accounts" />
          <Panel title="카드 대금">
            <small>{t("카드 대금을 ‘이체’로 기록하면 지출이 중복되지 않습니다.")}</small>
          </Panel>
        </div>
      </div>
      {selected && <AccountDialog initial={selected} close={() => edit(undefined)} />}
    </>
  );
}
