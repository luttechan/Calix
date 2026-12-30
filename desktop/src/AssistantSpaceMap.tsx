import { useHost } from "./companion/host";
import { useTheatre } from "./companion/StageContext";
import { FinalRouteMap, type FinalRoute, type RouteFinish, worlds } from "./FinalRoute";
import { landscapes } from "./RouteCinematic";
import type { RouteCompanion } from "./RouteReunion";
import type { CSSProperties, ReactNode } from "react";
import { Orbit, Play } from "lucide-react";
import { catalogName, t, useLanguage } from "./i18n";
import { mapArtwork, MapLocation } from "./AssistantHomeMap";

export type Destination = { id: string; name: string; title: string; points: number; cell: number; chapter: number };
export type SpaceChart = {
  current: string | null;
  level: number;
  points: number;
  finalRoute?: FinalRoute;
  worldEndAvailable?: boolean;
  worldEndCompleted?: boolean;
  departurePending: boolean;
  departureWatched: boolean;
  chapters: { name: string; destinations: Destination[] }[];
};
const artworks = import.meta.glob<string>("./assets/space-scenes/*.webp", { eager: true, query: "?url", import: "default" });
export const destinationName = (item: Destination, language: string) => catalogName(language, item.name, item.title);
const constellations = [
  [[16, 69], [35, 47], [24, 23], [51, 30], [62, 69], [82, 47]],
  [[15, 60], [32, 72], [36, 39], [55, 53], [67, 22], [83, 41]],
  [[15, 59], [30, 31], [44, 58], [63, 74], [81, 49], [65, 22]],
  [[17, 30], [37, 22], [62, 34], [42, 58], [67, 70], [84, 48]],
  [[17, 65], [34, 44], [52, 65], [75, 55], [82, 24], [56, 23]],
];
const chartRegions = ["frontier", "cinder", "lunar", "abyss", "eternal"] as const;

// Resolve lazily. The cinematic also uses this resolver for the user's three ports.
const routeIds = ["final-redshift", "final-horizon", "final-nothingness", "final-zero",
  "final-stars", "final-garden", "final-signal", "returned-orchard"];
export function spacePictureUrl(id: string) {
  const stage = routeIds.indexOf(id);
  const field = artworks[`./assets/space-scenes/${id}.webp`];
  return stage < 0 ? field : field ?? landscapes[stage];
}

export function SpacePicture({ item }: { item: Pick<Destination, "id"> }) {
  const src = spacePictureUrl(item.id);
  return <img className="home-space-art" alt="" src={src} width={1600} height={900} draggable={false} />;
}

function Constellation({ destinations, selected, current, onSelect }: {
  destinations: Destination[]; selected: string; current: string | null; onSelect: (id: string) => void;
}) {
  const language = useLanguage();
  const chapter = destinations[0].chapter;
  const stars = destinations.map(entry => ({ entry, position: constellations[entry.chapter][entry.cell] }));
  const route = stars.map(({ position: [x, y] }) => x * 10 + "," + y * 7).join(" ");
  const [firstX, firstY] = stars[0].position;
  const { entry: tail, position: [lastX, lastY] } = stars[stars.length - 1];
  return <div className="home-star-chart" style={mapArtwork(chartRegions[chapter])} role="group" aria-label={t("우주 지역 선택")}>
    <svg className="home-star-chart-lines" viewBox="0 0 1000 700" preserveAspectRatio="none" aria-hidden="true">
      <g className="home-star-grid">
        <path d="M100 0v700m160-700v700m160-700v700m160-700v700m160-700v700m160-700v700M0 112h1000M0 231h1000M0 350h1000M0 469h1000M0 588h1000" />
        <ellipse cx="482" cy="345" rx="384" ry="234" transform="rotate(-24 482 345)" />
        <ellipse cx="482" cy="345" rx="336" ry="186" transform="rotate(-24 482 345)" />
      </g>
      <polyline points={route} className="home-star-route-shadow" />
      <polyline points={route} className="home-star-route" />
      <path className="home-route-continuation" d={`M-10 620Q${firstX * 5} ${firstY * 7 + 80} ${firstX * 10} ${firstY * 7}`} />
      {tail.cell === 5 && chapter < chartRegions.length - 1 && <path className="home-route-continuation"
        d={`M${lastX * 10} ${lastY * 7}Q${lastX * 10 + 120} ${lastY * 7 - 90} 1010 125`} />}
    </svg>
    <div className="home-star-north" aria-hidden="true" />
    {stars.map(({ entry, position: [x, y] }) => <button data-co-cue="station" key={entry.id} type="button" aria-pressed={selected === entry.id}
      data-current={current === entry.id || undefined} onClick={() => onSelect(entry.id)}
      style={{ "--star-x": x + "%", "--star-y": y + "%" } as CSSProperties}>
      <i aria-hidden="true" />
      <strong>{destinationName(entry, language)}</strong>
    </button>)}
  </div>;
}

export function AssistantSpaceMap({ memory, chart, selection, inactive, details, onSelect, onMove, onReplay, onFinish, cast, cryingFruit, companion, onOpenOrchard }: {
  memory?: number; chart: SpaceChart; selection?: string; inactive: boolean; onSelect: (id: string) => void;
  cast?: ReactNode; cryingFruit?: ReactNode; companion: RouteCompanion; onOpenOrchard: () => void; onFinish: RouteFinish;
  details: (id: string) => ReactNode;
  onMove: (id: string) => void; onReplay: () => void;
}) {
  const language = useLanguage();
  const theatre=useTheatre();
  const host=useHost();
  const unlockedWorlds = host.vacant ? [] : worlds.filter(world=>chart.finalRoute && chart.finalRoute.done>=world.first);
  const finalMap = theatre?unlockedWorlds.find(world=>world.id===selection):undefined;
  const all = chart.chapters.flatMap(chapter => chapter.destinations);
  const item = all.find(entry => entry.id === selection) ?? all.find(entry => entry.id === chart.current) ?? all.at(-1);
  const replay = (chart.departureWatched||chart.departurePending) && <button data-co-cue="launch" type="button" className="home-space-replay" onClick={onReplay} disabled={inactive}>
    <Play size={15} aria-hidden="true" />{t(chart.departureWatched?"첫 출항 다시 보기":"첫 출항")}
  </button>;
  if (!item && !chart.worldEndAvailable) return <div className="home-space-gate" role="region" aria-label={t("별의 항로")}>
    <Orbit size={24} aria-hidden="true" />
    <h3>{t("별의 항로")}</h3>
    <p>{t("발견한 우주 지역 없음")}</p>
    {replay}
  </div>;

  const group = chart.chapters.find(chapter => chapter.destinations[0].chapter === item?.chapter);
  const current = chart.current === item?.id;
  return <section className="home-map-section" data-final={!!finalMap && !!chart.finalRoute || undefined} aria-label={t("별의 항로")}>
    <header className="home-map-heading studio-star-heading">
      <h3><Orbit size={18} aria-hidden="true" />{t("별의 항로")}</h3>
      <div className="home-space-chapters" role="group" aria-label={t("항로 선택")}>
      {chart.chapters.map(chapter => <button data-co-cue="sector" key={chapter.name} type="button" aria-pressed={!finalMap && group === chapter}
        onClick={() => onSelect(chapter.destinations.find(entry => entry.id === chart.current)?.id ?? chapter.destinations[0].id)}>
        {t(chapter.name)}
      </button>)}
      {unlockedWorlds.map(world=><button key={world.id} className={`route-tab ${world.color}`} type="button"
        aria-pressed={finalMap===world} onClick={()=>theatre?onSelect(world.id):host.open(world.id)}>{t(world.name)}</button>)}
      </div>
      <span>{t("발견한 지역 {0}곳", [all.length])}</span>
      {replay}
    </header>
    {finalMap && chart.finalRoute ? <FinalRouteMap initialStage={memory} key={selection} world={finalMap} route={chart.finalRoute} destinations={all} finish={onFinish} cast={cast} cryingFruit={cryingFruit} companion={companion} onOpenOrchard={onOpenOrchard}/> : item && <div className="home-map">
      <Constellation destinations={group?.destinations ?? [item]} selected={item.id} current={chart.current} onSelect={onSelect} />
      <MapLocation picture={<SpacePicture item={item} />} name={destinationName(item, language)}
        subtitle={destinationName(item, language) === item.title ? undefined : item.title} current={current} details={details(item.id)}
        disabled={inactive} onMove={() => onMove(item.id)} />
    </div>}

  </section>;
}
