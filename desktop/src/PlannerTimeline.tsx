import { useId, useState, type CSSProperties } from "react";
import { ArrowRight, ChevronDown, Timer } from "lucide-react";
import { t } from "./i18n";
import { blockMinutes, clockTime, duration, type Block, type Planner, type StudyLaunch } from "./plannerData";
import { subjectTones, dailyRail, hour, planIntervals, timeRange } from "./studyTimeline";

type Props = { plan: Planner; items: Block[]; study: StudyLaunch };

export function PlannerTimeline({ plan, items, study }: Props) {
  const future = plan.day > plan.today;
  const { seconds = 0, sessions = 0, review = 0 } = plan.days[plan.day] ?? {};
  const planned = blockMinutes(items) * 60;
  const [showPlan, setPlan] = useState(false);
  const scheduled = planIntervals(items);
  const hasPlan = planned > 0 || scheduled.length > 0;
  const preview = future || (showPlan && hasPlan);
  const rail = dailyRail(preview ? scheduled : (plan.focusIntervals ?? []), preview ? planned : seconds);
  const hours = rail.hours.length - 1;
  const pivot = Math.ceil(hours / 2);
  const columns = [rail.hours.slice(0, pivot), rail.hours.slice(pivot)];
  const tones = subjectTones(items, rail.entries);
  const detailsId = useId();
  const [details, setDetails] = useState(false);
  const subject = (name: string) => name || t("개인 학습");
  return (
    <section
      className="glass plan-panel agenda-actual"
      data-preview={preview}
      data-early={rail.hours.length > 20}
    >
      <header>
        <h2>
          <Timer size={18} />
          {t(future ? "계획 시간" : "공부 시간")}
        </h2>
        {plan.day === plan.today && (
          <button type="button" onClick={() => study()} className="plan-text">
            {t("타이머")}
            <ArrowRight size={14} />
          </button>
        )}
      </header>
      <div className="rail-totals">
        <strong>{duration(preview ? planned : seconds)}</strong>
        {hasPlan && !future && (
          <div role="group" className="plan-filters" aria-label={t("시간대 보기")}>
            <button type="button" aria-pressed={!preview} onClick={() => setPlan(false)}>
              {t("집중")}
            </button>
            <button type="button" aria-pressed={preview} onClick={() => setPlan(true)}>
              {t("계획")}
            </button>
          </div>
        )}
      </div>
      {rail.untimed > 0 && (
        <small className="rail-untimed">
          {t(preview ? "시각 미지정" : "시간대 미기록")} {duration(rail.untimed)}
        </small>
      )}
      <div
        className="study-rail"
        style={{ "--rail-hours": hours, "--rail-half": pivot } as CSSProperties}
        role="list"
        aria-label={t(preview ? "계획 시간" : "집중 시간")}
      >
        {columns.map((rows, index) => {
          const start = rows[0].at;
          const end = index === 0 ? columns[1][0].at : 24 * hour;
          const offset = (at: number) => ((at - start) / (end - start)) * 100 + "%";
          return (
            <div
              key={start}
              className="rail-part"
              role="presentation"
              style={{ "--rail-span": (end - start) / hour } as CSSProperties}
            >
              <div className="rail-spine" aria-hidden>
                {rail.bands.map((band) => {
                  if (band.start >= end || band.end <= start) return null;
                  const Mark = band.start < start ? "span" : "i";
                  const from = Math.max(start, band.start);
                  const through = Math.min(end, band.end);
                  return (
                    <Mark
                      key={band.start}
                      data-tone={band.title === null ? undefined : tones.get(band.title)}
                      style={{ top: offset(from), height: ((through - from) / (end - start)) * 100 + "%" }}
                    />
                  );
                })}
              </div>
              {rows.map(({ at, entries, active }) => {
                const first = entries[0];
                return (
                  <div
                    className="rail-hour"
                    key={at}
                    role="listitem"
                    data-tone={first && tones.get(first.title)}
                    data-active={active}
                    data-major={at % (3 * hour) === 0 || at === rail.hours[0].at}
                    style={{ top: offset(at) }}
                  >
                    <time>{clockTime(at / 60)}</time>
                    <i aria-hidden />
                    {first ? (
                      <span
                        className="rail-session"
                        title={entries.map((s) => timeRange(s) + "  " + subject(s.title)).join("\n")}
                      >
                        <b>{subject(first.title)}</b>
                        {entries.length > 1 && <small>+{entries.length - 1}</small>}
                        <time aria-label={timeRange(first)}>
                          {first.end > first.start ? (
                            <>
                              <span className="rail-exact" data-brief={first.end - first.start < 60}>{timeRange(first)}</span>
                              <span className="rail-short" data-brief={first.end - first.start < 60}>
                                {first.end - first.start < 60
                                  ? duration(first.end - first.start)
                                  : t("{0}분", [Math.floor((first.end - first.start) / 60)])}
                              </span>
                            </>
                          ) : (
                            timeRange(first)
                          )}
                        </time>
                      </span>
                    ) : (
                      <span className="rail-rule" aria-hidden />
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!preview && (seconds > 0 || planned > 0) && (
        <div className="rail-foot">
          {seconds > 0 && (
            <button
              type="button"
              className="plan-text"
              aria-expanded={details}
              aria-controls={detailsId}
              onClick={() => setDetails(!details)}
            >
              {t("학습 내역")}
              <ChevronDown size={14} />
            </button>
          )}
          {planned > 0 && (
            <span>
              {t("계획")} {duration(planned)}
              <b>{seconds >= planned ? t("계획 시간 달성") : t("{0} 남음", [duration(planned - seconds)])}</b>
            </span>
          )}
        </div>
      )}
      {!preview && seconds > 0 && (
        <div id={detailsId} hidden={!details} className="rail-records">
          <div className="agenda-facts">
            <span>
              {t("학습 횟수")} <b>{t("{0}회", [sessions])}</b>
            </span>
            <span>
              {t("복습")} <b>{duration(review)}</b>
            </span>
          </div>
          {plan.daySubjects.length > 0 && (
            <div className="agenda-subjects">
              {plan.daySubjects.map((s) => (
                <div key={s.title}>
                  <span>{subject(s.title)}</span>
                  <b>{duration(s.seconds)}</b>
                </div>
              ))}
            </div>
          )}
          {details && rail.entries.length > 0 && (
            <ol className="rail-log">
              {rail.entries.map((entry, i) => (
                <li key={i} data-tone={tones.get(entry.title)}>
                  <time>{timeRange(entry)}</time>
                  <span>{subject(entry.title)}</span>
                  <b>{duration(entry.end - entry.start)}</b>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
