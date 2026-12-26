import { currentLanguage, languageOptions } from "./i18n";

// The engine owns the unlocked IDs and the drop counter. IDs are also the
// renderer keys so reordering a shelf cannot change an existing room.
export const buildingParts = {
  plan: [
    "plan-gable",
    "plan-atrium",
    "plan-tea",
    "plan-bay",
    "plan-gallery",
    "plan-chalet",
    "plan-rotunda",
    "plan-greenhouse",
    "plan-loft",
    "plan-manor",
    "plan-observatory",
    "plan-conservatory",
  ],
  ceiling: [
    "ceiling-rafters",
    "ceiling-coffer",
    "ceiling-reeds",
    "ceiling-skylight",
    "ceiling-ruffles",
    "ceiling-ribbons",
    "ceiling-stars",
    "ceiling-branches",
    "ceiling-sails",
    "ceiling-lanterns",
    "ceiling-vines",
    "ceiling-bells",
  ],
  window: [
    "window-arch",
    "window-french",
    "window-moon",
    "window-dormer",
    "window-fan",
    "window-porthole",
    "window-clover",
    "window-lancet",
    "window-shoji",
    "window-rose",
    "window-triptych",
    "window-panorama",
  ],
  curtain: [
    "curtain-bow",
    "curtain-cafe",
    "curtain-bamboo",
    "curtain-split",
    "curtain-lace",
    "curtain-valance",
    "curtain-ivy",
    "curtain-scallop",
    "curtain-cords",
    "curtain-tassel",
    "curtain-patch",
    "curtain-stars",
  ],
  bay: [
    "bay-books",
    "bay-bench",
    "bay-door",
    "bay-herbs",
    "bay-armoire",
    "bay-cabinet",
    "bay-bake",
    "bay-alcove",
    "bay-hearth",
    "bay-aquarium",
    "bay-greenhouse",
    "bay-cello",
  ],
  column: [
    "column-oak",
    "column-brass",
    "column-bamboo",
    "column-brick",
    "column-marble",
    "column-canes",
    "column-carved",
    "column-vine",
    "column-rope",
    "column-harp",
    "column-blossom",
    "column-lantern",
  ],
  panel: [
    "panel-bead",
    "panel-frames",
    "panel-lattice",
    "panel-drawer",
    "panel-tile",
    "panel-quilt",
    "panel-stone",
    "panel-books",
    "panel-ribbon",
    "panel-meadow",
    "panel-wave",
    "panel-celestial",
  ],
  platform: [
    "platform-stair",
    "platform-dais",
    "platform-tatami",
    "platform-pier",
    "platform-round",
    "platform-garden",
    "platform-reading",
    "platform-stage",
    "platform-piano",
    "platform-stars",
    "platform-glass",
    "platform-dock",
  ],
  screen: [
    "screen-folding",
    "screen-shelf",
    "screen-slats",
    "screen-sprout",
    "screen-rails",
    "screen-fabric",
    "screen-lattice",
    "screen-vines",
    "screen-arch",
    "screen-fish",
    "screen-post",
    "screen-harp",
  ],
  lamp: [
    "lamp-petal",
    "lamp-lantern",
    "lamp-orb",
    "lamp-birdcage",
    "lamp-pendant",
    "lamp-chandelier",
    "lamp-cloud",
    "lamp-moon",
    "lamp-terrarium",
    "lamp-candles",
    "lamp-jelly",
    "lamp-comet",
  ],
} as const;
const titles: Record<string, readonly [string, string, string, string, string]> = {
  "plan-gable": ["박공지붕 다락", "Gabled loft", "三角屋根の屋根裏", "尖顶阁楼", "尖頂閣樓"],
  "plan-atrium": ["채광 홀", "Light court", "光のホール", "采光厅", "採光廳"],
  "plan-tea": ["툇마루 찻집", "Veranda tea room", "縁側の茶室", "廊下茶室", "廊下茶室"],
  "plan-bay": ["돌출창 서재", "Bay study", "出窓の書斎", "凸窗书房", "凸窗書房"],
  "plan-gallery": ["긴 회랑", "Long gallery", "回廊", "长廊", "長廊"],
  "plan-chalet": ["오두막", "Chalet", "山小屋", "山间小屋", "山間小屋"],
  "plan-rotunda": ["원형 무도실", "Rotunda", "円形舞踏室", "圆形舞厅", "圓形舞廳"],
  "plan-greenhouse": ["유리 정원", "Glass garden", "ガラス庭園", "玻璃花园", "玻璃花園"],
  "plan-loft": ["복층 공방", "Mezzanine", "吹き抜けの工房", "复式工坊", "複式工坊"],
  "plan-manor": ["저택 응접실", "Manor parlor", "邸宅の応接間", "宅邸会客室", "宅邸會客室"],
  "plan-observatory": ["별 관측실", "Observatory", "星の観測室", "观星室", "觀星室"],
  "plan-conservatory": ["겨울 온실", "Winter garden", "冬の温室", "冬日温室", "冬日溫室"],
  "ceiling-rafters": ["통나무 서까래", "Log rafters", "丸太の垂木", "原木椽子", "原木椽子"],
  "ceiling-coffer": ["우물천장", "Coffered oak", "格天井", "格栅吊顶", "格柵吊頂"],
  "ceiling-reeds": ["갈대 발", "Reed canopy", "葦簀", "芦苇帘", "蘆葦簾"],
  "ceiling-skylight": ["천창", "Skylight", "天窓", "天窗", "天窗"],
  "ceiling-ruffles": ["물결 주름", "Silk swags", "絹のひだ", "丝绸褶裥", "絲綢褶襉"],
  "ceiling-ribbons": ["리본 화관", "Ribbon crown", "リボンの冠", "丝带花冠", "絲帶花冠"],
  "ceiling-stars": ["별빛 모빌", "Star mobile", "星のモビール", "星光挂饰", "星光吊飾"],
  "ceiling-branches": ["벚꽃 가지", "Cherry bough", "桜の枝", "樱花枝", "櫻花枝"],
  "ceiling-sails": ["흰 돛", "White sails", "白い帆", "白帆", "白帆"],
  "ceiling-lanterns": ["축제 등불", "Festival lights", "祭りの提灯", "节庆灯笼", "節慶燈籠"],
  "ceiling-vines": ["포도 넝쿨", "Grapevine", "ブドウ棚", "葡萄藤架", "葡萄藤架"],
  "ceiling-bells": ["유리 풍경", "Wind chimes", "風鈴", "玻璃风铃", "玻璃風鈴"],
  "window-arch": ["반달 아치창", "Round arch", "半円アーチ窓", "半圆拱窗", "半圓拱窗"],
  "window-french": ["여닫이 통창", "French doors", "両開き窓", "法式落地窗", "法式落地窗"],
  "window-moon": ["보름달 창", "Moon gate", "丸窓", "满月窗", "滿月窗"],
  "window-dormer": ["뾰족지붕 창", "Dormer", "屋根窓", "尖顶窗", "尖頂窗"],
  "window-fan": ["부채꼴 창", "Fanlight", "扇窓", "扇形窗", "扇形窗"],
  "window-porthole": ["선실 창", "Porthole", "船窓", "舷窗", "舷窗"],
  "window-clover": ["네잎클로버 창", "Quatrefoil", "四つ葉窓", "四叶草窗", "四葉草窗"],
  "window-lancet": ["첨탑 창", "Lancet", "尖頭窓", "尖拱窗", "尖拱窗"],
  "window-shoji": ["살창", "Lattice window", "格子窓", "格子窗", "格子窗"],
  "window-rose": ["장미창", "Rose window", "バラ窓", "玫瑰花窗", "玫瑰花窗"],
  "window-triptych": ["세 폭 아치창", "Triple arch", "三連アーチ窓", "三联拱窗", "三聯拱窗"],
  "window-panorama": ["전망창", "Panorama", "展望窓", "全景窗", "全景窗"],
  "curtain-bow": ["나비 리본", "Bow drapes", "リボンカーテン", "蝴蝶结帘", "蝴蝶結簾"],
  "curtain-cafe": ["카페 커튼", "Café curtains", "カフェカーテン", "咖啡帘", "咖啡簾"],
  "curtain-bamboo": ["대나무 블라인드", "Bamboo blind", "竹すだれ", "竹卷帘", "竹捲簾"],
  "curtain-split": ["양쪽 덧문", "Shutters", "鎧戸", "百叶窗板", "百葉窗板"],
  "curtain-lace": ["물방울 레이스", "Lace drops", "しずくレース", "水滴蕾丝", "水滴蕾絲"],
  "curtain-valance": ["벨벳 휘장", "Velvet valance", "ベルベット幕", "天鹅绒帘", "天鵝絨簾"],
  "curtain-ivy": ["덩굴 창틀", "Ivy surround", "蔦の窓枠", "常春藤窗框", "常春藤窗框"],
  "curtain-scallop": ["줄무늬 차양", "Striped awning", "縞の日よけ", "条纹遮阳篷", "條紋遮陽篷"],
  "curtain-cords": ["구슬 발", "Bead strings", "玉のれん", "珠帘", "珠簾"],
  "curtain-tassel": ["금실 술 장식", "Gold tassels", "金の房飾り", "金色流苏", "金色流蘇"],
  "curtain-patch": ["조각보", "Patchwork", "パッチワーク", "拼布帘", "拼布簾"],
  "curtain-stars": ["작은 별 전구", "Fairy lights", "星の電飾", "星星串灯", "星星串燈"],
  "bay-books": ["붙박이 책장", "Fitted library", "造り付け本棚", "嵌入书柜", "嵌入書櫃"],
  "bay-bench": ["쿠션 긴의자", "Window seat", "クッションベンチ", "软垫长椅", "軟墊長椅"],
  "bay-door": ["둥근 방문", "Arched door", "アーチ扉", "圆拱房门", "圓拱房門"],
  "bay-herbs": ["허브 선반", "Herb garden", "ハーブ棚", "香草架", "香草架"],
  "bay-armoire": ["참나무 옷장", "Oak wardrobe", "オークの洋服棚", "橡木衣柜", "橡木衣櫃"],
  "bay-cabinet": ["유리 진열장", "Curio case", "ガラス飾り棚", "玻璃展柜", "玻璃展櫃"],
  "bay-bake": ["빵집 진열대", "Bread shelves", "パン棚", "面包架", "麵包架"],
  "bay-alcove": ["커튼 침대", "Canopy bed", "天蓋ベッド", "帷幔床", "帷幔床"],
  "bay-hearth": ["벽돌 벽난로", "Brick hearth", "レンガ暖炉", "砖砌壁炉", "磚砌壁爐"],
  "bay-aquarium": ["벽 수족관", "Aquarium", "壁面水槽", "墙面水族箱", "牆面水族箱"],
  "bay-greenhouse": ["온실 채광창", "Garden lights", "温室の窓", "温室采光窗", "溫室採光窗"],
  "bay-cello": ["작은 연주실", "Cello nook", "チェロの小部屋", "小小琴房", "小小琴房"],
  "column-oak": ["나무 들보", "Timber post", "木の柱", "木梁柱", "木梁柱"],
  "column-brass": ["황동 기둥", "Brass posts", "真鍮の柱", "黄铜柱", "黃銅柱"],
  "column-bamboo": ["대나무 마디", "Bamboo stalks", "竹の柱", "竹节柱", "竹節柱"],
  "column-brick": ["벽돌 기둥", "Brick pillars", "レンガの柱", "砖柱", "磚柱"],
  "column-marble": ["대리석 원주", "Marble columns", "大理石の円柱", "大理石圆柱", "大理石圓柱"],
  "column-canes": ["꽈배기 기둥", "Candy twist", "ツイスト柱", "糖果螺旋柱", "糖果螺旋柱"],
  "column-carved": ["들꽃 조각", "Floral relief", "野花の彫刻", "野花浮雕", "野花浮雕"],
  "column-vine": ["담쟁이 기둥", "Ivy trellis", "蔦の柱", "常春藤柱", "常春藤柱"],
  "column-rope": ["닻줄 기둥", "Mooring posts", "係留柱", "缆绳柱", "纜繩柱"],
  "column-harp": ["금빛 하프", "Gilded harp", "金のハープ", "金色竖琴", "金色豎琴"],
  "column-blossom": ["꽃가지 기둥", "Flower arch", "花のアーチ", "花枝柱", "花枝柱"],
  "column-lantern": ["등롱 기둥", "Post lights", "灯籠柱", "灯笼柱", "燈籠柱"],
  "panel-bead": ["세로 널벽", "Beadboard", "縦羽目板", "竖木板墙", "直木板牆"],
  "panel-frames": ["액자 몰딩", "Box molding", "額縁モール", "相框护墙板", "相框護牆板"],
  "panel-lattice": ["마름모 문살", "Diamond fret", "菱格子", "菱形格栅", "菱形格柵"],
  "panel-drawer": ["낮은 서랍벽", "Low drawers", "引き出し壁", "矮抽屉墙", "矮抽屜牆"],
  "panel-tile": ["쪼개 붙인 타일", "Patch tiles", "モザイクタイル", "拼花砖", "拼花磚"],
  "panel-quilt": ["누빔 쿠션", "Tufted panel", "キルト壁", "绗缝软包", "絎縫軟包"],
  "panel-stone": ["돌담", "Stone wall", "石垣", "石墙", "石牆"],
  "panel-books": ["낮은 문고", "Pocket library", "小さな文庫", "矮书架", "矮書架"],
  "panel-ribbon": ["리본 띠벽", "Bow trim", "リボン見切り", "丝带墙裙", "絲帶牆裙"],
  "panel-meadow": ["풀꽃 화단", "Meadow border", "草花の花壇", "花草墙裙", "花草牆裙"],
  "panel-wave": ["잔물결 문양", "Wave frieze", "さざ波模様", "水波纹墙裙", "水波紋牆裙"],
  "panel-celestial": ["별자리 띠벽", "Star frieze", "星座の帯", "星座墙裙", "星座牆裙"],
  "platform-stair": ["두 칸 계단", "Twin steps", "二段ステップ", "两级台阶", "兩級台階"],
  "platform-dais": ["창가 높은 단", "Window dais", "窓辺の小上がり", "窗边高台", "窗邊高臺"],
  "platform-tatami": ["다다미 평상", "Tatami dais", "畳の小上がり", "榻榻米台", "榻榻米臺"],
  "platform-pier": ["나무 부두", "Timber pier", "木の桟橋", "木栈台", "木棧臺"],
  "platform-round": ["반원 무대", "Round stage", "半円舞台", "半圆舞台", "半圓舞臺"],
  "platform-garden": ["화단 계단", "Garden stairs", "庭の階段", "花坛阶梯", "花壇階梯"],
  "platform-reading": ["독서 계단", "Reading steps", "読書階段", "阅读阶梯", "閱讀階梯"],
  "platform-stage": ["연극 무대", "Playhouse", "劇場の舞台", "戏剧舞台", "戲劇舞臺"],
  "platform-piano": ["피아노 계단", "Piano steps", "鍵盤階段", "琴键阶梯", "琴鍵階梯"],
  "platform-stars": ["별빛 계단", "Starlit steps", "星明かりの階段", "星光阶梯", "星光階梯"],
  "platform-glass": ["유리 무대", "Glass stage", "ガラスの舞台", "玻璃舞台", "玻璃舞臺"],
  "platform-dock": ["선착장 계단", "Dock steps", "船着き場", "码头台阶", "碼頭臺階"],
  "screen-folding": ["꽃 병풍", "Folding screen", "花の屏風", "花鸟屏风", "花鳥屏風"],
  "screen-shelf": ["양면 책꽂이", "Open shelves", "両面本棚", "双面书架", "雙面書架"],
  "screen-slats": ["나무 살대", "Timber slats", "木の格子", "木格隔断", "木格隔間"],
  "screen-sprout": ["허브 화단", "Planter", "ハーブ花壇", "香草花池", "香草花圃"],
  "screen-rails": ["작은 난간", "Balustrade", "小さな手すり", "小栏杆", "小欄杆"],
  "screen-fabric": ["가리개 천", "Linen divider", "麻の仕切り", "麻布帘", "麻布簾"],
  "screen-lattice": ["격자 파티션", "Lattice screen", "格子の仕切り", "网格隔断", "網格隔間"],
  "screen-vines": ["덩굴 울타리", "Vine fence", "蔦の垣根", "藤蔓篱笆", "藤蔓籬笆"],
  "screen-arch": ["정원 아치", "Garden arch", "庭のアーチ", "花园拱门", "花園拱門"],
  "screen-fish": ["금붕어 어항", "Goldfish tank", "金魚鉢", "金鱼缸", "金魚缸"],
  "screen-post": ["로프 울타리", "Rope posts", "ロープ柵", "绳索围栏", "繩索圍欄"],
  "screen-harp": ["현악기 칸막이", "Harp screen", "弦の仕切り", "琴弦隔断", "琴弦隔間"],
  "lamp-petal": ["튤립 등", "Tulip light", "チューリップ灯", "郁金香灯", "鬱金香燈"],
  "lamp-lantern": ["유리 랜턴", "Glass lantern", "ガラスランタン", "玻璃提灯", "玻璃提燈"],
  "lamp-orb": ["한지 등", "Paper globe", "紙の丸提灯", "纸球灯", "紙球燈"],
  "lamp-birdcage": ["새장 등", "Birdcage light", "鳥かごランプ", "鸟笼灯", "鳥籠燈"],
  "lamp-pendant": ["법랑 펜던트", "Enamel light", "ホーローランプ", "搪瓷吊灯", "琺瑯吊燈"],
  "lamp-chandelier": ["샹들리에", "Chandelier", "シャンデリア", "枝形吊灯", "枝形吊燈"],
  "lamp-cloud": ["비구름 등", "Rain cloud", "雨雲ランプ", "雨云灯", "雨雲燈"],
  "lamp-moon": ["초승달 등", "Crescent", "三日月灯", "月牙灯", "月牙燈"],
  "lamp-terrarium": ["유리 정원등", "Terrarium", "テラリウム灯", "玻璃花房灯", "玻璃花房燈"],
  "lamp-candles": ["촛불 고리", "Candle ring", "ろうそくの輪", "环形烛灯", "環形燭燈"],
  "lamp-jelly": ["해파리 등", "Jellyfish", "クラゲ灯", "水母灯", "水母燈"],
  "lamp-comet": ["유성 장식등", "Shooting star", "流れ星の灯", "流星灯", "流星燈"],
};
export function partName(id: string) {
  const i = languageOptions.findIndex(([lang]) => lang === currentLanguage());
  return titles[id]?.[i] ?? id;
}
export type ComponentKind = keyof typeof buildingParts;
export type BuildingSlot = Exclude<ComponentKind, "bay"> | "left" | "right";
export const palettes = ["rose", "walnut", "eucalyptus", "marine", "honey", "lilac"] as const;
export type Palette = (typeof palettes)[number];
export const adjustment = {
  width: [-18, 18],
  depth: [-14, 14],
  shift: [-16, 16],
  wx: [-100, 100],
  wy: [-100, 100],
  zoom: [-25, 30],
  lx: [-100, 100],
  ly: [-24, 40],
  sx: [-100, 100],
  sy: [0, 32],
} as const;
export type Dimension = keyof typeof adjustment;
export type Plan = { plan: string; palette?: Palette; reverse?: boolean; frame?: string } & Partial<
  Record<Exclude<BuildingSlot, "plan">, string>
> &
  Partial<Record<Dimension, number>>;
export type Building = {
  selected: Plan | null;
  presets: Record<string, Plan>;
  owned: string[];
  total: number;
  won: string[];
  every: number;
  until: number;
};
export type Remodel = { before: Plan | null; after: Plan | null };
export const slotKind = (slot: BuildingSlot): ComponentKind =>
  slot === "left" || slot === "right" ? "bay" : slot;
export const partSlot = (id: string): BuildingSlot => {
  const kind = id.split("-")[0];
  return (kind === "bay" ? "left" : kind) as BuildingSlot;
};
export function samePlan(a?: Plan | null, b?: Plan | null) {
  if (!a || !b) return !a && !b;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => a[k as keyof Plan] === b[k as keyof Plan])
  );
}
export const kits: readonly Plan[] = [
  {
    plan: "plan-gable",
    palette: "rose",
    ceiling: "ceiling-rafters",
    window: "window-arch",
    curtain: "curtain-bow",
    left: "bay-bench",
    right: "bay-books",
    column: "column-oak",
    panel: "panel-bead",
    lamp: "lamp-petal",
    lx: -59,
    ly: 15,
    wy: -53,
    zoom: 12,
  },
  {
    plan: "plan-atrium",
    palette: "marine",
    ceiling: "ceiling-coffer",
    window: "window-french",
    curtain: "curtain-cafe",
    left: "bay-books",
    right: "bay-door",
    column: "column-brass",
    panel: "panel-frames",
    lamp: "lamp-lantern",
    lx: 52,
    platform: "platform-stair",
    zoom: 17,
    wx: -43,
    wy: -34,
  },
  {
    plan: "plan-tea",
    palette: "eucalyptus",
    ceiling: "ceiling-reeds",
    window: "window-moon",
    curtain: "curtain-bamboo",
    left: "bay-door",
    right: "bay-bench",
    column: "column-bamboo",
    panel: "panel-lattice",
    platform: "platform-tatami",
    screen: "screen-slats",
    sx: -61,
    sy: 4,
    lamp: "lamp-orb",
    lx: 55,
    ly: 10,
    wx: 20,
    wy: -23,
    zoom: 11,
  },
];

// All positions, including the drag handles, use the artwork's 400 x 300 grid.
const plans: Record<string, readonly [number, number, number, number]> = {
  // side depths, horizon and ceiling drop
  "plan-gable": [69, 69, 204, 11],
  "plan-atrium": [56, 59, 198, 25],
  "plan-tea": [69, 57, 190, 32],
  "plan-bay": [62, 69, 205, 17],
  "plan-gallery": [78, 76, 184, 16],
  "plan-chalet": [53, 63, 212, 9],
  "plan-rotunda": [61, 61, 199, 22],
  "plan-greenhouse": [54, 54, 207, 7],
  "plan-loft": [80, 39, 201, 33],
  "plan-manor": [42, 68, 211, 26],
  "plan-observatory": [51, 51, 195, 20],
  "plan-conservatory": [54, 56, 179, 15],
};
const windowSize: Record<string, readonly [number, number]> = {
  arch: [101, 114],
  french: [119, 140],
  moon: [108, 115],
  dormer: [124, 123],
  fan: [154, 95],
  porthole: [96, 103],
  clover: [112, 118],
  lancet: [105, 137],
  shoji: [131, 122],
  rose: [108, 115],
  triptych: [148, 135],
  panorama: [165, 146],
};
export function roomGeometry(p: Plan) {
  const [a, b, y, top] = plans[p.plan] ?? plans["plan-gable"];
  // Narrow wings give up less space, leaving room for the shelves and posts.
  const wing = (size: number, offset: number) => {
    const start = Math.max(51, size);
    return Math.round(start + offset * (offset < 0 ? Math.min(1, (start - 40) / 34) : 1));
  };
  const left = wing(a, -(p.width ?? 0) + (p.shift ?? 0));
  const right = 400 - wing(b, -(p.width ?? 0) - (p.shift ?? 0));
  const span = right - left,
    center = (left + right) / 2;
  const floor = y + (p.depth ?? 0);
  const [w, h] = windowSize[p.window?.slice(7) ?? "arch"] ?? windowSize.arch;
  const head = Math.max(top + 15, p.ceiling ? 34 : 0),
    sill = floor - (p.platform ? 34 : 23);
  // Reserve movement in both directions, even with the tallest frame and
  // a raised floor. Fit once, so increasing the slider never hits a dead zone.
  const fit = Math.min(1, (span - 42) / (w * 1.3), (sill - head - 8) / (h * 1.3));
  const zoom = p.zoom ?? 0;
  const scale = fit + (zoom / 100) * (zoom < 0 ? Math.min(fit, 4 * (fit - 44 / w)) : fit);
  const windowWidth = Math.round(w * scale),
    windowHeight = Math.round(h * scale);
  const driftX = Math.max(0, (span - windowWidth) / 2 - 16),
    driftY = Math.max(0, (sill - head - windowHeight) / 2);
  const x = Math.round(center + (driftX * (p.wx ?? 0)) / 100);
  const cy = Math.round((head + sill) / 2 + (driftY * (p.wy ?? 0)) / 100);
  return {
    left,
    right,
    span,
    center,
    floor,
    top,
    x,
    cy,
    windowWidth,
    windowHeight,
    driftX,
    driftY,
    lampX: Math.round(200 + 1.58 * (p.lx ?? 0)),
    lampY: 64 + (p.ly ?? 0),
    screenX: Math.round(200 + 1.48 * (p.sx ?? 0)),
    screenY: floor + 18 + (p.sy ?? 0),
  };
}
export type Geometry = ReturnType<typeof roomGeometry>;
export function adjusted(plan: Plan, key: Dimension, amount: number): Plan {
  const [lo, hi] = adjustment[key];
  const value = Math.min(hi, Math.max(lo, Math.round(amount)));
  const result = { ...plan };
  if (value === 0) delete result[key];
  else result[key] = value;
  return result;
}
export function canReverse(id?: string) {
  return (
    id !== undefined &&
    ["platform-garden", "platform-reading", "platform-dais", "platform-pier", "platform-dock"].includes(id)
  );
}

export function setPart(plan: Plan, slot: BuildingSlot, key?: string): Plan {
  // New screens start off the central cast. A saved or explicitly centred screen keeps its position.
  if (key && slot === "screen" && !plan.screen && plan.sx === undefined)
    return { ...plan, screen: key, sx: -69 };
  if (key && slot === "curtain" && !plan.window) return { ...plan, window: "window-arch", curtain: key };
  if (key) {
    const revised = { ...plan, [slot]: key };
    if (slot === "platform" && !canReverse(key)) delete revised.reverse;
    return revised;
  }
  if (slot === "plan") return plan;
  const next = { ...plan };
  delete next[slot];
  if (slot === "window") {
    delete next.curtain;
    delete next.wx;
    delete next.wy;
    delete next.zoom;
  }
  if (slot === "lamp") {
    delete next.lx;
    delete next.ly;
  }
  if (slot === "screen") {
    delete next.sx;
    delete next.sy;
  }
  if (slot === "platform") delete next.reverse;
  return next;
}
