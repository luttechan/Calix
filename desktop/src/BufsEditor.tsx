import { useRef, useState } from "react";
import {
  BookOpenText,
  CircleCheck,
  ExternalLink,
  Files,
  GraduationCap,
  ListChecks,
  Timer,
  Check,
} from "lucide-react";
import { Modal, useDraftExit, useCalix } from "./App";
import { rpc } from "./bridge";
import { t, semesterName } from "./i18n";
import type { Sheet, Choice } from "./enrollment";
import {
  newPolicy,
  fields,
  limits,
  majors,
  majorPoints,
  types,
  years,
  paths,
  pathChoices,
  legacySources,
  isTransfer,
  type Policy,
} from "./bufsModel";
import { project, fromGrades } from "./bufsPlan";
import type { Import } from "./bufsReport";
import { Results, Milestones, Figure, type Projection } from "./BufsResults";
import { BufsReports, reportYears } from "./BufsReports";
type Change = (v: Partial<Policy>) => void;
type Section = { p: Policy; change: Change; view: Projection };
function policyFor(p: Policy, next: Partial<Policy>) {
  const v = { ...p, ...next };
  if (v.cohort < 2024 && v.kind === "adult") v.kind = "standard";
  if (v.cohort >= 2023 && v.quota === "gle") v.quota = "normal";
  if (v.cohort >= 2023) v.carry = false;
  if (v.kind !== "foreign" && v.major === "K문화교육전공") v.major = "";
  if (
    next.kind &&
    next.kind !== p.kind &&
    (next.kind === "foreign" || isTransfer(v) || next.kind === "adult") &&
    !next.path
  )
    v.path = "single";
  if (!pathChoices(v).includes(v.path)) v.path = pathChoices(v)[0];
  return v;
}
function Catalog({
  p,
  change,
  view,
  term,
  pull,
}: { term: string; pull: () => Promise<void> } & Section) {
  const modern = p.basis >= 2024 && !isTransfer(p) && p.kind !== "adult";
  return (
    <>
      <div className="bf-grid">
        <label>
          {t("사정기준연도")}
          <select
            value={p.basis}
            onChange={(e) => change({ basis: +e.target.value, mode: "rules" })}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("입학 유형")}
          <select
            value={p.kind}
            onChange={(e) => change({ kind: e.target.value as Policy["kind"] })}
          >
            {Object.entries(types)
              .filter(([k]) => k !== "adult" || p.cohort >= 2024)
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {t(v)}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t("전공 이수 방식")}
          <select
            value={p.path}
            onChange={(e) => change({ path: e.target.value as Policy["path"] })}
          >
            {pathChoices(p).map((k) => (
              <option key={k} value={k}>
                {t(paths[k])}
              </option>
            ))}
          </select>
        </label>
        {modern && (
          <>
            <label className="bf-two">
              {t("제1전공")}
              <select
                value={p.major}
                onChange={(e) => change({ major: e.target.value })}
              >
                <option value="">{t("직접 입력")}</option>
                {Object.keys(majors)
                  .filter(
                    (name) => name !== "K문화교육전공" || p.kind === "foreign",
                  )
                  .sort((a, b) => a.localeCompare(b, "ko"))
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t("전공 기준학점")}
              {p.major ? (
                <output>{majorPoints(p)}</output>
              ) : (
                <Figure
                  name="전공 기준학점"
                  value={p.need}
                  max={150}
                  update={(need) => change({ need })}
                  placeholder="30–42"
                />
              )}
            </label>
          </>
        )}
      </div>

      {p.basis !== p.cohort && (
        <p className="bf-lack">{t("복학 / 재입학 시 적용 가능 연도 확인")}</p>
      )}
      <details className="bf-box bf-extras">
        <summary>{t("학번별 적용 사항")}</summary>
        {p.basis === 2016 && !isTransfer(p) && (
          <p className="bf-sub">
            {t("2016학번 교양 영역 구분 없음 / 사회봉사 면제")}
          </p>
        )}
        {p.basis >= 2017 && p.basis <= 2023 && !isTransfer(p) && (
          <p className="bf-sub">
            {t(
              "인문학 8학점 및 취업커뮤니티 의무 폐지 / 대학생활과 미래설계 면제 시 교양 총학점 유지",
            )}
          </p>
        )}
        {modern && (
          <p className="bf-sub">
            {t("2026학년도 2학기부터 전공탐색 이수 의무 폐지")}
          </p>
        )}
        {isTransfer(p) && (
          <p className="bf-sub">{t("총학점에 편입 인정학점 포함")}</p>
        )}
        {p.kind === "foreign" && (
          <p className="bf-sub">
            {t("어학인증 및 대체 요건 / 학사안내 29~35쪽")}
          </p>
        )}
        {Number(term.slice(0, 4)) >= 2027 && (
          <p className="bf-sub">
            {t("2027학년도 1학기 개정 학칙 제42조 적용")}
          </p>
        )}
      </details>
      <div className="bf-caption">
        <strong>{t("기취득 학점")}</strong>
        <button type="button" onClick={() => void pull()}>
          <BookOpenText size={15} />
          {t("이전 학기 학점 불러오기")}
        </button>
      </div>
      <Results
        view={view}
        update={(key, n) => {
          const v = { ...p.scores };
          if (n === null) delete v[key];
          else v[key] = n;
          change({ scores: v });
        }}
      />
      <p className="bf-sub">{t("영역별 학점과 합계 별도 입력")}</p>
    </>
  );
}
function Quota({ p, view, change }: Section) {
  const q = view.load;
  return (
    <>
      <div className="bf-bar">
        <div>
          <strong>{t("신청 가능 학점")}</strong>
          <p>
            {q.seasonal
              ? t("계절학기당 6학점 / 졸업까지 24학점")
              : t("기본") +
                " " +
                q.ceiling +
                " / " +
                t("이월") +
                " " +
                q.carry +
                " / " +
                t("추가 교과") +
                " " +
                q.extras}
          </p>
        </div>
        <strong className="bf-number">
          {q.limit} {t("학점")}
        </strong>
      </div>
      <div className="bf-grid">
        {!q.seasonal && (
          <>
            <label>
              {t("직전 학기 평점")}
              <Figure
                name="직전 학기 평점"
                value={p.gpa}
                step={0.01}
                max={4.5}
                update={(gpa) => change({ gpa })}
              />
            </label>
            <label>
              {t("추가 신청 자격")}
              <select
                value={p.quota}
                onChange={(e) =>
                  change({ quota: e.target.value as Policy["quota"] })
                }
              >
                {Object.entries(limits)
                  .filter(([key]) => key !== "gle" || p.cohort <= 2022)
                  .map(([key, l]) => (
                    <option key={key} value={key}>
                      {t(l)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t("포털 한도 직접 지정")}
              <Figure
                name="포털 한도 직접 지정"
                value={p.special}
                max={99}
                update={(special) => change({ special })}
                placeholder={String(q.available)}
              />
            </label>
            <label className="ep-check ep-wide">
              <input
                type="checkbox"
                checked={p.caution}
                onChange={(e) => change({ caution: e.target.checked })}
              />
              {t("학사경고로 2학점 제한")}
            </label>
            {p.cohort <= 2022 && (
              <>
                <label>
                  {t("직전 학기 신청학점")}
                  <Figure
                    name="직전 학기 신청학점"
                    value={p.previous}
                    max={99}
                    update={(previous) => change({ previous })}
                  />
                </label>
                <label className="ep-check bf-two">
                  <input
                    type="checkbox"
                    checked={p.carry}
                    onChange={(e) => change({ carry: e.target.checked })}
                  />
                  {t("이월 대상 (최대 3학점)")}
                </label>
                <details className="bf-box bf-extras ep-wide">
                  <summary>{t("이월 제외 대상")}</summary>
                  <p>
                    {t(
                      "직전 신청 한도 19학점 초과, 타 대학 수학, 현장실습, 8학기 이상 이수, 정정기간 후 수강취소",
                    )}
                  </p>
                </details>
              </>
            )}
          </>
        )}
        {p.cohort >= 2019 && (
          <label>
            {t("기존 재수강 학점")}
            <Figure
              name="기존 재수강 학점"
              value={p.repeated}
              update={(n) => change({ repeated: n ?? 0 })}
            />
          </label>
        )}
        <label>
          {t("기존 OCU 학점")}
          <Figure
            name="기존 OCU 학점"
            value={p.ocu}
            update={(n) => change({ ocu: n ?? 0 })}
          />
        </label>
        <label>
          {t("기존 계절학기 학점")}
          <Figure
            name="기존 계절학기 학점"
            value={p.seasonal}
            update={(n) => change({ seasonal: n ?? 0 })}
          />
        </label>
      </div>
      <div className="bf-box">
        <p>
          {t(
            p.cohort >= 2019
              ? "재수강은 학기당 6학점, 누적 24학점까지"
              : "2018학번까지는 재수강 6학점 / 24학점 제한 미적용",
          )}
        </p>
        <p>{t("재수강 C+ 이하 / 취득 상한 A")}</p>
        <p>{t("OCU는 학기당 2과목, 누적 24학점까지")}</p>
        <p>{t("계절학기 누계에 국외 단기연수 포함")}</p>
        {!q.seasonal && (
          <p>
            {t("4학년 1과목 이상 / 장학 기준 12학점, 4학년 9학점")} (
            {t("8학기 이상 수료자 제외")})
          </p>
        )}
      </div>
      {q.problems.map((m, i) => (
        <p className="bf-lack" key={i}>
          {t(m.label)} {m.row}
        </p>
      ))}
      {q.warnings.map((v) => (
        <p className="bf-sub" key={v}>
          {t(v)}
        </p>
      ))}
    </>
  );
}

export function BufsEditor({
  doc,
  save,
  close,
  busy,
  term,
  option,
}: {
  doc: Sheet;
  save: (s: Sheet) => Promise<boolean>;
  close: () => void;
  busy: boolean;
  term: string;
  option: Choice;
}) {
  const { data } = useCalix();
  const suggested = doc.year && years.includes(doc.year) ? doc.year : 2026;
  const init = useRef(doc.bufs ?? newPolicy(suggested));
  const [p, set] = useState(init.current);
  const [known, confirm] = useState(!!doc.bufs);
  const [tab, select] = useState(doc.bufs?.mode === "pdf" ? 1 : 0);
  const [error, fail] = useState("");
  const [pending, preview] = useState<Import[]>([]);
  const [reading, loading] = useState(false);
  const [summary, show] = useState<ReturnType<typeof fromGrades>>();
  const [copyFrom, copy] = useState<string>("");
  const [copied, restore] = useState<Policy>();
  const [others, setOthers] = useState<string[]>([]);
  const [copying, request] = useState(false);
  const params = { context: data.plannerContext, semester: term };
  const locked = busy || copying;
  const exit = useDraftExit(
    close,
    () =>
      JSON.stringify(p) !== JSON.stringify(init.current) || !!pending.length,
    locked || reading,
  );
  const rows = doc.courses.filter((r) => r.plans.includes(option));
  const current = project(p, term, rows, doc.areas);
  const reviewChoice = (choice: string) => {
    if (choice === "rules") {
      change({ mode: "rules" });
      select(0);
    } else if (p.reports[Number(choice)]) {
      change({ mode: "pdf", basis: Number(choice) });
      select(1);
    }
  };
  const rules =
    p.mode === "rules"
      ? current
      : project({ ...p, mode: "rules" }, term, rows, doc.areas);
  const change = (next: Partial<Policy>) => {
    fail("");
    set((v) => policyFor(v, next));
  };
  const setTab = (n: number) => {
    fail("");
    select(n);
  };
  const pull = async () => {
    request(true);
    fail("");
    try {
      const v = await rpc<{ credits: number; areas: Record<string, number> }>(
        "timetable.plan.earned",
        params,
      );
      if (!v.credits) fail("이전 학기 취득학점 없음");
      else show(fromGrades(v.areas, v.credits, p.basis));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      request(false);
    }
  };
  async function list() {
    if (others.length) return;
    request(true);
    try {
      const response = await rpc<{ available: string[] }>(
        "timetable.plan.read",
        params,
      );
      setOthers(response.available);
      if (!response.available.length) fail("다른 학기 계획표 없음");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      request(false);
    }
  }
  async function prior() {
    if (!copyFrom) return;
    request(true);
    try {
      const result = await rpc<{ sheet: Sheet | null }>("timetable.plan.read", {
        ...params,
        semester: copyFrom,
      });
      if (!result.sheet?.bufs) fail("해당 학기에 부산외대 기준 미설정");
      else restore(result.sheet.bufs);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      request(false);
    }
  }
  async function source(page: string) {
    try {
      await rpc("timetable.plan.source", { ...params, page });
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function apply(enabled: boolean) {
    if (locked || reading || pending.length) return;
    if (!known) return fail("학번 미선택");
    if (tab === 1 && !reportYears(p).length) return fail("사정표 PDF 미등록");
    if (
      enabled &&
      p.mode === "rules" &&
      rules.results.some((r) => r.target === null || r.target === 0)
    ) {
      select(0);
      return fail("제1전공 또는 기준학점 미입력");
    }
    if (await save({ ...doc, bufs: { ...p, enabled } })) close();
  }
  return (
    <Modal
      title={t("부산외대 학점사정")}
      onClose={close}
      beforeClose={exit.beforeClose}
      className="enroll-edit bf-edit"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void apply(true);
        }}
      >
        <fieldset className="bf-wrap" disabled={locked}>
          <div className="bf-top">
            <label>
              {t("입학연도")}
              <select
                required
                value={known ? p.cohort : ""}
                disabled={reading || !!pending.length}
                onChange={(e) => {
                  const c = +e.target.value;
                  confirm(true);
                  if (!known || c !== p.cohort)
                    change({
                      cohort: c,
                      basis: p.mode === "pdf" ? p.basis : c,
                      status: {},
                      path:
                        c <= 2021 || p.kind !== "standard"
                          ? "single"
                          : "double",
                    });
                }}
              >
                <option value="" disabled>
                  {t("학번 선택")}
                </option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <strong>
                {semesterName(term)} / {option}
              </strong>
              <small>
                {t("계획 학점")}{" "}
                {Math.round(rows.reduce((s, r) => s + r.credits, 0) * 100) /
                  100}{" "}
                / {known ? current.load.limit : "—"}
              </small>
            </div>
          </div>
          <div className="bf-tabs" role="group" aria-label={t("학점사정 메뉴")}>
            {(
              [
                ["이수 기준", GraduationCap],
                ["사정표 비교", Files],
                ["수강 한도", Timer],
                ["학사 자료", BookOpenText],
              ] as const
            ).map(([name, Icon], i) => (
              <button
                type="button"
                key={name}
                onClick={() => setTab(i)}
                aria-pressed={i === tab}
                disabled={reading || !!pending.length}
              >
                <Icon size={15} />
                {t(name)}
              </button>
            ))}
          </div>
          <div
            className="bf-panel"
            key={tab + "-" + (pending.length > 0 ? "preview" : "rows")}
          >
            {!known && tab === 0 ? (
              <div className="bf-start">
                <GraduationCap size={31} />
                <strong>{t("학번 선택")}</strong>
                <p>{t("2016~2026학번 / 학사안내 기준")}</p>
                <button type="button" onClick={() => void list()}>
                  {t("다른 학기에서 가져오기")}
                </button>
              </div>
            ) : tab === 0 ? (
              <Catalog
                p={p}
                change={(v) => change({ ...v, mode: "rules" })}
                view={rules}
                term={term}
                pull={pull}
              />
            ) : tab === 1 ? (
              <BufsReports
                p={p}
                change={change}
                view={current}
                rule={rules}
                pending={pending}
                preview={preview}
                reading={reading}
                loading={loading}
              />
            ) : tab === 2 ? (
              known ? (
                <Quota p={p} change={change} view={current} />
              ) : (
                <p>{t("학번 미선택")}</p>
              )
            ) : (
              <>
                <strong>{t("부산외국어대학교 / 학부")}</strong>
                <p className="bf-sub">
                  {t("2026학년도 2학기 학사안내 4~5쪽, 22~41쪽, 60쪽")}
                </p>
                <div className="bf-sources">
                  {Object.entries(legacySources).map(([key, name]) => (
                    <button
                      type="button"
                      key={key}
                      onClick={() => void source(key)}
                    >
                      {t(name)}
                      <ExternalLink size={13} />
                    </button>
                  ))}
                </div>
                <p className="bf-sub">
                  {t(
                    "학칙 제42조 / 교육과정 및 수업 운영규정 제9조 / 수강신청규정 제4조와 제6조",
                  )}
                </p>
                <p className="bf-sub">
                  {t("개인별 인정 내역 / 학생포털 학업성적사정표")}
                </p>
                <button type="button" onClick={() => void list()}>
                  {t("다른 학기에서 가져오기")}
                </button>
              </>
            )}
            {others.length > 0 && (tab === 3 || (!known && tab === 0)) && (
              <div className="ep-inline">
                <select
                  aria-label={t("학기 선택")}
                  value={copyFrom}
                  onChange={(e) => copy(e.target.value)}
                >
                  <option value="">{t("학기 선택")}</option>
                  {others.map((o) => (
                    <option value={o} key={o}>
                      {semesterName(o)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void prior()}
                  disabled={!copyFrom}
                >
                  {t("불러오기")}
                </button>
              </div>
            )}
            {known &&
              (tab === 0 ||
                (tab === 1 && !!current.report && !pending.length)) && (
                <>
                  <div className="bf-caption">
                    <strong>
                      <ListChecks size={16} />
                      {t("학점 외 요건")}
                    </strong>
                  </div>
                  <Milestones
                    p={p}
                    view={tab === 0 ? rules : current}
                    onChange={(status) =>
                      change({
                        status,
                        ...(tab === 0 ? { mode: "rules" } : {}),
                      })
                    }
                  />
                </>
              )}
          </div>
          {known && !pending.length && (
            <div className="bf-apply">
              <CircleCheck size={14} />
              {t("적용할 기준")}
              {reportYears(p).length ? (
                <select
                  disabled={reading}
                  aria-label={t("적용할 기준")}
                  value={current.report ? String(p.basis) : "rules"}
                  onChange={(e) => reviewChoice(e.target.value)}
                >
                  <option value="rules">
                    {p.basis}
                    {t("년 교육과정")}
                  </option>
                  {reportYears(p).map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                      {t("년 사정표")}
                    </option>
                  ))}
                </select>
              ) : (
                <strong>
                  {p.basis}
                  {t("년 교육과정")}
                </strong>
              )}
            </div>
          )}
          {error && (
            <p className="bf-lack" role="alert">
              {t(error)}
            </p>
          )}
        </fieldset>
        <div className="dialog-actions">
          {doc.bufs?.enabled && (
            <button
              type="button"
              className="bf-reset"
              onClick={async () => {
                if (
                  await save({ ...doc, bufs: { ...doc.bufs!, enabled: false } })
                )
                  close();
              }}
              disabled={locked || reading || !!pending.length}
            >
              {t("직접 입력으로 전환")}
            </button>
          )}
          <button
            type="button"
            disabled={locked || reading}
            onClick={exit.cancel}
          >
            {t("취소")}
          </button>
          <button
            className="primary"
            disabled={
              locked ||
              reading ||
              !known ||
              !!pending.length ||
              (tab === 1 && !reportYears(p).length)
            }
          >
            <Check size={15} />
            {t("계획표에 적용")}
          </button>
        </div>
      </form>
      {summary && (
        <Modal title={t("취득 학점 확인")} onClose={() => show(undefined)}>
          <p>{t("기존 입력값을 이전 학기 취득학점으로 교체")}</p>
          {Object.entries(summary.scores).map(([k, v]) => (
            <p key={k} className="ep-row">
              <span>{t(fields[k as keyof typeof fields])}</span>
              {v}
            </p>
          ))}
          {!!summary.unknown.length && (
            <p>
              {t("총학점만 반영")} {summary.unknown.join(", ")}
            </p>
          )}
          <div className="dialog-actions">
            <button onClick={() => show(undefined)}>{t("취소")}</button>
            <button
              className="primary"
              onClick={() => {
                change({ scores: summary.scores, mode: "rules" });
                show(undefined);
              }}
            >
              {t("적용")}
            </button>
          </div>
        </Modal>
      )}
      {copied && (
        <Modal
          title={t("다른 학기에서 가져오기")}
          onClose={() => restore(undefined)}
        >
          <p>
            {semesterName(copyFrom)} / {copied.cohort}
            {t("학번")} / {copied.basis}
            {t("년 교육과정")}
          </p>
          <p>{t("학번, 교육과정, 사정표 교체 / 신청 자격 및 이월 초기화")}</p>
          <div className="dialog-actions">
            <button onClick={() => restore(undefined)}>{t("취소")}</button>
            <button
              className="primary"
              onClick={() => {
                confirm(true);
                change({
                  ...copied,
                  previous: null,
                  gpa: null,
                  carry: false,
                  caution: false,
                  special: null,
                  quota: "normal",
                });
                select(copied.mode === "pdf" ? 1 : 0);
                restore(undefined);
              }}
            >
              <CircleCheck size={14} />
              {t("적용")}
            </button>
          </div>
        </Modal>
      )}
      {exit.confirmation}
    </Modal>
  );
}
