import { useGuideSection } from "./MenuGuide";
import { useHost } from "./companion/host";
import { MenuContext, MenuMute, useWorkshopSounds } from "./companion/MenuSound";
import { useTheatre } from "./companion/StageContext";
import { basePaper } from "./RoomMaterials";
import { FinishPicker, FinishLoot, RoomFinish, finishNames, sameFinish, type Interior } from "./Interiors";
import { RoomEditor, RenovateButton } from "./RoomEditor";
import { deskSheet, sheetsFor, useSheets } from "./RoomSheets";
import { ComponentArt, CottageSprite } from "./RoomConstruction";
import { samePlan, partName, type Remodel } from "./roomBlueprint";
import { useRealmLabel } from "./OmniumRealm";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Eye, EyeOff, WandSparkles, Mail, Save, Trash2, FolderOpen, MapPin, Plus, Gift, Crosshair, Armchair, BookOpen, Check, ChevronLeft, ChevronRight, Coins, Gem, History, House, Layers2, Pencil, RotateCcw, Search, Sparkles, Swords, Ticket, X } from "lucide-react";
import { Modal } from "./App";
import { PagePicker } from "./PagePicker";
import { quickFind } from "./quickFind";
import { OrchardProgress } from "./OrchardProgress";
import type { AssistantId } from "./AssistantBond";
import { landscapeSource } from "./FocusScenery";
import { HomeMap, homeRegions, RegionPicture, type HomeRegion } from "./AssistantHomeMap";
import { AssistantSpaceMap, destinationName, SpacePicture, spacePictureUrl, type SpaceChart } from "./AssistantSpaceMap";
import { AssistantDeparture } from "./AssistantDeparture";
import type { FruitGear } from "./PixelFruit";
import { PixelItem } from "./PixelItem";
import type { SpaceFindShape } from "./SpaceFindArt";
import type { FurnishingDesign } from "./HomeFurnitureArt";
import { rpc } from "./bridge";
import { invalidateMenuReads } from "./menuReads";
import { catalogName, t, useLanguage } from "./i18n";
import berrybowRoom from "./assets/orchard-room-berrybow.webp";
import lemonRoom from "./assets/orchard-companion-lisette-attic.webp";
import cocoaRoom from "./assets/orchard-room-cocoa.webp";
import "./assistant-home.css";
import "./assistant-home-collection.css";
import "./home-studio.css";
import "./moon-chest.css";
import { HomeJournal } from "./HomeJournal";
import { MemoryDrawer, Shelf } from "./MemoryDrawer";
import { samePreset, unseenPages, type Drawer, type MemoryAction, type Postcard, type LayoutAction } from "./memoryTypes";
import { PocketArt } from "./PocketArt";
import { FusionWorkshop, type Recipe, type Fusion } from "./FusionWorkshop";
import { sets as craftSets } from "./fusionText";
import { motionReduced } from "./motion";
import { StarMark, StarWorkshop } from "./StarWorkshop";
import type { Stars, StarAction, StarRequest, StarResult } from "./starUpgrades";
import { OrchardIcon } from "./OrchardIcon";
import "./cottage.css";

type RoomSlot = "wall" | "desk" | "floor" | "rug";
type FruitSlot = "weapon" | "trinket";
type Rarity = "common" | "rare" | "legendary" | "transcendent";
type HomeView = "room" | "map" | "replay";
const wallpapers = {
  original: { clone: "기본 벽지", gana: "기본 벽지", lisette: "기본 벽지" },
  "berry-milk": { clone: "딸기 크림 실크", gana: "코코아 린넨", lisette: "레몬 크림" },
  "cocoa-check": { clone: "장미 리본", gana: "시나몬 격자", lisette: "노란 격자" },
  "pear-blossom": { clone: "배꽃 자수", gana: "월계수 잎", lisette: "새잎 자수" },
  "blueberry-stars": { clone: "블루베리 벨벳", gana: "밤빛 금박", lisette: "한밤의 항로" },
} as const;
type Wallpaper = keyof typeof wallpapers;
export type HomeItem = {
  id: string; name: string; en: string; slot: RoomSlot | FruitSlot; icon?: string; color: string; rarity: Rarity;
  art?: { set: "decor" | "charms" | "stars"; cell: number; hue: number };
  furniture?: number;
  furnishing?: FurnishingDesign;
  atelier?: number;
} & ({condition:"craft";target:string} | { condition: "region"; target: HomeRegion } | { condition: "space"; target: string; relic: SpaceFindShape }
  | { condition: "start" | "bond" | "fruit" | "days"; target: number });
type Arrangement = Partial<Record<RoomSlot, string>>;
type EquipmentSlots = Partial<Record<RoomSlot, HomeItem>>;
type FruitEquipment = Partial<Record<FruitSlot, HomeItem>>;
export type OrchardEquipment = {
  rooms: Partial<Record<AssistantId, EquipmentSlots>>;
  fruit: FruitEquipment;
  wallpapers: Partial<Record<AssistantId, Wallpaper>>;
};
type ChestAction = "open" | "open_ten" | "open_all";
type ChestSnapshot = {boxes:number;revision:number};
export type Home = {
  interior?: Interior;
  stars?: Stars | null;
  fusion?: Fusion;
  memories: Drawer;
  equipment: OrchardEquipment; catalog: HomeItem[]; owned: string[];
  progress: Record<"start" | "bond" | "fruit" | "days", number>;
  boxes: number; roll_seconds: number;
  next_roll: number; pool: number; new: HomeItem | null;
  name: string | null; rename_tickets: number; rename_ticket_chance: number; rename_ticket_earned: boolean; chest_opened: boolean;
  points_earned: number; patterns_earned?: number;
  draws?: HomeItem[]; opened_count?: number; rename_tickets_earned?: number;
  rarity_chances: Record<Rarity, number>;
  eligible_rarities: Rarity[];
  star_until:number|null; star_cap:number; star_misses:number; points_chance:number;
  item_cap:number; item_until:number|null;
  region: HomeRegion;
  regions: Record<HomeRegion, number>;
  space: SpaceChart;
  layout: Partial<Record<DecorSlot, Offset>>;
  lighting: Lighting;
  suggestion?: { items: Arrangement; percent: number; series?:string };
  roomGrowth: {
    assistant: AssistantId | null; percent: number; limit: number; base?: number; starBonus?: number;
    rooms: Record<AssistantId, { percent: number; slots: number; furniture: number; complete: number; matching: number; variety: number; starBonus?: number; bySlot?: Partial<Record<HomeItem["slot"], number>> }>;
  };
};
const panels = [
  { id: "studio", name: "방 꾸미기", short: "꾸미기" },
  { id: "book", name: "소꿉 도감", short: "도감" },
  { id: "box", name: "달빛 상자", short: "상자" },
  { id: "fusion", name: "합성 공방", short: "합성" },
  { id: "stars", name: "별빛 강화", short: "강화" },
  { id: "journal", name: "여행 수첩", short: "여행" },
  { id: "drawer", name: "추억 서랍", short: "추억" },
] as const;
type Panel = (typeof panels)[number]["id"];
type StudioPage = "furniture" | "finishes" | "layouts";
const slotNames = { wall: "벽 장식", desk: "책상 위", rug: "러그", floor: "바닥 가구", weapon: "과일 무기", trinket: "과일 소품" };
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
function itemName(item: HomeItem, language: string) { return item.condition === "craft" || item.id.startsWith("gear-") ? t(item.name) : catalogName(language, item.name, item.en); }

export function HomeItemArt({ item, laidFlat = false }: { item: HomeItem; laidFlat?: boolean }) {
  return <PixelItem id={item.id} flat={laidFlat} />;
}

export function fruitGear(equipment?: FruitEquipment): FruitGear {
  const weapon = equipment?.weapon;
  const trinket = equipment?.trinket;
  return {
    weapon: weapon && { art: <HomeItemArt item={weapon} />,
      grip: weapon.id === "berry-saber" || weapon.id === "starlight-sword" || weapon.art?.cell === 5 ||
        ["gear-carrot","gear-baton","gear-rod","gear-quill"].includes(weapon.id) ||
        (weapon.condition === "space" && weapon.relic === "blade") ? "diagonal" : "center" },
    trinket: trinket && { art: <HomeItemArt item={trinket} />,
      grip: trinket.id === "berry-parasol" ? "center" : "side" },
  };
}

type HomeCast = { actor: ReactNode; fruit: (gear: FruitGear, crying?: boolean) => ReactNode };

function HomeScene({ room, data, actor, fruit, editing, pending, preview, onPlace, onShelf, atlasBytes }: {
  onShelf:()=>void; atlasBytes?:number;
  room: AssistantId; data?: Home; editing: boolean; pending: boolean; preview?: HomeItem;
  onPlace: (slot: DecorSlot, offset: Offset) => Promise<void>;
} & HomeCast) {
  const realmLabel = useRealmLabel();
  const language = useLanguage();
  const layout = data?.equipment.rooms[room];
  const collection = layout?.desk?.condition === "craft" ? layout.desk.target : undefined;
  const complete = !preview && collection && decorSlots.every(k=>layout?.[k]?.condition==="craft" && layout[k]?.target===collection);
  const gear = preview && (preview.slot === "weapon" || preview.slot === "trinket")
    ? { ...data?.equipment.fruit, [preview.slot]: preview } : data?.equipment.fruit;
  const scene = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ slot: DecorSlot; offset: Offset }>();
  const drag = useRef<{ pointerId: number; slot: DecorSlot; startX: number; startY: number; origin: Offset; width: number; height: number } | undefined>(undefined);
  const offsetFor = (slot: DecorSlot) => bounds(slot, ...(draft?.slot === slot ? draft.offset : data?.layout?.[slot] ?? zero));
  const dragOffset = (slot: DecorSlot, clientX: number, clientY: number) => {
    const move = drag.current;
    if (move?.slot !== slot) return;
    return bounds(slot, move.origin[0] + (clientX - move.startX) * 100 / move.width,
      move.origin[1] + (clientY - move.startY) * 100 / move.height);
  };
  const wallpaper = data?.equipment.wallpapers[room] ?? "original";
  const space = data?.space.chapters.flatMap(chapter => chapter.destinations).find(item => item.id === data.space.current);
  return <div ref={scene} className="home-scene" data-solo={!actor||undefined} data-room={room} data-wallpaper={wallpaper} style={basePaper(room, wallpaper)} data-built={!!data?.interior?.building?.selected}
    data-lighting={data?.lighting ?? "day"} aria-label={data?.name ?? realmLabel("소꿉집")} role="region">
    {complete && collection && <div className="craft-ensemble" data-set={collection} aria-label={t(craftSets[collection][0])} role="img">
      {Array.from({length:9},(_,i)=><i key={i} style={{"--n":i} as CSSProperties}/>)}
    </div>}
    {wallpaper !== "original" && !data?.interior?.building?.selected && !data?.interior?.selected.paper && <div className="home-wallpaper" aria-hidden="true" />}
    <RoomFinish wallpaper={wallpaper} place={space?"space":data?.region} data={data?.interior} room={room} view={space?<SpacePicture item={space}/>:<RegionPicture region={data?.region??"orchard"}/>}/>
    {(layout?.desk || preview?.slot === "desk") && <div className="home-table" style={roomStyle(offsetFor("desk"))} aria-hidden="true">
      <CottageSprite id={"desk-"+(data?.interior?.building?.selected?.palette??(room==="gana"?"walnut":"rose"))}/>
    </div>}
    {decorSlots.map(slot => {
      const item = preview?.slot === slot ? preview : layout?.[slot];
      if (!item) return null;
      const style = roomStyle(offsetFor(slot));
      if (!editing || item.id !== layout?.[slot]?.id) {
        return <div className="home-decor" key={slot} data-item={item.id} style={style} data-slot={slot}
          data-preview={item.id !== layout?.[slot]?.id || undefined}><HomeItemArt item={item} laidFlat={slot === "rug"} /></div>;
      }
      return <button key={slot} type="button" className="home-decor home-movable"
        data-slot={slot} data-item={item.id} style={style} aria-label={t("{0} 위치 조정", [itemName(item, language)])}
        onKeyDown={event => {
          const delta = arrowMoves[event.key];
          if (pending || !delta) return;
          event.preventDefault();
          const [x, y] = offsetFor(slot);
          void onPlace(slot, bounds(slot, x + delta[0], y + delta[1]));
        }}
        onPointerDown={event => {
          const rect = scene.current?.getBoundingClientRect();
          if (pending || !rect?.width || !rect.height || event.button !== 0 || !event.isPrimary || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, slot, startX: event.clientX, startY: event.clientY, origin: offsetFor(slot), width: rect.width, height: rect.height };
        }}
        onPointerMove={event => {
          if (drag.current?.pointerId !== event.pointerId) return;
          const offset = dragOffset(slot, event.clientX, event.clientY);
          if (offset) setDraft({ slot, offset });
        }}
        onPointerUp={event => {
          if (drag.current?.pointerId !== event.pointerId) return;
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
        onLostPointerCapture={event => { if (drag.current?.pointerId === event.pointerId) { drag.current = undefined; setDraft(undefined); } }}>
        <HomeItemArt item={item} laidFlat={slot === "rug"} />
      </button>;
    })}
    {actor && data?.memories?.pin && <Shelf id={data.memories.pin} cast={{id:room,atlasBytes}} open={onShelf}/>}
    {data?.lighting === "night" && <div className="studio-dust" aria-hidden="true">
      {Array.from({length: 7}, (_, n) => <i key={n}/>)}
    </div>}
    {actor&&<div className="home-actor">
      {actor}
    </div>}
    <div className="home-fruit">
      {fruit(fruitGear(gear))}
    </div>
  </div>;
}

type ChestReward = { components:string[]; finishes:string[]; items: HomeItem[]; tickets: number; points: number; patterns: number; opened: number };

const order: Rarity[]=["transcendent","legendary","rare","common"];

function PrizeList({items,show}:{items:HomeItem[];show:(item:HomeItem)=>void}) {
  const language = useLanguage();
  const [filter,choose] = useState<Rarity>();
  const [page,turn] = useState(0);
  const group=order.map(id=>({id,items:items.filter(item=>item.rarity===id)})).filter(g=>g.items.length);
  const visible=group.filter(g=>!filter || g.id===filter).flatMap(g=>g.items);
  const perPage=6;
  const total=Math.ceil(visible.length/perPage);
  return <section className="prize-browser">
    <header>
      <h4>{t("획득한 수집품 {0}개",[items.length])}</h4>
      {total>1 && <div>
        <button data-co-cue="previous" type="button" disabled={page===0} aria-label={t("이전")} onClick={()=>turn(page-1)}><ChevronLeft size={14}/></button>
        <small aria-live="polite">{page+1} / {total}</small>
        <button data-co-cue="forward" type="button" disabled={page+1===total} aria-label={t("다음")} onClick={()=>turn(page+1)}><ChevronRight size={14}/></button>
      </div>}
    </header>
    {group.length>1 && <div className="prize-tabs" role="group" aria-label={t("등급")}>
      <button type="button" aria-pressed={!filter} onClick={()=>{choose(undefined);turn(0);}}>{t("전체")}</button>
      {group.map(g=><button type="button" key={g.id} data-rarity={g.id} aria-pressed={filter===g.id}
        onClick={()=>{choose(g.id);turn(0);}}>{t(rarity[g.id])} <b>{g.items.length}</b></button>)}
    </div>}
    <div className="prize-grid">
      {visible.slice(page*perPage,(page+1)*perPage).map(item=><button type="button" key={item.id}
        data-rarity={item.rarity} onClick={()=>show(item)}>
        <span className="home-item-thumb" data-rarity={item.rarity} style={{"--item-color":item.color} as CSSProperties}>
          <HomeItemArt item={item}/>
        </span>
        <span><small>{t(rarity[item.rarity])}</small><strong>{itemName(item,language)}</strong></span>
        <ChevronRight size={13}/>
      </button>)}
    </div>
  </section>;
}

function HomeChest({ data, reward, opening, pending, onOpen, onCollection, onFinish, onPart }: {
  onPart:(key:string)=>void;
  onFinish:(key:string)=>void;
  data?: Home; reward?: ChestReward; opening: boolean; pending: boolean;
  onOpen: (action: ChestAction) => void; onCollection: (item: HomeItem) => void;
}) {
  const language = useLanguage();
  const available = Boolean(data?.boxes && data.fusion);
  const revision=data?.fusion?.revision;
  const [review,setReview]=useState<ChestSnapshot>();
  const reviewing=review && review.boxes===data?.boxes && review.revision===data?.fusion?.revision;
  const building=data?.interior?.building;
  const bulk = (reward?.opened ?? 0) > 1;
  const prizeRarity = order.find(rank => reward?.items.some(item => item.rarity === rank));
  const draw = reward?.items.find(item=>item.rarity===prizeRarity);
  const nextMinutes = data ? Math.ceil(data.next_roll / 60) : 0;
  const odds = data?.eligible_rarities.map(id => [id, data.rarity_chances[id]] as const) ?? [];
  const pointsChance = data?.points_chance ?? 0;
  const percent = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  // A guaranteed collectible is also a guaranteed star if no other tier remains here.
  const localStar = data?.item_until != null && data.star_until != null
    && data.item_until < data.star_until && odds.length === 1 && odds[0][0] === "transcendent"
    ? { left:data.item_until, maximum:data.item_cap-1, current:data.item_cap-data.item_until } : null;
  const starLeft = localStar?.left ?? data?.star_until;
  const maxMisses = localStar?.maximum ?? (data?.star_cap ?? 2) - 1;
  const progress = localStar?.current ?? data?.star_misses ?? 0;
  const starLabel = data?.pool===0 ? t("수집품 대신 상자당 1P")
    : starLeft==null ? t("현재 지역에서 획득 불가")
    : starLeft===1 ? t("다음 상자에서 확정") : t("최대 {0}개 남음",[starLeft]);
  return <section className="home-treasure" data-phase={reward ? "revealed" : opening ? "opening" : "sealed"}
    data-rarity={prizeRarity} aria-label={t("달빛 상자")}>
    <header><h3>{t("달빛 상자")}</h3>{data && <span>{t("상자 {0}개", [data.boxes.toLocaleString(language)])}</span>}</header>
    <div className="home-treasure-stage">
      <div className="home-treasure-glints" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="moon-casket" aria-hidden>
        <div className="moon-ornament"><i/><i/><i/><i/></div>
        <div className="moon-halo"/>
        <div className="moon-box"><PocketArt id="casket"/><i/><PocketArt id="lid"/></div>
      </div>
      {reward && <div className="home-treasure-loot" role="status">
        {draw ? <span className="home-treasure-icon" style={{ "--item-color": draw.color } as CSSProperties}><HomeItemArt item={draw} /></span>
          : <span className="home-treasure-icon home-rename-loot">{reward.points
              ? <Coins size={24} aria-hidden="true" /> : <Ticket size={24} aria-hidden="true" />}</span>}
        <div>{bulk && <strong>{t("상자 {0}개 개봉", [reward.opened])}</strong>}
          {draw && <><small>{t(rarity[draw.rarity])}</small><strong>{itemName(draw, language)}</strong></>}
          {reward.points > 0 && <strong>{t("집중 포인트 +{0}P", [reward.points])}</strong>}
          {reward.tickets > 0 && <strong className="home-ticket-label">{t("이름 변경권 +{0}", [reward.tickets])}</strong>}</div>
      </div>}
    </div>
    <footer>
      <div className="home-treasure-progress">
        <span>{data ? t("다음 상자까지 집중 {0}분", [nextMinutes]) : t("불러오는 중")}</span>
        <OrchardProgress label={t("다음 상자까지 진행률")} value={data && data.roll_seconds - data.next_roll} max={data?.roll_seconds}
          rows={data && [[t("다음 상자까지 집중 {0}분", [nextMinutes]), t("상자 {0}개", [data.boxes.toLocaleString(language)])]]} />
      </div>
      {data?.fusion && <div className="chest-star" data-ready={starLeft===1} data-paused={data.star_until==null}>
        <div><Gem aria-hidden="true" size={15}/><span>{t("별사탕 보장")}</span>
          <strong>{starLabel}</strong>
        </div>
        <div className="chest-star-track" role="progressbar" aria-label={t("별사탕 보장")}
          aria-valuenow={progress} aria-valuetext={starLabel} aria-valuemin={0} aria-valuemax={maxMisses}>
          <i style={{width:progress/maxMisses*100+"%"}}/>
        </div>
      </div>}
      {(available || opening) && data?.fusion && <div className="home-treasure-buttons">
        {reviewing?<><strong role="status">{t("남은 상자 {0}개를 모두 열까요?",[data.boxes.toLocaleString(language)])}</strong>
          <button data-co-cue="cancel" type="button" className="home-treasure-open-all" disabled={pending}
            onClick={()=>setReview(undefined)}>{t("취소")}</button>
          <button type="button" className="home-treasure-open" disabled={pending || !available}
            onClick={()=>{setReview(undefined);onOpen("open_all")}}>{t("모두 열기")}</button>
        </>:<>
          <button className="home-treasure-open" type="button" disabled={pending || !available}
            onClick={() => onOpen("open")}><Sparkles size={15} aria-hidden="true" />{t(opening ? "여는 중" : reward ? "다음 상자" : "상자 열기")}</button>
          {data.boxes>=10 && <button type="button" className="home-treasure-open-all" disabled={pending}
            onClick={()=>onOpen("open_ten")}>{t("{0}개 열기",[10])}</button>}
          {data.boxes>1 && data.boxes!==10 && <button data-co-cue="open" className="home-treasure-open-all" type="button" disabled={pending}
            onClick={() => {if(revision!==undefined)setReview({boxes:data.boxes,revision})}}>
            <Layers2 size={15} aria-hidden="true" />{t("모두 열기")}</button>}
        </>}
      </div>}
    </footer>
    {data?.fusion && <details className="home-treasure-odds">
      <summary>{t("다음 상자 확률")}{data.item_until!=null && !localStar && data.star_until!==1 &&
        <span className="chest-assurance">{data.item_until===1 ? t("다음 상자에서 새 수집품 확정") :
          t("상자를 최대 {0}개 더 열면 새 수집품 획득",[data.item_until])}</span>}</summary>
      <ul aria-label={t("등급별 획득 확률")}>
        {odds.map(([id, chance]) => <li key={id} data-rarity={id}>
          <span>{t(rarity[id])}</span><strong>{percent.format(chance)}%</strong>
        </li>)}
        {pointsChance > 0 && <li><span>{t("집중 포인트 +{0}P", [1])}</span><strong>{percent.format(pointsChance)}%</strong></li>}
      </ul>
      <div className="chest-extras">
        <span><Ticket size={14} aria-hidden="true" />{t("이름 변경권 {0}%", [data.rename_ticket_chance])}</span>
        <span>{t("집중 {0}분마다 상자 1개", [data.roll_seconds / 60])}</span>
      </div>
      <p>{data.item_until===1 && data.star_until!==1 ? t("수집할 아이템이 있는 등급의 기본 확률로 추첨") :
        t("잔여 확률은 새싹 등급에 배정합니다. 새싹을 모두 모으면 1P를 지급합니다.")}</p>
      {data.item_until!=null && <p>{t("미수집품이 있을 때 1P가 {0}회 연속 나오면 다음 상자에서 새 수집품 확정",[data.item_cap-1])}</p>}
      <p>{t(data.star_until==null?"지역 이동 후에도 누적 횟수 유지":"별사탕을 획득할 수 있는 지역에서만 집계")}</p>
    </details>}
    {draw && !bulk && <button data-co-cue="collection" type="button" className="home-draw-collection" onClick={() => onCollection(draw)}>
      {t("도감에서 보기")}<ChevronRight size={14}/></button>}
    {building&&<section className="finish-loot rb-loot">
      <header><strong>{t("개조 부품")}</strong><span>{building.owned.length} / {building.total}</span></header>
      {!!reward?.components.length&&<div className="rb-loot-tray" role="status">
        {reward.components.map(id=><button type="button" key={id} onClick={()=>onPart(id)} disabled={pending}
          title={partName(id)} aria-label={t("{0} 미리보기",[partName(id)])}><ComponentArt id={id} tone={building.selected?.palette}/>{partName(id)}</button>)}
      </div>}
      <progress value={building.owned.length} max={building.total} aria-label={t("개조 부품")}/>
      <small>{building.until?t("달빛 상자를 {0}개 더 열면 새 부품 획득",[building.until]):t("모두 해금")}</small>
    </section>}
    {data?.interior&&<FinishLoot data={data.interior} won={reward?.finishes??[]} open={onFinish}/>}
    {reward && bulk && reward.items.length > 0 && <PrizeList items={reward.items} show={onCollection}/>}
  </section>;
}

function RoomPresets({data,actor,busy,execute}:{
  data:Home; actor:AssistantId; busy:boolean; execute:(action:LayoutAction,item:string)=>Promise<boolean>;
}) {
  const [decision,setDecision]=useState<{action:LayoutAction;slot:string}>();
  const drawer=data.memories;
  const names={save_preset:"덮어쓰기",remove_preset:"삭제",apply_preset:"불러오기"};
  const confirm={save_preset:"현재 배치로 덮어쓸까요?",remove_preset:"저장한 배치를 삭제할까요?",apply_preset:"저장한 배치를 이 방에 적용할까요?"};
  async function submit(action:LayoutAction,slot:string) {
    if(await execute(action,slot))setDecision(undefined);
  }
  return <div className="studio-presets" role="group" aria-label={t("내 배치")}>
    <header><strong>{t("내 배치")}</strong><span>{Object.keys(drawer.presets).length} / 3</span></header>
    {["1","2","3"].map(slot=>{
      const template=drawer.presets[slot];
      const finish = data.interior?.presets[slot];
      const active=template && samePreset(template,drawer.current) && sameFinish(finish,data.interior?.selected)
        && samePlan(data.interior?.building?.selected,data.interior?.building?.presets[slot]);
      const art=template && decorSlots.map(s=>data.catalog.find(v=>v.id===template.items[s])).filter((v):v is HomeItem=>!!v);
      const pending=decision?.slot===slot && decision;
      return <div className="studio-preset" key={slot} data-phase={template?.lighting} data-match={!!active}>
        <span>0{slot}</span>
        {pending ? <>
          <strong role="status">{t(confirm[pending.action])}{pending.action !== "apply_preset" && <> {t("되돌릴 수 없습니다.")}</>}</strong>
          <button data-co-cue="cancel" type="button" disabled={busy} onClick={()=>setDecision(undefined)}>{t("취소")}</button>
          <button type="button" className={pending.action === "remove_preset" ? "danger" : "primary"} disabled={busy}
            onClick={()=>void submit(pending.action,slot)}>{t(names[pending.action])}</button>
        </> : template ? <>
          <span className="studio-mini-room" aria-hidden>{art?.map(item=><span key={item.id}><HomeItemArt item={item}/></span>)}</span>
          <div><strong>{t(finish?.paper?finishNames[finish.paper]:wallpapers[template.wallpaper as Wallpaper][actor])}</strong><small>{data.interior?.building?.presets[slot]?partName(data.interior.building.presets[slot].plan):t(lightingModes[template.lighting])}</small></div>
          <button data-co-cue="open" type="button" disabled={busy||active} title={t("불러오기")} aria-label={t("배치 {0} 불러오기",[slot])}
            onClick={()=>setDecision({slot,action:"apply_preset"})}>{active?<Check size={16}/>:<FolderOpen size={16}/>}</button>
          <button data-co-cue="open" type="button" disabled={busy||active} title={t("덮어쓰기")} aria-label={t("배치 {0} 덮어쓰기",[slot])}
            onClick={()=>setDecision({slot,action:"save_preset"})}><Save size={16}/></button>
          <button data-co-cue="open" type="button" disabled={busy} title={t("삭제")} aria-label={t("배치 {0} 삭제",[slot])}
            onClick={()=>setDecision({slot,action:"remove_preset"})}><Trash2 size={15}/></button>
        </> : <>
          <strong>{t("빈칸")}</strong>
          <button data-co-cue="apply" type="button" disabled={busy} aria-label={t("배치 {0} 저장",[slot])}
            onClick={()=>void submit("save_preset",slot)}><Plus size={14}/>{t("현재 배치 저장")}</button>
        </>}
      </div>;
    })}
  </div>;
}

function HomeDetails({ startPanel, room, actor, fruit, studyMinute, view, setView, atlasBytes, loading, onOpenOrchard }: {
  room: AssistantId; actor: HomeCast["actor"]; fruit: HomeCast["fruit"]; studyMinute: number;
  loading: ReactNode;
  startPanel:Panel; view: HomeView; setView: (view: HomeView) => void; onOpenOrchard: () => void;
  atlasBytes?: number;
}) {
  const realmLabel = useRealmLabel();
  const language = useLanguage();
  const [data, setData] = useState<Home>();
  const [failed, setFailed] = useState("");
  const [pending, setPending] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]["id"] | "recent">("recent");
  const [query, setQuery] = useState("");
  const [rarityFilter, setRarityFilter] = useState<Rarity | "">("");
  const [onlyEquipped, setOnlyEquipped] = useState(false);
  const [regionFilter, setRegionFilter] = useState<string>();
  const [requestedPage, setPage] = useState(1);
  const [pageTurn, setPageTurn] = useState<"previous" | "next">();
  const [preview, setPreview] = useState<HomeItem>();
  const [finishStart,setFinishStart]=useState<string>();
  const [remodel,setRemodel]=useState<string>();
  const [panel, setPanel] = useState<Panel>(startPanel);
  useGuideSection("orchard-home", panel === "box" || panel === "stars" || panel === "fusion" || panel === "journal" ? `room-${panel}` : undefined);
  const [studioPage, setStudioPage] = useState<StudioPage>("furniture");
  const [wideRoom, setWideRoom] = useState(false);
  const [showActors, setShowActors] = useState(true);
  const [starFocus, setStarFocus] = useState<string>();
  const panelTabs = useRef<HTMLElement>(null);
  const revealPanel = useRef(startPanel !== "studio");
  const [slotFilter, setSlotFilter] = useState<RoomSlot>();
  const [memory, setMemory] = useState<number>();
  const [albumIndex, setAlbumIndex] = useState(-1);
  const [proposal, setProposal] = useState<Home["suggestion"]>();
  const [undo, setUndo] = useState<Arrangement>();
  const editing = panel === "studio" && studioPage === "furniture" && !proposal && !wideRoom;
  const [groundSelection, setGroundSelection] = useState<HomeRegion>();
  function switchPanel(next: Panel) {
    if(next==="drawer"&&!theatre){host.open("archive");return}
    setPreview(undefined);
    setProposal(undefined);
    revealPanel.current = true;
    if (next === "studio" && panel !== next) {
      setStudioPage("furniture");
      setFinishStart(undefined);
    }
    setPanel(next);
  }
  const [mapSection, setMapSection] = useState<"ground" | "space">();
  const [spaceSelection, setSpaceSelection] = useState<string>();
  const [reward, setReward] = useState<ChestReward>();
  const [opening, setOpening] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [dismissedName, setDismissedName] = useState(false);
  const [nameError, setNameError] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const host=useHost();
  const theatre=useTheatre() && !host.vacant;
  const roomKey=host.vacant?"vacant":room;
  const [decodedRoom, setDecodedRoom] = useState("");
  const baseRoomArt = room === "gana" ? cocoaRoom : room === "lisette" ? lemonRoom : berrybowRoom;
  const building = data?.interior?.building?.selected;
  const windowArt = data && (!building || building.window)
    ? (data.space.current ? spacePictureUrl(data.space.current) : landscapeSource(data.region))
    : undefined;
  const placed = data?.equipment.rooms[room];
  const needsFurniture = !!placed?.desk;
  const inRoom = view === "room" && !!data;
  const workshopOpen = inRoom && (panel === "fusion" || panel === "stars");
  const workshop = useWorkshopSounds(workshopOpen, host.version);
  const sheetsReady = useSheets(inRoom ? [...sheetsFor(building), ...(needsFurniture && !building ? [deskSheet] : [])] : []);
  const sceneKey = inRoom ? [room, building ? "" : baseRoomArt, windowArt].join("|") : "";
  useEffect(() => {
    if(!sceneKey)return;
    let active = true;
    const [,base,view]=sceneKey.split("|");
    const pictures=[base,view].filter(Boolean).map(source=>{
      const image=new Image();
      image.src=source;
      return image.decode();
    });
    void Promise.allSettled(pictures)
      .then(()=>{if(active)setDecodedRoom(sceneKey);});
    return () => { active = false; };
  }, [sceneKey]);
  const previewPanel = useRef<HTMLDivElement>(null);
  const openPreview = useRef(false);
  // Navigating between a two-column inventory and a stacked room can leave
  // the selected tab completely outside the viewport. Keep the tab and the
  // start of its controls together without moving an already visible panel.
  useEffect(() => {
    if (!revealPanel.current || view !== "room" || !data) return;
    const frame = requestAnimationFrame(() => {
      revealPanel.current = false;
      const tabs = panelTabs.current;
      const viewport = tabs?.closest("main");
      if (!tabs || !viewport || preview) return;
      const bounds = tabs.getBoundingClientRect();
      const visible = viewport.getBoundingClientRect();
      if (bounds.top < visible.top || bounds.bottom + 150 > visible.bottom)
        tabs.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [view, panel, preview, data]);
  useEffect(() => {
    if (!preview) return;
    if (openPreview.current) {
      openPreview.current = false;
      previewPanel.current?.focus({ preventScroll: true });
    }
    previewPanel.current?.closest(".home-gallery")?.scrollIntoView({ block: "nearest" });
  }, [preview]);
  const seq = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const saving = useRef(false);
  const refreshAfterSave = useRef(false);
  const refresh = useCallback((keepError = false) => {
    const token = ++seq.current;
    return rpc<Home>("focus.home.read", { assistant: roomKey, context:host.scope }).then(next => {
      if (!active.current || token !== seq.current) return;
      if (!keepError) setFailed("");
      setData(next);
    }).catch(error => {
      if (active.current && token === seq.current) setFailed(error instanceof Error ? error.message : String(error));
    });
  }, [roomKey, host.scope]);
  useEffect(() => {
    const onRewardsChanged = (event?: Event) => {
      if (event instanceof CustomEvent && event.detail === saving) return;
      if (saving.current) refreshAfterSave.current = true;
      else void refresh();
    };
    onRewardsChanged();
    window.addEventListener("calix:focus-rewards-changed", onRewardsChanged);
    return () => window.removeEventListener("calix:focus-rewards-changed", onRewardsChanged);
  }, [refresh, studyMinute]);

  async function act(action: "remodel" | "interior" | "fuse" | ChestAction | "equip" | "clear" | "wallpaper" | "region" | "space" | "space_departure"
    | "lighting" | "layout" | "layout_reset" | "name" | "suggest" | "arrange" | MemoryAction | LayoutAction | StarAction, item?: string | Remodel | Arrangement | { slot: DecorSlot; offset: Offset } | Postcard | Recipe | ChestSnapshot | StarRequest | null, onFused?:(result:NonNullable<Fusion["result"]>)=>void,
    onRolled?:(result:StarResult)=>void) {
    if (saving.current) return false;
    saving.current = true;
    setPending(true);
    if (action === "name") setNameError("");
    const openingChest = action === "open" || action === "open_ten" || action === "open_all";
    if (openingChest) {
      setReward(undefined);
      setOpening(true);
    }
    const crafting = action === "fuse" || action === "star_up";
    const animate = (openingChest || crafting) && !motionReduced();
    const sound = crafting ? workshop.audio.startWorkshop(action, animate) : undefined;
    ++seq.current;
    try {
      const [next] = await Promise.all([
        rpc<Home>("focus.home.interact", { assistant: roomKey, context:host.scope, action, item }),
        animate
          ? new Promise(resolve=>setTimeout(resolve,action === "fuse" ? 1260 : 480)) : undefined,
      ]);
      if (active.current) {
        ++seq.current;
        setData(next);
        setFailed("");
        if (action === "fuse" && next.fusion?.result) {
          onFused?.(next.fusion.result);
          sound?.(next.fusion.result.kind);
        } else if (action === "star_up" && next.stars?.result) {
          onRolled?.(next.stars.result);
          sound?.(next.stars.result.success ? "success" : "stay");
        } else sound?.();
        if (["star_up", "equip", "clear", "apply_preset", "arrange"].includes(action)) {
          window.dispatchEvent(new CustomEvent("calix:focus-rewards-changed", { detail: saving }));
        }
        if(action==="fuse" || action==="star_up" || openingChest || action==="equip" || action==="apply_preset"){
          invalidateMenuReads("focus.achievements");
        }
        if (openingChest && next.chest_opened) {
          setReward({
            items: next.draws ?? (next.new ? [next.new] : []),
            tickets: next.rename_tickets_earned ?? Number(next.rename_ticket_earned),
            points: next.points_earned,
            finishes: next.interior?.won??[],
            components: next.interior?.building?.won??[],
            patterns: next.patterns_earned??0,
            opened: next.opened_count ?? 1,
          });
        }
        if (action === "name") setEditingName(false);
        if (action === "apply_preset") { setPreview(undefined); setProposal(undefined); setUndo(undefined); }
        if (action === "clear" || action === "equip") {
          setPreview(undefined);
          const changed = discoveries.find(entry => entry.id === item);
          if (changed && decorSlots.some(slot => slot === changed.slot)) setUndo(undefined);
        }
        if (action === "suggest") {
          if(next.suggestion?.series) switchPanel("studio");
          setProposal(next.suggestion);
        }
        if (action === "arrange") {
          setUndo(proposal ? Object.fromEntries(decorSlots.flatMap(slot => slots[slot] ? [[slot, slots[slot].id]] : [])) : undefined);
          setProposal(undefined);
        }
      }
      return true;
    } catch (error) {
      sound?.();
      if (active.current) {
        const message = error instanceof Error ? error.message : String(error);
        if (action === "name") setNameError(message);
        else setFailed(action.startsWith("star_") ? t(message) : message);
        if (openingChest || action==="fuse" || action.startsWith("star_")) await refresh(true);
      }
      return false;
    } finally {
      saving.current = false;
      if (active.current) {
        if (refreshAfterSave.current) {
          refreshAfterSave.current = false;
          void refresh(true);
        }
        setPending(false);
        if (openingChest) setOpening(false);
      }
    }
  }

  const category = tabs.find(item => item.id === tab);
  const { discoveries, destinations, catalogsByRegion } = useMemo(() => {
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
    return { discoveries, destinations, catalogsByRegion };
  }, [data]);
  function regionName(id: string) {
    if (Object.hasOwn(homeRegions, id)) return t(homeRegions[id as HomeRegion].name);
    const area = destinations.find(item => item.id === id);
    return area ? destinationName(area, language) : t("별의 항로");
  }
  const search = query.trim();
  const matches = quickFind(search);
  const slots: Partial<Record<HomeItem["slot"], HomeItem>> = { ...data?.equipment.rooms[room], ...data?.equipment.fruit };
  const hasFilters = Boolean(search || rarityFilter || regionFilter || slotFilter || onlyEquipped);
  const items = discoveries.filter(item =>
    (!onlyEquipped || slots[item.slot]?.id === item.id)
    && (!slotFilter || item.slot === slotFilter)
    && (!category || (category.slots as readonly string[]).includes(item.slot))
    && (!rarityFilter || item.rarity === rarityFilter)
    && (!regionFilter || ((item.condition === "region" || item.condition === "space") && item.target === regionFilter))
    && (!search || matches(item.name, item.en, itemName(item,language), t(slotNames[item.slot]), t(rarity[item.rarity]),
      ...(item.condition === "craft" ? [t(item.name), t(craftSets[item.target][0])] : []),
      ...(item.condition === "region" || item.condition === "space" ? [regionName(item.target)] : []))));
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const visibleItems = items.slice((page - 1) * pageSize, page * pageSize);

  const canResetLayout = decorSlots.some(slot => slots[slot] && data?.layout?.[slot]?.some(n => n !== 0));
  const proposedSlots = { ...slots };
  if (proposal) for (const slot of decorSlots) {
    proposedSlots[slot] = discoveries.find(item => item.id === proposal.items[slot] && item.slot === slot);
  }
  const roomData = data && proposal ? { ...data, equipment: { ...data.equipment,
    rooms: { ...data.equipment.rooms, [room]: proposedSlots } } } : data;
  function goToPage(next: number, turn?: typeof pageTurn) {
    setPreview(undefined);
    setPage(next);
    setPageTurn(turn);
  }
  function browse(next: typeof tab, region?: string, slot?: RoomSlot) {
    switchPanel("book");
    setSlotFilter(slot);
    setOnlyEquipped(false);
    setTab(next);
    setQuery("");
    setRarityFilter("");
    setRegionFilter(region);
    goToPage(1);
  }
  function regionFinds(id: string) {
    const finds = catalogsByRegion.get(id) ?? [];
    return <div className="home-map-finds">
      <div>
        <strong>{t("지역 수집품")}</strong><span>{t("{0}개 발견", [finds.length])}</span>
        {id === (data?.space.current || data?.region) && <button data-co-cue="chest" type="button"
          onClick={() => { switchPanel("box"); setView("room"); }}><Gift size={15}/>{t("달빛 상자")}</button>}
        {!!finds.length && <button type="button" onClick={() => { browse("recent", id); setView("room"); }}>
          {t("도감에서 보기")}</button>}
      </div>
      {!!finds.length && <ul>{finds.slice(0, 3).map(item => <li key={item.id} data-rarity={item.rarity}>
        <button type="button" title={itemName(item, language)} onClick={() => { showItem(item); setView("room"); }}>
          <span className="home-item-thumb" style={{ "--item-color": item.color } as CSSProperties} data-rarity={item.rarity}><HomeItemArt item={item} /></span>
          <span>{itemName(item, language)}</span>
        </button>
      </li>)}</ul>}
    </div>;
  }
  function openStars(id?: string) {
    setStarFocus(id);
    switchPanel("stars");
  }
  function showItem(item: HomeItem) {
    browse("recent");
    goToPage(Math.floor(Math.max(0, discoveries.findIndex(ownedItem => ownedItem.id === item.id)) / pageSize) + 1);
    openPreview.current = true;
    setPreview(item);
  }
  const wallpaper = data?.interior?.selected.paper ?? data?.equipment.wallpapers[room] ?? "original";
  const basicPapers = <section className="home-wallpaper-picker" data-room={room} aria-label={t("벽지")}>
        <h3>{t("벽지")}</h3>
        <div className="home-wallpaper-options">
          {(Object.keys(wallpapers) as Wallpaper[]).map(id => <button className="home-wallpaper-choice" type="button"
            key={id} data-wallpaper={id} style={basePaper(room, id)} aria-pressed={wallpaper === id} disabled={!data || pending}
            onClick={() => void act("wallpaper", id)}>
            <span className="home-wallpaper-swatch" aria-hidden="true">{wallpaper === id && <Check size={13} />}</span>
            {t(wallpapers[id][room])}
          </button>)}
        </div>
      </section>;
  const bonus = data?.roomGrowth;
  const roomBonus = bonus?.rooms[room];
  const errorPanel = failed && <div className="home-error" role="alert">
    {t(failed)} <button data-co-cue="sync" type="button" disabled={pending} onClick={() => void refresh()}>{t("다시 시도")}</button>
  </div>;
  const destination = data?.space.chapters.flatMap(chapter => chapter.destinations).find(item => item.id === data.space.current);
  const replayDestination = destination ?? data?.space.chapters[0]?.destinations[0] ?? { id: "rima-caeli" };
  const replay = view === "replay" && data?.space.departureWatched;
  const departureOpen = theatre && (replay || Boolean(view==="replay" && data?.space.departurePending));
  const closeDeparture = () => { setView("map"); };
  const departure = departureOpen && <Modal title={t("첫 출항")} wide className="home-departure-dialog"
    onClose={() => { if (!pending) closeDeparture(); }}>
    <AssistantDeparture room={room} atlasBytes={atlasBytes} destination={replayDestination}
      pending={pending} replay={Boolean(replay)} onFinish={() => { if (replay) closeDeparture(); else void act("space_departure").then(ok=>{ if(ok)closeDeparture() }); }} />
  </Modal>;
  const mapOpen = view !== "room";
  // The toolbar and the room side panel both depend on the initial snapshot.
  // Keep the loading stage in place until both can mount at their final size.
  if (!data && !failed) return <>{loading}</>;
  const namePrompt = data && !departureOpen && (editingName || (!mapOpen && !data.name && !dismissedName));
  const address = data && (data.space.current || data.region);
  const roomHeader = <div className="home-room-tabs">
    <div className="home-room-name"><OrchardIcon name="house" size={20} /><strong>{data?.name ?? realmLabel("소꿉집")}</strong></div>
    {data && !mapOpen && <button data-co-cue="note" type="button" className="icon-button focus-tooltip"
      aria-label={realmLabel(data.name ? "소꿉집 이름 변경" : "소꿉집 이름 정하기")}
      data-tooltip={realmLabel(data.name ? "소꿉집 이름 변경" : "소꿉집 이름 정하기")}
      onClick={() => { setNameError(""); setNameDraft(data.name ?? ""); setEditingName(true); }}><Pencil size={15} aria-hidden="true" /></button>}
    {address && <span className="studio-address"><MapPin size={14} />{regionName(address)}</span>}
    {mapOpen && data?.memories?.spring && <button type="button" className="memo-shortcut" disabled={pending}
      onClick={()=>{switchPanel("drawer");setView("room");}}><Mail size={16}/>{t("후일담")}</button>}
    {workshopOpen && workshop.standalone && <MenuContext.Provider value={workshop.audio}>
      <MenuMute className="icon-button"/>
    </MenuContext.Provider>}
    {!mapOpen && <button type="button" className="room-enlarge" aria-label={t("크게 보기")} title={t("크게 보기")}
      disabled={pending || !data || !sheetsReady || decodedRoom !== sceneKey} onClick={() => setWideRoom(true)}>
      <OrchardIcon name="expand" /><span>{t("크게 보기")}</span>
    </button>}
    <button className="home-map-tab" type="button" disabled={pending} aria-pressed={mapOpen} onClick={() => { setPreview(undefined); setProposal(undefined); setMemory(undefined); setGroundSelection(undefined); setView(mapOpen ? "room" : "map"); }}>
      <OrchardIcon name={mapOpen ? "house" : "map"} />
      {realmLabel(mapOpen ? "소꿉집으로" : "지도")}
    </button>
  </div>;

  const canSwitchMap = data && data.progress.fruit >= data.regions.overlook;
  const map = canSwitchMap ? mapSection ?? (data.space.current ? "space" : "ground") : "ground";
  if (view !== "room") return <>
    <div className="studio-mapbar">
    {roomHeader}
    {departure}
    {errorPanel}
    {canSwitchMap && <div className="home-map-switch" role="group" aria-label={t("지도 종류")}>
      <button data-co-cue={map === "ground" ? "silent" : "map"} type="button" aria-pressed={map === "ground"} onClick={() => setMapSection("ground")}>
        <OrchardIcon name="map"/>{t("과수원 지도")}
      </button>
      <button data-co-cue={map === "space" ? "silent" : "space"} type="button" aria-pressed={map === "space"} onClick={() => setMapSection("space")}>
        <OrchardIcon name="orbit"/>{t("별의 항로")}
      </button>
    </div>}
    </div>
    {data ? map === "space" ? <AssistantSpaceMap chart={data.space} selection={spaceSelection} memory={memory} inactive={pending}
      onOpenOrchard={onOpenOrchard} companion={{id:room,atlasBytes}}
      cast={<><div className="route-actor">{actor}</div><div className="route-pet">{fruit(fruitGear(data.equipment.fruit))}</div></>}
      cryingFruit={<div className="route-pet">{fruit(fruitGear(data.equipment.fruit), true)}</div>} onFinish={async (stage, stops) => {
        const next = await rpc<Home>("focus.home.interact", { assistant: roomKey, context:host.scope, action: "world_end", item: { stage, stops } });
        // The Orchard may be unmounted during the ceremony. Retire its cached chapter before navigation.
        invalidateMenuReads("focus.achievements");
        if (active.current) setData(next);
        window.dispatchEvent(new Event("calix:focus-rewards-changed"));
      }} details={regionFinds} onSelect={id => { setMemory(undefined); setSpaceSelection(id); }} onMove={id => void act("space", id)} onReplay={() => {if(theatre){setView("replay")}else host.open("story")}} />
      : <HomeMap initial={groundSelection} current={data.region} resident={!data.space.current} regions={data.regions} level={data.progress.fruit}
        spaceReady={data.space.chapters.length > 0} inactive={pending}
      onMove={region => void act("region", region)} details={regionFinds} /> : <p role="status">{t("불러오는 중")}</p>}
  </>;
  const scene = data && sheetsReady && decodedRoom === sceneKey ? <HomeScene room={room} data={roomData} actor={actor} fruit={fruit} editing={editing} pending={pending}
        preview={preview} onShelf={() => { setWideRoom(false); switchPanel("drawer"); }} atlasBytes={atlasBytes}
        onPlace={async(slot, offset) => {await act("layout", { slot, offset });}} />
        : <div className="home-scene home-scene-loading" aria-busy="true">{loading}</div>;
  const lighting = <div className="studio-light" role="group" aria-label={t("방 조명")}>
        {!host.vacant && <button data-co-cue="toggle" type="button" className="icon-button toggle-room-cast"
          aria-pressed={showActors} aria-label={t("캐릭터 표시")}
          title={t(showActors ? "캐릭터 숨기기" : "캐릭터 표시")}
          onClick={() => setShowActors(value => !value)}>
          {showActors ? <Eye size={16}/> : <EyeOff size={16}/>}
        </button>}
        <strong>{t("방 조명")}</strong>
        {(Object.keys(lightingModes) as Lighting[]).map(mode => {
          return <button data-co-cue={data?.lighting === mode ? "silent" : mode === "day" ? "sun" : mode} key={mode} type="button" disabled={!data || pending} aria-pressed={data?.lighting === mode}
            onClick={() => void act("lighting", mode)}><OrchardIcon name={mode} size={16} />{t(lightingModes[mode])}</button>;
        })}
      </div>;
  return <>{roomHeader}{departure}{namePrompt && data && <Modal title={realmLabel(data.name ? "소꿉집 이름 변경" : "소꿉집 이름 정하기")}
    onClose={() => { if (!pending) { setEditingName(false); setDismissedName(true); } }}>
    <form className="home-name-form" onSubmit={event => { event.preventDefault(); void act("name", nameDraft); }}>
      <input aria-label={realmLabel("소꿉집 이름")} autoFocus value={nameDraft} maxLength={28} required disabled={pending} onChange={event => { setNameError(""); setNameDraft(event.target.value); }} />
      {data.name && <p>{data.rename_tickets
        ? t("이름 변경권 1장 사용 (보유 {0}장)", [data.rename_tickets])
        : t("이름 변경권이 없습니다. 달빛 상자에서 얻을 수 있습니다.")}</p>}
      {nameError && <small role="alert">{t(nameError)}</small>}
      <div className="dialog-actions">
        <button data-co-cue="cancel" type="button" disabled={pending} onClick={() => { setEditingName(false); setDismissedName(true); }}>{t("취소")}</button>
        <button type="submit" className="primary" disabled={pending || !nameDraft.trim() || nameDraft.trim() === data.name || Boolean(data.name && !data.rename_tickets)}>{t("저장")}</button>
      </div>
    </form>
  </Modal>}
  {remodel!==undefined&&data?.interior?.building&&<RoomEditor
    building={data.interior.building} assistant={room} busy={pending} failed={failed} seed={remodel}
    close={()=>{ setRemodel(undefined); setFailed(""); }}
    commit={request=>act("remodel",request)}
    render={plan=><HomeScene room={room} data={{...data,interior:{...data.interior!,building:{...data.interior!.building!,selected:plan}}}}
      actor={actor} fruit={fruit} editing={false} pending preview={undefined} onShelf={()=>{}} atlasBytes={atlasBytes}
      onPlace={async()=>{}}/>}/>}
  {remodel===undefined&&errorPanel}
  <div className="home-grid" data-panel={panel}>
    <div className="home-gallery" data-cast={showActors ? "shown" : "hidden"}>
      {wideRoom ? <Modal title={data?.name ?? realmLabel("소꿉집")} wide className="cottage-theatre"
        onClose={() => setWideRoom(false)}>
        {scene}
        {lighting}
      </Modal> : <>{scene}{lighting}</>}
      {preview && <div ref={previewPanel} aria-live="polite" className="home-item-preview" data-rarity={preview.rarity} tabIndex={-1}>
        <span className="home-item-thumb" style={{ "--item-color": preview.color } as CSSProperties}><HomeItemArt item={preview} /></span>
        <div><small>{t(slotNames[preview.slot])} / {t(rarity[preview.rarity])}</small><strong>{itemName(preview, language)}</strong>
          {preview.condition==="craft" && <small>{t(craftSets[preview.target][0])} {4-(data?.fusion?.sets.find(s=>s.theme===preview.target)?.remaining.length??0)}/4</small>}
          {(preview.condition === "region" || preview.condition === "space") && <small>{regionName(preview.target)}</small>}
          {data?.stars && <button type="button" className="star-shortcut" disabled={pending} onClick={() => openStars(preview.id)}>
            <Sparkles size={14}/>{t("별빛 강화")} <StarMark level={data.stars.levels[preview.id]}/>
          </button>}
        </div>
        <button data-co-cue="wear" className="primary" type="button" disabled={pending} onClick={() => void act(slots[preview.slot]?.id === preview.id ? "clear" : "equip", preview.id)}>
            {t(slots[preview.slot]?.id === preview.id ? "해제" : (decorSlots as readonly string[]).includes(preview.slot) ? "배치" : "장착")}
        </button>
        <button data-co-cue="close" className="icon-button" type="button" aria-label={t("미리보기 닫기")} onClick={() => setPreview(undefined)}><X size={15} aria-hidden="true" /></button>
      </div>}
    </div>
    <div className="home-collection-column" data-panel={panel}>
      <nav ref={panelTabs} className="studio-tabs" aria-label={realmLabel("소꿉집")}>
        {panels.map(({id, name, short}) => (id === "stars" && !data?.stars) || (id === "drawer" && host.vacant) ? null : <button type="button" key={id} title={t(name)}
          aria-label={t(name)} data-panel={id} disabled={pending} aria-pressed={panel === id}
          onClick={() => { if (id === panel) return; if (id === "stars") openStars(); else switchPanel(id); }}>
          <span className="studio-tab-icon"><OrchardIcon name={id} size={20} />
            {id==="drawer" && data?.memories && unseenPages(data.memories) && <i className="memo-unread"/>}
            {id === "box" && !!data?.boxes && <b title={data.boxes.toLocaleString(language)}>{data.boxes > 999 ? "999+" : data.boxes.toLocaleString(language)}</b>}
          </span>
          <span className="studio-long">{t(name)}</span><span className="studio-short">{t(short)}</span>
        </button>)}
      </nav>
      {data?.stars && panel === "stars" && <div>
        <StarWorkshop data={data.stars} initial={starFocus} items={discoveries} equipped={slots}
          label={item => itemName(item, language)} category={item => t(slotNames[item.slot]) + " / " + t(rarity[item.rarity])}
          place={site => site.id.startsWith("end-") ? t(site.name) : regionName(site.id)}
          render={item => <HomeItemArt item={item}/>} pending={pending}
          submit={(action, request, onRoll) => act(action, request, undefined, onRoll)} wear={id => void act("equip", id)}
          openBox={() => switchPanel("box")}/>
      </div>}
      {data?.stars === null && <p role="alert" className="home-error">{t("강화 기록을 불러오지 못했습니다.")}</p>}
      {panel === "studio" && <section className="studio-tools" aria-label={t("방 꾸미기")}>
        <div className="studio-picker" role="group" aria-label={t("방 꾸미기")}>
          {([["furniture","가구","desk"],["finishes","실내 장식","finish"],["layouts","내 배치","journal"]] as const)
            .map(([key,title,glyph]) => key === "layouts" && !data?.memories ? null :
              <button type="button" key={key} aria-pressed={studioPage === key} disabled={pending}
                onClick={() => {
                  setProposal(undefined);
                  setFinishStart(undefined);
                  setStudioPage(key);
                }}><OrchardIcon name={glyph} size={16} />{t(title)}</button>)}
        </div>
        {studioPage === "finishes" && <>
        {data?.interior?.building&&<RenovateButton data={data.interior.building} busy={pending||!!proposal} open={()=>setRemodel("")}/>}
        {data?.interior?<FinishPicker data={data.interior} busy={pending} start={finishStart}
          choose={key=>void act("interior",key)}>{basicPapers}</FinishPicker>:basicPapers}
        </>}
        {studioPage === "layouts" && data?.memories && <RoomPresets data={data} actor={room} busy={pending} execute={act}/>}
        {studioPage === "furniture" && <div className="studio-arrange">
          <header><h3>{t("배치한 가구")} <span>{proposal ? Object.keys(proposal.items).length : roomBonus?.slots ?? 0} / 4</span></h3>
            <button data-co-cue="cancel" type="button" disabled={!data || pending || !!proposal || !canResetLayout}
              onClick={() => void act("layout_reset")}><RotateCcw size={14} />{t("가구 위치 초기화")}</button>
          </header>
          <div className="studio-slots">
            {(Object.keys(slotNames) as HomeItem["slot"][]).map(key => {
              const item = proposedSlots[key];
              const open = () => key === "weapon" || key === "trinket" ? browse(key === "weapon" ? "weapons" : "trinkets") : browse("furniture", undefined, key);
              return <div className="studio-slot" key={key} data-suggested={item?.id !== slots[key]?.id || undefined}>
                <button type="button" disabled={!data || !!proposal} onClick={() => item ? showItem(item) : open()}>
                  {item ? <span className="home-item-thumb" data-rarity={item.rarity} style={{ "--item-color": item.color } as CSSProperties}>
                    <HomeItemArt item={item} /><StarMark level={data?.stars?.levels[item.id]}/></span> : <span className="studio-plus" aria-hidden="true"><OrchardIcon name={key} size={20} /><Plus size={12}/></span>}
                  <span>{t(slotNames[key])}{item && <strong>{itemName(item, language)}</strong>}</span>
                </button>
                {item && !proposal && <button type="button" onClick={open} aria-label={t("{0} 바꾸기", [t(slotNames[key])])}
                  title={t("{0} 바꾸기", [t(slotNames[key])])}><ChevronRight size={17}/></button>}
              </div>;
            })}
          </div>
          <div className="studio-suggest">
            {proposal && roomBonus ? <>
              <strong role="status">{proposal.series || proposal.percent > roomBonus.percent ? t("이 방") + " +" + roomBonus.percent + "% → +" + proposal.percent + "%" : t("현재 배치의 보너스가 최대입니다.")}</strong>
              <button data-co-cue="cancel" type="button" disabled={pending} onClick={() => setProposal(undefined)}>{t("취소")}</button>
              {(proposal.series || proposal.percent > roomBonus.percent) && <button type="button" className="primary" disabled={pending}
                onClick={() => void act("arrange", proposal.items)}><Check size={15}/>{t("적용")}</button>}
            </> : <>
              <button data-co-cue="edit" type="button" disabled={pending || !discoveries.some(item => (decorSlots as readonly string[]).includes(item.slot))}
                onClick={() => void act("suggest")}><Sparkles size={15}/>{t("추천 배치")}</button>
              {undo && <button data-co-cue="previous" type="button" disabled={pending} onClick={() => void act("arrange", undo)}>
                <RotateCcw size={14}/>{t("이전 배치로")}</button>}
              {!!roomBonus?.slots && <small><Crosshair size={14}/>{t("드래그 또는 방향키로 가구 이동")}</small>}
            </>}
          </div>
        </div>}
      {bonus && roomBonus && <details className="home-growth-bonus glass">
        <summary><Sparkles size={16} aria-hidden="true" />
          <strong>{realmLabel("소꿉집 성장 보너스")}</strong><span>{t("적용 중 +{0}%", [bonus.percent])}</span>
        </summary>
        <dl>
          <div><dt>{t("이 방")}</dt><dd>+{roomBonus.percent}%</dd></div>
          <div><dt>{t("배치한 가구")}</dt><dd>{roomBonus.slots} / 4</dd></div>
          <div><dt>{t("가구 등급")}</dt><dd>+{roomBonus.furniture}%p</dd></div>
          <div><dt>{t("배치 완성")}</dt><dd>+{roomBonus.complete}%p</dd></div>
          <div><dt>{t("가구 테마")}</dt><dd>+{roomBonus.matching}%p</dd></div>
          <div><dt>{t("가구 수집")}</dt><dd>+{roomBonus.variety}%p</dd></div>
          {roomBonus.bySlot && <div><dt>{t("별빛 강화")}</dt><dd>+{roomBonus.starBonus ?? 0}%p</dd></div>}
          {roomBonus.bySlot && (Object.keys(slotNames) as HomeItem["slot"][]).map(slot =>
            roomBonus.bySlot?.[slot] ? <div key={slot} className="star-breakdown"><dt>{t(slotNames[slot])}</dt>
              <dd>+{roomBonus.bySlot[slot]}%p</dd></div> : null)}
        </dl>
        <small>{t("방별 보너스 중 가장 높은 값만 적용 (최대 {0}%)", [bonus.limit])}</small>
      </details>}
      </section>}
      {theatre && panel==="drawer" && data?.memories && <MemoryDrawer data={data.memories} cast={{id:room,atlasBytes}} busy={pending} write={act}/>}
      {panel==="fusion" && !data && !failed && <p className="home-error" role="status">{t("불러오는 중")}</p>}
      {(panel==="fusion" || panel==="box") && data && !data.fusion && <div className="home-error" role="alert">{t("도안 복구가 필요합니다.")}</div>}
      {panel==="fusion" && data?.fusion && <FusionWorkshop onSeries={theme=>void act("suggest",theme)} data={data.fusion} items={discoveries} pending={pending}
        Art={HomeItemArt} onFuse={(recipe,done)=>act("fuse",recipe,done)} onView={showItem} onBox={()=>switchPanel("box")}/>}
      {panel === "box" && <HomeChest data={data} reward={reward} opening={opening} pending={pending}
        onOpen={action => {if(data?.fusion) void act(action,{revision:data.fusion.revision,boxes:data.boxes})}} onCollection={showItem}
        onPart={key=>setRemodel(key)}
        onFinish={key=>{switchPanel("studio");setStudioPage("finishes");setFinishStart(key);
          requestAnimationFrame(()=>document.querySelector(".finish-picker")?.scrollIntoView({block:"nearest"}))}}/>}
      {panel==="box" && data?.fusion && <button type="button" className="craft-link" disabled={pending} onClick={()=>switchPanel("fusion")}>
        <WandSparkles size={16}/>{t("합성 공방")}{!!reward?.patterns&&<b>{t("도안 +{0}장",[reward.patterns.toLocaleString()])}</b>}<span>{t("도안 {0}장",[Object.values(data.fusion.stock).reduce((n,k)=>n+k,0).toLocaleString()])}</span><ChevronRight size={14}/></button>}
      {panel === "journal" && data && <HomeJournal index={albumIndex} setIndex={setAlbumIndex}
        region={data.region} space={data.space} days={data.progress.days} level={data.progress.fruit} regions={data.regions}
        counts={new Map(Array.from(catalogsByRegion, ([key, finds]) => [key, finds.length]))}
        onFinds={id => browse("recent", id)} onLocate={(id, section, stage) => {
          if(stage!==undefined&&!theatre){host.open("story");return}
          setMapSection(section);
          setMemory(stage);
          setSpaceSelection(section === "space" ? id : undefined);
          setGroundSelection(section === "ground" ? id as HomeRegion : undefined);
          setView("map");
        }}/>}
      {panel === "book" && <section className="home-inventory" aria-label={t("소꿉 도감")}>
      <header><h3><BookOpen size={17} aria-hidden="true" />{t("소꿉 도감")}</h3>
        {data && <div>
          <span role="status">{hasFilters || tab !== "recent" ? t("총 {0}건", [items.length.toLocaleString()]) : t("{0}개 발견", [discoveries.length])}</span>
          {hasFilters && <button className="home-clear-filters" type="button" onClick={() => browse(tab)}>
            <RotateCcw size={13} aria-hidden />{t("필터 초기화")}
          </button>}
        </div>}
      </header>
      <div className="home-categories" role="group" aria-label={t("아이템 분류")}>
        <button type="button" aria-pressed={!regionFilter && tab === "recent"} onClick={() => browse("recent")}>
          <History size={15} aria-hidden="true" />{t("최근 발견")}
        </button>
        {tabs.map(({ id, name, icon: Icon }) => <button type="button" key={id}
          aria-pressed={!regionFilter && tab === id}
          onClick={() => browse(id)}><Icon size={15} aria-hidden="true" />{t(name)}</button>)}
      </div>
      {!!discoveries.length && <div className="home-filters">
        <label className="home-search"><Search size={15} aria-hidden="true" />
          <input type="search" value={query} aria-label={t("아이템 검색")} placeholder={t("아이템 검색")}
            onChange={event => { setQuery(event.target.value); goToPage(1); }} />
        </label>
        <select aria-label={t("등급 필터")} value={rarityFilter}
          onChange={event => { setRarityFilter(event.target.value as Rarity | ""); goToPage(1); }}>
          <option value="">{t("모든 등급")}</option>
          {(Object.keys(rarity) as Rarity[]).filter(id => discoveries.some(item => item.rarity === id))
            .map(id => <option key={id} value={id}>{t(rarity[id])}</option>)}
        </select>
      </div>}
      {tab === "furniture" && <div className="studio-slot-filter" role="group" aria-label={t("가구 위치")}>
        {decorSlots.map(key => <button type="button" key={key} aria-pressed={slotFilter === key}
          onClick={() => {setSlotFilter(slotFilter === key ? undefined : key); goToPage(1);}}>{t(slotNames[key])}</button>)}
      </div>}
      {regionFilter && <div className="home-filter-options">
        <button type="button" onClick={() => browse("recent")}>
          {regionName(regionFilter)} <X size={12} aria-hidden="true" />
        </button>
      </div>}
      {discoveries.length > 0 && <div className="home-page-row">
        <button type="button" aria-pressed={onlyEquipped} onClick={() => { setOnlyEquipped(!onlyEquipped); goToPage(1); }}>
          <Check size={13} aria-hidden />{t("장착 중")}
        </button>
        {pageCount > 1 && <PagePicker label={t("도감 페이지")} page={page} pages={pageCount}
          onChange={next => goToPage(next, next < page ? "previous" : "next")} />}
      </div>}
      {!data ? <p role="status">{t("불러오는 중")}</p> : discoveries.length === 0 ? (
        <div className="studio-first">
          <BookOpen size={34} aria-hidden="true"/>
          <strong>{t("집중 {0}분마다 상자 1개", [data.roll_seconds / 60])}</strong>
          <button data-co-cue="chest" type="button" onClick={() => switchPanel("box")}><Gift size={16}/>{t("달빛 상자")}</button>
        </div>
      ) : items.length === 0 ? <p className="home-collection-empty">
        <Gem size={21} aria-hidden="true" />{t(hasFilters ? "검색 결과 없음" : "발견한 수집품 없음")}
      </p> :
        <div className="home-book" key={page} data-turn={pageTurn}>
          {[visibleItems.slice(0, leafSize), visibleItems.slice(leafSize)].map((leaf, index) => (
          <ul className="home-items home-book-leaf" key={index} aria-hidden={leaf.length === 0 || undefined}>
          {leaf.map(item => {
            const equipped = slots[item.slot]?.id === item.id;
            return <li key={item.id} style={{ "--item-color": item.color } as CSSProperties}>
              <button className="home-collection-card" type="button" data-rarity={item.rarity}
                aria-label={t("{0} 미리보기", [itemName(item, language)])} aria-pressed={preview?.id === item.id} disabled={pending}
                title={itemName(item, language)} onClick={() => setPreview(preview?.id === item.id ? undefined : item)}>
                <span className="home-collection-art"><HomeItemArt item={item} /><StarMark level={data?.stars?.levels[item.id]}/></span>
                <strong>{itemName(item, language)}</strong>
                {equipped && <Check size={13} role="img" aria-label={t("장착 중")} />}
              </button>
            </li>;
          })}
          </ul>
          ))}
        </div>}
    </section>}
    </div>
  </div></>;
}

export function AssistantHome({ room, initialView = "room", renderAssistant, fruit, studyMinute, atlasBytes, loading, onOpenOrchard }: {
  room: AssistantId; renderAssistant: (room: AssistantId) => ReactNode; loading: ReactNode;
  initialView?: HomeView | "box" | "fusion" | "book"; onOpenOrchard: () => void; fruit: HomeCast["fruit"]; studyMinute: number;
  atlasBytes?: number;
}) {
  const [view, setView] = useState<HomeView>(initialView==="map"||initialView==="replay"?initialView:"room");
  const startPanel=initialView==="box"||initialView==="book"||initialView==="fusion"?initialView:"studio";
  return <div className="home-layout" data-assistant={room} data-view={view}>
    <HomeDetails startPanel={startPanel} key={room} room={room} actor={renderAssistant(room)} fruit={fruit}
      studyMinute={studyMinute} view={view} setView={setView} atlasBytes={atlasBytes} loading={loading} onOpenOrchard={onOpenOrchard} />
  </div>;
}
