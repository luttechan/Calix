import { useEffect, useMemo, useState } from "react";
import { watchOrchardReport } from "./orchardReport";
import { Apple, Award, CalendarDays, Check, Droplet, Heart, Timer } from "lucide-react";
import { Modal } from "./App";
import { OrchardBadges } from "./OrchardBadges";
import { rpc } from "./bridge";
import { locale, t, useLanguage } from "./i18n";

type Day = { day: string; seconds: number; meals: number; pets: number };
type OrchardLog = { days: Day[]; watered_today: boolean };

function focusDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  if (hours) return [t("{0}시간", [hours]), minutes > 0 && t("{0}분", [minutes])].filter(Boolean).join(" ");
  return minutes ? t("{0}분", [minutes]) : t("{0}초", [seconds]);
}

export function OrchardJournal({ onClose }: { onClose: () => void }) {
  useLanguage();
  const [tab, setTab] = useState<"today" | "history" | "badges">("today");
  const [log, setLog] = useState<OrchardLog>();
  const [selectedDate, setSelectedDate] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const showLog = tab !== "badges";
  useEffect(() => {
    if (!showLog) return;
    return watchOrchardReport(30000,
      () => rpc<OrchardLog>("focus.orchard.log"),
      value => { setLog(value); setFailed(false); },
      () => setFailed(true));
  }, [retry, showLog]);

  const today = log?.days.at(-1);
  const selectedDay = log?.days.find(day => day.day === selectedDate) ?? today;
  const care = today && ([
    ["먹이 주기", Apple, today.meals > 0],
    ["물 주기", Droplet, log?.watered_today === true],
    ["쓰다듬기", Heart, today.pets > 0],
    ["하루 10분 집중 기준", Timer, today.seconds >= 600],
  ] as const);
  const language = locale();
  const date = useMemo(() => new Intl.DateTimeFormat(language, { month: "short", day: "numeric", weekday: "short", timeZone: "UTC" }), [language]);
  const tabs = [["today", "오늘", CalendarDays], ["history", "돌봄 기록", Heart], ["badges", "기념 배지", Award]] as const;

  return <Modal title={t("과수원 일지")} className={tab === "badges" ? "orchard-journal-dialog orchard-badges-dialog" : "orchard-journal-dialog"} onClose={onClose}>
    <div className="orchard-journal">
      <div className="segmented orchard-journal-tabs" role="group" aria-label={t("과수원 일지")}>
        {tabs.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={tab === id}
          className={tab === id ? "selected" : undefined} onClick={() => setTab(id)}>
          <Icon size={15} aria-hidden="true" />{t(label)}
        </button>)}
      </div>
      {tab === "today" && care && <section className="orchard-journal-panel">
        <header><h3>{t("오늘의 돌봄")}</h3><strong>{care.filter(([, , done]) => done).length} / {care.length}</strong></header>
        <ul className="orchard-daily-list">
          {care.map(([label, Icon, done]) => <li key={label} data-complete={done}>
            <Icon size={17} aria-hidden="true" /><span>{t(label)}</span>
            {done ? <Check size={17} aria-label={t("완료")} /> : <span aria-hidden="true">—</span>}
          </li>)}
        </ul>
      </section>}
      {tab === "history" && log && selectedDay && <section className="orchard-journal-panel">
        <header><h3>{t("최근 14일")}</h3></header>
        <div className="orchard-log" role="group" aria-label={t("돌봄 기록")}>
          {log.days.map(day => {
            const when = new Date(day.day + "T00:00:00Z");
            const label = date.format(when);
            return <button data-co-cue="note" key={day.day} type="button" title={label} aria-label={label}
              aria-pressed={selectedDay.day === day.day} data-focus={day.seconds >= 600}
              data-care={day.meals > 0 || day.pets > 0} onClick={() => setSelectedDate(day.day)}>
              <time dateTime={day.day}>{when.getUTCDate()}</time>
              <span aria-hidden="true" />
            </button>;
          })}
        </div>
        <h4 className="orchard-day-heading">{date.format(new Date(selectedDay.day + "T00:00:00Z"))}</h4>
        <dl className="orchard-day-details">
          <div><dt><Timer size={15} aria-hidden="true" />{t("집중")}</dt><dd>{focusDuration(selectedDay.seconds)}</dd></div>
          <div><dt><Apple size={15} aria-hidden="true" />{t("먹이 주기")}</dt><dd>{selectedDay.meals.toLocaleString(locale())}</dd></div>
          <div><dt><Heart size={15} aria-hidden="true" />{t("쓰다듬기")}</dt><dd>{selectedDay.pets.toLocaleString(locale())}</dd></div>
        </dl>
      </section>}
      {tab === "badges" && <OrchardBadges />}
      {tab !== "badges" && failed && <div className="orchard-journal-retry">
        <p role="status">{t("돌봄 기록을 불러오지 못했습니다.")}</p>
        <button data-co-cue="sync" type="button" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>{t("다시 시도")}</button>
      </div>}
      {tab !== "badges" && !log && !failed && <p role="status">{t("불러오는 중")}</p>}
    </div>
  </Modal>;
}
