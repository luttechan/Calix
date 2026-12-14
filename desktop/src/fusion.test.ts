import {afterEach,expect,it} from "vitest";
import {tile} from "./CraftArt";
import {sets,consumed,fillPatterns} from "./fusionText";
import {setLanguage,t} from "./i18n";

afterEach(()=>setLanguage("ko"));
it("keeps the chosen pattern first without exceeding stock",()=>{
  const pool=[{id:"ink"},{id:"fish"},{id:"clock"}], stock={ink:1,fish:4,clock:1};
  const tray=fillPatterns(pool,stock,["clock"]);
  expect(tray).toEqual(["clock","fish","fish"]);
  expect(consumed(tray,"fish")).toBe(2);
  expect(fillPatterns(pool,{ink:1,clock:1},[])).toEqual(["ink","clock"]);
  expect(stock.fish).toBe(4);
});
it("draws 56 independent tiles with contained pixel runs",()=>{
  const sprites=Object.keys(sets).flatMap(k=>["desk","floor","rug","wall"].map(s=>"craft-"+k+"-"+s));
  sprites.push("seedling","tiny-aquarium","peach-rug","record-player","ribbon-lamp","cocoa-stove","paper-clock","cocoa-shelf");
  sprites.push(...["gear-carrot","gear-can","gear-baton","gear-pass","gear-frog","gear-boots","gear-rod","gear-boat","gear-quill","gear-diary","gear-wheel","gear-compass"]);
  const unique=new Set();
  for(const id of sprites){
    const shapes=tile(id)!;
    expect(shapes.length).toBeGreaterThanOrEqual(5);
    for(const [color,d] of shapes){
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      for(const [,x,y,width] of d.matchAll(/M(\d+) (\d+)h(\d+)/g)){
        if(+x + +width >40 || +y>=40) throw new Error(id);
      }
    }
    unique.add(JSON.stringify(shapes));
  }
  expect(unique.size).toBe(56);
  expect(tile("missing")).toBeUndefined();
});
it("localizes every set and action",()=>{
  for(const lang of ["en","ja","zh-Hans","zh-Hant"]){
    setLanguage(lang);
    for(const label of ["합성 공방","합성하기","도안 파괴","승급","세트 미리보기",...Object.values(sets).map(([name])=>name)])
      expect(t(label)).not.toMatch(/[가-힣]/);
    for (const label of ["강등","유지","등급 유지","같은 조합","별사탕 보장","다음 상자에서 확정",
      "현재 지역에서 획득 불가","수집품 보장","남은 수집품이 있을 때 1P만 연속 {0}회 나오면 다음 상자에서 새 수집품을 받습니다.","상자를 최대 {0}개 더 열면 새 수집품 획득","다음 상자에서 새 수집품 확정","수집품 대신 상자당 1P","남은 등급의 기본 확률에 따라 추첨합니다.","모두 열기","{0}개 열기",
      "고양이 네온 사인", "체리 턴테이블", "냥발 주크박스", "피아노 건반 러그", "산호 극장 간판", "진주 조개 보석함", "해파리 관람석", "밤바다 가오리 러그", "옥토끼 보름달", "별가루 절구", "구름 수차 방앗간", "초승달 떡살 러그", "당근 모종삽", "토끼 물뿌리개", "야광 응원봉", "막차 승차권", "청개구리 우산", "노란 장화 키링", "달을 낚는 낚싯대", "연꽃 종이배", "청금석 깃펜", "리본 독서록", "저녁놀 바람개비", "일출 나침반"])
      expect(t(label,[10])).not.toMatch(/[가-힣]|\{0\}/);
  }
});
