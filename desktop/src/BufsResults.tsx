import {
  Check,
  ChevronRight,
  FileSpreadsheet,
  TriangleAlert,
} from "lucide-react";
import { t } from "./i18n";
import { checks, type AreaKey, type Policy } from "./bufsModel";
import type { project } from "./bufsPlan";
import "./bufs.css";
export type Projection = ReturnType<typeof project>;
export function Figure({
  name,
  value,
  max = 999,
  step = 0.5,
  update,
  required = false,
  placeholder = "—",
}: {
  name: string;
  value: number | null | undefined;
  max?: number;
  step?: number;
  update: (n: number | null) => void;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={t(name)}
      min={0}
      max={max}
      required={required}
      step={step}
      value={value ?? ""}
      placeholder={placeholder}
      onChange={(e) =>
        update(
          e.currentTarget.value === "" ? null : e.currentTarget.valueAsNumber,
        )
      }
    />
  );
}
export function Results({
  view,
  update,
}: {
  view: Projection;
  update?: (key: AreaKey, n: number | null) => void;
}) {
  return (
    <div className="bf-table" role="table" aria-label={t("영역별 학점")}>
      <div className="bf-line bf-head" role="row">
        {["이수 구분", "기준", "반영", "계획", "계획 후 부족"].map((h) => (
          <span key={h} role="columnheader">
            {t(h)}
          </span>
        ))}
      </div>
      {view.results.map((m) => (
        <div
          role="row"
          key={m.key}
          className={"bf-line" + (m.key === "total" ? " bf-total" : "")}
        >
          <span role="cell">{t(m.name)}</span>
          <span role="cell">{m.target ?? "—"}</span>
          <span role="cell">
            {update ? (
              <Figure
                name={m.name}
                step={0.01}
                value={m.earned}
                update={(n) => update(m.key, n)}
              />
            ) : (
              (m.earned ?? "—")
            )}
          </span>
          <span role="cell" className={m.delta ? "bf-good" : ""}>
            {m.delta ? "+" + m.delta : "—"}
          </span>
          <span role="cell" className={m.remaining ? "bf-lack" : "bf-good"}>
            {m.remaining === null
              ? "—"
              : m.remaining || <Check size={15} aria-label={t("충족")} />}
          </span>
        </div>
      ))}
    </div>
  );
}
export function Milestones({
  p,
  view,
  onChange,
}: {
  p: Policy;
  view: Projection;
  onChange: (v: Policy["status"]) => void;
}) {
  return (
    <div className="bf-milestones">
      {view.items.map(({ key, value, flag }) => (
        <label key={key}>
          <span>
            {t(checks[key])}
            {flag !== undefined && (
              <small>
                {t("사정표")} {flag ? "Y" : "N"}
              </small>
            )}
          </span>
          <select
            value={p.status[key] ?? ""}
            className={value === "no" ? "bf-lack" : value ? "bf-good" : ""}
            onChange={(e) => {
              const status = { ...p.status };
              const v = e.currentTarget.value;
              if (v === "yes" || v === "no" || v === "exempt") status[key] = v;
              else delete status[key];
              onChange(status);
            }}
          >
            <option value="">
              {flag === undefined
                ? t("미확인")
                : t(flag ? "사정표 충족" : "사정표 미충족")}
            </option>
            <option value="yes">{t("충족")}</option>
            <option value="no">{t("미충족")}</option>
            <option value="exempt">{t("면제")}</option>
          </select>
        </label>
      ))}
    </div>
  );
}

export function Summary({ p, view }: { p: Policy; view: Projection }) {
  const { report, missing, unknown, items, counted, warnings } = view;
  const open = items
    .filter((m) => !m.value || m.value === "no")
    .map((m) => t(checks[m.key]));
  return (
    <div className="bf-summary">
      <div className="bf-note">
        <FileSpreadsheet size={16} />
        <span>
          {p.cohort}
          {t("학번")} <ChevronRight size={12} /> {p.basis}
          {t(report ? "년 사정표" : "년 교육과정")}
        </span>
      </div>
      {!!report?.pendingCredits && (
        <p className="bf-sub">
          {t("성적 미확정분 포함")} {report.pendingCredits}
          {" " + t("학점")}
        </p>
      )}
      <Results view={view} />
      <div className="bf-remaining">
        {missing.length > 0 && (
          <span className="bf-lack">
            {t("부족")} {missing.map((m) => t(m.name)).join(", ")}
          </span>
        )}
        {!!unknown.length && (
          <span>
            {t("학점 미확인")} {unknown.length}
          </span>
        )}
        {!!open.length && (
          <span>
            {t("요건 확인")} {open.join(", ")}
          </span>
        )}
        {!!counted && (
          <span>
            {t("중복 합산 제외")} {counted}
            {" " + t("학점")}
          </span>
        )}
      </div>
      {warnings.map((s) => (
        <p key={s} className="bf-sub">
          <TriangleAlert size={13} />
          {t(s)}
        </p>
      ))}
    </div>
  );
}
