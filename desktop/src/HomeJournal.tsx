import { BookOpen, ChevronLeft, ChevronRight, Film, MapPin, Stamp } from "lucide-react";
import { homeRegions, RegionPicture, type HomeRegion } from "./AssistantHomeMap";
import { destinationName, SpacePicture, type SpaceChart } from "./AssistantSpaceMap";
import { RelicPair } from "./GenesisRelics";
import { useOriginalStory } from "./companion/host";
import { stagesFor, worlds } from "./RouteCinematic";
import { t, useLanguage } from "./i18n";

type Props = {
  region: HomeRegion; regions: Record<HomeRegion, number>; level: number; days: number;
  space: SpaceChart; counts: Map<string, number>; index: number; setIndex: (value: number) => void;
  onFinds: (id: string) => void;
  onLocate: (id: string, section: "ground" | "space", stage?: number) => void;
};

export function HomeJournal({region, regions, level, days, space, counts, index, setIndex, onFinds, onLocate}: Props) {
  const stages = stagesFor(useOriginalStory());
  const language = useLanguage();
  const current = space.current || region;
  const places = [
    ...(Object.keys(homeRegions) as HomeRegion[]).filter(key => level >= regions[key]).map(key => ({
      id: key, name: t(homeRegions[key].name), section: "ground" as const, picture: <RegionPicture region={key}/>,
    })),
    ...space.chapters.flatMap(chapter => chapter.destinations.map(place => ({
      id: place.id, name: destinationName(place, language), section: "space" as const, picture: <SpacePicture item={place}/>,
    }))),
  ];
  // Only pages already unlocked in the active profile may appear, including after a level change.
  const selected = Math.max(0, Math.min(index < 0 ? places.findIndex(p => p.id === current) : index, places.length - 1));
  const place = places[selected];
  const done = space.finalRoute?.recorded ?? space.finalRoute?.done ?? 0;
  const found = place ? counts.get(place.id) ?? 0 : 0;
  return <section className="studio-journal" aria-label={t("여행 수첩")}>
    <header><h3><Stamp size={18}/>{t("지역 앨범")}</h3><span>{t("공부한 날 {0}일", [days])}</span></header>
    {place && <>
      <figure className="studio-card" key={place.id}>
        <div>{place.picture}</div>
        <figcaption>
          <strong>{place.name}</strong>
          {place.id === current && <small>{t("현재 거주지")}</small>}
          <span>{String(selected + 1).padStart(2,"0")} / {places.length}</span>
        </figcaption>
      </figure>
      <div className="studio-flip">
        <button type="button" aria-label={t("이전 페이지")} disabled={!selected} onClick={() => setIndex(selected - 1)}><ChevronLeft size={16}/></button>
        <select value={place.id} aria-label={t("지역 선택")} onChange={event => setIndex(places.findIndex(p => p.id === event.target.value))}>
          {places.map(p => <option key={p.id} value={p.id}>{p.name}{counts.has(p.id) ? " (" + counts.get(p.id) + ")" : ""}</option>)}
        </select>
        <button type="button" aria-label={t("다음 페이지")} disabled={selected + 1 === places.length} onClick={() => setIndex(selected + 1)}><ChevronRight size={16}/></button>
      </div>
      <div className="studio-links">
        <button type="button" onClick={() => onLocate(place.id, place.section)}><MapPin size={15}/>{t("지도에서 보기")}</button>
        <button type="button" disabled={!found} onClick={() => onFinds(place.id)}><BookOpen size={15}/>{t("지역 수집품")} {found}</button>
      </div>
    </>}
    {done >= 2 && space.finalRoute?.relics && <RelicPair items={space.finalRoute.relics}/>}
    {done > 0 && level >= regions.overlook && <div className="studio-filmstrip">
      <h3><Film size={17}/>{t("여정의 장면들")}</h3>
      <div>{stages.slice(0, done).map(([name,,art], stage) => {
        const world = worlds.find(w => stage >= w.first && stage < w.first + w.count)!;
        return <button type="button" key={name} onClick={() => onLocate(world.id, "space", stage)}>
          <img src={art} alt="" loading="lazy"/><span>{t(name)}</span>
        </button>;
      })}</div>
    </div>}
  </section>;
}
