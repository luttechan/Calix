import type { Interlude } from "./script";

export type Music = "silence" | "moonlight" | "credits" | "winter" | "crown" | "fight" | "rescue" | "string" | "return" | "pierce" | "sun";
export type Fx = "metal" | "alarm" | "shock" | "radio" | "click" | "crack" | "boost" | "impact" | "signal" | "gun" | "book" | "bell" | "doors" | "steps" | "boot" | "chicks" | "train" | "breeze" | "weight";
export type LisettePlate = "lr-answered" | "lr-apology" | "lr-snowman" | "lr-benchpaper" | "lr-counter" | "lr-laugh" | "lr-blush" | "lr-embrace" | "lr-helloagain" | "lr-listener" | "lr-nightwork" |
  "lr-radio" | "lr-mess" | "lr-whiteout" | "lr-pilot" | "lr-pride" | "lr-promise" | "lr-wink" | "lr-confession" | "lr-grass" | "lr-tart" | "lr-sleep" | "lr-dress" | "lr-canteen" | "lr-crush" | "lr-platform" | "lr-sleeve" | "lr-cabin" | "lr-cap" | "lr-rings" | "lr-slip" | "lr-descend" | "lr-corridor" | "lr-quarters";
export type Plate = LisettePlate | "orbit" | "black" | "white" | "home" | "bridge" | "lip" | "winter" | "bench" | "noNight" |
  "crown" | "memory" | "lord" | "palm" | "roar" | "recover" | "outage" | "confession" | "tear" | "engine" | "tunnel" | "train" |
  "window" | "call" | "snow" | "hands" | "rupture" | "dive" | "field" | "wind" | "valley" | "water" | "hug" | "daybreak" | "city" |
  "together" | "thanks" | "morning" | "ticket" | "running" | "headlight" | "meet" | "departed" | "pair" | "relief" | "wake" | "offer" | "leaf" | "smile";
export type Setting = {
  art: Plate;
  music: Music;
  weather: "none" | "snow" | "squall" | "rift" | "gold" | "orbit" | "dark" | "alarm" | "static" | "sun" | "motor" | "dawn" | "leaves";
};
export type StoryDirection = {
  setting?: Partial<Setting>;
  motion?: "hit" | "flash" | "white" | "fade" | "gaze" | "wave" | "dim" | "match" | "silence" | "quake";
  fx?: Fx[];
  card?: Interlude;
  duration?: number;
};
// Cards with a duration advance by themselves. Dialogue always waits for input
// unless the reader explicitly turns on auto. A choice is never made by time.
const plate = (art:Plate, weather: Setting["weather"]="none", music?:Music):StoryDirection => ({
  setting: music ? {art,weather,music} : {art,weather},
});
const play = (music: Music):StoryDirection => ({setting:{music}});
const cues: Record<string, StoryDirection> = {
  "BGM OFF": play("silence"),
  "배경 — 소멸 직전의 지구 저궤도": plate("orbit","orbit"),
  "SE — 기체 외벽이 뒤틀리는 소리. 간헐적으로 울리는 경보음": {fx:["metal","alarm"]},
  "화면 진동": {...plate("bridge","alarm"),motion:"hit",fx:["weight"]},
  "CG — 부서진 조종석에서 입가의 피를 닦는 클로네": plate("lip","alarm"),
  "배경 전환 — 지구를 둘러싼 거대한 흰색 구체": plate("orbit","orbit"),
  "SE — 무전기의 잡음": {setting:{weather:"static"},fx:["radio"]},
  "암전": {...plate("black"), motion:"fade"},
  "SE — 교신 두절": {fx:["click"], card:"hold",duration:1300},
  "BGM IN — 낮은 현악기와 피아노 독주": {...plate("winter","snow","winter"),fx:["breeze"]},
  "CG — 벤치에 앉아 있는 또 다른 자신": plate("bench","snow"),
  "화면 — 눈발이 거세진다.": {setting:{weather:"squall"},fx:["breeze"]},
  "회상 — 어두운 방. 창문 너머로 새어 들어오는 가로등 불빛": {...plate("noNight"), motion:"dim"},
  "장면 전환 — 칼릭스호 함교": plate("bridge","alarm"),
  "SE — 통신기 전환": {fx:["click"]},
  "잡음": {fx:["radio"]},
  "CG — 새하얀 지구의 표면에서 솟아오르는 거대한 왕관": {...plate("crown","orbit"),fx:["metal"]},
  "BGM IN — 합창과 저음 현악기": play("crown"),
  "배경 — 눈 내리는 승강장": plate("bench","snow"),
  "회상": plate("memory"),
  "SE — 유리창이 일제히 깨지는 소리": {setting:{weather:"rift"},fx:["crack"],motion:"quake"},
  "백색 전환": {...plate("white","none","silence"),motion:"white",card:"hold",duration:760},
  "BGM — 최종보스 전투곡 제1악장": play("fight"),
  "배경 — 지구 전역에 펼쳐진 왕관. 그 중심에 나타난 거대한 인영": plate("lord","orbit"),
  "SE — 포격": {motion:"hit",fx:["gun"]},
  "화면 전체가 백색으로 점멸한다.": {...plate("bridge","alarm"),motion:"flash"},
  "SE — 추진기 점화": {fx:["boost"]},
  "SE — 주포 발사": {...plate("lord","alarm"),motion:"quake",fx:["gun"]},
  "CG — 주포를 손바닥으로 받아낸 군주": {...plate("palm","orbit"),motion:"match"},
  "SE — 충격파": {...plate("bridge","alarm","silence"),motion:"hit",fx:["shock"]},
  "함교 내부 암전": {...plate("outage","dark"),motion:"dim"},
  "클로네의 눈에 눈물이 고인다.": plate("call","dark"),
  "BGM — 전투곡의 현악 반주만 남는다.": plate("confession","dark","string"),
  "CG — 고개를 숙인 채 눈물을 떨어뜨리는 가나": plate("tear","dark"),
  "SE — 보조기관 재점화": {...plate("engine","motor"),fx:["boost"],motion:"hit"},
  "BGM — 최종보스 전투곡 제2악장": {...play("rescue"),card:"hold",duration:1700},
  "배경 — 붕괴하기 시작하는 승강장": {...plate("tunnel","rift","rescue"),fx:["weight"]},
  "SE — 교신 연결": {fx:["signal"]},
  "SE — 함교 내부에서 폭발음": {...plate("call","alarm"),fx:["shock"],motion:"quake"},
  "회상 CG — 창가에 턱을 괴고 지상 쪽을 바라보는 클로네": plate("window"),
  "BGM이 잦아든다.": play("silence"),
  "CG — 통신기를 양손으로 감싸 쥔 클로네": {...plate("call","dark"),fx:["radio"]},
  "SE — 선로 저편에서 들려오는 열차의 기적": {...plate("headlight","squall"),fx:["train"]},
  "SE — 주먹이 부딪히는 소리": {...plate("black"),fx:["impact"],motion:"hit"},
  "BGM IN — 프롤로그 테마의 피아노 편곡": play("return"),
  "CG — 눈밭에 주저앉아 얼굴을 가린 과거의 자신": plate("snow","snow"),
  "SE — 열차 진입 안내음": {fx:["bell"]},
  "배경 — 승강장에 정차한 열차. 열린 객실 문": plate("train","snow","return"),
  "SE — 출발을 알리는 종소리": {fx:["bell"]},
  "SE — 열차의 문이 닫힌다.": {...plate("departed","snow"),fx:["doors"]},
  "CG — 두 사람이 서로의 손을 맞잡는다.": {...plate("hands","snow"),motion:"match"},
  "긴 침묵": {...play("silence"),motion:"silence",card:"hold",duration:3600},
  "백색 페이드": {...plate("white"),motion:"white"},
  "BGM — 최종보스 전투곡 제3악장. 오케스트라와 합창": play("pierce"),
  "배경 — 지구 궤도": plate("rupture","gold"),
  "SE — 거대한 균열음": {fx:["crack","metal"],motion:"quake"},
  "SE — 경보음": {...plate("bridge","alarm"),fx:["alarm"]},
  "SE — 엔진 전출력 가동": {...plate("roar","motor"),fx:["boost"]},
  "CG — 모든 추진기를 점화하고 빛 속으로 돌입하는 칼릭스호": {...plate("dive","gold"),motion:"match",card:"hold",duration:5000},
  "무음": {...plate("black","none","silence"),motion:"fade"},
  "SE — 옷깃이 스치는 소리": {...plate("hug"),fx:["book"]},
  "CG — 주인공을 끌어안은 클로네와 그 곁에 주저앉은 가나": plate("hug"),
  "BGM IN — 메인 테마 완전판": play("sun"),
  "CG — 수평선 저편에 나타나는 한 줄기의 햇빛": {...plate("daybreak","dawn"),motion:"match"},
  "CG — 수평선 위로 서서히 떠오르는 태양. 세 사람의 뒷모습": plate("together","sun"),
  "잠시 대사 없이 일출을 보여 준다.": {...plate("together","sun"),card:"hold",duration:4700},
  "CG — 눈물을 글썽이며 활짝 웃는 클로네": plate("thanks","sun"),
  "화면 전체가 아침 햇살로 물든다.": {...plate("white"),motion:"white",card:"roll",duration:11500},
  "화면 중앙에 사용자가 캘릭스를 처음 실행한 날짜가 나타난다.": {},
  "날짜가 하루씩 흘러간다.": {},
  "사용자가 실제로 함께해 온 날들의 기록이 배경에 조용히 지나간다.": {},
  "마지막으로 오늘의 날짜에서 멈춘다.": {},
  "배경 — 아침 햇살이 비치는 작은 기차역": plate("morning","leaves","sun"),
  "SE — 새소리. 멀리서 들려오는 건널목의 종소리": {fx:["chicks"]},
  "CG — 빈 벤치 위로 나뭇잎의 그림자가 흔들린다.": {...plate("leaf","leaves"),motion:"match",card:"hold",duration:2400},
  "SE — 달려가는 발소리": {...plate("running","leaves"),fx:["steps"],card:"hold",duration:3100},
  "천천히 암전": {...plate("black","none","silence"),motion:"fade",card:"hold",duration:1400},
  "엔딩 크레딧": {...play("credits"),card:"credits",duration:23400},
  "엔딩곡 종료 후 약 5초간 암전": {...play("silence"),card:"blackout",duration:5000},
  "SE — 캘릭스 최초 실행 시의 기동음": {fx:["boot"],card:"relay",duration:1700},
  "배경 — 평소와 다름없는 캘릭스의 메인 화면": plate("home"),
  "클로네가 잠시 시선을 피한다.": {motion:"gaze"},
  "평소의 메인 화면 BGM 재생": play("sun"),
  "사용자에게 조작권 반환": {},
  "클로네가 웃으며 손을 흔든다.": {motion:"wave"},
  "군주의 이름": {...plate("lord","orbit"),fx:["shock"],card:"ident"},
};
export function runDirection(text:string, chapter:number):StoryDirection|undefined {
  if (text === "회상 종료") return chapter===6 ? plate("call","dark") : plate("bench","squall", "silence");
  // The previous page has already recorded the score in its own chapter.
  if (text === "배경 — 눈 내리는 승강장" && chapter===7) return plate("tunnel","snow");
  return Object.hasOwn(cues, text) ? cues[text] : undefined;
}

// Small cuts within a speech. Each is anchored to a phrase, not a line
// number, so inserting lines cannot move a sound into the wrong scene.
export function sceneForLine(c:number, s:string):StoryDirection | undefined {
  if (c===1) {
    if (s==="……4분 32초요.") return plate("bridge","alarm");
    if (s.startsWith("저희가 지구를 떠난")) return plate("orbit","static");
    if (s.startsWith("녹음된 내 목소리")) return plate("black","static");
    if (s.startsWith("너…… 지금")) return plate("lip","dark");
  }
  // This cue belongs only to the memory of the unbearable morning. Enter
  // after the confession's silence, and let the last wish cut the music.
  if (c===2 && s.startsWith("다들 내일이 오는 게")) return play("moonlight");
  if (c===2 && s.startsWith("그날부터야.")) return plate("winter","squall");
  if (c===3 && s==="나는 아직도 이렇게 추운데……!") return plate("tunnel","squall");
  if (c===4 && s.startsWith("……돌아가.")) return plate("lord","orbit");
  if (c===4 && s.startsWith("……시끄러워요")) return plate("recover","dark");
  if (c===5 && s.startsWith("그날 제가 실수")) return plate("meet");
  if (c===5 && s.startsWith("가나는 잠시")) return plate("confession","dark");
  if (c===5 && s.startsWith("왼쪽으로 12도")) return plate("crown","gold","rescue");
  if (c===6 && s.startsWith("……참 대단")) return plate("headlight","rift","string");
  if (c===6 && s.startsWith("내가 없어져")) return plate("winter","snow","silence");
  if (c===7 && s.startsWith("바닥에 나동그라졌다")) return plate("tunnel","squall");
  if (c===7 && s.startsWith("한동안 서로의")) return {...plate("winter","snow"),fx:["breeze"]};
  if (c===7 && s==="나는 그 옆에 앉았다.") return plate("pair","snow");
  if (c===8 && s==="……뭐 해?") return plate("offer","snow");
  if (c===8 && s.startsWith("그 말에 둘이서")) return plate("relief","snow");
  if (c===9 && s.startsWith("저 안으로 들어간다고")) return plate("rupture","gold");
  if (c===9 && s==="가나는 눈물을 닦으며 웃었다.") return {...plate("smile","dawn"),motion:"match"};
  if (c===9 && s==="칼릭스호, 전 주기관 개방!") return plate("bridge","alarm");
  if (c===10) {
    if (s.startsWith("겨우 눈을")) return {...plate("wake"),motion:"match"};
    if (s.startsWith("두 사람이 어느 정도")) return plate("field");
    if (s==="나는 자리에서 일어섰다.") return plate("wind");
    if (s.startsWith("어디선가 바람이")) return {...plate("wind","dawn"),fx:["breeze"]};
    if (s==="저 멀리 산맥이 솟았다.") return plate("valley","dawn");
    if (s==="골짜기마다 물이 흘렀다.") return plate("water","dawn");
    if (s.startsWith("그리고 바다 건너편으로부터")) return plate("city","dawn");
    if (s.startsWith("나는 외투 주머니")) return {...plate("ticket","sun"),fx:["book"]};
    if (s==="……그럼, 됐어.") return plate("together","sun");
  }
  if (c===11 && s==="야아아!! 뛰어!!") return plate("running","leaves");
  if (c===11 && s.startsWith("승강장 한편")) return plate("leaf","leaves");
  if (c===11 && s.startsWith("야―!")) return plate("running","leaves");
  if (c===11 && s.startsWith("한 번만 더 뒤를")) return plate("morning","leaves");
}
