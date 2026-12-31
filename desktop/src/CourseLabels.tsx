import { Clock3, MapPin, Monitor, CircleHelp } from "lucide-react";
import { t } from "./i18n";
import { weekdays } from "./dates";
import type { SourceCourse } from "./catalogPlan";
import type { Candidate } from "./enrollment";
import { type CourseTopic, topicLabel } from "./catalogDesk";

export function AreaStamp({
  topic,
  name,
}: {
  topic: CourseTopic;
  name: string;
}) {
  return (
    <span className="cd-area" data-topic={topic} title={name}>
      {topic === "other" && name ? name : t(topicLabel[topic])}
    </span>
  );
}

export function Classroom({ room }: { room: string }) {
  if (!room.trim()) return null;
  return (
    <span className="cd-location" title={t("강의실") + " " + room}>
      <MapPin aria-hidden size={13} strokeWidth={2.1} />
      <span dir="auto">{room}</span>
    </span>
  );
}

export function CourseTimes({
  course: c,
}: {
  course: Candidate | SourceCourse;
}) {
  if (c.mode !== "class")
    return (
      <span className="cd-time">
        {c.mode === "online" ? (
          <>
            <Monitor aria-hidden size={14} />
            {t("온라인 비동기")}
          </>
        ) : (
          <>
            <CircleHelp aria-hidden size={14} />
            {["time" in c && c.time, t("시간 확인 필요")]
              .filter(Boolean)
              .join(" / ")}
          </>
        )}
      </span>
    );
  return (
    <span className="cd-times">
      {c.slots.map((s, i) => (
        <span key={i} className="cd-time">
          <span>
            <Clock3 aria-hidden size={13} />
            {t(weekdays[s.day])} <bdi dir="ltr">{s.start}–{s.end}</bdi>
          </span>
          <Classroom room={s.room} />
        </span>
      ))}
    </span>
  );
}
