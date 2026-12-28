import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, CalendarDays, GraduationCap, Microscope, Pin } from "lucide-react";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";
import { dueText, tabOf, type ResearchTab, type Brief } from "./researchData";
import "./research-home.css";

export default function ResearchHome({
  context,
  today,
  open,
}: {
  context: string;
  today: string;
  open: (tab: ResearchTab, id?: string) => void;
}) {
  useLanguage();
  const [brief, setBrief] = useState<Brief|null>();
  useEffect(() => {
    let current = true;
    void rpc<Brief>("research.brief", { context }).then(
      (value) => {
        if (current) setBrief(value);
      },
      () => { if(current)setBrief(null); },
    );
    return () => {
      current = false;
    };
  }, [context, today]);
  if (brief === undefined) return <span hidden data-brief-loading/>;
  if (!brief) return null;
  const list = [...brief.upcoming, ...(brief.recent ? [brief.recent] : []), ...brief.pinned]
    .filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i)
    .slice(0, 3);
  if (!brief.graduate && !list.length) return null;
  return (
    <section className="glass research-home" aria-label={t("연구실")}>
      <button type="button" onClick={() => open("library-papers")}>
        <Microscope size={17} />
        {t("연구실")}
        <ArrowUpRight size={14} />
      </button>
      <div>
        {list.map((item) => {
          const upcoming = brief.upcoming.includes(item);
          const Icon = upcoming ? CalendarDays : item === brief.recent ? BookOpen : Pin;
          return (
            <button
              type="button"
              key={item.id}
              title={item.title}
              onClick={() => open(tabOf(item.kind), item.id)}
            >
              <Icon size={15} />
              <span>{item.title}</span>
              <small data-late={upcoming && item.day < today}>
                {upcoming
                  ? dueText(item.day, today, false)
                  : item === brief.recent
                    ? t("최근 열람")
                    : t("고정")}
              </small>
            </button>
          );
        })}
        {brief.graduate && list.length < 3 && (
          <button type="button" onClick={() => open("graduate")}>
            <GraduationCap size={16} />
            {t("학위 과정")}
            <ArrowUpRight size={14} />
          </button>
        )}
      </div>
    </section>
  );
}
