import { useEffect, useRef, useState } from "react";
import { ArrowRight, FileUp, Trash2, AlertTriangle } from "lucide-react";
import { t } from "./i18n";
import { formFor, batchError, compatible, type Import } from "./bufsReport";
import {
  years,
  type Policy,
  type Report,
  type AreaKey,
  fieldName,
} from "./bufsModel";
import { Results, type Projection } from "./BufsResults";
type Props = {
  p: Policy;
  change: (v: Partial<Policy>) => void;
  view: Projection;
  rule: Projection;
  pending: Import[];
  preview: (items: Import[]) => void;
  reading: boolean;
  loading: (v: boolean) => void;
};
export const reportYears = (p: Policy) => years.filter((y) => p.reports[y]);
export function BufsReports({
  p,
  change,
  view,
  rule,
  pending,
  preview,
  reading,
  loading,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(0);
  const [error, fail] = useState("");
  const worker = useRef<AbortController | null>(null);
  useEffect(() => () => worker.current?.abort(), []);
  const selected = reportYears(p);
  const batch = batchError(pending);
  const conflict = pending.some((i) =>
    selected.some((y) => !compatible(i.report, p.reports[y]!)),
  );
  const overwrite = pending.filter((i) => p.reports[i.basis]);
  const read = async (files: File[]) => {
    if (!files.length || worker.current) return;
    fail("");
    loading(true);
    const stop = new AbortController();
    worker.current = stop;
    setPage(1);
    try {
      const lib = await import("./bufsRead");
      const items = await lib.readReports(files, stop.signal, setPage);
      if (!stop.signal.aborted) preview(items);
    } catch (e) {
      if (!stop.signal.aborted) fail((e as Error).message);
    } finally {
      worker.current = null;
      loading(false);
    }
  };
  function apply() {
    if (batch || !pending.length) return;
    const next = Object.fromEntries(pending.map((i) => [i.basis, i.report]));
    const reports = conflict ? next : { ...p.reports, ...next };
    const basis = next[p.basis]
      ? p.basis
      : next[p.cohort]
        ? p.cohort
        : pending[0].basis;
    change({
      reports,
      basis,
      mode: "pdf",
      status: conflict || overwrite.length ? {} : p.status,
    });
    preview([]);
  }
  const remove = () => {
    const reports = { ...p.reports };
    delete reports[p.basis];
    const year = Number(Object.keys(reports)[0]);
    change({ reports, mode: year ? "pdf" : "rules", basis: year || p.cohort });
  };
  const report = view.report;
  return (
    <>
      <div className="bf-bar">
        <div>
          <strong>{t("학업성적사정표")}</strong>
          <p>{t("조회용 PDF / 최대 6개 / 원본은 저장하지 않음")}</p>
        </div>
        <input
          hidden
          ref={input}
          aria-label={t("사정표 PDF")}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void read(files);
          }}
        />
        {reading ? (
          <button type="button" onClick={() => worker.current?.abort()}>
            {page} {t("읽기 중 / 취소")}
          </button>
        ) : (
          <button type="button" onClick={() => input.current?.click()}>
            <FileUp size={15} />
            {t("PDF 불러오기")}
          </button>
        )}
      </div>
      {error && (
        <p className="bf-lack" role="alert">
          {t(error)}
        </p>
      )}
      {pending.length > 0 ? (
        <div className="bf-preview">
          <strong>{t("파일별 기준연도 확인")}</strong>
          <p>{t("조회 학기와 사정기준연도 별도")}</p>
          {pending.map((file, index) => (
            <label className="bf-file" key={index}>
              <span>
                {file.name}
                <small>
                  {file.report.term} / {file.report.cells.total?.[1]}{" "}
                  {t("학점")}
                </small>
              </span>
              <select
                value={file.basis}
                onChange={(e) =>
                  preview(
                    pending.map((x, i) =>
                      i === index ? { ...x, basis: Number(e.target.value) } : x,
                    ),
                  )
                }
              >
                <option value="0">{t("연도 선택")}</option>
                {years
                  .filter((y) => formFor(y) === file.form)
                  .map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          {batch ? (
            <p role="alert" className="bf-lack">
              {t(batch)}
            </p>
          ) : conflict ? (
            <p className="bf-lack">
              {t("성적 불일치 / 기존 비교표 전체 교체")}
            </p>
          ) : (
            !!overwrite.length && (
              <p className="bf-lack">
                {t("교체 예정")} {overwrite.map((i) => i.basis).join(", ")}
              </p>
            )
          )}
          <div className="ep-inline">
            <button type="button" onClick={() => preview([])}>
              {t("취소")}
            </button>
            <button
              type="button"
              className="primary"
              disabled={!!batch || reading}
              onClick={apply}
            >
              {t("비교표에 반영")}
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      ) : (
        !!selected.length && (
          <>
            <div className="bf-caption">
              <strong>{t("기준연도별 부족 학점")}</strong>
            </div>
            <div className="bf-compare" aria-label={t("기준연도별 부족 학점")}>
              <div className="bf-compare-head">
                <span>{t("기준연도")}</span>
                {(
                  [
                    "total",
                    "general",
                    "major",
                    "elective",
                    "second",
                  ] as AreaKey[]
                ).map((k) => (
                  <span key={k}>
                    {t(
                      (
                        {
                          total: "총학점",
                          general: "교양",
                          major: "제1전공",
                          elective: "전공선택",
                          second: "제2전공",
                        } as Record<string, string>
                      )[k],
                    )}
                  </span>
                ))}
              </div>
              {selected.map((y) => (
                <button
                  key={y}
                  type="button"
                  aria-pressed={p.mode === "pdf" && p.basis === y}
                  onClick={() => change({ basis: y, mode: "pdf" })}
                >
                  <strong>{y}</strong>
                  {(
                    [
                      "total",
                      "general",
                      "major",
                      "elective",
                      "second",
                    ] as AreaKey[]
                  ).map((k) => {
                    const gap = p.reports[y]!.cells[k]?.[2];
                    return (
                      <span key={k} className={gap ? "bf-lack" : ""}>
                        {gap ?? "—"}
                      </span>
                    );
                  })}
                </button>
              ))}
            </div>
            {report && (
              <>
                <div className="bf-caption">
                  <strong>
                    {p.basis}
                    {t("년 사정표")} / {report.term}
                  </strong>
                  <button type="button" onClick={remove}>
                    <Trash2 size={14} />
                    {t("비교표에서 제외")}
                  </button>
                </div>
                <Results view={view} />
                <Variance report={report} p={p} rule={rule} />
                {!!report.pendingCredits && (
                  <p className="bf-sub">
                    {t("성적 미확정분 포함")} {report.pending.length}{" "}
                    {t("과목")} / {report.pendingCredits} {t("학점")}
                  </p>
                )}
                {view.warnings.map((w) => (
                  <p className="bf-lack" key={w}>
                    {t(w)}
                  </p>
                ))}
              </>
            )}
          </>
        )
      )}
    </>
  );
}
function Variance({
  report,
  p,
  rule,
}: {
  report: Report;
  p: Policy;
  rule: Projection;
}) {
  const diff = rule.results.filter(
    (r) =>
      r.target !== null &&
      report.cells[r.key]?.[0] != null &&
      r.target !== report.cells[r.key]![0],
  );
  return diff.length ? (
    <details className="bf-box">
      <summary>
        <AlertTriangle size={14} />
        {t("학사안내와 기준이 다른 항목")} {diff.length}
      </summary>
      {diff.map((r) => (
        <p key={r.key}>
          {t(fieldName(r.key, p.basis))} / {t("사정표")}{" "}
          {report.cells[r.key]?.[0]} / {t("학사안내")} {r.target}
        </p>
      ))}
    </details>
  ) : null;
}
