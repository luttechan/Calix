export type Assistant = "fruit"|Resident|"off";
export type Resident = "clone"|"lisette"|"gana";
export type Scene = "orchard"|"cottage";
export const routes=["home","story","gallery","archive","settings","room","bond","orchard","map","world-end","genesis","return-route","graduation","comedy"] as const;
export type Destination=typeof routes[number];
export const routeOf=(key?:string)=>routes.find(v=>v===key);
export type Link = "unknown"|"unavailable"|"outdated"|"verified"|"missing"|"unlinked";
export type Probe = {state:Exclude<Link,"unlinked">;generation:string;version?:string};
export type Preferences={
  revision:number;assistant:Assistant;buddy:string;followPet?:boolean;resident:Resident;
  theme:Scene;companionTheme:Scene|"";publicMode:boolean;autoTime:boolean;external:boolean;
  start:string;end:string;plain:boolean;voice:boolean;generation:string;disconnected:boolean;
  migrated:boolean;destination:Destination|"";
};
export const defaults:Preferences={
  revision:0,assistant:"fruit",buddy:"0",resident:"clone",
  theme:"orchard",companionTheme:"",publicMode:false,autoTime:false,external:false,
  start:"09:00",end:"18:00",plain:false,voice:false,generation:"",disconnected:false,
  migrated:false,destination:"",
};
export type Patch=Partial<Omit<Preferences,"revision">>;
export type DevicePreferences = Preferences & {ganaUnlocked?:boolean;vacant?:boolean;storyKey?:string};
export const residents = (unlocked:boolean):readonly Resident[] => unlocked ? ["clone","gana","lisette"] : ["clone","lisette"];
export function visiblePreferences(p:Preferences, unlocked:boolean):Preferences {
  if(unlocked || (p.resident!=="gana" && p.assistant!=="gana"))return p;
  return {...p,resident:p.resident==="gana"?"lisette":p.resident,assistant:p.assistant==="gana"?"lisette":p.assistant};
}
export function effective(p:Preferences, state:Link, hidden:boolean, unlocked=false):Assistant{
  if(hidden||p.assistant==="off")return "off";
  return state==="verified"?visiblePreferences(p,unlocked).assistant:"fruit";
}
export function availableBuddy({buddy}:Pick<Preferences,"buddy">,stage:number,grape:boolean){
  if(buddy==="grape"&&grape)return buddy;
  const n=Number(buddy);
  return Number.isInteger(n)&&n>=0&&n<=Math.min(stage,29)?String(n):"0";
}
// Old profiles used "0" for both the implicit default and an explicitly chosen tomato.
export function followsPet(p:Pick<Preferences,"buddy"|"followPet">) {
  return p.followPet ?? p.buddy==="0";
}
// A URL, installed flag from another device, or remembered character is never evidence.
export function installLink(p:Preferences, check:Probe):Link {
  if(p.disconnected)return "unlinked";
  if(check.state==="verified"&&!/^[a-f0-9]{32}$/.test(check.generation))return "unavailable";
  return check.state;
}
export function reconcile(p:Preferences,check:Probe):Patch {
  const link=installLink(p,check);
  if(link==="missing"||link==="unlinked")return {
    ...(p.generation?{generation:""}:{}),
    ...(p.assistant==="clone"||p.assistant==="lisette"||p.assistant==="gana"?{assistant:"fruit" as const}:{}),
  };
  if(link!=="verified")return {};
  const replaced=!!p.generation && p.generation!==check.generation;
  return {
    ...(p.generation!==check.generation?{generation:check.generation}:{}),
    ...(replaced&&p.assistant!=="off"?{assistant:"fruit" as const}:{}),
    ...(!p.companionTheme?{companionTheme:p.theme}:{}),
  };
}
export function migrate(p:Preferences,old:{hidden:boolean;actor:string|null;buddy:string|null},stage:number,grape:boolean,unlocked=false):Patch{
  if(p.migrated)return {};
  const role=old.actor==="custom"||old.actor==="gana"?(unlocked?"gana":"lisette"):old.actor==="clone"||old.actor==="lisette"?old.actor:undefined;
  return {migrated:true,assistant:old.hidden?"off":role||"fruit",resident:role||visiblePreferences(p,unlocked).resident,
    buddy:availableBuddy({buddy:old.buddy||p.buddy},stage,grape),
    followPet:old.buddy===null?followsPet(p):false};
}
export function inHours(start:string,end:string,minute:number){
  const index=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(-2));
  const a=index(start), b=index(end);
  return a>b?minute>=a||minute<b:minute>=a&&minute<b;
}
