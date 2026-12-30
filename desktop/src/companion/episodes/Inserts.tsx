import { useEffect, useState, type ReactNode } from "react";
import { AlarmClock, ArrowLeft, ArrowRight, BookOpen, Bus, CalendarDays, Check, Aperture, ZapOff, ChevronRight, Coffee, FileImage, FileSpreadsheet, FileText, Film, FolderOpen, GraduationCap, Headphones, Languages, MapPin, Mic, Phone, Plus, Radio, Send, Star, Sun, Video } from "lucide-react";
import { OrchardAssistant, cloneAssistant, preloadCast, releaseCast, type AssistantFrames } from "../../OrchardAssistant";
import { Face } from "../Buddy";
import { residents } from "../policy";
import icon from "../../../../asset/icons/companion.svg";
import type { Beat, Route } from "./book";
import { InsetImage, StudyTable } from "./Plates";

type Controls = { next:()=>void; back:()=>void };
type Props = Controls & { step:Beat; route:Route; unlocked:boolean };
const logo = "/assets/icons/calix.svg";

function Window({children,label,side="left",className=""}:{
  children:ReactNode; label:string; side?:"left"|"center"|"right"; className?:string;
}) {
  return <section className={"ep-inset "+className} data-side={side} aria-label={label}>
    <div className="ep-bar"><img src={logo} alt="Calix"/>{label}<span aria-hidden><i/><i/><i/></span></div>
    <div className="ep-content">{children}</div>
  </section>;
}

function Confirm({next,back,yes="예",no="아니요"}:Controls&{yes?:string;no?:string}) {
  return <div className="ep-actions">
    <button type="button" onClick={back}>{no}</button>
    <button type="button" className="ep-highlight" onClick={next}><Check/>{yes}</button>
  </div>;
}

function Follow() {
  const [art,setArt] = useState<AssistantFrames>();
  useEffect(()=>{
    let live=true;
    void preloadCast("clone").then(frames=>{if(live)setArt(frames);}).catch(()=>{});
    return ()=>{live=false;releaseCast();};
  },[]);
  return <div className="ep-follow">{art ? <OrchardAssistant skin={cloneAssistant} artwork={art}/> : <Face actor="clone"/>}</div>;
}

const names = { clone:["클로네 로랑","조종 · 항법"], lisette:["리제트 로셰","항법 보조 · 통신"], gana:["가나","개인 학습 지원"] };

function Welcome({step:{line:n},unlocked,next,back}:Props) {
  const [pick,setPick] = useState<keyof typeof names>("clone");
  const hero = n>=55;
  return <Window label="Calix Companion" side="center" className="ep-welcome">
    {!hero ? <>
      <h3>환영합니다!</h3>
      <p>앞으로의 학습을 함께할 Companion을 선택해 주세요.</p>
      <div className="ep-crew">
        {residents(unlocked).map(id=><button type="button" key={id} aria-pressed={pick===id} onClick={()=>{
          if (id==="clone") next();
          setPick(id);
        }}><Face actor={id}/><strong>{names[id][0]}</strong><small>{names[id][1]}</small></button>)}
      </div>
    </> : <div className="ep-first"><InsetImage art="c-first"/>
      <div><small>Cloné Laurent</small><h3>클로네 로랑</h3><p>캘릭스호 조종사</p>
      <div className="ep-actions"><button type="button" onClick={back}><ArrowLeft/>뒤로</button>
        <button type="button" className="ep-highlight" onClick={next}>{n===55?"자세히":"계속"}<ChevronRight/></button></div></div>
    </div>}
  </Window>;
}

function Plan({n}:{n:number}) {
  if (n>=1226 && n<1406) return <Window label="시청 목록" className="ep-sheet">
    <h3><Film/> 이번 분기</h3>
    <div className="ep-week">{["월","화","수","목","금","토"].map((d,i)=><div key={d}>{d}
      <strong>{[2,1,0,3,2,3][i]}</strong></div>)}</div>
    {n>=1242 && <p>11편{n>=1258 && <> × 24분</>}{n>=1260 && <b> · 4시간 24분</b>}</p>}
  </Window>;
  return <Window label="이번 학기" className="ep-sheet" side={n>=1908?"right":"left"}>
    <h3><CalendarDays/> 시간표</h3>
    <div className="ep-plan">
      <span><Sun/> 06:30 <b>운동 · 30분</b></span>
      <span><Languages/> 아침 <b>단어 50개 · 30분</b></span>
      <span><GraduationCap/> 전공 <b>강의</b></span>
      {n>=1178 && <span><Coffee/> 토요일 <b>14:00~17:00　자유 시간</b></span>}
      {n>=1406 && n<1990 && <span><Film/> 애니메이션 <b>11편</b></span>}
    </div>
  </Window>;
}

function Camera({n,next}:{n:number;next:()=>void}) {
  const framed=n>=1990;
  return <div className="ep-camera" aria-label="시간표 촬영" role="group" data-framed={framed}>
    <aside aria-hidden><ZapOff/><Aperture/></aside>
    <div className="ep-photo">
      <div className="ep-sheet-wall"><InsetImage art="c-wall"/>
        <StudyTable/>
      </div>
      <div className="ep-viewfinder" data-shutter={n===1996}/>
      <b>{framed?"1.5":"1"}×</b>
    </div>
    <span>{n===1994 ? <button type="button" aria-label="사진 찍기" onClick={next}/> : <i/>}</span>
  </div>;
}

function Signal({n}:{n:number}) {
  return <div className="ep-radio">
    <Radio/><span>CALIX <b>{n<1608?"수신 대기":n<1686?"교신 중":"교신 종료"}</b></span>
    {n>=1640 && n<1662 ?
      <div className="ep-signal">{[1,2,3].map(i=>
        <span key={i} data-on={n>=(i===3?1658:1642)}>0{i}</span>)}</div> :
      <div className="ep-wave" aria-hidden>{[4,7,14,22,13,7,3,14,27,18,9,12,6,4].map((height,i)=><i key={i} style={{height,animationDelay:(i*-.12)+"s"}}/>)}</div>}
  </div>;
}

function Files({n}:{n:number}) {
  return <div className="ep-files" data-stored={n>=17} aria-label="파일 정리" role="img">
    <div aria-hidden><FileImage/><FileText/><FileSpreadsheet/></div><FolderOpen/>
    <strong>{n>=17?"지난 학기":"새 폴더"}</strong>
  </div>;
}

function CloneScreen(props:Props) {
  const {step:{line:n},next,back}=props;
  if(n===15||n===17)return <Files n={n}/>;
  if(n===27)return <Window label="Calix" className="ep-setup" side="center">
    <img src={logo} alt=""/><h3>설치가 완료되었습니다.</h3>
    <span><Check/> Calix 실행</span><button type="button" className="ep-highlight" onClick={next}>마침</button>
  </Window>;
  if(n>=45 && n<67)return <Welcome {...props}/>;
  if(n===227)return <Window label="Calix Companion" side="center"><h3>클로네 로랑과 함께하시겠습니까?</h3><Confirm next={next} back={back}/></Window>;
  if(n>=340 && n<358)return <Window label="Calix Companion">
    <Follow/><button type="button" className="ep-return" onClick={back}><ArrowLeft/>뒤로 가기</button>
  </Window>;
  if(n>=418 && n<=420)return <div className="ep-desktop"><img src={logo} alt=""/>Calix</div>;
  if(n>=434 && n<446)return <Window label="달력" side="right">
    <h3><CalendarDays/> 3월</h3>
    <div className="ep-month">{[..."일월화수목금토",...Array.from({length:6},()=>" "),...Array.from({length:31},(_,i)=>i+1)].map((day,i)=>
      <span key={i} className={day===2?"ep-selected":""}>{day}</span>)}</div>
  </Window>;
  if(n===446)return <button type="button" className="ep-orchard" onClick={next}><img src={icon} alt=""/>별빛 과수원<ChevronRight/></button>;
  if(n>=526 && n<=552)return <Window label="이번 학기">
    <div className="ep-tabs"><b data-active={n<540}>시간표</b><b data-active={n>=540}>강의 계획서</b></div>
    <div className="ep-course"><GraduationCap/><b>{n<540?"주간 수업":"수업 내용"}</b><ArrowRight/></div>
    <div className="ep-blocks" aria-hidden>{Array.from({length:20},(_,i)=><i key={i}/>)}</div>
  </Window>;
  if(n>=858 && n<866)return <div className="ep-paper">컵은 그날그날 씻어 주세요.<br/>부탁입니다.<small>— 리제트</small></div>;
  if(n>=908 && n<=924)return <div className="ep-swatches"><span>전공</span><span>외국어</span></div>;
  if((n>=950&&n<=982)||(n>=1178&&n<=1198)||(n>=1226&&n<=1264)||(n>=1938&&n<1956)||(n>=2490&&n<=2494))return <Plan n={n}/>;
  if(n>=1594 && n<1692)return <Signal n={n}/>;
  if(n>=1984 && n<2000)return <Camera n={n} next={next}/>;
  if(n===2002 || (n>=2040 && n<2046))return <div className="ep-typing" aria-label="입력 중" role="status" data-hover={n===2042}>
    <i/><i/><i/>
  </div>;
  if(n===2004||n===2046||n===2078||n===2684)return <div className="ep-toast"><Send/>{n===2046?"전송 완료":"새 메시지"}</div>;
  if(n>=2308 && n<=2312)return <div className="ep-kana" lang="ja">ぬ{n===2312&&<i aria-label="리본">୨୧</i>}</div>;
  if(n>=2408 && n<2466)return <Window label="일본어 단어" className="ep-flip">
    <div className="ep-counter">10 / 10 <span>{n>=2446?"10":"9"}개 정답</span></div>
    <strong>{n>=2434?"약속":"?"}</strong>
    {(n===2434 || n===2442) && <button type="button" onClick={next} className="ep-highlight">{n===2434?"대답하기":"정답 확인"}</button>}
    {n>=2444 && <b lang="ja">約束　やくそく</b>}
    {n>=2446 && <p><Check/> 10개 전부 정답!</p>}
  </Window>;
  if((n>=2594 && n<2602)||(n>=2620 && n<2628))return <Window label="Calix Companion">
    <h3>클로네 로랑</h3><div className="ep-plan"><span><GraduationCap/>담당 기간<b>{n>=2598?"졸업 시까지":"…"}</b></span></div>
  </Window>;
  if(n>=2804 && n<2820)return n===2804 ? <button type="button" className="ep-zoom" onClick={next}><Plus/>시간표 확대</button> :
    <div className="ep-paper ep-last-note"><strong>3월 2일　첫날 ☆</strong>
      {n>2806 && <><br/>단어 10개 전부 정답!<br/>18:41 종료<small>내일부터는 조금 더 일찍 보내 줄 것.</small></>}
    </div>;
  if(n>=2850 && n<2860)return <Window label="계산기" className="ep-calculator" side="center">
    <p>{n>=2852?"50 × 365":""}</p><strong>{n>=2854?"18,250":n>=2852?"365":"0"}</strong>
    <div className="ep-keys">
      {["7","8","9","÷","4","5","6","×","1","2","3","−","0",".","+"].map(key=><span key={key}>{key}</span>)}
      {n===2852 ? <button className="ep-highlight" type="button" aria-label="계산" onClick={next}>=</button> : <span>=</span>}
    </div>
  </Window>;
  if(n===2866)return <div className="ep-boot"><img src={logo} alt=""/>Calix</div>;
  return null;
}

const courses = ["유럽지역통상론","대학영어","인공지능의 이해","수업","공강"];
const alarms = [["06:30","기상"],["06:40","일어나"],["06:50","일어나라고"],["07:00","진짜 일어나"],["07:05","제발"],["07:10","마지막"],["07:15","진짜 마지막"]];

function Alarms({n,next}:{n:number;next:()=>void}) {
  const [editedLine,edit]=useState<number>();
  const editing=editedLine===n || n===570;
  useEffect(()=>{edit(undefined);},[n]);
  return <Window label="알람" className="ep-alarms">
    {alarms.map(([time,name],i)=>{
      const row=<><time>{time}</time><span>{name}</span><i aria-hidden/></>;
      return i===4 ? <button type="button" key={time} className="ep-alarm-row" aria-expanded={editing} aria-pressed={editing||n>=556}
        onClick={()=>{if(n===566)next(); else if(n!==570)edit(editing?undefined:n)}}>{row}</button> : <div className="ep-alarm-row" key={time}>{row}</div>;
    })}
    {editing && <div className="ep-edit"><small>알람 이름 · 07:05</small><strong>제발</strong>
      <button type="button" onClick={()=>{edit(undefined);if(n===570)next();}}>그대로 두기</button></div>}
  </Window>;
}

function GanaScreen({step:{line:n},next,back}:Props) {
  if(n>=9 && n<16)return <Window label="달력" side="center">
    <h3><CalendarDays/> 4월 1일</h3><p>달력에 등록된 일정이 없습니다.</p>
    {n>=11&&<p>새로운 일정을 추가하시겠습니까?</p>}{n===13&&<Confirm next={next} back={back}/>}
  </Window>;
  if((n>=18&&n<114)||(n>=210&&n<=306))return <div className="ep-study-desk" data-video={n>=76 && n<114}><Window label="시간표" className="ep-classes" side={n<76?"center":"left"}>
    <h3>{n<76?<><Check/>일정이 등록되었습니다.</>:<><CalendarDays/> 이번 주</>}</h3>
    {courses.map((name,i)=> n>=20+2*i && (i!==4||n>=304) && <div key={name} data-on={n===20+2*i||n===306&&i===4}>
      <b>{"월화수목금"[i]}</b><span>{name}</span><time>{i===4?"":"09:00"}</time>
    </div>)}
    {n>=28&&n<76&&<span className="ep-audio"><Mic/> <i/> <i/> <i/> <i/> <i/> <i/> <i/> <i/> <i/></span>}
  </Window>
    {n>=76 && n<114 && <Window label="Calix Companion" side="right" className="ep-contact">
      <InsetImage art="g-letter" alt="종이를 들고 인사하는 어시스턴트"/><span><Video/> <Mic/></span>
    </Window>}
  </div>;
  if(n===184)return <div className="ep-toast"><img src={icon} alt=""/>채예린 님의 전용 어시스턴트, 가나입니다.</div>;
  if(n>=326&&n<=416)return <Window label="등교 계획">
    <div className="ep-plan">
      {n>=368 && <span><AlarmClock/>{n>=380?"07:20":"06:50"}<b>기상</b></span>}
      {n>=346 && <span><Bus/>07:40<b>버스 탑승</b></span>}
      <span><MapPin/>08:40<b>학교 도착</b></span>
      <span><BookOpen/>09:00<b>첫 수업</b></span>
    </div>
  </Window>;
  if(n>=520&&n<588)return <Alarms n={n} next={next}/>;
  if(n>=1102 && n<=1105)return <Window label="Calix" side="center"><h3>Calix를 종료하시겠습니까?</h3>
    {n>1102 && <Confirm next={next} back={back} yes="종료" no="취소"/>}</Window>;
  if(n>=1123&&n<=1197) {
    const [time,name] = alarms[n<1131?0:n<1139?1:n<1183?2:4];
    const off = [1129,1137,1197].includes(n);
    const manual = [1127,1135,1195].includes(n);
    const waking = n>=1139 && n<1183;
    return <section className="ep-ring" data-ringing={!off && !waking && n!==1123 && n!==1131 && n!==1183} data-center={n<1139}>
      <AlarmClock/><time>{time}</time><strong>{name}</strong>
      {manual ? <button type="button" onClick={next}>알람 끄기</button> :
        <span>{off?"꺼짐":waking?"가나":n===1123||n===1131||n===1183?"알람":"울리는 중"}</span>}
    </section>;
  }
  if(n>=1249&&n<1267)return <div className="ep-bus"><Bus/><div>버스 정류장{n>=1253&&<strong>1분 후 도착</strong>}</div></div>;
  if(n>=1267&&n<1373)return <div className="ep-call" aria-label="가나와 영상 통화">
    <InsetImage art="g-sorry" alt="잠옷 차림의 가나"/>
    <small><Video/>가나</small><span><Mic/>{n>=1347?<Headphones/>:<Video/>}<Phone/></span>
  </div>;
  return null;
}

export function Insert(props:Props) {
  if (props.step.kind==="choice" || props.step.kind==="end") return null;
  return props.route==="clone" ? <CloneScreen {...props}/> : <GanaScreen {...props}/>;
}
