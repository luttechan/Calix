
// Genesis 1:1–2:3. References belong to the seven days only, not the framing story.
const days = [
  ["I","1, 1–5","Lux et tenebrae"],
  ["II","1, 6–8","Firmamentum"],
  ["III","1, 9–13","Terra et maria"],
  ["IV","1, 14–19","Luminaria"],
  ["V","1, 20–23","Pisces et volucres"],
  ["VI","1, 24–31","Ad imaginem Dei"],
  ["VII","2, 1–3","Requies"]
] as const;

export function CreationDay({day}: {day:number}) {
  const [ordinal,ref,name]=days[day-1];
  return <div className="creation-day" lang="la">
    <span>Dies {ordinal}</span>
    <strong>{name}</strong>
    <small>Genesis {ref}</small>
  </div>;
}
