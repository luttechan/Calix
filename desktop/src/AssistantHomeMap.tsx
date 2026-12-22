import { useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, Building2, Compass, House, LockKeyhole, Mountain, Sprout, Umbrella, Waves } from "lucide-react";
import { t } from "./i18n";
import { landscapeSource } from "./FocusScenery";
import regionArt from "./assets/orchard-home-regions.webp";
export { regionArt };

const chartArt = import.meta.glob<string>("./assets/orchard-maps/*.png", { eager: true, query: "?url", import: "default" });
export function mapArtwork(region: string) {
  const result = chartArt[`./assets/orchard-maps/${region}.png`];
  return result ? { "--map-art": `url("${result}")` } as CSSProperties : undefined;
}

export const homeRegions = {
  orchard: { name: "새싹 과수원", icon: Sprout, x: 14, y: 76 },
  city: { name: "별빛 도시", icon: Building2, x: 36, y: 58 },
  commute: { name: "비 오는 통학길", icon: Umbrella, x: 61, y: 76 },
  river: { name: "달빛 강", icon: Waves, x: 84, y: 49 },
  library: { name: "해진 도서관", icon: BookOpen, x: 62, y: 26 },
  overlook: { name: "소요산 전망대", icon: Mountain, x: 32, y: 19 },
} as const;
export type HomeRegion = keyof typeof homeRegions;
const regionIds = Object.keys(homeRegions) as HomeRegion[];

export function RegionPicture({ region, full = false }: { region: HomeRegion; full?: boolean }) {
  if(full)return <span className="home-region-art" aria-hidden="true" style={{
    backgroundImage: "url(" + landscapeSource(region) + ")",
    backgroundSize: region === "orchard" ? "200% 200%" : "cover",
    backgroundPosition: region === "orchard" ? "0 0" : "50% 50%",
  }}/>;
  const cell = regionIds.indexOf(region);
  return <span className="home-region-art" aria-hidden="true" style={{
    backgroundImage: "url(" + regionArt + ")",
    // The first atlas cell contains four miniature views. Only its upper left is the orchard.
    backgroundSize: region === "orchard" ? "600% 402%" : undefined,
    backgroundPosition: (cell % 3) * 50 + "% " + Math.floor(cell / 3) * 100 + "%",
  }} />;
}

export function MapLocation({ picture, name, subtitle, current, details, disabled, onMove }: {
  picture: ReactNode; name: string; subtitle?: string; current: boolean; details?: ReactNode;
  disabled: boolean; onMove: () => void;
}) {
  return <article className="home-map-detail">
    {picture}
    <div className="home-map-detail-body">
      <div className="home-map-title"><h3>{name}</h3>{current && <span>{t("현재 지역")}</span>}</div>
      <div className="home-map-detail-notes">{subtitle && <p>{subtitle}</p>}{details}</div>
      <button type="button" className="primary" disabled={disabled || current} data-hidden={current || undefined} onClick={onMove}>
        <House size={16} aria-hidden="true" />{t("이곳으로 이사")}
      </button>
    </div>
  </article>;
}

export function HomeMap({ initial, current, resident = true, regions, level, spaceReady, inactive, details, onMove }: {
  initial?: HomeRegion; current: HomeRegion; resident?: boolean; regions: Record<HomeRegion, number>; level: number; spaceReady: boolean; inactive: boolean;
  details: (region: HomeRegion) => ReactNode; onMove: (region: HomeRegion) => void;
}) {
  const [preview, setPreview] = useState<HomeRegion | undefined>(initial);
  const region = preview ?? current;
  const locked = level < regions[region];
  return <section className="home-map-section" aria-label={t("지도")}>
    <header className="home-map-heading">
      <h3><Compass size={18} aria-hidden="true" />{t("과수원 지도")}</h3>
      <span>{t("과일 Lv. {0}", [level])}</span>
    </header>
    <div className="home-map">
      <div className="home-map-chart" aria-label={t("지역 선택")} style={mapArtwork("ground")}>
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="home-map-river" d="M95 -4C70 14 96 24 83 35S67 57 81 66 92 81 74 104"/>
          <g className="home-map-contours">
            <path d="M-4 31C13 29 4 16 24 10S43 23 61 13 82 1 88-5M-4 38C17 35 10 21 26 15S43 28 61 18 83 7 96-4M-4 45C20 41 16 26 29 22S42 34 62 23 83 14 94 5"/>
            <path d="M-4 86C13 88 10 97 31 89S49 80 66 92 82 91 99 83M-4 93C13 93 14 103 34 94S49 86 65 98 84 99 104 89"/>
            <path d="M54 40q10-7 18 2t-8 12q-16 1-10-14Zm4 2q6-3 10 2t-5 7q-8 0-5-9Z"/>
          </g>
          <path className="home-map-route" d="M14 76Q26 77 36 58Q50 54 61 76Q77 76 84 49Q81 29 62 26Q49 18 32 19"/>
          {level >= regions.overlook && <path className="home-route-continuation" data-open={spaceReady || undefined}
            d="M32 19Q28 11 20 7T13 -2" />}
        </svg>
        <div className="home-map-pins">
          {regionIds.map(id => {
            const { icon: Icon, name, x, y } = homeRegions[id];
            return <button key={id} type="button" style={{ "--pin-x": x + "%", "--pin-y": y + "%" } as CSSProperties}
              aria-pressed={region === id} data-locked={level < regions[id] || undefined} data-current={(resident && current === id) || undefined}
              onClick={() => setPreview(id)}>
              <span>{level < regions[id] ? <LockKeyhole size={15} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}</span>
              <strong>{t(name)}</strong>
            </button>;
          })}
        </div>
      </div>
      <MapLocation picture={<RegionPicture region={region} />} name={t(homeRegions[region].name)}
        current={resident && current === region} subtitle={locked ? t("과일 Lv. {0}에서 해금", [regions[region]]) : undefined}
        details={!locked && details(region)} disabled={locked || inactive} onMove={() => onMove(region)} />
    </div>
  </section>;
}
