import { lazy, Suspense, useEffect } from "react";
import { t } from "../i18n";
import type { Visit } from "./Reader";

const Projection=lazy(()=>import("./Reader"));
export const storyClosed="calix:genesis:closed";
export function StoryEntry(props:Visit){
  useEffect(()=>()=>{window.dispatchEvent(new Event(storyClosed))},[]);
  return <Suspense fallback={<span role="status">{t("불러오는 중")}</span>}><Projection {...props}/></Suspense>;
}
