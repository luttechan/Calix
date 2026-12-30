import { dayStamp } from "./dateEra";
import { ArrowRight } from "lucide-react";
import type { Ref } from "react";
import { t } from "./i18n";
import type { FinalRoute } from "./RouteCinematic";
import "./route-notebook.css";

function duration(seconds:number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  if (!hours && !minutes) return t("{0}초", [seconds]);
  return [hours && t("{0}시간",[hours]), minutes && t("{0}분",[minutes])].filter(Boolean).join(" ");
}

type Props = {
  days: FinalRoute["notebook"];
  onNext: () => void;
  buttonRef: Ref<HTMLButtonElement>;
};

export function RouteNotebook({days = [], onNext, buttonRef}: Props) {
  return <div className="memory-leaves">
    <section>
      <h3>{t("공부한 시간")}</h3>
      {days.map(({day,seconds})=><p key={day}>
        <time dateTime={day}>{dayStamp(day, ".")}</time>
        <span>{duration(seconds)}</span>
      </p>)}
    </section>
    <section>
      <h3>{t("네가 온 날")}</h3>
      {days.map(({day})=><p key={day}>
        <time dateTime={day}>{dayStamp(day, ".")}</time>
        <svg viewBox="0 0 60 48" aria-hidden="true">
          <path d="M42 6C30 2 7 12 7 28C7 49 55 42 53 20C52 6 37 3 21 9" pathLength={1}/>
        </svg>
      </p>)}
    </section>
    <button ref={buttonRef} className="notebook-next" type="button" onClick={onNext} aria-label={t("다음 장면")}>
      <ArrowRight size={20} aria-hidden/>
    </button>
  </div>;
}
