import { useMemo, useState } from "react";
import { ArrowDownLeft, Check, FileCheck2, GraduationCap, Plus, Wallet } from "lucide-react";
import { t } from "./i18n";
import { displayYear } from "./dateEra";
import { formatDate } from "./plannerData";
import { newId, won, formatMinutes } from "./workPay";
import {
  aidBands,
  aidLimit,
  aidTypes,
  type AidBand,
  awardKinds,
  awardMethods,
  awardStates,
  awardReceipts,
  type AwardReceipts,
  remainingAward,
  college,
  currentTerm,
  deadline,
  newEntry,
  purposes,
  studyReport,
  studyWindow,
  type Award,
  type Tuition,
} from "./ledgerData";
import {
  BookDialog,
  CalendarLink,
  CashField,
  Edit,
  Jump,
  Metric,
  NoRows,
  OptionalDate,
  Panel,
  SelectField,
  Summary,
  Switch,
  TermField,
  TextField,
  useFormRow,
  useLedger,
} from "./LedgerUI";
import { Source } from "./LedgerSource";
import type { AwardPreset } from "./LedgerSupport";
import { AcademicCheck, AwardHistory, HousingAid, StudyLimitCheck } from "./LedgerAidPanels";

const notice = {
  term: "2027-1",
  name: "국가장학금 1차",
  due: "2027-01-07",
  papers: "2027-01-14",
  wantsConsent: true,
  note: "한국장학재단 신청, 서류 제출, 가구원 동의는 각 마감일 18시까지",
};
const blankAward = (term: string): Award => ({
  id: newId(),
  term,
  name: "",
  kind: "national",
  purpose: "tuition",
  method: "discount",
  state: "planned",
  amount: 0,
  due: "",
  papers: "",
  payment: "",
  documents: false,
  consent: false,
  wantsConsent: false,
  note: "",
  archived: false,
});
function TuitionDialog({ initial, close }: { initial: Tuition; close: () => void }) {
  const [r, set] = useFormRow(initial);
  const { data } = useLedger();
  const total = college(data, r.term).tuition + r.loans;
  return (
    <BookDialog
      title="등록금과 대출 잔액"
      original={initial}
      current={r}
      close={close}
      valid={r.amount > 0 && r.loans >= 0}
      writes={[{ table: "tuition", record: r }]}
    >
      <div className="wp-pair">
        <CashField label="장학금 감면 전 등록금" value={r.amount} set={(amount) => set({ amount })} />
        <CashField label="해당 학기 등록금 대출 잔액" value={r.loans} set={(loans) => set({ loans })} zero />
      </div>
      <small>{t("생활비 대출은 제외합니다. 대출을 상환했다면 남은 원금만 기입하세요.")}</small>
      <div className="wp-message">
        {t("등록금성 장학금과 대출 합계")} {won(total)}
      </div>
    </BookDialog>
  );
}
function AwardDialog({
  initial,
  close,
  select,
}: {
  initial: Award;
  close: () => void;
  select: (term: string, archived: boolean) => void;
}) {
  const { data, today } = useLedger();
  const [r, set] = useFormRow(initial);
  const posted = useMemo(() => awardReceipts(data.entries).get(initial.id), [data.entries, initial.id]);
  const exists = data.awards.some((a) => a.id === r.id);
  const cash = r.method === "cash",
    work = r.kind === "work";
  const { paid, ...states } = awardStates;
  const futurePayment = r.state === "paid" && r.payment > today;
  const valid =
    !!r.name.trim() &&
    (r.state !== "paid" || r.amount > 0 || work) &&
    !futurePayment &&
    (!posted || r.amount >= posted.total);
  return (
    <BookDialog
      title={exists ? "장학금 수정" : "장학금 추가"}
      original={initial}
      current={r}
      valid={valid}
      writes={[{ table: "awards", record: { ...r, name: r.name.trim(), note: r.note.trim() } }]}
      close={close}
      after={() => select(r.term, r.archived)}
      wide
    >
      <div className="wp-pair">
        <TextField
          label="장학금명"
          focus
          value={r.name}
          set={(name) => set({ name })}
          placeholder="국가장학금, 성적우수장학금"
        />
        <label className="wp-field">
          <span>{t("대상 학기")}</span>
          <TermField value={r.term} set={(term) => set({ term })} />
        </label>
      </div>
      {posted ? (
        <>
          <div className="wp-message">
            {t(awardKinds[r.kind])} / {t(purposes[r.purpose])} / {t("입금 누계")} {won(posted.total)}
          </div>
          <div className="wp-pair">
            <CashField
              label="장학 금액"
              value={r.amount}
              set={(amount) =>
                set({
                  amount,
                  state: amount === posted.total ? "paid" : "won",
                  payment: amount === posted.total ? posted.last : r.state === "paid" ? "" : r.payment,
                })
              }
            />
            {r.state === "won" && (
              <OptionalDate label="다음 지급 예정일" value={r.payment} set={(payment) => set({ payment })} />
            )}
          </div>
          {r.amount < posted.total && (
            <small role="alert" className="wp-warn">
              {t("선발액이 입금 누계보다 적습니다. 연결된 입금 내역을 확인하세요.")}
            </small>
          )}
        </>
      ) : (
        <>
          <div className="wp-pair">
            <SelectField
              label="구분"
              items={awardKinds}
              value={r.kind}
              set={(kind) =>
                set({
                  kind,
                  ...(kind === "work"
                    ? { purpose: "work", method: "wage" }
                    : work
                      ? { purpose: "tuition", method: "discount" }
                      : {}),
                })
              }
            />
            {!work && (
              <SelectField
                label="용도"
                items={{ tuition: purposes.tuition, living: purposes.living }}
                value={r.purpose === "living" ? "living" : "tuition"}
                set={(purpose) =>
                  set({
                    purpose,
                    ...(purpose === "living"
                      ? { method: "cash", state: r.state === "paid" ? "won" : r.state }
                      : {}),
                  })
                }
              />
            )}
            {r.purpose === "tuition" ? (
              <SelectField
                label="지급 방식"
                items={{ discount: awardMethods.discount, cash: awardMethods.cash, loan: awardMethods.loan }}
                value={r.method === "wage" ? "discount" : r.method}
                set={(method) =>
                  set({ method, ...(method === "cash" && r.state === "paid" ? { state: "won" } : {}) })
                }
              />
            ) : (
              <div className="wp-field">
                <span>{t("지급 방식")}</span>
                <b className="wp-fixed">{t(awardMethods[r.method])}</b>
              </div>
            )}
            {cash ? (
              <SelectField
                label="진행 상태"
                items={states}
                value={r.state === "paid" ? "won" : r.state}
                set={(state) => set({ state })}
              />
            ) : (
              <SelectField
                label="진행 상태"
                items={awardStates}
                value={r.state}
                set={(state) => set({ state })}
              />
            )}
            <CashField
              label={work ? "학기 예상액" : "장학 금액"}
              value={r.amount}
              set={(amount) => set({ amount })}
              zero={r.state !== "paid" || work}
            />
            <OptionalDate
              label={r.state === "paid" ? "지급일" : "지급 예정일"}
              value={r.payment}
              initial={r.state === "paid" ? today : undefined}
              set={(payment) => set({ payment })}
            />
          </div>
          {futurePayment && (
            <small role="alert" className="wp-warn">
              {t("지급일이 아직 지나지 않았습니다. 지급 전에는 ‘선발’을 선택하세요.")}
            </small>
          )}
          {(cash || work || r.method === "loan") && (
            <small>
              {t(
                work
                  ? "근로장학금은 아르바이트 도우미에서 근무 시간에 따라 정산합니다."
                  : cash
                    ? "선발 후 ‘입금 기록’으로 수입에 반영하세요."
                    : "상환 후 등록금 대출 잔액을 갱신하세요. 수입에는 포함하지 않습니다.",
              )}
            </small>
          )}
        </>
      )}
      <div className="wp-pair">
        <OptionalDate label="신청 마감" value={r.due} set={(due) => set({ due })} />
        <OptionalDate
          label="서류 제출 및 동의 마감"
          value={r.papers}
          set={(papers) => set({ papers })}
          initial={r.due}
        />
      </div>
      <div className="lg-wrap">
        <Switch on={r.documents} toggle={(documents) => set({ documents })}>
          {t("서류 제출 완료 또는 면제")}
        </Switch>
        <Switch on={r.wantsConsent} toggle={(wantsConsent) => set({ wantsConsent })}>
          {t("가구원 동의 필요")}
        </Switch>
        {r.wantsConsent && (
          <Switch on={r.consent} toggle={(consent) => set({ consent })}>
            {t("동의 완료")}
          </Switch>
        )}
      </div>
      <TextField label="메모" note value={r.note} set={(note) => set({ note })} />
      {exists && (
        <Switch on={r.archived} toggle={(archived) => set({ archived })}>
          {t("선발액과 지급액은 합계에 포함")}
        </Switch>
      )}
    </BookDialog>
  );
}
function AwardRow({
  a,
  edit,
  posted,
  current,
}: {
  a: Award;
  edit: () => void;
  posted?: AwardReceipts;
  current: boolean;
}) {
  const { book, open, record, today, work } = useLedger();
  const remaining = remainingAward(a, posted);
  const deposit = () => {
    const e = newEntry(a.payment && a.payment < today ? a.payment : today, "in");
    record({
      ...e,
      title: a.name,
      category: "장학금",
      amount: remaining,
      origin: "award",
      ref: a.id,
      stamp: e.id,
    });
  };
  const dateText = (day: string) =>
    (day.slice(0, 4) === a.term.slice(0, 4) ? "" : displayYear(day) + " ") + formatDate(day, "small");
  const applying = a.state === "planned" || a.state === "submitted";
  const next =
    a.state === "planned"
      ? a.due
      : a.state === "submitted" && (!a.documents || (a.wantsConsent && !a.consent))
        ? a.papers
        : "";
  const update = (patch: Partial<Award>) =>
    void book.save({ writes: [{ table: "awards", record: { ...a, ...patch } }] });
  return (
    <article className="lg-award" aria-current={current || undefined}>
      <header className="wp-inline">
        <span className="lg-name">
          <strong>{a.name}</strong>
          <small>
            {a.kind === "work"
              ? t(awardMethods.wage)
              : [awardKinds[a.kind], purposes[a.purpose], awardMethods[a.method]]
                  .map((label) => t(label))
                  .join(", ")}
          </small>
        </span>
        <b>{a.amount ? won(a.amount) : t("금액 미정")}</b>
        <Edit title={a.name + " " + t("수정")} click={edit} />
      </header>
      <div className="lg-wrap">
        <span className="lg-tag" data-tone={a.state === "paid" || a.state === "won" ? "in" : undefined}>
          {t(posted && remaining ? "일부 입금" : awardStates[a.state])}
        </span>
        {next && (
          <span className="lg-tag" data-tone={next <= today ? "out" : "warn"}>
            {t(deadline(next, today))}
          </span>
        )}
        {a.due && <CalendarLink day={a.due} label={t("신청") + " " + dateText(a.due)} />}
        {a.papers && <CalendarLink day={a.papers} label={t("서류") + " " + dateText(a.papers)} />}
        {a.payment && (
          <CalendarLink
            day={a.payment}
            label={t(a.state === "paid" ? "지급" : "지급 예정") + " " + dateText(a.payment)}
          />
        )}
      </div>
      {a.note && <small className="lg-note">{a.note}</small>}
      {posted && (remaining > 0 || posted.rows.length > 1) && (
        <div className="wp-inline">
          <small>
            {t("입금 누계")} {won(posted.total)} / {posted.rows.length}
            {t("건")}
          </small>
          {remaining > 0 && (
            <small>
              {t("남은 금액")} {won(remaining)}
            </small>
          )}
        </div>
      )}
      {posted && posted.rows.length > 1 && (
        <details className="lg-details">
          <summary>{t("입금 내역")}</summary>
          {[...posted.rows]
            .sort((x, y) => y.day.localeCompare(x.day))
            .map((e) => (
              <button type="button" className="lg-row" key={e.id} onClick={() => record(e)}>
                <ArrowDownLeft size={15} />
                <span className="lg-name">{formatDate(e.day, "long")}</span>
                <b>{won(e.amount)}</b>
              </button>
            ))}
        </details>
      )}
      {!a.archived && (
        <div className="lg-wrap">
          {applying && (
            <>
              {a.state === "planned" && (
                <button type="button" disabled={book.busy} onClick={() => update({ state: "submitted" })}>
                  <Check size={14} />
                  {t("신청 완료")}
                </button>
              )}
              {a.papers && (
                <button
                  type="button"
                  disabled={book.busy}
                  aria-pressed={a.documents}
                  onClick={() => update({ documents: !a.documents })}
                >
                  <FileCheck2 size={14} />
                  {t(a.documents ? "서류 확인 완료" : "서류 제출")}
                </button>
              )}
              {a.wantsConsent && (
                <button
                  type="button"
                  disabled={book.busy}
                  aria-pressed={a.consent}
                  onClick={() => update({ consent: !a.consent })}
                >
                  {t(a.consent ? "동의 완료" : "가구원 동의")}
                </button>
              )}
              {a.state === "submitted" && (
                <button type="button" disabled={book.busy} onClick={() => update({ state: "won" })}>
                  {t("선발 확정")}
                </button>
              )}
            </>
          )}
          {a.method === "cash" && a.state === "won" && (
            <button type="button" onClick={deposit}>
              <ArrowDownLeft size={15} />
              {t("입금 기록")}
            </button>
          )}
          {posted?.rows.length === 1 && (
            <button type="button" onClick={() => record(posted.rows[0])}>
              <ArrowDownLeft size={15} />
              {t("입금 내역")}
            </button>
          )}
          {a.method === "wage" && (
            <button
              type="button"
              onClick={() => {
                const { from, to } = studyWindow(a.term);
                const focus = today < from || today > to ? from : today;
                if (!work.data?.jobs.some((j) => !j.archived && j.kind === "scholarship"))
                  work.open({ kind: "job", day: focus, scholarship: true });
                open("workPay", focus);
              }}
            >
              {t("근로시간과 급여")}
            </button>
          )}
          {a.state === "won" && a.method !== "cash" && a.method !== "wage" && (
            <button
              type="button"
              disabled={book.busy}
              onClick={() =>
                a.amount
                  ? update({ state: "paid", payment: a.payment && a.payment < today ? a.payment : today })
                  : edit()
              }
            >
              <Check size={15} />
              {t(!a.amount ? "지급액 입력" : a.method === "discount" ? "감면 완료" : "상환 완료")}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function AidEstimator({ term, create }: { term: string; create: (a: Award) => void }) {
  const { data } = useLedger();
  const [kind, setKind] = useState<keyof typeof aidTypes>("standard");
  const [band, setBand] = useState<AidBand>("a");
  const year = Number(term.slice(0, 4));
  if (year !== 2026 && year !== 2027) return null;
  const c = college(data, term);
  const left = c.row ? Math.max(0, c.total - c.tuition) : undefined;
  const limit = aidLimit(term, kind, band, left)!;
  const finite = Number.isFinite(limit);
  const apply = () =>
    create({
      ...blankAward(term),
      name: kind === "standard" ? "국가장학금 Ⅰ유형" : "다자녀 국가장학금",
      amount: finite ? limit : 0,
      ...(term === notice.term
        ? { due: notice.due, papers: notice.papers, wantsConsent: true, note: notice.note }
        : {}),
    });
  return (
    <Panel
      title="국가장학금 예상액"
      action={
        <span className="lg-tag">
          {year}
          {year === 2027 ? " / " + t("잠정") : ""}
        </span>
      }
    >
      <div className="wp-form wp-pair">
        <SelectField label="유형" value={kind} items={aidTypes} set={setKind} />
        <SelectField label="학자금 지원구간" value={band} items={aidBands[year]} set={setBand} />
      </div>
      <div className="wp-inline">
        <Metric
          label={c.row ? "남은 등록금 내 최대" : "학기당 최대"}
          amount={finite ? limit : t("등록금 전액")}
        />
        <button type="button" disabled={!limit} onClick={apply}>
          {t("신청 내역 작성")}
        </button>
      </div>
      <small>{t("기본 지원 상한입니다. 자격 심사 및 추가 지원은 별도이며, 실제 신청은 재단에서 합니다.")}</small>
      {year === 2027 && kind === "standard" && <AcademicCheck band={band} />}
      <div className="lg-wrap">
        <Source id={year === 2026 ? "aid26" : kind === "standard" ? "aid27" : "family"} />
        <Source id="bands" />
      </div>
    </Panel>
  );
}
function StudyWork({
  term,
  from,
  edit,
  preset,
}: {
  term: string;
  from: string;
  edit: (row: Award) => void;
  preset?: Award;
}) {
  const { work, today, open, data } = useLedger();
  const { to } = studyWindow(term);
  const focus = today >= from && today <= to ? today : from;
  const study = useMemo(
    () => (work.data ? studyReport(work.data, data.entries, term, today) : undefined),
    [work.data, data.entries, term, today],
  );
  return (
    <Panel
      title="근로장학"
      action={
        <button type="button" className="text-button" onClick={() => open("workPay", focus)}>
          {t("근무표")}
        </button>
      }
    >
      {term === notice.term && (
        <div className="wp-inline">
          <span className="lg-name">
            <strong>{t("국가근로장학금 1차")}</strong>
            <small>{t("신청 마감")}　2027. 1. 7. 18:00</small>
          </span>
          <button
            type="button"
            onClick={() =>
              edit(
                preset ?? {
                  ...blankAward(notice.term),
                  ...notice,
                  name: "국가근로장학금 1차",
                  purpose: "work",
                  method: "wage",
                  kind: "work",
                },
              )
            }
          >
            {t(preset ? "근로장학 내역" : "근로 일정 불러오기")}
          </button>
        </div>
      )}
      {study && (study.summary.lines.length > 0 || study.received > 0) && (
        <dl className="wp-breakdown">
          <div>
            <dt>{t("학기 근로시간")}</dt>
            <dd>{formatMinutes(study.summary.minutes + study.summary.extraMinutes)}</dd>
          </div>
          <div>
            <dt>{t("근로장학 예상액")}</dt>
            <dd>{study.summary.missing.length ? "—" : won(study.summary.total.net)}</dd>
          </div>
          <div>
            <dt>{t("실제 입금액")}</dt>
            <dd>{won(study.received)}</dd>
          </div>
        </dl>
      )}
      <small>{t("근무월 기준 (1학기 3~8월, 2학기 9~2월)")}</small>
      <StudyLimitCheck key={term} term={term} />
      <div className="lg-wrap">
        <Source id="studentWork" />
        {term.startsWith("2027") && <Source id="rate27" />}
      </div>
      <button
        type="button"
        disabled={!work.data || work.busy}
        onClick={() => {
          work.open({ kind: "job", day: focus, scholarship: true });
          open("workPay", focus);
        }}
      >
        <Plus size={14} />
        {t("근로장학 근무지 등록")}
      </button>
    </Panel>
  );
}
function policyRecord({ source, title }: AwardPreset, term: string): Award {
  const row = blankAward(term);
  const scheduled = term === notice.term && ["national", "family", "studentWork"].includes(source);
  if (scheduled) Object.assign(row, notice);
  row.name = source === "bufs" ? "" : source === "studentWork" && scheduled ? "국가근로장학금 1차" : title;
  if (source === "bufs") row.kind = "school";
  if (source === "studentWork") return { ...row, kind: "work", purpose: "work", method: "wage" };
  if (source === "residence" || source === "mentor") return { ...row, purpose: "living", method: "cash" };
  return row;
}
export function Awards({
  presetFromSupport,
  awardId,
}: {
  presetFromSupport?: AwardPreset;
  awardId?: string;
}) {
  const { data, day, today } = useLedger();
  const [term, select] = useState(
    () =>
      data.awards.find((a) => !a.archived && a.id === awardId)?.term ??
      data.awards.find((a) => !a.archived && [a.due, a.papers, a.payment].includes(day))?.term ??
      (day >= "2026-11-24" && day <= "2027-01-14" ? notice.term : currentTerm(day)),
  );
  const preset = data.awards.find(
    (a) => a.term === notice.term && [notice.name, "국가장학금 Ⅰ유형"].includes(a.name),
  );
  const [award, edit] = useState<Award | undefined>(() => {
    if (!presetFromSupport) return;
    if (presetFromSupport.source === "national" && term === notice.term && preset) return preset;
    const initial = policyRecord(presetFromSupport, term);
    return data.awards.find((a) => a.term === term && !a.archived && a.name === initial.name) ?? initial;
  });
  const [tuition, change] = useState<Tuition>();
  const [archived, setArchived] = useState(false);
  const receipts = useMemo(() => awardReceipts(data.entries), [data.entries]);
  const c = college(data, term, receipts);
  const rows = c.awards
    .filter((a) => a.archived === archived)
    .sort(
      (a, b) =>
        Number(b.id === awardId) - Number(a.id === awardId) ||
        (a.due || "9999").localeCompare(b.due || "9999"),
    );
  const { from } = studyWindow(term);
  const jobPreset = data.awards.find(
    (a) => a.term === notice.term && a.name === "국가근로장학금 1차" && a.kind === "work",
  );
  return (
    <>
      <div className="wp-top">
        <div className="lg-wrap">
          <TermField
            value={term}
            set={(v) => {
              select(v);
              setArchived(false);
            }}
          />
          {(archived || c.awards.some((a) => a.archived)) && (
            <Switch on={archived} toggle={setArchived}>
              {t("보관함")}
            </Switch>
          )}
        </div>
        <button className="primary" type="button" onClick={() => edit(blankAward(term))}>
          <Plus size={16} />
          {t("장학금 추가")}
        </button>
      </div>
      <Summary>
        <Metric label="등록금성 선발액" amount={c.tuition} sub={t("감면, 상환, 계좌 지급 포함")} />
        <Metric label="생활비 선발액" amount={c.living} sub={t("근로장학 별도")} />
        <Metric label="계좌 지급 완료" tone="in" amount={c.paid} sub={t("등록금과 생활비")} />
        <Metric label="신청 또는 심사 중" amount={c.planned} sub={t("예상액")} />
      </Summary>
      <div className="lg-board">
        <div className="lg-stack">
          <Panel
            title={archived ? "보관함" : "신청 및 지급 내역"}
            action={
              <span className="lg-count">
                {rows.length}
                {t("건")}
              </span>
            }
          >
            {rows.map((a) => (
              <AwardRow
                a={a}
                key={a.id}
                posted={receipts.get(a.id)}
                edit={() => edit(a)}
                current={a.id === awardId}
              />
            ))}
            {!rows.length && <NoRows>{t("이 학기에 등록한 장학금이 없습니다.")}</NoRows>}
            {c.work > 0 && (
              <div className="wp-inline lg-divider">
                <span>
                  {t("근로장학 학기 예상액")} / {won(c.work)}
                </span>
                <Jump label="급여 정산" tab="workPay" />
              </div>
            )}
          </Panel>
          <AidEstimator key={term} term={term} create={edit} />
          <HousingAid
            key={"housing" + term}
            term={term}
            create={(amount) =>
              edit({ ...blankAward(term), purpose: "living", method: "cash", amount, name: "주거안정장학금" })
            }
          />
          <AwardHistory
            choose={(term) => {
              select(term);
              setArchived(false);
              document
                .querySelector(".ledger-page")
                ?.closest("main")
                ?.scrollTo({ top: 0, behavior: "instant" });
            }}
          />
        </div>
        <div className="lg-stack">
          <Panel
            title="등록금 부담"
            action={
              <button
                type="button"
                onClick={() => change(c.row ?? { id: newId(), term, amount: 0, loans: 0 })}
              >
                <Wallet size={15} />
                {t(c.row ? "등록금 수정" : "등록금 입력")}
              </button>
            }
          >
            {c.row ? (
              <>
                <dl className="wp-breakdown">
                  <div>
                    <dt>{t("등록금")}</dt>
                    <dd>{won(c.total)}</dd>
                  </div>
                  <div>
                    <dt>{t("등록금성 장학금")}</dt>
                    <dd>− {won(c.tuition)}</dd>
                  </div>
                  <div>
                    <dt>{t("등록금 대출 잔액")}</dt>
                    <dd>− {won(c.loans)}</dd>
                  </div>
                  <div className="wp-gross">
                    <dt>{t(c.over ? "초과 예상액" : "남은 본인 부담액")}</dt>
                    <dd data-tone={c.over ? "out" : undefined}>{won(c.over || c.balance)}</dd>
                  </div>
                </dl>
                {c.over > 0 && (
                  <small className="wp-warn">
                    {t("대출 상환 반영 여부와 중복지원 대상 여부를 확인하세요.")}
                  </small>
                )}
                {c.repaid > 0 && (
                  <small>
                    {t("이 중 대출 상환 장학금")} {won(c.repaid)}
                  </small>
                )}
              </>
            ) : (
              <small>{t("등록금에서 등록금성 장학금과 해당 학기 대출 잔액을 뺍니다.")}</small>
            )}
            <div className="wp-inline">
              <Source id="duplicate" />
              <Jump label="대출 관리" tab="loans" />
            </div>
          </Panel>
          {(term === notice.term || today <= "2027-01-14") && (
            <Panel title="국가장학금 1차" action={<GraduationCap size={18} />}>
              <span className="lg-name">
                <strong>{t("2027년 1학기")}</strong>
                <small>{t("신청 마감")}　2027. 1. 7. 18:00</small>
                <small>{t("서류와 가구원 동의")}　2027. 1. 14. 18:00</small>
              </span>
              <div className="wp-inline">
                <Source id="national" />
                <button
                  type="button"
                  onClick={() => edit(preset ?? { ...blankAward(notice.term), ...notice })}
                >
                  {t(preset ? "등록 내역" : "일정 불러오기")}
                </button>
              </div>
            </Panel>
          )}
          <StudyWork term={term} from={from} edit={edit} preset={jobPreset} />
        </div>
      </div>
      {award && (
        <AwardDialog
          initial={award}
          close={() => edit(undefined)}
          select={(v, arch) => {
            select(v);
            setArchived(arch);
          }}
        />
      )}
      {tuition && <TuitionDialog initial={tuition} close={() => change(undefined)} />}
    </>
  );
}
