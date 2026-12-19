import { t } from "./i18n";
import type { Candidate, Sheet } from "./enrollment";
import {
  fieldName,
  bonuses,
  priorGrades,
  type AreaKey,
  type SchoolCourse,
} from "./bufsModel";
import { courseInfo, reportFor, sameNumber } from "./bufsPlan";

export function BufsCourse({
  doc,
  row,
  change,
}: {
  doc: Sheet;
  row: Candidate;
  change: (v: Partial<Candidate>) => void;
}) {
  const p = doc.bufs!;
  const info = courseInfo(row, doc.areas);
  const patch = (v: Partial<SchoolCourse>) =>
    change({ school: { ...info, ...v } });
  const report = reportFor(p);
  const auto = sameNumber(row.code, report);
  return (
    <>
      <label>
        {t("이수 구분")}
        <select
          value={info.area}
          onChange={(e) => patch({ area: e.target.value as AreaKey })}
        >
          {(
            [
              [
                "교양",
                [
                  "general",
                  "chapel",
                  "growth",
                  "psc",
                  "civic",
                  "leader",
                  "service",
                  "basic",
                  "writing",
                  "reading",
                  "digital",
                  "experience",
                  "balance",
                ],
              ],
              [
                "제1전공",
                ["major", "core", "advanced", "elective", "teaching"],
              ],
              [
                "제2전공",
                [
                  "second",
                  "minor",
                  "minor2",
                  "double",
                  "double2",
                  "design",
                  "micro",
                ],
              ],
              ["그 밖의 학점", ["global", "career", "explore", "job", "free"]],
            ] as [string, AreaKey[]][]
          ).map(([label, keys]) => (
            <optgroup key={label} label={t(label)}>
              {keys.map((k) => (
                <option key={k} value={k}>
                  {t(fieldName(k, p.basis))}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        {t("한도 특례")}
        <select
          value={info.bonus}
          onChange={(e) =>
            patch({ bonus: e.target.value as SchoolCourse["bonus"] })
          }
        >
          {Object.entries(bonuses).map(([k, val]) => (
            <option key={k} value={k}>
              {t(val)}
            </option>
          ))}
        </select>
      </label>
      {row.retake && (
        <label>
          {t("이전 성적")}
          <select
            value={info.prior}
            onChange={(e) => patch({ prior: e.target.value })}
          >
            {priorGrades.map((k) => (
              <option key={k} value={k}>
                {k || t("미입력")}
              </option>
            ))}
          </select>
        </label>
      )}
      {report && (
        <label className="ep-check ep-wide">
          <input
            type="checkbox"
            checked={auto || info.included}
            disabled={auto}
            onChange={(e) => patch({ included: e.target.checked })}
          />
          {t(auto ? "사정표에 포함된 교과목번호" : "이미 사정표에 반영된 과목")}
        </label>
      )}
      {info.area === "elective" && (
        <small className="ep-wide ep-meta">{t("제1전공 합계에 포함")}</small>
      )}
    </>
  );
}
