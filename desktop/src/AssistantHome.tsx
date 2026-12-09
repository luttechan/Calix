import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Armchair, BookOpen, Check, ChevronLeft, ChevronRight, Coins, Gem, History, House, Layers2, Map as MapIcon, Move, Orbit, Pencil, RotateCcw, Search, Sparkles, Swords, Ticket, X } from "lucide-react";
import { Modal } from "./App";
import { OrchardProgress } from "./OrchardProgress";
import type { AssistantId } from "./AssistantBond";
import { HomeMap, homeRegions, regionArt, RegionPicture, type HomeRegion } from "./AssistantHomeMap";
import { AssistantSpaceMap, destinationName, SpacePicture, spacePictureUrl, type SpaceChart } from "./AssistantSpaceMap";
import { AssistantDeparture } from "./AssistantDeparture";
import type { FruitGear } from "./PixelFruit";
import { FruitItemArt, hasFruitItemArt } from "./FruitItemArt";
import { SpaceFindArt, type SpaceFindShape } from "./SpaceFindArt";
import { HomeFurnitureArt, type FurnishingDesign } from "./HomeFurnitureArt";
import { rpc } from "./bridge";
import { t, useLanguage } from "./i18n";
import sprites from "./assets/orchard-home-items.png";
import furniture from "./assets/orchard-room-furniture.webp";
import regionalFurniture from "./assets/orchard-region-furniture.webp";
import collectionDecor from "./assets/orchard-collection-decor.webp";
import collectionCharms from "./assets/orchard-collection-charms.webp";
import collectionStars from "./assets/orchard-collection-stars.webp";
import atelierWall from "./assets/orchard-atelier-wall.png";
import atelierDesk from "./assets/orchard-atelier-desk.png";
import atelierFloor from "./assets/orchard-atelier-floor.png";
import atelierRug from "./assets/orchard-atelier-rug.png";
import berrybowRoom from "./assets/orchard-room-berrybow.webp";
import cocoaRoom from "./assets/orchard-room-cocoa.webp";
import "./assistant-home.css";
import "./assistant-home-collection.css";

type RoomSlot = "wall" | "desk" | "floor" | "rug";
type FruitSlot = "weapon" | "trinket";
type Rarity = "common" | "rare" | "legendary" | "transcendent";
type HomeView = "room" | "map" | "replay";
const wallpapers = {
  original: { clone: "기본 벽지", gana: "기본 벽지" },
  "berry-milk": { clone: "딸기 크림 실크", gana: "코코아 린넨" },
  "cocoa-check": { clone: "장미 리본", gana: "시나몬 격자" },
  "pear-blossom": { clone: "배꽃 자수", gana: "월계수 잎" },
  "blueberry-stars": { clone: "블루베리 벨벳", gana: "밤빛 금박" },
} as const;
type Wallpaper = keyof typeof wallpapers;
type HomeItem = {
  id: string; name: string; en: string; slot: RoomSlot | FruitSlot; icon?: string; color: string; rarity: Rarity;
  art?: { set: "decor" | "charms" | "stars"; cell: number; hue: number };
  furniture?: number;
  furnishing?: FurnishingDesign;
  atelier?: number;
} & ({ condition: "region"; target: HomeRegion } | { condition: "space"; target: string; relic: SpaceFindShape }
  | { condition: "start" | "bond" | "fruit" | "days"; target: number });
type EquipmentSlots = Partial<Record<RoomSlot, HomeItem>>;
type FruitEquipment = Partial<Record<FruitSlot, HomeItem>>;
export type OrchardEquipment = {
  rooms: Partial<Record<AssistantId, EquipmentSlots>>;
  fruit: FruitEquipment;
  wallpapers: Partial<Record<AssistantId, Wallpaper>>;
};
type Home = {
  equipment: OrchardEquipment; catalog: HomeItem[]; owned: string[];
  progress: Record<"start" | "bond" | "fruit" | "days", number>;
  boxes: number; roll_seconds: number;
  next_roll: number; pool: number; new: HomeItem | null;
  name: string | null; rename_tickets: number; rename_ticket_chance: number; rename_ticket_earned: boolean; chest_opened: boolean;
  points_earned: number;
  draws?: HomeItem[]; opened_count?: number; rename_tickets_earned?: number;
  rarity_chances: Record<Rarity, number>;
  eligible_rarities: Rarity[];
  region: HomeRegion;
  regions: Record<HomeRegion, number>;
  space: SpaceChart;
  layout: Partial<Record<DecorSlot, Offset>>;
  lighting: Lighting;
  roomGrowth: {
    assistant: AssistantId | null; percent: number; limit: number;
    rooms: Record<AssistantId, { percent: number; slots: number; furniture: number; complete: number; matching: number; variety: number }>;
  };
};
export const orchardHomeTitle = "소꿉집";
const furnitureIds = [
  "ribbon-lamp", "cocoa-stove", "postcard", "peach-rug", "seedling", "paper-clock", "cocoa-shelf", "window-mobile",
  "orchard-map", "tiny-aquarium", "record-player", "pillow-stack", "meteor-rug", "lunar-terrarium", "time-mirror", "constellation-carpet",
];
const regionalIds = [
  "sprout-watering-can", "picnic-quilt", "city-miniature", "midnight-mailbox", "rainy-boot-stand", "cloud-clip",
  "lotus-lantern", "river-rug", "library-herbarium", "library-cape", "mountain-shadowbox", "summit-bell",
];
const spriteIds = ["ribbon-lamp", "cocoa-stove", "berry-saber", "moon-mug", "pink-bow", "cocoa-beret",
  "seedling", "clockwork-bunny", "tiny-aquarium", "cocoa-shelf", "orchard-basket", "paper-star",
  "knit-muffler", "moon-hairpin", "banana-boomerang", "kiwi-shield", "grape-scepter", "lotus-staff"];
const tabs = [
  { id: "furniture", name: "가구", slots: ["wall", "desk", "floor", "rug"], icon: Armchair },
  { id: "weapons", name: "과일 무기", slots: ["weapon"], icon: Swords },
  { id: "trinkets", name: "과일 소품", slots: ["trinket"], icon: Gem },
] as const;
const rarity = { common: "새싹", rare: "꽃봉오리", legendary: "달열매", transcendent: "별사탕" } as const;
const decorSlots = ["rug", "wall", "desk", "floor"] as const;
type DecorSlot = typeof decorSlots[number];
type Offset = [number, number];
const lightingModes = { day: "낮", dusk: "노을", night: "밤" } as const;
type Lighting = keyof typeof lightingModes;
const zero: Offset = [0, 0];
const arrowMoves: Partial<Record<string, Offset>> = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
const limits = { wall: [-22, 18, 14], desk: [-21, 22, 14], floor: [-22, 15, 13], rug: [-22, 22, 10] } as const;
function bounds(slot: DecorSlot, x: number, y: number): Offset {
  const [minX, maxX, maxY] = limits[slot];
  return [Math.max(minX, Math.min(maxX, Math.round(x))), Math.max(-14, Math.min(maxY, Math.round(y)))];
}
const roomStyle = ([x, y]: Offset) => ({ "--furniture-x": x + "cqw", "--furniture-y": y * .75 + "cqw" } as CSSProperties);
const leafSize = 4;
const pageSize = leafSize * 2;
const collectionSheets = { decor: collectionDecor, charms: collectionCharms, stars: collectionStars };
const atelierSheets: Partial<Record<HomeItem["slot"], string>> = {
  wall: atelierWall, desk: atelierDesk, floor: atelierFloor, rug: atelierRug,
};

function itemName(item: HomeItem, language: string) { return language === "ko" ? item.name : item.en; }

function Sprite({ sheet, columns, rows, cell, hue = 0 }: { sheet: string; columns: number; rows: number; cell: number; hue?: number }) {
  return <span className="home-item-sprite" aria-hidden="true" style={{
    backgroundImage: "url(" + sheet + ")", backgroundSize: columns * 100 + "% " + rows * 100 + "%",
    backgroundPosition: ((cell % columns) / (columns - 1)) * 100 + "% " + (Math.floor(cell / columns) / (rows - 1)) * 100 + "%",
    filter: hue === 0 ? undefined : "hue-rotate(" + hue + "deg)",
  }} />;
}

export function HomeItemArt({ item, laidFlat = false }: { item: HomeItem; laidFlat?: boolean }) {
  const sheet = atelierSheets[item.slot];
  if (item.atelier !== undefined && sheet) return <Sprite sheet={sheet} columns={10} rows={6} cell={item.atelier} />;
  if (item.furniture !== undefined || item.furnishing) return <HomeFurnitureArt cell={item.furniture}
    design={item.furnishing} color={item.color} rarity={item.rarity} laidFlat={laidFlat} />;
  if (item.condition === "space") return <span className="home-item-sprite">
    <SpaceFindArt shape={item.relic} color={item.color} advanced={item.rarity === "transcendent"} />
  </span>;
  if (item.art) {
    const { set, cell, hue } = item.art;
    return <Sprite sheet={collectionSheets[set]} columns={set === "stars" ? 3 : 4} rows={set === "stars" ? 2 : 3}
      cell={cell} hue={hue} />;
  }
  const regionalCell = regionalIds.indexOf(item.id);
  if (regionalCell >= 0) return <Sprite sheet={regionalFurniture} columns={4} rows={3} cell={regionalCell} />;
  const furnitureCell = furnitureIds.indexOf(item.id);
  if (furnitureCell >= 0) return <Sprite sheet={furniture} columns={4} rows={4} cell={furnitureCell} />;
  const cell = spriteIds.indexOf(item.id);
  if (hasFruitItemArt(item.id)) return <FruitItemArt id={item.id} color={item.color} />;
  return cell >= 0 ? <Sprite sheet={sprites} columns={6} rows={3} cell={cell} />
    : <span className="home-item-icon orchard-emoji" aria-hidden="true">{item.icon}</span>;
}

export function fruitGear(equipment?: FruitEquipment): FruitGear {
  const weapon = equipment?.weapon;
  const trinket = equipment?.trinket;
  return {
    weapon: weapon && { art: <HomeItemArt item={weapon} />,
      grip: weapon.id === "berry-saber" || weapon.id === "starlight-sword" || weapon.art?.cell === 5 ||
        (weapon.condition === "space" && weapon.relic === "blade") ? "diagonal" : "center" },
    trinket: trinket && { art: <HomeItemArt item={trinket} />,
      grip: trinket.id === "berry-parasol" ? "center" : "side" },
  };
}

type HomeCast = { actor: ReactNode; fruit: (gear: FruitGear) => ReactNode };

function HomeScene({ room, data, actor, fruit, editing, preview, onPlace }: {
  room: AssistantId; data?: Home; editing: boolean; preview?: HomeItem;
  onPlace: (slot: DecorSlot, offset: Offset) => Promise<void>;
} & HomeCast) {
  const language = useLanguage();
  const layout = data?.equipment.rooms[room];
  const scene = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ slot: DecorSlot; offset: Offset }>();
  const drag = useRef<{ slot: DecorSlot; startX: number; startY: number; origin: Offset; width: number; height: number } | undefined>(undefined);
  const offsetFor = (slot: DecorSlot) => bounds(slot, ...(draft?.slot === slot ? draft.offset : data?.layout?.[slot] ?? zero));
  const dragOffset = (slot: DecorSlot, clientX: number, clientY: number) => {
    const move = drag.current;
    if (move?.slot !== slot) return;
    return bounds(slot, move.origin[0] + (clientX - move.startX) * 100 / move.width,
      move.origin[1] + (clientY - move.startY) * 100 / move.height);
  };
  const wallpaper = data?.equipment.wallpapers[room] ?? "original";
  const space = data?.space.chapters.flatMap(chapter => chapter.destinations).find(item => item.id === data.space.current);
  return <div ref={scene} className="home-scene" data-room={room} data-wallpaper={wallpaper}
    data-lighting={data?.lighting ?? "day"} aria-label={data?.name ?? t("소꿉집")} role="region">
    {wallpaper !== "original" && <div className="home-wallpaper" aria-hidden="true" />}
    {space ? <div className="home-window-view" data-space={space.id}><SpacePicture item={space} /></div>
      : data && data.region !== "orchard" && <div className="home-window-view" data-region={data.region}><RegionPicture region={data.region} /></div>}
    {(layout?.desk || preview?.slot === "desk") && <div className="home-table" style={roomStyle(offsetFor("desk"))} aria-hidden="true" />}
    {decorSlots.map(slot => {
      const item = preview?.slot === slot ? preview : layout?.[slot];
      if (!item) return null;
      const style = roomStyle(offsetFor(slot));
      if (!editing || item.id !== layout?.[slot]?.id) {
        return <div className="home-decor" key={slot} style={style} data-slot={slot}
          data-preview={item.id !== layout?.[slot]?.id || undefined}><HomeItemArt item={item} laidFlat={slot === "rug"} /></div>;
      }
      return <button key={slot} type="button" className="home-decor home-movable"
        data-slot={slot} style={style} aria-label={t("{0} 위치 조정", [itemName(item, language)])}
        onKeyDown={event => {
          const delta = arrowMoves[event.key];
          if (!delta) return;
          event.preventDefault();
          const [x, y] = offsetFor(slot);
          void onPlace(slot, bounds(slot, x + delta[0], y + delta[1]));
        }}
        onPointerDown={event => {
          const rect = scene.current?.getBoundingClientRect();
          if (!rect || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { slot, startX: event.clientX, startY: event.clientY, origin: offsetFor(slot), width: rect.width, height: rect.height };
        }}
        onPointerMove={event => {
          const offset = dragOffset(slot, event.clientX, event.clientY);
          if (offset) setDraft({ slot, offset });
        }}
        onPointerUp={event => {
          const offset = dragOffset(slot, event.clientX, event.clientY);
          if (!offset) return;
          const origin = drag.current?.origin;
          drag.current = undefined;
          if (origin?.[0] === offset[0] && origin[1] === offset[1]) {
            setDraft(undefined);
            return;
          }
          setDraft({ slot, offset });
          void onPlace(slot, offset).finally(() => setDraft(current => current?.offset === offset ? undefined : current));
        }}
        onLostPointerCapture={() => { if (drag.current) { drag.current = undefined; setDraft(undefined); } }}>
        <HomeItemArt item={item} laidFlat={slot === "rug"} />
      </button>;
    })}
    <div className="home-actor">
      {actor}
    </div>
    <div className="home-fruit">
      {fruit(fruitGear(data?.equipment.fruit))}
    </div>
  </div>;
}

type ChestReward = { items: HomeItem[]; tickets: number; points: number; opened: number };

function HomeChest({ data, reward, opening, pending, onOpen, onCollection }: {
  data?: Home; reward?: ChestReward; opening: boolean; pending: boolean;
  onOpen: (all: boolean) => void; onCollection: (item: HomeItem) => void;
}) {
  const language = useLanguage();
  const available = Boolean(data?.boxes);
  const draw = reward?.items[0];
  const bulk = (reward?.opened ?? 0) > 1;
  const prizeRarity = (["transcendent", "legendary", "rare", "common"] as const)
    .find(rank => reward?.items.some(item => item.rarity === rank));
  const nextMinutes = data ? Math.ceil(data.next_roll / 60) : 0;
  const odds = data?.eligible_rarities.map(id => [id, data.rarity_chances[id]] as const) ?? [];
  const pointsChance = 100 - odds.reduce((total, [, chance]) => total + chance, 0);
  const percent = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  return <section className="home-treasure" data-phase={reward ? "revealed" : opening ? "opening" : "sealed"}
    data-rarity={prizeRarity} aria-label={t("달빛 상자")}>
    <header><h3>{t("달빛 상자")}</h3>{data && <span>{t("상자 {0}개", [data.boxes])}</span>}</header>
    <div className="home-treasure-stage">
      <div className="home-treasure-glints" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <span className="home-treasure-chest" aria-hidden="true"><i /><b /></span>
      {reward && <div className="home-treasure-loot" role="status">
        {draw && !bulk ? <span className="home-treasure-icon" style={{ "--item-color": draw.color } as CSSProperties}><HomeItemArt item={draw} /></span>
          : <span className="home-treasure-icon home-rename-loot">{bulk && draw ? <Layers2 size={24} aria-hidden="true" /> : reward.points
              ? <Coins size={24} aria-hidden="true" /> : <Ticket size={24} aria-hidden="true" />}</span>}
        <div>{bulk && <strong>{t("상자 {0}개 개봉", [reward.opened])}</strong>}
          {draw && !bulk && <><small>{t(rarity[draw.rarity])}</small><strong>{itemName(draw, language)}</strong></>}
          {reward.points > 0 && <strong>{t("집중 포인트 +{0}P", [reward.points])}</strong>}
          {reward.tickets > 0 && <strong className="home-ticket-label">{t("이름 변경권 +{0}", [reward.tickets])}</strong>}</div>
      </div>}
    </div>
    <footer>
      <div className="home-treasure-progress">
        <span>{data ? t("다음 상자까지 집중 {0}분", [nextMinutes]) : t("불러오는 중")}</span>
        <OrchardProgress label={t("상자 획득 진행")} value={data && data.roll_seconds - data.next_roll} max={data?.roll_seconds}
          rows={data && [[t("다음 상자까지 집중 {0}분", [nextMinutes]), t("상자 {0}개", [data.boxes])]]} />
      </div>
      {(available || opening) && <div className="home-treasure-buttons">
        <button className="home-treasure-open" type="button" disabled={pending || !available}
          onClick={() => onOpen(false)}><Sparkles size={15} aria-hidden="true" />{t(opening ? "여는 중" : reward ? "다음 상자" : "상자 열기")}</button>
        {(data?.boxes ?? 0) > 1 && <button className="home-treasure-open-all" type="button" disabled={pending}
          onClick={() => onOpen(true)}><Layers2 size={15} aria-hidden="true" />{t("한 번에 열기")}</button>}
      </div>}
    </footer>
    {draw && !bulk && <button type="button" className="home-draw-collection" onClick={() => onCollection(draw)}>{t("도감에서 보기")}</button>}
    {reward && bulk && reward.items.length > 0 && <details className="home-batch-rewards">
      <summary>{t("획득한 수집품 {0}개", [reward.items.length])}</summary>
      <ul>{reward.items.map(item => <li key={item.id}>
        <button type="button" onClick={() => onCollection(item)}>
          <span className="home-item-thumb" data-rarity={item.rarity}><HomeItemArt item={item} /></span><span>{itemName(item, language)}</span>
        </button>
      </li>)}</ul>
    </details>}
    {data && <details className="home-treasure-odds">
      <summary>{t("획득 확률")}</summary>
      <p>{t("집중 {0}분마다 상자 1개", [data.roll_seconds / 60])}</p>
      <p>{t("이름 변경권 {0}%", [data.rename_ticket_chance])}</p>
      <ul aria-label={t("상자 등급 확률")}>
        {odds.map(([id, chance]) => <li key={id} data-rarity={id}>
          <span>{t(rarity[id])}</span><strong>{percent.format(chance)}%</strong>
        </li>)}
        {pointsChance > 0 && <li><span>{t("집중 포인트 +{0}P", [1])}</span><strong>{percent.format(pointsChance)}%</strong></li>}
      </ul>
    </details>}
  </section>;
}

function HomeDetails({ room, actor, fruit, studyMinute, view, setView, atlasBytes, loading }: {
  room: AssistantId; actor: HomeCast["actor"]; fruit: HomeCast["fruit"]; studyMinute: number;
  loading: ReactNode;
  view: HomeView; setView: (view: HomeView) => void;
  atlasBytes?: number;
}) {
  const language = useLanguage();
  const [data, setData] = useState<Home>();
  const [failed, setFailed] = useState("");
  const [pending, setPending] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]["id"] | "recent">("recent");
  const [query, setQuery] = useState("");
  const [rarityFilter, setRarityFilter] = useState<Rarity | "">("");
  const [regionFilter, setRegionFilter] = useState<string>();
  const [requestedPage, setPage] = useState(1);
  const [pageTurn, setPageTurn] = useState<"previous" | "next">();
  const [preview, setPreview] = useState<HomeItem>();
  const [editing, setEditing] = useState(false);
  const [mapSection, setMapSection] = useState<"ground" | "space">();
  const [spaceSelection, setSpaceSelection] = useState<string>();
  const [reward, setReward] = useState<ChestReward>();
  const [opening, setOpening] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [dismissedName, setDismissedName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [dismissedDeparture, setDismissedDeparture] = useState(false);
  const [decodedRoom, setDecodedRoom] = useState("");
  const baseRoomArt = room === "gana" ? cocoaRoom : berrybowRoom;
  const windowArt = (data?.space.current && spacePictureUrl(data.space.current)) || regionArt;
  const sceneKey = baseRoomArt + "|" + windowArt;
  useEffect(() => {
    let active = true;
    void Promise.allSettled([baseRoomArt, windowArt].map(source => {
      const image = new Image();
      image.src = source;
      return image.decode();
    })).then(() => { if (active) setDecodedRoom(sceneKey); });
    return () => { active = false; };
  }, [baseRoomArt, windowArt, sceneKey]);
  const previewPanel = useRef<HTMLDivElement>(null);
  const openPreview = useRef(false);
  useEffect(() => {
    if (preview && openPreview.current) {
      openPreview.current = false;
      previewPanel.current?.focus();
    }
  }, [preview]);
  const seq = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const refresh = useCallback(() => {
    const token = ++seq.current;
    return rpc<Home>("focus.home.read", { assistant: room }).then(next => {
      if (!active.current || token !== seq.current) return;
      setFailed("");
      setData(next);
    }).catch(error => {
      if (active.current && token === seq.current) setFailed(error instanceof Error ? error.message : String(error));
    });
  }, [room]);
  useEffect(() => {
    const onRewardsChanged = () => { void refresh(); };
    onRewardsChanged();
    window.addEventListener("calix:focus-rewards-changed", onRewardsChanged);
    return () => window.removeEventListener("calix:focus-rewards-changed", onRewardsChanged);
  }, [refresh, studyMinute]);

  const saving = useRef(false);
  async function act(action: "open" | "open_all" | "equip" | "clear" | "wallpaper" | "region" | "space" | "space_departure"
    | "lighting" | "layout" | "layout_reset" | "name", item?: string | { slot: DecorSlot; offset: Offset }) {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    const openingChest = action === "open" || action === "open_all";
    if (openingChest) {
      setReward(undefined);
      setOpening(true);
    }
    ++seq.current;
    try {
      const next = await rpc<Home>("focus.home.interact", { assistant: room, action, item });
      if (active.current) {
        ++seq.current;
        setData(next);
        setFailed("");
        if (openingChest && next.chest_opened) {
          setReward({
            items: next.draws ?? (next.new ? [next.new] : []),
            tickets: next.rename_tickets_earned ?? Number(next.rename_ticket_earned),
            points: next.points_earned,
            opened: next.opened_count ?? 1,
          });
        }
        if (action === "name") setEditingName(false);
      }
    } catch (error) {
      if (active.current) setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      saving.current = false;
      if (active.current) {
        setPending(false);
        if (openingChest) setOpening(false);
      }
    }
  }

  const category = tabs.find(item => item.id === tab);
  const owned = new Set(data?.owned);
  const discoveries = data?.catalog.filter(item => owned.has(item.id)) ?? [];
  const destinations = data?.space.chapters.flatMap(chapter => chapter.destinations) ?? [];
  const catalogsByRegion = new Map<string, HomeItem[]>();
  for (const item of discoveries) {
    if (item.condition !== "region" && item.condition !== "space") continue;
    const area = catalogsByRegion.get(item.target) ?? [];
    area.push(item);
    catalogsByRegion.set(item.target, area);
  }
  function regionName(id: string) {
    if (Object.hasOwn(homeRegions, id)) return t(homeRegions[id as HomeRegion].name);
    const area = destinations.find(item => item.id === id);
    return area ? destinationName(area, language) : t("별의 항로");
  }
  const search = query.normalize("NFKC").trim().toLocaleLowerCase();
  const items = discoveries.filter(item =>
    (search || regionFilter || !category || (category.slots as readonly string[]).includes(item.slot))
    && (!rarityFilter || item.rarity === rarityFilter)
    && (!regionFilter || ((item.condition === "region" || item.condition === "space") && item.target === regionFilter))
    && (!search || [item.name, item.en].some(name => name.toLocaleLowerCase().includes(search))));
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const visibleItems = items.slice((page - 1) * pageSize, page * pageSize);
  const slots: Partial<Record<HomeItem["slot"], HomeItem>> = { ...data?.equipment.rooms[room], ...data?.equipment.fruit };
  const equippedItems = Object.values(slots);
  function goToPage(next: number, turn?: typeof pageTurn) {
    setPage(next);
    setPageTurn(turn);
  }
  function browse(next: typeof tab, region?: string) {
    setTab(next);
    setQuery("");
    setRarityFilter("");
    setRegionFilter(region);
    goToPage(1);
    setPreview(undefined);
  }
  function regionFinds(id: string) {
    const finds = catalogsByRegion.get(id) ?? [];
    return <div className="home-map-finds">
      <div><strong>{t("지역 수집품")}</strong><span>{t("{0}개 발견", [finds.length])}</span></div>
      {!!finds.length && <><ul>{finds.slice(0, 3).map(item => <li key={item.id} data-rarity={item.rarity} title={itemName(item, language)}>
        <span className="home-item-thumb" style={{ "--item-color": item.color } as CSSProperties} data-rarity={item.rarity}><HomeItemArt item={item} /></span>
        <span>{itemName(item, language)}</span>
      </li>)}</ul>
      <button type="button" onClick={() => { browse("recent", id); setView("room"); }}>{t("도감에서 보기")}</button></>}
    </div>;
  }
  function showItem(item: HomeItem) {
    browse("recent");
    goToPage(Math.floor(Math.max(0, discoveries.findIndex(ownedItem => ownedItem.id === item.id)) / pageSize) + 1);
    if (preview?.id === item.id) previewPanel.current?.focus();
    else openPreview.current = true;
    setPreview(item);
  }
  const wallpaper = data?.equipment.wallpapers[room] ?? "original";
  const bonus = data?.roomGrowth;
  const roomBonus = bonus?.rooms[room];
  const errorPanel = failed && <div className="home-error" role="alert">
    {t(failed)} <button type="button" disabled={pending} onClick={() => void refresh()}>{t("다시 시도")}</button>
  </div>;
  const destination = data?.space.chapters.flatMap(chapter => chapter.destinations).find(item => item.id === data.space.current);
  const replayDestination = destination ?? data?.space.chapters[0]?.destinations[0] ?? { id: "rima-caeli" };
  const replay = view === "replay" && data?.space.departureWatched;
  const departureOpen = replay || Boolean(data?.space.departurePending && destination && !dismissedDeparture);
  const closeDeparture = () => { if (replay) setView("map"); else setDismissedDeparture(true); };
  const departure = departureOpen && <Modal title={t("첫 출항")} wide className="home-departure-dialog"
    onClose={() => { if (!pending) closeDeparture(); }}>
    <AssistantDeparture room={room} atlasBytes={atlasBytes} destination={replayDestination}
      pending={pending} replay={Boolean(replay)} onFinish={() => { if (replay) closeDeparture(); else void act("space_departure"); }} />
  </Modal>;
  const mapOpen = view !== "room";
  const namePrompt = data && !departureOpen && (editingName || (!mapOpen && !data.name && !dismissedName));
  const roomHeader = <div className="home-room-tabs">
    <div className="home-room-name"><House size={16} aria-hidden="true" /><strong>{data?.name ?? t("소꿉집")}</strong></div>
    {data && !mapOpen && <button type="button" className="icon-button focus-tooltip"
      aria-label={t(data.name ? "소꿉집 이름 변경" : "소꿉집 이름 정하기")}
      data-tooltip={t(data.name ? "소꿉집 이름 변경" : "소꿉집 이름 정하기")}
      onClick={() => { setNameDraft(data.name ?? ""); setEditingName(true); }}><Pencil size={15} aria-hidden="true" /></button>}
    <button className="home-map-tab" type="button" aria-pressed={mapOpen} onClick={() => setView(mapOpen ? "room" : "map")}>
      {mapOpen ? <House size={16} aria-hidden="true" /> : <MapIcon size={16} aria-hidden="true" />}
      {t(mapOpen ? "소꿉집으로" : "지도")}
    </button>
  </div>;

  const canSwitchMap = data && data.progress.fruit >= data.regions.overlook;
  const map = canSwitchMap ? mapSection ?? (data.space.current ? "space" : "ground") : "ground";
  if (view !== "room") return <>
    {roomHeader}
    {departure}
    {errorPanel}
    {canSwitchMap && <div className="home-map-switch" role="group" aria-label={t("지도 종류")}>
      <button type="button" aria-pressed={map === "ground"} onClick={() => setMapSection("ground")}>
        <MapIcon size={15} aria-hidden="true" />{t("과수원 지도")}
      </button>
      <button type="button" aria-pressed={map === "space"} onClick={() => setMapSection("space")}>
        <Orbit size={15} aria-hidden="true" />{t("별의 항로")}
      </button>
    </div>}
    {data ? map === "space" ? <AssistantSpaceMap chart={data.space} selection={spaceSelection} inactive={pending}
      details={regionFinds} onSelect={setSpaceSelection} onMove={id => void act("space", id)} onReplay={() => setView("replay")} />
      : <HomeMap current={data.region} resident={!data.space.current} regions={data.regions} level={data.progress.fruit}
        spaceReady={data.space.chapters.length > 0} inactive={pending}
      onMove={region => void act("region", region)} details={regionFinds} /> : <p role="status">{t("불러오는 중")}</p>}
  </>;
  return <>{roomHeader}{departure}{namePrompt && data && <Modal title={t(data.name ? "소꿉집 이름 변경" : "소꿉집 이름 정하기")}
    onClose={() => { if (!pending) { setEditingName(false); setDismissedName(true); } }}>
    <form className="home-name-form" onSubmit={event => { event.preventDefault(); void act("name", nameDraft); }}>
      <label>{t("소꿉집 이름")}<input value={nameDraft} maxLength={28} required onChange={event => setNameDraft(event.target.value)} /></label>
      <p>{t("처음 정한 이름을 바꾸려면 달빛 상자에서 얻는 이름 변경권이 필요합니다.")}</p>
      {data.name && <small>{t("이름 변경권 {0}장", [data.rename_tickets])}</small>}
      {failed && <small role="alert">{t(failed)}</small>}
      <div className="dialog-actions">
        <button type="button" disabled={pending} onClick={() => { setEditingName(false); setDismissedName(true); }}>{t("취소")}</button>
        <button type="submit" className="primary" disabled={pending || !nameDraft.trim() || nameDraft.trim() === data.name || Boolean(data.name && !data.rename_tickets)}>{t("저장")}</button>
      </div>
    </form>
  </Modal>}
  <div className="home-grid">
    <div className="home-gallery">
      <div className="home-editor glass">
        <button type="button" aria-pressed={editing} onClick={() => setEditing(value => !value)}>
          <Move size={15} aria-hidden="true" />{t(editing ? "꾸미기 완료" : "방 꾸미기")}
        </button>
        {editing && <>
          <select disabled={!data || pending} aria-label={t("방 조명")} value={data?.lighting ?? "day"}
            onChange={event => void act("lighting", event.target.value)}>
            {(Object.keys(lightingModes) as Lighting[]).map(mode => <option key={mode} value={mode}>{t(lightingModes[mode])}</option>)}
          </select>
          <button type="button" disabled={!data || pending || !Object.keys(data.layout ?? {}).length} title={t("가구 위치 초기화")}
            aria-label={t("가구 위치 초기화")} onClick={() => void act("layout_reset")}><RotateCcw size={15} aria-hidden="true" /></button>
        </>}
      </div>
      {data && decodedRoom === sceneKey ? <HomeScene room={room} data={data} actor={actor} fruit={fruit} editing={editing}
        preview={editing ? preview : undefined} onPlace={(slot, offset) => act("layout", { slot, offset })} />
        : <div className="home-scene home-scene-loading" aria-busy="true">{loading}</div>}
      {bonus && roomBonus && <details className="home-growth-bonus glass">
        <summary><Sparkles size={16} aria-hidden="true" />
          <strong>{t("소꿉집 성장 보너스")}</strong><span>{t("적용 중 +{0}%", [bonus.percent])}</span>
        </summary>
        <dl>
          <div><dt>{t("이 방")}</dt><dd>+{roomBonus.percent}%</dd></div>
          <div><dt>{t("배치한 가구")}</dt><dd>{roomBonus.slots} / 4</dd></div>
          <div><dt>{t("가구 등급")}</dt><dd>+{roomBonus.furniture}%p</dd></div>
          <div><dt>{t("배치 완성")}</dt><dd>+{roomBonus.complete}%p</dd></div>
          <div><dt>{t("지역 테마")}</dt><dd>+{roomBonus.matching}%p</dd></div>
          <div><dt>{t("가구 수집")}</dt><dd>+{roomBonus.variety}%p</dd></div>
        </dl>
        <small>{t("가장 높은 방의 보너스 적용 (최대 {0}%)", [bonus.limit])}</small>
      </details>}
      <section className="home-wallpaper-picker" data-room={room} aria-label={t("벽지")}>
        <h3>{t("벽지")}</h3>
        <div className="home-wallpaper-options">
          {(Object.keys(wallpapers) as Wallpaper[]).map(id => <button className="home-wallpaper-choice" type="button"
            key={id} data-wallpaper={id} aria-pressed={wallpaper === id} disabled={!data || pending}
            onClick={() => void act("wallpaper", id)}>
            <span className="home-wallpaper-swatch" aria-hidden="true">{wallpaper === id && <Check size={13} />}</span>
            {t(wallpapers[id][room])}
          </button>)}
        </div>
      </section>
      {!!equippedItems.length && <div className="home-equipped" aria-label={t("사용 중인 아이템")}>
        <strong>{t("사용 중인 아이템")}</strong>
        <div>{equippedItems.map(item => <button type="button" key={item.id}
          title={itemName(item, language)} aria-label={t("{0} 미리보기", [itemName(item, language)])}
          onClick={() => showItem(item)} style={{ "--item-color": item.color } as CSSProperties}>
          <HomeItemArt item={item} />
        </button>)}</div>
      </div>}
      {errorPanel}
    </div>
    <div className="home-collection-column">
    <HomeChest data={data} reward={reward} opening={opening} pending={pending}
      onOpen={all => void act(all ? "open_all" : "open")} onCollection={showItem} />
    <section className="home-inventory" aria-label={t("소꿉 도감")}>
      <header><h3><BookOpen size={17} aria-hidden="true" />{t("소꿉 도감")}</h3>{data && <span>{t("{0}개 발견", [discoveries.length])}</span>}</header>
      <div className="home-categories" role="group" aria-label={t("아이템 분류")}>
        <button type="button" aria-pressed={!search && !regionFilter && tab === "recent"} onClick={() => browse("recent")}>
          <History size={15} aria-hidden="true" />{t("최근 발견")}
        </button>
        {tabs.map(({ id, name, icon: Icon }) => <button type="button" key={id}
          aria-pressed={!search && !regionFilter && tab === id}
          onClick={() => browse(id)}><Icon size={15} aria-hidden="true" />{t(name)}</button>)}
      </div>
      {!!discoveries.length && <div className="home-filters">
        <label className="home-search"><Search size={15} aria-hidden="true" />
          <input type="search" value={query} aria-label={t("아이템 검색")} placeholder={t("아이템 검색")}
            onChange={event => { setQuery(event.target.value); setPreview(undefined); goToPage(1); }} />
        </label>
        <select aria-label={t("등급 필터")} value={rarityFilter}
          onChange={event => { setRarityFilter(event.target.value as Rarity | ""); setPreview(undefined); goToPage(1); }}>
          <option value="">{t("모든 등급")}</option>
          {(Object.keys(rarity) as Rarity[]).filter(id => discoveries.some(item => item.rarity === id))
            .map(id => <option key={id} value={id}>{t(rarity[id])}</option>)}
        </select>
      </div>}
      {regionFilter && <div className="home-filter-options">
        <button type="button" onClick={() => browse("recent")}>
          {regionName(regionFilter)} <X size={12} aria-hidden="true" />
        </button>
      </div>}
      {!regionFilter && catalogsByRegion.size > 0 && <details className="home-collection-regions">
        <summary>{t("지역 앨범")}</summary>
        <div>{Array.from(catalogsByRegion, ([region, finds]) => <button type="button" key={region} onClick={() => browse("recent", region)}>
          {regionName(region)} <span>{t("{0}개 발견", [finds.length])}</span>
        </button>)}</div>
      </details>}
      {preview && <div ref={previewPanel} className="home-item-preview" data-rarity={preview.rarity} tabIndex={-1}>
        <span className="home-item-thumb" style={{ "--item-color": preview.color } as CSSProperties}><HomeItemArt item={preview} /></span>
        <div><small>{t(rarity[preview.rarity])}</small><strong>{itemName(preview, language)}</strong>
          {(preview.condition === "region" || preview.condition === "space") && <small>{regionName(preview.target)}</small>}
          <button type="button" disabled={pending} onClick={() => void act(slots[preview.slot]?.id === preview.id ? "clear" : "equip", preview.id)}>
            {t(slots[preview.slot]?.id === preview.id ? "해제" : (decorSlots as readonly string[]).includes(preview.slot) ? "배치" : "장착")}
          </button>
        </div>
        <button className="icon-button" type="button" aria-label={t("미리보기 닫기")} onClick={() => setPreview(undefined)}><X size={15} aria-hidden="true" /></button>
      </div>}
      {!data ? <p role="status">{t("불러오는 중")}</p> : items.length === 0 ? <p className="home-collection-empty">
        <Gem size={21} aria-hidden="true" />{t(search || rarityFilter ? "검색 결과 없음" : "발견한 수집품 없음")}
      </p> :
        <div className="home-book" key={page} data-turn={pageTurn}>
          {[visibleItems.slice(0, leafSize), visibleItems.slice(leafSize)].map((leaf, index) => (
          <ul className="home-items home-book-leaf" key={index} aria-hidden={leaf.length === 0 || undefined}>
          {leaf.map(item => {
            const equipped = slots[item.slot]?.id === item.id;
            return <li key={item.id} style={{ "--item-color": item.color } as CSSProperties}>
              <button className="home-collection-card" type="button" data-rarity={item.rarity}
                aria-label={t("{0} 미리보기", [itemName(item, language)])} aria-pressed={preview?.id === item.id}
                title={itemName(item, language)} onClick={() => setPreview(preview?.id === item.id ? undefined : item)}>
                <span className="home-collection-art"><HomeItemArt item={item} /></span>
                <strong>{itemName(item, language)}</strong>
                {equipped && <Check size={13} role="img" aria-label={t("장착 중")} />}
              </button>
            </li>;
          })}
          </ul>
          ))}
        </div>}
      {items.length > 0 && <nav className="home-pages" aria-label={t("도감 페이지")}>
        <button type="button" aria-label={t("이전 페이지")} disabled={page === 1} onClick={() => goToPage(page - 1, "previous")}><ChevronLeft size={16} /></button>
        <span aria-live="polite">{page} / {pageCount}</span>
        <button type="button" aria-label={t("다음 페이지")} disabled={page === pageCount} onClick={() => goToPage(page + 1, "next")}><ChevronRight size={16} /></button>
      </nav>}
    </section>
    </div>
  </div></>;
}

export function AssistantHome({ room, initialView = "room", renderAssistant, fruit, studyMinute, atlasBytes, loading }: {
  room: AssistantId; renderAssistant: (room: AssistantId) => ReactNode; loading: ReactNode;
  initialView?: HomeView; fruit: HomeCast["fruit"]; studyMinute: number;
  atlasBytes?: number;
}) {
  const [view, setView] = useState<HomeView>(initialView);
  return <div className="home-layout">
    <HomeDetails key={room} room={room} actor={renderAssistant(room)} fruit={fruit}
      studyMinute={studyMinute} view={view} setView={setView} atlasBytes={atlasBytes} loading={loading} />
  </div>;
}
