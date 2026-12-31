import type { Destination } from "./AssistantSpaceMap";
import type { Relic } from "./GenesisRelics";
import type { Souvenir } from "./PocketArt";
import { sectionsFor, chapterTitle, chapterSubtitle } from "./genesis/chapters";
import { cover } from "./genesis/library";
import redshift from "./assets/orchard-route-redshift.webp";
import horizon from "./assets/orchard-route-fading-horizon.webp";
import nothingness from "./assets/orchard-route-nothingness.webp";
import zero from "./assets/orchard-route-zero.webp";
import firstStars from "./assets/orchard-route-creation-stars.webp";
import firstGarden from "./assets/orchard-route-creation-garden.webp";
import signal from "./assets/orchard-route-receiver.png";
import clearing from "./assets/orchard-route-clearing.png";

// Cosmetic unlocks belong to the user. Their names, IDs and artwork do not
// change when a chapter is replaced, or the user loads an older backup.
export const landscapes=[redshift,horizon,nothingness,zero,firstStars,firstGarden,signal,clearing] as const;
type Goal = { key: string; value: number; target: number };
export type FinalRoute = {
  bookmark?:Souvenir|null;
  done: number;
  recorded?: number;
  stops: string[];
  notebook?: {day:string;seconds:number}[];
  relics: Relic[];
  legs: { required: number; ready: boolean; goals: Goal[] }[];
  destinations?: Destination[];
  firstDay?: string | null;
  totalMinutes?: number;
  totalHours?: number;
};
export type RouteFinish = (stage: number, stops?: string[]) => Promise<void>;
const stageList=(unlocked:boolean)=>sectionsFor(unlocked).map(([chapter],i)=>[
  chapterTitle(chapter,unlocked),chapterSubtitle(chapter,unlocked),cover(chapter,unlocked)||landscapes[i],
] as const);
const soloStages=stageList(false);
const allStages=stageList(true);
export const stagesFor=(unlocked:boolean)=>unlocked?allStages:soloStages;
export const worlds = [
  { id:"world-end", name:"적색종말", color:"danger", title:"RED SHIFT", first:0, count:4 },
  { id:"genesis", name:"창세", color:"genesis", title:"GENESIS", first:4, count:2 },
  { id:"return-route", name:"귀환", color:"homebound", title:"HOMEWARD", first:6, count:2 },
] as const;
export type RouteWorld = (typeof worlds)[number];
export const labels: Record<string, string> = {
  balanced:"집중 10분과 휴식 1분을 채운 날",
  terms:"시간표를 작성한 학기", rest:"1분 이상 휴식한 날", study:"10분 이상 집중한 날", care:"먹이 또는 쓰다듬기 일수",
  tasks:"학사 일정 및 체크리스트 완료", review:"10분 이상 복습한 날", bond:"어시스턴트 호감도 등급",
  finds:"수집품을 발견한 항로 지역", collection:"보유 아이템 종류", subjects:"집중한 학습 항목 종류",
  steady:"2시간 이상 집중한 날", checklist:"완료한 체크리스트", decor:"한 방에 배치한 가구 종류",
};
