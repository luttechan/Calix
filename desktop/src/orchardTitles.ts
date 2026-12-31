import {
  CircleDashed, Eclipse, Film, Infinity as InfinityIcon, KeyRound, LockKeyhole, Mail, Radio, Sparkles, Sprout, Sun, Sunset, Trees,
  BookOpen, Crown, Flower2, Gem, Heart, MapPin, MoonStar, Orbit, Telescope, Trophy, type LucideIcon,
} from "lucide-react";
import { focusScenes, hyperRewards, oathScenes } from "./FocusScenery";
import { earnedOrchardBadges, type Counts } from "./OrchardBadges";
import { catalogName, currentLanguage, t } from "./i18n";
import { produce } from "./orchardPets";
import { objects, letters, titles as memoryNames } from "./memoryStories";
import { label, outfits, type Outfit, type Text } from "./regaliaCatalog";

const epithets: Record<string, readonly [string,string,string,string]> = {
  "rima-caeli":["Riftwalker","裂け目を渡る者","裂隙行者","裂隙行者"],
  "portus-noctis":["Beacon Seeker","夜の灯台を見つけた者","夜灯寻踪者","夜燈尋蹤者"],
  "selene-fracta":["Moonshard Gatherer","月のかけらを拾う者","拾月者","拾月者"],
  "vallis-nivis":["Guide of the Midnight Sun","白夜の案内人","白夜向导","白夜嚮導"],
  "mare-vitreum":["Glasswave Voyager","硝子の波の航海者","琉璃踏浪者","琉璃踏浪者"],
  "corona-polaris":["Clad in Aurora","極光を纏う者","身披极光者","身披極光者"],
  "via-cineris":["Ashen Pilgrim","灰の巡礼者","灰烬行者","灰燼行者"],
  "nebula-ferri":["Nebula Smith","鉄の星雲の鍛冶師","铁星云铸匠","鐵星雲鑄匠"],
  "urbs-meridiana":["Meridian Sentinel","子午線の番人","子午线守卫","子午線守衛"],
  "fulgur-silentii":["Witness to Silent Thunder","雷の沈黙を聴く者","静雷聆听者","靜雷聆聽者"],
  "vesper-solis":["Witness to Sunset","落日の証人","落日见证者","落日見證者"],
  "helion-regia":["Heir to the Solar Throne","太陽の玉座の継承者","太阳王座继承者","太陽王座繼承者"],
  "lacus-astrorum":["Stars on the Lake","湖に星を浮かべた者","浮星于湖者","浮星於湖者"],
  "bibliotheca-umbrarum":["Shadow Librarian","影の書庫の司書","暗影书库管理员","暗影書庫管理員"],
  "rosarium-lunae":["Moonrose Guardian","月薔薇の守護者","月蔷薇守护者","月薔薇守護者"],
  "iris-tacita":["At Rainbow’s End","虹の果てに立つ者","虹尽之人","虹盡之人"],
  "mare-sidereum":["Reader of Stellar Tides","星の潮を読む者","星潮解读者","星潮解讀者"],
  "porta-somnii":["Opener of Dreams","夢の扉を開く者","梦门开启者","夢門開啟者"],
  "nox-inversa":["Wanderer of the Inverted Night","逆さの夜の旅人","逆夜旅人","逆夜旅人"],
  "exuviae-mundi":["Walker of Ruins","世界の残骸を歩む者","踏过残垣者","踏過殘垣者"],
  "axis-nullus":["Void Cartographer","虚空の測量士","虚空测绘师","虛空測繪師"],
  "vela-abyssi":["Abyss Sailor","深淵に帆を揚げた者","深渊扬帆者","深淵揚帆者"],
  "sepulcrum-lucis":["Keeper of the Last Ember","最後の火を抱く者","最后的执火者","最後的執火者"],
  "atra-corona":["Lord of the Black Crown","黒冠の主","黑冠之主","黑冠之主"],
  "hortus-aeternus":["Eternal Gardener","永遠の庭師","永恒园丁","永恆園丁"],
  "echo-primordii":["Voice of the Beginning","原初の声を聴く者","太初聆听者","太初聆聽者"],
  "speculum-mundi":["Mirror of All","万象を映す者","映照万象者","映照萬象者"],
  "nova-imperia":["Crown of the New Star","新星に冠を授けた者","为新星加冕者","為新星加冕者"],
  "ultima-fenestra":["Beyond the Last Horizon","最後の地平を越えた者","跨越终极地平线者","跨越終極地平線者"],
  "atrium-omnium":["Voyager of All Stars","すべての星路を渡った者","星路尽行者","星路盡行者"],
};


export type Ledger = Counts & {
  grape: boolean; oath: number; hyper: number; bond: number; collection: number;
  collectionSize: number; originalCollection?: number; craft: number; finds: number; furniture: number; equipment: number;
  interiors: {structure: number; paper: number; surface: number};
  assignments: number; videos: number; terms: number; checklist: number; watered: boolean;
  destinations: {id: string; name: string; title: string; latin: string; chapter: number}[];
  regions: string[]; memories: string[]; route: number; routeLength: number; afterword: number;
  relics: string[]; departure: boolean; graduated: boolean;
};

// Each line corresponds to an earned form, including forms no longer in use.
export const forms: Text[] = [
  ["한 뼘의 세계","A World in Miniature","小さな世界","方寸天地","方寸天地"],
  ["초승달 수확자","Crescent Reaper","三日月を刈る者","新月收割者","新月收割者"],
  ["한여름의 태양","Midsummer Sun","真夏の太陽","盛夏骄阳","盛夏驕陽"],
  ["비취의 눈","Jade Eye","翡翠の瞳","翡翠之眼","翡翠之眼"],
  ["가시왕관","Thorncrown","茨の冠","荆棘王冠","荊棘王冠"],
  ["홍련의 주방장","Crimson Chef","紅蓮の料理長","红莲主厨","紅蓮主廚"],
  ["달콤한 연금술","Sugar Alchemy","砂糖の錬金術","糖霜炼金术","糖霜鍊金術"],
  ["종착역의 승객","Last Passenger","終着駅の乗客","终点站的乘客","終點站的乘客"],
  ["달 아래 핀 설화","Snowbloom","月下の雪華","月下雪华","月下雪華"],
  ["황혼의 정원지기","Duskkeeper","黄昏の庭守","暮色园丁","暮色園丁"],
  ["별을 따는 손","Star Gatherer","星を摘む手","摘星之手","摘星之手"],
  ["신들의 식객","Guest of the Gods","神々の食客","众神的座上客","眾神的座上客"],
  ["불사의 묘약","Immortal Draught","不死の霊薬","不死灵药","不死靈藥"],
  ["아홉 세계의 뿌리","Root of Nine Worlds","九界の根","九界之根","九界之根"],
  ["천상의 한 방울","Heaven’s Drop","天の一滴","天穹一滴","天穹一滴"],
  ["제5원소의 주인","Fifth Element","第五元素の主","第五元素之主","第五元素之主"],
  ["항성의 심장","Heart of a Star","恒星の心臓","恒星之心","恆星之心"],
  ["가장 높은 하늘","Highest Heaven","至高天","至高天","至高天"],
  ["영원의 증인","Witness to Eternity","永遠の証人","永恒见证者","永恆見證者"],
  ["성배를 든 자","Grailbearer","聖杯を掲げる者","执杯者","執杯者"],
  ["여명의 파편","Shard of Dawn","黎明の欠片","黎明碎片","黎明碎片"],
  ["궤도를 재는 눈","Eye of the Orbit","軌道を測る眼","丈量星轨之眼","丈量星軌之眼"],
  ["은하를 맺는 가지","Bough of Galaxies","銀河を結ぶ枝","孕育星河之枝","孕育星河之枝"],
  ["원초의 파도","Primal Tide","原初の波","原初之潮","原初之潮"],
  ["낙원의 문지기","Warden of Paradise","楽園の門番","乐园守门人","樂園守門人"],
  ["시간의 지배자","Lord of Time","時の支配者","时间主宰","時間主宰"],
  ["만물의 기원","Origin of All","万物の起源","万物之源","萬物之源"],
  ["무한의 경계","Edge of Infinity","無限の境界","无穷之境","無窮之境"],
  ["유일무이","One and Only","唯一無二","独一无二","獨一無二"],
  ["만물의 성배","Grail of All","万物の聖杯","万物圣杯","萬物聖杯"],
];

export const finale: [string, Text][] = [
  ["최후의 적색편이",["붉은 끝의 목격자","Witness to the Red Limit","赤き果ての目撃者","赤色尽头的见证者","赤色盡頭的見證者"]],
  ["무의 지평선",["빛이 닿지 않는 곳","Beyond Light","光の届かぬ場所","光之彼岸","光之彼岸"]],
  ["Nothingness",["무를 건넌 자","Voidwalker","虚無を渡る者","虚无行者","虛無行者"]],
  ["시공의 영점",["첫 빛을 본 자","Witness to First Light","最初の光を見た者","初光见证者","初光見證者"]],
  ["첫 별의 점화",["별을 깨운 자","Starwaker","星を起こす者","唤星者","喚星者"]],
  ["태초의 정원",["최초의 씨앗","First Seed","最初の種","最初的种子","最初的種子"]],
  ["지구의 반송파",["마지막 수신자","Last Receiver","最後の受信者","最后的接收者","最後的接收者"]],
  ["첫 나무 아래",["귀환자","The Returned","帰還者","归来者","歸來者"]],
];

// The original slots (growth/30 and story/1..8) remain stable across releases.
type Motif = Pick<Outfit, "icon"|"cut"|"colors">;
const regalia: Partial<Record<string, Motif>> = {
  "growth/30": {icon:Trophy,cut:"crown",colors:["#ffedba","#3d2253","#f2c571"]},
  "story/1": {icon:Sunset,cut:"shift",colors:["#ffdbc8","#450d24","#fb5365"]},
  "story/2": {icon:Eclipse,cut:"horizon",colors:["#ffbbac","#200f25","#ba406b"]},
  "story/3": {icon:CircleDashed,cut:"void",colors:["#e5d8ff","#100f22","#8173ab"]},
  "story/4": {icon:Sun,cut:"nova",colors:["#fff2d3","#501125","#ff773f"]},
  "story/5": {icon:Sparkles,cut:"nova",colors:["#f6fffe","#1f3866","#87e2ff"]},
  "story/6": {icon:Sprout,cut:"bloom",colors:["#fffee1","#25524c","#a6ebc4"]},
  "story/7": {icon:Radio,cut:"signal",colors:["#b6fff8","#12304e","#41d7da"]},
  "story/8": {icon:Trees,cut:"bloom",colors:["#fff1ba","#382639","#f4b870"]},
  "story/lock": {icon:LockKeyhole,cut:"void",colors:["#ecc9fc","#1d0e31","#b170cb"]},
  "story/key": {icon:KeyRound,cut:"horizon",colors:["#d3e5ff","#111c36","#668bea"]},
  "story/stamp": {icon:Mail,cut:"film",colors:["#ffdfd4","#522d36","#d9907b"]},
  "story/negative": {icon:Film,cut:"film",colors:["#f6e9d3","#24262e","#ad9f85"]},
  "story/frame": {icon:Flower2,cut:"bloom",colors:["#ffebf1","#572943","#fa95b7"]},
  "story/chart": {icon:Orbit,cut:"signal",colors:["#d8f8ff","#271753","#8cb6ff"]},
  "story/witness": {icon:InfinityIcon,cut:"infinity",colors:["#fff7d0","#202340","#f7c877"]},
};
export const afterword: Text[] = [
  ["별에 부친 안부","Postmarked in Starlight","星に宛てた便り","寄往星辰的问候","寄往星辰的問候"],
  ["빛을 현상하는 자","Keeper of the Darkroom","光を焼き付ける者","显影之人","顯影之人"],
  ["다시 피어난 봄","Spring Reborn","再び咲いた春","重绽之春","重綻之春"],
];


const regions: [string, string, Text][] = [
  ["orchard","새싹 과수원",["새싹지기","Sproutkeeper","芽吹きの番人","护芽人","護芽人"]],
  ["city","별빛 도시",["도시의 점등사","Lamplighter","街の点灯夫","城市点灯人","城市點燈人"]],
  ["commute","비 오는 통학길",["빗속의 동행자","Rain Companion","雨の道連れ","雨中同行者","雨中同行者"]],
  ["river","달빛 강",["달을 건지는 뱃사공","Moon Ferryman","月をすくう渡し守","捞月船夫","撈月船夫"]],
  ["library","해진 도서관",["폐관 후의 독자","After Hours Reader","閉館後の読者","闭馆后的读者","閉館後的讀者"]],
  ["overlook","소요산 전망대",["능선의 관측자","Ridge Observer","稜線の観測者","山脊观测者","山脊觀測者"]],
];

export const groups = {
  feat: () => t("업적"), growth: () => t("성장 단계"), home: () => t("소꿉집"),
  map: () => t("과수원 지도"), space: () => t("별의 항로"),
  story: () => label(["종막","Finale","終幕","终幕","終幕"]),
  memories: () => label(["추억","Memories","思い出","回忆","回憶"]),
  badge: () => t("기념 배지"), study: () => t("학습"),
};
export type Group = keyof typeof groups;
const styles: Record<Group, [LucideIcon, number]> = {
  feat:[Trophy,0], growth:[Flower2,3], home:[Heart,1], map:[MapPin,8], space:[Orbit,7],
  story:[Crown,18], memories:[MoonStar,10], badge:[Gem,4], study:[BookOpen,5],
};
export type Honor = { outfit: Outfit; group: Group; source: string };

// Stage titles are separate from frames and plates. Hidden episodes are never enumerated before completion.
export function earnedTitles(data: Ledger): Honor[] {
  const rows: Honor[] = [];
  function add(group: Group, key: string, name: string, source: string, index?: number, targets: Outfit["targets"] = []) {
    const [icon, style] = styles[group];
    const base = outfits[index ?? style];
    const id = group + "/" + key;
    const motif = regalia[id];
    rows.push({group, source, outfit:{...base, icon, id, targets, ...motif, storySet:!!motif,
      pinnacle:id==="story/chart" || id==="story/witness",
      name:[name,name,name,name,name]}});
  }
  forms.slice(0, data.level).forEach((name, i) => add("growth",String(i+1),label(name),
    "Lv. "+(i+1)+"  "+t(produce[i]),Math.floor(i/2)));
  if (data.grape) add("growth","grape",label(["비밀의 포도송이","Secret Vintage","秘密の葡萄","秘密葡萄","秘密葡萄"]),t("포도"),11);
  for (const [id, area, name] of regions) if (data.regions.includes(id)) add("map",id,label(name),t(area));
  for (const scene of focusScenes) if (data.study_days >= scene.days)
    add("map","scene-"+scene.id,t(scene.name),t("공부한 날 {0}일",[scene.days]),5);
  for (const place of data.destinations) {
    const words = epithets[place.id];
    add("space",place.id,words ? label([place.title,...words]) : place.title,
      catalogName(currentLanguage(),place.name,place.latin),[7,6,9,12,14][place.chapter]);
  }
  if (data.departure) add("space","departure",label(["궤도 개척자","Orbit Pioneer","軌道の開拓者","轨道先锋","軌道先鋒"]),t("첫 출항"));
  finale.slice(0,data.route).forEach(([scene,name],i) => add("story",String(i+1),label(name),t(scene),i<4?18:19));
  for (const relic of data.relics) {
    if (relic==="lock") add("story",relic,label(["봉인의 수호자","Seal Keeper","封印の守り手","封印守护者","封印守護者"]),t("창세의 자물쇠"));
    if (relic==="key") add("story",relic,label(["운명을 여는 자","Fate Unbound","運命を開く者","开启命运者","開啟命運者"]),t("창세의 열쇠"));
  }
  if (data.route === finale.length) {
    // Older albums may contain the souvenir without a chapter cursor.
    const count = Math.max(data.afterword ?? 0,
      ...letters.map((id,i)=>data.memories.includes(id) ? i+1 : 0));
    letters.slice(0,count).forEach((id,i)=>add("story",id,label(afterword[i]),t(memoryNames[id])));
    if (data.finds >= 30) add("story","chart",label(["별의 바다를 접은 자","Cartographer of the Last Sea","星の海を畳む者","折叠星海之人","摺疊星海之人"]),t("지역 수집품")+" 30 / 30");
    if (count===letters.length && Object.keys(objects).every(key=>data.memories.includes(key))) {
      add("story","witness",label(["두 우주의 증인","Witness of Two Universes","二つの宇宙の証人","两个宇宙的见证者","兩個宇宙的見證者"]),t(memoryNames.frame),
        undefined, [["focused_seconds",5000],["shared_days",730]]);
    }
  }
  const ranks = ["첫 만남","낯익은 사이","과수원 친구","든든한 동료","오랜 단짝"];
  ranks.slice(0,data.bond).forEach((name,i)=>add("home","bond-"+i,t(name),t("호감도")+" "+(i+1)));
  for (const key of data.memories) {
    const entry = objects[key as keyof typeof objects];
    if (entry) add("memories",key,t(entry[0]),groups.memories());
  }
  for (const badge of earnedOrchardBadges(data)) {
    if (!badge.id.startsWith("calix-") && badge.id!=="qa-tester") add("badge",badge.id,t(badge.name),groups.badge());
  }
  const hypers: Text[] = [
    ["한계 돌파","Limit Break","限界突破","突破极限","突破極限"],
    ["과열된 심장","Heart on Fire","燃える心臓","炽热之心","熾熱之心"],
    ["임계점 너머","Beyond Critical","臨界を超えて","超越临界","超越臨界"],
  ];
  hypers.slice(0,data.hyper).forEach((name,i)=>add("feat","hyper-"+i,label(name),hyperRewards[i].name,6));
  oathScenes.slice(0,data.oath).forEach((scene,i)=>add("feat",scene.id,t(scene.name),t("성배의 두 번째 서약"),13));
  if (data.graduated) add("study","graduate","Ad Astra",t("졸업"),19);
  const catalogTarget = data.collection === data.collectionSize ? data.collectionSize
    : data.originalCollection || data.collectionSize;
  const goals: [Group, string, number, number, Text, string][] = [
    ["home","rain",Number(data.watered),1,["단비","Sweet Rain","恵みの雨","甘霖","甘霖"],"물 주기"],
    ["home","craft",data.craft,1,["견습 공방장","Apprentice","見習い職人","见习工匠","見習工匠"],"합성"],
    ["home","artisan",data.craft,12,["별을 벼리는 대장장이","Starforger","星を鍛える者","铸星师","鑄星師"],"합성"],
    ["home","interior",data.furniture,100,["궁정 장식가","Court Decorator","宮廷装飾家","宫廷装饰师","宮廷裝飾師"],"가구"],
    ["home","gear",data.equipment,20,["왕실 보물지기","Treasurer","王室の宝守","王室司库","王室司庫"],"과일 장비"],
    ["home","plans",data.interiors.structure,5,["공중정원의 건축가","Sky Architect","空中庭園の建築家","空中花园建筑师","空中花園建築師"],"집 구조"],
    ["home","paper",data.interiors.paper,5,["벽 너머의 화가","Muralist","壁画家","壁画师","壁畫師"],"벽지"],
    ["home","floor",data.interiors.surface,5,["모자이크 장인","Mosaic Master","モザイク職人","镶嵌大师","鑲嵌大師"],"바닥재"],
    ["home","catalog",data.collection,catalogTarget,["만물 수집가","Collector of All","万物の蒐集家","万物收藏家","萬物收藏家"],"소꿉 도감"],
    ["space","all-finds",data.finds,30,["은하의 고고학자","Galactic Archaeologist","銀河の考古学者","银河考古学家","銀河考古學家"],"지역 수집품"],
    ["study","tasks",data.assignments,30,["마감의 지배자","Deadline Tamer","締切の支配者","截止日主宰","截止日主宰"],"과제 제출"],
    ["study","movie",data.videos,50,["엔딩까지","Through the Credits","最後の一秒まで","看完片尾","看完片尾"],"영상 수강"],
    ["study","todos",data.checklist,100,["백전백승","A Hundred Victories","百戦百勝","百战百胜","百戰百勝"],"체크리스트"],
    ["study","term",data.terms,4,["사계의 설계자","Four Seasons","四季の設計者","四季设计师","四季設計師"],"시간표"],
    ["study","rest",data.rest_days,30,["쉼표의 미학","The Art of Rest","休息の美学","休憩美学","休憩美學"],"잠시 휴식"],
  ];
  for (const [group,key,current,target,name,source] of goals)
    if (current >= target && target > 0) add(group,key,label(name),t(source)+" "+target);
  return rows;
}
