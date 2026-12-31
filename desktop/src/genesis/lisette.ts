import raw from "./Lisette.ko.md?raw";
import { lisetteNames, lisetteSections } from "./chapters";
import type { Line, Interlude, Speaker } from "./script";
import type { Music, Fx, Plate, Setting, StoryDirection } from "./stageDirections";

// Expression numbers follow each speaker's dialogue, not global line numbers.
// Lisette 0–8 correspond to the model sheet. 9–H are the second sheet:
// listen, command, shock, regret, affection, wink, rage, weep, relief.
const performances:Record<number, Partial<Record<"리제트"|"클로네",string>>> = {
  1: { 리제트: "8003 0090 1228 9556 3503 6C48 1D82 34CC 88D1 3933 3D89 8CDD 8080 8DCG" },
  2: { 리제트: "8803 4656 539C 6554 98CC C8C4 565C D08C C44D 4", 클로네: "4400 6666 1470 0124 0446 6101 221" },
  3: { 리제트: "AACC F6FC BBCC 77G", 클로네: "2211 1112 21" },
  4: { 리제트: "9993 1C93 9C38 1802 05CC 774C C934 8D93 0454 5034 950D 0DCC 803B CD9A 81" },
  5: { 리제트: "9C9C CC7C CC77 GGFB ABCF FB", 클로네: "3012 3233 1" },
  7: { 리제트: "AA6B 93C6 FF65 6CCC 9AAA A008", 클로네: "3213 3047 0211 2225 5312 1" },
  8: { 리제트: "AA90 380D 089A A99A 6AAA A600 6C35 3B08 3BHH HH7G 7H", 클로네: "1122 0210 4110 1021 2121 1127 6667 0444 4441 444" },
  9: { 리제트: "B33D D3B3 B446 3444 3444 4D", 클로네: "3146" },
  10: { 리제트: "488D 4D9D C7HG G77B GGFF G" },
  11: { 리제트: "C99A C99C 88CC 999C CFF7 G777 CC7G 7G7G 77G", 클로네: "3400 0111 3112 1222 1111 2233 55" },
  12: { 리제트: "BC6F FFFB C89D CD8D 88DC DCCD 88E7 EH", 클로네: "5553 3155 5" },
  13: { 리제트: "D88D 889D DD89 DDD8 D8DC HHDH 7CC7 G7BB B3BH HHHD 7H3A 6F7", 클로네: "55" },
  15: { 리제트: "9393 3308 3983 38A1 3483 3698 8", 클로네: "3225 5555 3113 3445 5" },
  16: { 리제트: "1303 3380 3550 1111 13BB HC7C G77G 77", 클로네: "0137 3307 7743 0411 335" },
  17: { 리제트: "1082 1938 1945 6540 1655 883B CD83 B364 54DD 3C8D 3111 11A3 3391 1DD4 3643 33CD 80AD 4611", 클로네: "1211 7371 6445 5544 0444" },
};
type Beat=StoryDirection & {caption?:string};
const plate=(art:Plate, weather:Setting["weather"]="none", music?:Music):Beat=>({
  setting:music?{art,weather,music}:{art,weather},
});
const song=(music:Music):Beat=>({setting:{music}});
const sound=(...fx:Fx[]):Beat=>({fx});
const title=(caption:string):Beat=>({caption,card:"subtitle",duration:2350});
const day=(caption:string,art:Plate):Beat=>({
  ...plate(art,art==="winter"||art==="bench"?"snow":"none"),...title(caption),motion:"fade",
});
const credit=(art:Plate,part:number):Beat=>({
  ...plate(art),card:"still",duration:4400,caption:String(part),
});
const beats:Record<string,Beat>={
  "BGM OFF":song("silence"),
  "배경 — 캘릭스호 제2통신실":plate("lr-radio"),
  "함내 표준시 23시 58분":title("함내 표준시 23시 58분"),
  "SE — 종이봉투를 뒤적이는 소리":sound("book"),
  "침묵":{card:"hold",duration:1050},
  "SE — 교신 종료":{...plate("lr-cabin"),fx:["click"]},
  "통신 기록창":sound("boot"),
  "배경 — 선내 식당. 귀환 작전 개시 3시간 전":{...plate("lr-mess","none","sun"),caption:"선내 식당　귀환 작전 개시 3시간 전"},
  "리제트의 표정 정지":{motion:"gaze",card:"hold",duration:800},
  "장면 전환 — 식당 앞 복도":{...plate("lr-corridor"),motion:"fade"},
  "SE — 멀어지는 발소리":sound("steps"),
  "BGM — 섭정 전투곡 종결부":song("fight"),
  "배경 — 지구 저궤도. 붕괴하는 섭정의 성역":plate("orbit","alarm"),
  "SE — 주포 발사":sound("gun"),
  "백색 점멸":{setting:{art:"rupture"},motion:"flash"},
  "섭정의 시선이 리제트를 향한다.":{motion:"gaze"},
  "SE — 보조포 발사":{fx:["gun"],motion:"hit"},
  "SE — 긴급 수신음":{fx:["signal"],setting:{weather:"static"}},
  "CG — 통신기 앞에서 새하얗게 질린 리제트":plate("lr-whiteout"),
  "SE — 통신 강제 종료":{fx:["click"],motion:"dim",setting:{art:"black",weather:"none"}},
  "배경 — 제2통신실. 출항 첫날":{...plate("lr-radio","none","winter"),caption:"제2통신실　출항 첫날"},
  "회상":{motion:"fade"},
  "잡음":sound("radio"),
  "회상 전환 — 출항 7일째":day("출항 7일째","winter"),
  "회상 전환 — 출항 32일째":day("출항 32일째","lr-radio"),
  "회상 전환 — 출항 91일째":day("출항 91일째","lr-sleep"),
  "회상 전환 — 출항 173일째":day("출항 173일째","winter"),
  "회상 전환 — 출항 286일째":day("출항 286일째","lr-radio"),
  "회상 전환 — 출항 401일째":day("출항 401일째","bench"),
  "회상 종료":{motion:"fade"},
  "배경 — 캘릭스호 함교":plate("lip","orbit"),
  "SE — 선체 전체를 뒤흔드는 굉음":{fx:["metal","impact"],motion:"quake"},
  "CG — 지구를 감싼 장막 위로 솟아오르는 거대한 왕관":plate("crown","dark","crown"),
  "백색 섬광":{motion:"flash",setting:{art:"black",weather:"none"}},
  "배경 — 영원히 밤이 계속되는 기차역":plate("winter","snow","winter"),
  "SE — 피탄. 경보음":{motion:"hit",fx:["alarm","impact"],setting:{weather:"alarm",music:"fight"}},
  "CG — 함교를 둘러싼 수백 개의 광륜":plate("lr-rings","gold"),
  "BGM IN — 리제트 테마의 오케스트라 편곡":song("rescue"),
  "CG — 주조종석에 앉는 리제트":plate("lr-pilot","gold"),
  "SE — 엔진음 소멸":{fx:["weight"],motion:"dim",setting:{art:"engine",weather:"orbit"}},
  "화면 — 항로 예측창을 전부 닫는 리제트":{...plate("lr-pilot","none"),fx:["click"]},
  "SE — 점점 가까워지는 광륜":{...plate("lr-rings","gold"),fx:["weight"]},
  "화면 진동":{motion:"quake"},
  "SE — 추진기 순간 점화":{fx:["boost"],motion:"flash"},
  "CG — 광륜 안쪽의 회전 방향을 따라 미끄러져 들어가는 캘릭스호":plate("lr-slip","gold"),
  "SE — 선체 상부가 뜯겨 나가는 소리":{motion:"hit",fx:["metal","crack"]},
  "광륜 하나가 다른 광륜과 충돌한다.":{motion:"flash",fx:["impact"]},
  "연쇄 붕괴":{setting:{art:"rupture",weather:"rift"},fx:["crack"],motion:"quake"},
  "SE — 마지막 광륜 돌파":{fx:["boost"],motion:"flash"},
  "BGM 절정":song("pierce"),
  "CG — 붕괴하는 천구를 등지고 지구에 접근하는 캘릭스호":plate("lr-descend","gold","pierce"),
  "BGM이 잔잔해진다.":song("string"),
  "CG — 두 눈을 동그랗게 뜬 리제트. 뒤에서 웃으며 끌어안는 클로네":{...plate("lr-pride"),motion:"fade"},
  "SE — 정기교신 호출음":{fx:["signal"],motion:"gaze",card:"hold",duration:1700},
  "화면 — 통신기에 처음으로 연결되는 영상":{fx:["boot","radio"],motion:"fade"},
  "CG — 눈 덮인 승강장에서 낡은 목도리를 두른 주인공":plate("bench","snow"),
  "리제트의 얼굴이 천천히 붉어진다.":{...plate("lr-blush"),motion:"gaze"},
  "배경 — 승강장":plate("pair","snow"),
  "CG — 함교의 불빛 아래, 두 손을 가지런히 모아 쥔 리제트":plate("lr-apology","none","string"),
  "SE — 경보음":{...plate("call","alarm","fight"),fx:["alarm"]},
  "화면 — 수없이 많은 모의 귀환 결과":{...plate("engine","static"),fx:["boot"]},
  "화면 — 모의실험의 마지막 조건":{...plate("lr-whiteout","none","moonlight"),fx:["click"]},
  "SE — 귀환 작전 개시 준비":{fx:["boot","signal"]},
  "CG — 눈물범벅인 얼굴로 장난스럽게 윙크하는 리제트":plate("lr-wink"),
  "BGM — 리제트의 테마. 피아노 독주":song("string"),
  "장면 전환":{...plate("winter","snow"),motion:"match"},
  "CG — 리제트의 동공이 크게 흔들린다.":{setting:{art:"lr-answered"},motion:"gaze"},
  "리제트는 두 손으로 입을 가린다.":plate("lr-confession"),
  "SE — 귀환 실행":{fx:["boost","bell"]},
  "백색 전환":{...plate("white","none","silence"),motion:"white",card:"hold",duration:2100},
  "SE — 멀리서 들려오는 열차의 기적":{...plate("headlight","snow"),fx:["train"]},
  "CG — 두 사람이 손을 맞잡는다.":plate("hands","snow"),
  "백색 페이드":{...plate("white","none","silence"),motion:"white",card:"hold",duration:1800},
  "BGM — 메인 테마 오케스트라 완전판":{...plate("black","none","return"),card:"genesis",duration:4300},
  "배경 — 아침 햇살이 비치는 들판":plate("daybreak","dawn","return"),
  "CG — 풀밭 위에서 눈을 뜬 리제트":{...plate("lr-grass","sun"),fx:["breeze"]},
  "배경 — 귀환 후 사흘째. 공사 사택":{...plate("lr-quarters","none","sun"),caption:"귀환 후 사흘째　공사 사택"},
  "CG — 식탁에 엎드려 우는 리제트와 그 곁으로 다가가는 클로네":{...plate("lr-tart","none","moonlight"),motion:"fade"},
  "엔딩 크레딧":{...plate("black","none","credits"),card:"fin",duration:3900},
  "배경 CG — 비어 있는 제2통신실":credit("lr-cabin",0),
  "배경 CG — 열세 번째 항법 훈련을 마치고 책상에서 잠든 리제트":credit("lr-sleep",1),
  "배경 CG — 흰 원피스를 몸에 대어 보며 거울 앞에서 웃는 리제트":credit("lr-dress",2),
  "배경 CG — 아무도 앉지 못한 승강장의 벤치":credit("lr-benchpaper",3),
  "배경 CG — 눈이 녹아내린 선로 옆에 떨어져 있는 노란색 병뚜껑":credit("lr-cap",4),
  "엔딩곡 종료":song("silence"),
  "암전 12초":{...plate("black"),card:"blackout",duration:12000},
  "배경 — 지상. 우주개척공사 본부 구내식당":plate("lr-counter","sun","sun"),
  "창세로부터 28일 후":title("창세로부터 28일 후"),
  "SE — 결제 완료":sound("click"),
  "배경 — 구내식당 창가":plate("lr-laugh","sun"),
  "BGM 정지":song("silence"),
  "BGM IN — 리제트 테마의 어쿠스틱 편곡":song("sun"),
  "CG — 햇살 아래 눈을 동그랗게 뜬 리제트":{...plate("lr-canteen","dawn"),motion:"gaze"},
  "장면 전환 — 사택 복도":plate("lr-quarters"),
  "CG — 얼굴을 붉힌 채 발을 동동 구르는 리제트":plate("lr-crush"),
  "마지막 이벤트 CG":{...plate("lr-platform","leaves","return"),fx:["breeze"],motion:"fade"},
  "CG — 새빨개진 얼굴로 주인공의 소매를 붙드는 리제트":{...plate("lr-sleeve","sun"),motion:"gaze"},
  "천천히 백색 페이드":{...plate("white","none","silence"),card:"hold",duration:2000,motion:"white"},
};

// Chapters are individually replayable. Their sound and plate cannot depend
// on having watched the previous scene.
const initial:Record<number,Beat>={
  1:plate("black"), 2:plate("lr-mess"), 3:plate("orbit"), 4:plate("lr-radio"),
  5:plate("lip","orbit","winter"), 6:plate("winter","snow","winter"),
  7:plate("lr-rings","alarm","fight"), 8:plate("lr-pilot","gold","rescue"),
  9:plate("lr-pride","none","string"), 10:plate("winter","snow","winter"),
  11:plate("call","alarm","fight"), 12:plate("pair","snow","moonlight"),
  13:plate("lr-wink","none","string"), 14:plate("winter","snow","winter"),
  15:plate("daybreak","dawn","return"), 16:plate("lr-quarters","none","sun"),
  17:plate("black"),
};

const inserts:Record<string,Beat>={
  "한쪽에는 눈이 쌓이지 않도록 신문지가 깔려 있었다.":plate("lr-benchpaper","snow"),
  "녀석이 당황하며 신문지 위에 손을 올렸다.":plate("bench","snow"),
  "별로 크지도 않은 눈사람이 하나 있었다.":plate("lr-snowman","snow"),
  "벤치 한쪽에 깔아 놓은 신문지를 발견하고는 고개를 갸웃했다.":plate("lr-benchpaper","snow"),
  "선로 건너편의 작은 눈사람을 발견하고는 피식 웃었다.":plate("lr-snowman","snow"),
  "녀석은 눈사람을 한참 바라보았다.":plate("pair","snow"),
  "녀석이 천천히 내 손을 잡았다.":plate("relief","snow"),
  "리제트는 헤드셋을 벗었다.":plate("lr-listener"),
  "리제트가 입꼬리를 올렸다.":plate("lr-laugh","sun"),
  "리제트가 신발도 벗지 않은 채 거실로 뛰어 들어왔다.":plate("lr-crush"),
  "클로네가 리제트를 와락 끌어안았다.":plate("lr-embrace"),
  "황급히 자리에서 일어섰다.":plate("lr-helloagain","leaves"),
};
const names:readonly Speaker[]=["클로네","리제트","나","{PLAYER_NAME}","???","섭정","직원"];
export function compileLisette(source:string){
  const parts=source.split(/\r?\n/).map(s=>s.trim()).filter(s=>s && s!=="---");
  const chapters:Line[][]=lisetteNames.map(()=>[]);
  let chapter=0, speaker:Speaker="", choosing=false, cue:StoryDirection[]=[];
  let setting:Setting={art:"black",weather:"none",music:"silence"};
  let count={"클로네":0,"리제트":0};
  const options:string[]=[], missing:string[]=[];
  const prologue=parts.find(s=>s.startsWith("*― "))?.slice(3,-1);
  const subtitle=parts.find(s=>s.startsWith("*부디"))?.slice(1,-1);
  let clock:string|undefined;
  function line(text:string,card?:Interlude,duration?:number,caption?:string){
    const page=chapters[chapter];
    let expression:number|undefined;
    if(speaker==="리제트"||speaker==="클로네"){
      const code=performances[chapter]?.[speaker]?.replaceAll(" ","")[count[speaker]++];
      if(!code)missing.push(chapter+":"+speaker+" "+text);
      else expression=parseInt(code,18);
    }
    page.push({...setting,route:"lisette",chapter,ordinal:page.length,speaker,text,
      card,duration,caption:caption??clock,expression,cue});
    cue=[];speaker="";
  }
  function direct(beat:Beat){
    const {setting:change,fx,motion,card,duration,caption}=beat;
    if(change)setting={...setting,...change};
    if(motion||fx)cue.push({motion,fx});
    if(card)line("",card,duration,caption);
    else if(caption)line("","subtitle",2350,caption);
  }
  function checkCount(){
    for(const name of ["클로네","리제트"] as const){
      if((performances[chapter]?.[name]?.replaceAll(" ","").length??0)!==count[name])
        missing.push(chapter+":"+name+" "+count[name]);
    }
  }
  for(let i=0;i<parts.length;i++){
    const part=parts[i];
    const heading=/^### (\d+)\. (.+)/.exec(part);
    if(heading||part==="### Epilogue"){
      checkCount();
      chapter=heading?Number(heading[1]):17;
      if(!chapters[chapter])throw new Error("알 수 없는 장 "+chapter);
      if(heading && heading[2]!==lisetteNames[chapter])missing.push(part);
      count={"리제트":0,"클로네":0};
      cue=[];clock=undefined;
      setting={art:"black",weather:"none",music:"silence",...initial[chapter].setting};
      if(chapter===1)line(subtitle??"","opening",4800,prologue);
      if(chapter===17)line("제430차 교신","subtitle",3000,"EPILOGUE");
      continue;
    }
    if(!chapter)continue;
    if(part.startsWith("〔")&&part.endsWith("〕")){
      const key=part.slice(1,-1);
      if(key==="선택지"){choosing=true;direct(plate("train","snow"));continue;}
      if(key==="잠시 후"&&choosing)continue;
      if(key==="회상"){
        if(chapter===8)direct({...plate("memory"),motion:"fade"});
        else if(chapter===13)direct({...plate("lr-nightwork"),motion:"fade"});
        else direct(beats[key]);
        continue;
      }
      if(key==="회상 종료"){
        if(chapter===8)direct({...plate("engine","orbit"),motion:"fade"});
        else if(chapter===13)direct({...plate("lr-apology"),motion:"fade"});
        else direct(beats[key]);
        continue;
      }
      if(key==="SE — 귀환 실행")clock=undefined;
      if(!Object.hasOwn(beats,key))missing.push(key);
      else direct(beats[key]);
      continue;
    }
    if(choosing){
      options.push(part.replace(/^\*\*▶ |\*\*$/g,""));
      if(part.startsWith("**▶")){line("","reach");choosing=false;}
      continue;
    }
    if(part.startsWith(">")){
      const rows=[part];
      while(parts[i+1]?.startsWith(">"))rows.push(parts[++i]);
      const notice=rows.map(row=>row.slice(1).trim().replaceAll("**",""));
      const remaining=notice.at(-1);
      if(remaining&&/^00:\d\d:\d\d$/.test(remaining)){
        clock=remaining;
        if(notice.length===1){cue.push({fx:["click"]});continue;}
      }
      line(notice.join("\n"),"dispatch");
      continue;
    }
    if(part==="# FINAL BATTLE"){
      line(parts[i+3]?.replaceAll("*","")??"","ident",5400);
      i+=3;continue;
    }
    if(part==="### TRUE END"){
      line(parts[i+1]?.slice(2,-2)??"","true-end",undefined,parts[i+2]?.slice(1,-1));
      i+=2;continue;
    }
    if(part.startsWith("#"))continue;
    if(part.startsWith("**")){
      const name=part.slice(2,-2);
      speaker=names.find(n=>n===name)??"";
      if(!speaker)missing.push(part);
      continue;
    }
    if(Object.hasOwn(inserts,part))direct(inserts[part]);
    const spoken=part.startsWith("「")&&part.endsWith("」");
    if(spoken!==Boolean(speaker))missing.push(part);
    line(spoken?part.slice(1,-1):part);
  }
  checkCount();
  return {chapters,options,missing};
}
export const lisetteBook=compileLisette(raw);
export const lisetteScripts=lisetteSections.map(group=>group.flatMap(ch=>lisetteBook.chapters[ch]));
