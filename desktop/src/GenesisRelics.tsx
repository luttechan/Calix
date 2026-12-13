import { t } from "./i18n";
import "./genesis-relics.css";

export type Relic = {id:"lock"|"key"; value:number; target:number; owned:boolean};
const names = {lock:"창세의 자물쇠",key:"창세의 열쇠"};
const conditions = {
  lock:"30분 이상 집중하고 먹이를 주거나 쓰다듬은 날",
  key:"복습 10분을 포함해 45분 이상 집중한 날",
};

export function RelicPair({items}: {items:Relic[]}) {
  return <section className="relic-pair" aria-label={t("씨앗에 남은 기억")}>
    {items.map(item=><div key={item.id} data-owned={item.owned || undefined}>
      <i className="relic-form" data-form={item.id} aria-hidden />
      <div>
        <strong>{t(names[item.id])}</strong>
        <span>{item.owned ? t("획득 완료") : t("{0} / {1}일",[item.value,item.target])}</span>
        <p>{t(conditions[item.id])}</p>
        {!item.owned && <progress aria-label={t(names[item.id])} value={item.value} max={item.target}/>}
      </div>
    </div>)}
  </section>;
}

export function SeedEcho({phase}: {phase:string}) {
  return <div className="seed-echo" aria-hidden>
    <i className="relic-form" data-form="lock" />
    {phase!=="imprint" && <i className="relic-form" data-form="key" />}
    <i className="echo-core"/>
  </div>;
}
