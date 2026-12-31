import { lazy, Suspense, useState } from "react";
import { BookOpen } from "lucide-react";
import { OrchardIcon } from "../../OrchardIcon";
import { t } from "../../i18n";
import { useHost } from "../host";
import type { Resident } from "../policy";

const Episodes = lazy(()=>import("./Library"));

export function StoryButton({assistant,compact=false}:{assistant:Resident;compact?:boolean}) {
  const host = useHost();
  const permitted = host.ready && host.link==="verified" && !host.hidden && !host.staging;
  if (!permitted || assistant==="gana"&&!host.ganaUnlocked) return null;
  return <Launcher key={JSON.stringify([host.scope,host.ganaUnlocked,assistant])} assistant={assistant} compact={compact}/>;
}

function Launcher({assistant,compact}:{assistant:Resident;compact:boolean}) {
  const [shown,show] = useState(false);
  const host = useHost();
  const diary = compact && assistant==="lisette";
  const title = t(diary ? "리제트의 업무일지" : "메인 스토리");
  return <>
    <button type="button" data-co-cue="diary" className={compact?"icon-button focus-tooltip":"co-main-book"}
      aria-label={title} data-tooltip-above={compact||undefined} data-tooltip={compact?title:undefined}
      onClick={()=>diary ? host.open("comedy") : show(true)}>
      {compact ? <OrchardIcon name="book" size={30}/> : <><BookOpen size={16}/>{title}</>}
    </button>
    {shown && <Suspense fallback={<span role="status">{t("불러오는 중")}</span>}>
      <Episodes initial={assistant==="gana" ? "gana" : "clone"} close={()=>show(false)}/>
    </Suspense>}
  </>;
}
