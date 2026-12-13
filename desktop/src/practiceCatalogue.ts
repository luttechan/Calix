import { field as f, stage as s, type Category, type Stage, type Published, type Field, type Rule, type Method } from "./practiceModel";
import { sources } from "./practiceSources";

export const categories:Record<Category,string>={entrance:"수능",english:"영어",asia:"아시아 언어",europe:"유럽 언어",it:"IT 및 사무",commerce:"경영 및 회계",national:"국가시험"};
const catalogue:Published[]=[];
type Options={note?:string;keywords?:string;rule?:Rule;target?:number;intro?:number};
function add(category:Category,code:string,family:string,option:string,refs:string,
  stages:Stage[],fields:Field[],options:Options={}){
  catalogue.push({code,title:[family,option].filter(Boolean).join(" "),category,family,option,
    refs:refs.split(" ").map(key=>sources[key]),stages,fields,
    rule:"sum",target:0,intro:0,note:"",keywords:"",...options});
}
const manual=(name:string,full=100,count=0,cut=0)=>f(name,count,full,"manual",cut);
const equal=(name:string,count:number,full=100,cut=0)=>f(name,count,full,"equal",cut);
const weighted=(name:string,count:number,full=100)=>f(name,count,full,"points");
const cutAverage={rule:"mean",target:60} as const;
function single(category:Category,code:string,family:string,option:string,refs:string,minutes:number,
    count:number,full=100,target=0,method:Method=count?"points":"manual",label="전체") {
  add(category,code,family,option,refs,[s(option||family,minutes)],[f(label,count,full,method)],{target})
}

for(const year of [2027,2028]){
  const revised=year===2028;
  const parts=[s("국어",80,20,10,"korean"),s("수학",100,50,10,"math"),s("영어",70,20,10,"english"),
    s("한국사",30,0,15,"history"),
    ...(revised?[s("통합사회",40,0,15,"social"),s("통합과학",40,15,10,"science")]:
      [s("탐구 제1선택",30,0,2,"first"),s("탐구 제2선택",30,18,10,"second")]),
    s("제2외국어 / 한문",revised?30:40,0,0,"language")];
  const counts=[45,30,45,20,revised?25:20,revised?25:20,revised?20:30];
  const scores=parts.map((p,i)=>weighted(p.name,counts[i],i<3?100:50));
  const options={intro:35,rule:"separate" as const,keywords:"수능 수학능력시험 모평 모의고사 고3 한국사 국어 수학 영어 탐구",
    note:revised?"통합사회와 통합과학 각 40분. 개편된 탐구와 5교시는 종소리로 안내합니다.":"탐구 두 과목 사이에 문제지 회수 2분이 포함됩니다."};
  const src=revised?"csatNew csat":"csat csatBell csatScore";
  add("entrance","csat-"+year,"대학수학능력시험",year+"학년도",src,parts,scores,options);
  if(revised){
    add("entrance","csat-2028-career","대학수학능력시험","2028학년도 직업탐구",src,
      [...parts.slice(0,4),s("직업탐구",40,70,10,"career"),parts[6]],
      [...scores.slice(0,4),weighted("직업탐구",25,50),scores[6]],
      {...options,note:"직업탐구 종료 후 5교시까지 대기 시간이 포함됩니다."})
  }else{
    add("entrance","csat-2027-one","대학수학능력시험","2027학년도 탐구 1과목",src,
      [...parts.slice(0,3),s("한국사",30,32,15,"history"),s("탐구",30,18,10,"second"),parts[6]],
      [...scores.slice(0,4),weighted("탐구",20,50),scores[6]],
      {...options,note:"탐구 1과목 응시자는 16시 7분부터 풀이합니다."})
  }
}

const scaleNote="정답 수와 환산 점수를 따로 기록합니다.";
const approx="회차에 따라 시간이 달라질 수 있습니다.";
add("english","toeic-lr","TOEIC","Listening & Reading","toeic score",
  [s("Listening",45),s("Reading",75)],[f("Listening",100,495),f("Reading",100,495)],
  {keywords:"토익 LC RC",note:scaleNote});
add("english","toeic-s","TOEIC","Speaking","speak",[s("Speaking",20)],[manual("Speaking",200,11)],{keywords:"토익 토스 스피킹"});
add("english","toeic-w","TOEIC","Writing","write",[s("Writing",60)],[manual("Writing",200,8)],{keywords:"토익 라이팅"});
add("english","toefl-26","TOEFL iBT","2026 개정","toefl toeflScore",
  [s("Reading",30),s("Listening",29),s("Writing",23),s("Speaking",8)],
  [f("Reading",50,6),f("Listening",47,6),manual("Writing",6,12),manual("Speaking",6,11)],
  {rule:"band",keywords:"토플",note:"적응형 시험의 기준 시간입니다. 영역별 1~6점, 0.5점 단위."});
add("english","toefl-23","TOEFL iBT","기존 120점제","toeflOld toeflScore",
  [s("Reading",35),s("Listening",36),s("Speaking",16),s("Writing",29)],
  [f("Reading",20,30),f("Listening",28,30),manual("Speaking",30,4),manual("Writing",30,2)],{keywords:"토플",note:scaleNote});
for(const [i,name] of ["Academic","General Training"].entries()){
  for(const [j,form] of ["Computer","Paper"].entries()){
    const paper=j===1;
    add("english","ielts-"+i+"-"+j,"IELTS",name+" / "+form,i?"ieltsG ielts":"ieltsTime ielts",
      [s("Listening",30,0,paper?10:2),s("Reading",60),s("Writing",60),s("Speaking",14)],
      [f("Listening",40,9),f("Reading",40,9),manual("Writing",9,2),manual("Speaking",9)],
      {rule:"band",keywords:"아이엘츠",note:paper?"듣기 답안 옮겨 적기 10분 포함. 말하기는 별도 시간에 연습할 수 있습니다.":"듣기 검토 2분 포함. 말하기는 별도 시간에 연습할 수 있습니다."})
  }
}
add("english","teps","TEPS","","tepsReg teps",
  [s("청해",40),s("어휘 및 문법",25),s("독해",40)],
  [f("청해",40,240),f("어휘",30,60),f("문법",30,60),f("독해",35,240)],{keywords:"텝스 뉴텝스",note:scaleNote});
for(const [level,grammar,gm,listen,lm,read,rm] of [[2,26,20,26,30,28,40],[1,0,0,30,30,60,70],[3,22,20,24,20,24,40],[4,20,20,20,15,20,25],[5,16,15,16,15,18,25]]){
  add("english","gtelp-"+level,"G-TELP","Level "+level,"gtelp glt",
    [...(grammar?[s("문법",gm)]:[]),s("청취",lm),s("독해 및 어휘",rm)],
    [...(grammar?[equal("문법",grammar)]:[]),equal("청취",listen),equal("독해 및 어휘",read)],
    {rule:"mean",keywords:"지텔프",note:"영역별 정답률을 평균한 연습 점수입니다."})
}
add("english","pte","PTE Academic","","pte pteSc",[s("Speaking & Writing",84),s("Reading",30),s("Listening",39)],
  [manual("Overall",90)],{keywords:"피티이",note:"영역별 최장 시간 기준입니다. 종합 점수는 성적표에서 확인하세요."});
add("english","det","Duolingo English Test","","det",[s("기기 점검",5),s("Adaptive Test",45),s("Writing & Speaking Sample",10)],
  [manual("Overall",160)],{keywords:"듀오링고 DET",note:approx});
for(const [i,lang] of ["영어","일본어","중국어","러시아어","스페인어","한국어","베트남어"].entries()){
  add(i===0?"english":i===3||i===4?"europe":"asia","opic-"+i,"OPIc",lang,"opic",[s("말하기",40)],[manual("등급")],
    {rule:"rating",keywords:"오픽 오피아이씨",note:"오리엔테이션을 제외한 시간입니다."});
}
for(const [i,[reading,writing,listening,speaking,nr,nl]] of [[60,0,30,10,32,25],[45,45,30,12,32,25],[75,80,40,14,52,30],[90,90,40,15,56,30],[90,90,40,16,53,30]].entries()){
  const label=["A2 Key","B1 Preliminary","B2 First","C1 Advanced","C2 Proficiency"][i];
  const max=[150,170,190,210,230][i];
  add("english","cambridge-"+i,"Cambridge English",label,["camA","camB","camF","camC","camPro"][i],
    [s(i===0?"Reading & Writing":i===1?"Reading":"Reading & Use of English",reading),...(writing?[s("Writing",writing)]:[]),s("Listening",listening),s("Speaking",speaking)],
    [f("Reading",nr,max),...(i>=2?[manual("Use of English",max)]:[]),manual("Writing",max),f("Listening",nl,max),manual("Speaking",max)],
    {rule:"cambridge",keywords:"캠브리지",note:"말하기는 2인 기준입니다. 영역별 Cambridge English Scale 점수를 입력하세요."})
}

for (const [i,parts] of [[110,55],[105,50],[30,70,40],[25,55,35],[20,40,30]].entries()){
  const names=i<2?["언어지식 및 독해","청해"]:["문자 및 어휘","문법 및 독해","청해"];
  const scoreNames=i<3?["언어지식","독해","청해"]:["언어지식 및 독해","청해"];
  add("asia","jlpt-n"+(i+1),"JLPT","N"+(i+1),"jlpt jlptScore",
    parts.map((min,j)=>s(names[j],min)),scoreNames.map((n,j)=>i>=3&&!j?manual(n,120,0,38):manual(n,60,0,19)),
    {target:[100,90,95,90,80][i],keywords:"일본어 능력시험 일능시",note:"시험장별 휴식 시간은 직접 지정하세요. 등급별 총점과 영역별 기준을 함께 판정합니다."})
}
add("asia","jpt","JPT","","jpt",[s("청해",45),s("독해",50)],[f("청해",100,495),f("독해",100,495)],{note:scaleNote,keywords:"일본어"});
add("asia","bjt","BJT","비즈니스 일본어","bjt bjtSc",[s("청해",45),s("청독해",30),s("독해",30)],
  [f("전체",80,800)],{note:scaleNote});
const paperHSK=[[20,12,3,20,20,0,0],[25,17,3,25,25,10,10],[30,23,5,30,30,10,20],[32,20,5,32,30,6,25],[35,25,5,35,35,2,40],[40,30,5,40,40,2,45]];
const classicHSK=[[20,15,3,20,17,0,0],[35,25,3,25,22,0,0],[40,35,5,30,25,10,15],[45,30,5,40,40,15,25],[45,30,5,45,45,10,40],[50,35,5,50,50,1,45]];
for(const [version,formats] of [paperHSK,classicHSK].entries()){
  for(const [index,[nL,l,transfer,nR,r,nW,w]] of formats.entries()){
    const grade=index+1;
    add("asia","hsk-"+(version?2:3)+"-"+grade,version?"HSK 2.0":"HSK 3.0",grade+"급",version?"hskOld hskOldScore":"hsk hsk"+grade,
      [s("인적 사항",5),s("듣기",l),s("답안 작성",transfer),s("독해",r),...(w?[s("쓰기",w)]:[])],
      [f("듣기",nL),f("독해",nR),...(w?[f("쓰기",nW)]:[])],
      {keywords:"중국어 한어수평고시 PBT",note:"지필 시험 기준으로 인적 사항 기재와 답안 작성 시간이 포함됩니다.",target:version?(w?180:120):0})
  }
}
for(const [i,time] of [15,20,23,23].entries())add("asia","hsk-oral-"+(i+3),"HSK 3.0 구술",(i+3)+"급","hskSpeak hskSpeech",[s("말하기",time)],[manual("말하기")],{keywords:"중국어 HSKK"});
add("asia","hsk-7","HSK","7~9급","hsk7",[s("듣기",30),s("독해",60),s("쓰기",55),s("번역",41),s("말하기",24)],
  [f("듣기",40),f("독해",47),manual("쓰기",100,2),manual("번역",100,4),manual("말하기",100,5)],{keywords:"중국어",rule:"separate"})
for (const i of [0,1]){
  add("asia","topik-paper-"+i,"TOPIK",i?"Ⅱ PBT":"Ⅰ PBT","topik topikTime",
    i?[s("듣기 및 쓰기",110,20,10),s("읽기",70)]:[s("듣기 및 읽기",100)],
    i?[weighted("듣기",50),manual("쓰기",100,4),weighted("읽기",50)]:[weighted("듣기",30),weighted("읽기",40)],{keywords:"한국어능력시험 토픽"});
  add("asia","topik-ibt-"+i,"TOPIK",i?"Ⅱ IBT":"Ⅰ IBT","topik",[s(i?"듣기, 읽기, 쓰기":"듣기 및 읽기",i?125:70)],
    [f("듣기",i?30:26,200),f("읽기",i?30:26,200),...(i?[manual("쓰기",200,3)]:[])],{keywords:"한국어능력시험 토픽"})
}
add("asia","topik-speak","TOPIK","Speaking","topik",[s("말하기",30)],[manual("말하기",200,6)],{keywords:"한국어능력시험 토픽"});
add("asia","tokl","국어능력인증시험","ToKL","tokl",[s("1교시",60),s("2교시",70)],[weighted("전체",90,200)]);
for(const [i,language] of ["영어","일본어","중국어","스페인어","독일어","프랑스어","러시아어"].entries()){
  const group=i===0?"english":i<3?"asia":"europe";
  add(group,"flex-"+i,"FLEX",language,"flex",[s("듣기",30),s("읽기",90)],[equal("듣기",50,400),weighted("읽기",90,600)],{keywords:"플렉스 한국외대"});
  if(i>0)add(group,"snult-"+i,"SNULT",language,"snult",[s("청해",50),s("독해",50)],[f("청해",50),f("독해",50)],{keywords:"스널트",rule:"mean",note:scaleNote});
}

// Domestic qualifications. Grouped CBT sections share one deadline.
for(const [deep,option] of ["심화","기본"].entries())
  single("national","history-"+(deep+1),"한국사능력검정시험",option,"history korGrades",deep?70:80,50,100,60);
for (const [id,title,ref,subjects,practical] of [
  ["software","정보처리기사","software",["소프트웨어 설계","소프트웨어 개발","데이터베이스 구축","프로그래밍 언어 활용","정보시스템 구축관리"],150],
  ["electric","전기기사","engineer",["전기자기학","전력공학","전기기기","회로이론 및 제어공학","전기설비기술기준"],150],
  ["building","건축기사","architecture",["건축계획","건축시공","건축구조","건축설비","건축관계법규"],180],
  ["safety","산업안전기사","industry",["산업재해 예방 및 안전보건교육","인간공학 및 위험성 평가","기계 안전관리","전기 안전관리","화학설비 안전관리","건설공사 안전관리"],0]
] as const){
  const family=id==="software"?"it":"national";
  add(family,id+"-written",title,"필기",ref,[s("필기",30*subjects.length)],subjects.map(n=>equal(n,20,100,40)),cutAverage)
  if(practical)single(family,id+"-practical",title,"실기",ref,practical,0,100,60);
}
single("national","lift-written","지게차운전기능사","필기","lift",60,60,100,60,"equal");
for (const [i,grade] of ["1종 보통","2종 보통"].entries())
  single("national","driver-"+i,"운전면허 학과시험",grade,"driver",40,40,100,i?60:70);
add("national","agent-p1","공인중개사","1차","estate",[s("부동산학개론 및 민법",100)],
  ["부동산학개론","민법 및 민사특별법"].map(n=>equal(n,40,100,40)),cutAverage);
add("national","agent-p2","공인중개사","2차","estate",[s("중개사법 및 부동산공법",100,50),s("공시법 및 세법",50)],
  ["공인중개사법","부동산공법","부동산공시법 및 세법"].map(n=>equal(n,40,100,40)),cutAverage);
add("national","house-p1","주택관리사보","1차","apt",[s("회계원리 및 시설개론",100),s("민법",50)],
  ["회계원리","공동주택시설개론","민법"].map(n=>equal(n,40,100,40)),cutAverage);
add("national","house-p2","주택관리사보","2차","apt",[s("관계 법규 및 관리 실무",100)],
  ["주택관리 관계법규","공동주택관리실무"].map(n=>weighted(n,40)),{rule:"mean"});
for (const year of [2026,2027]){
  add("national","civil-"+year,"국가직 9급",year+"년","civil",[s("필기",110)],
    (year===2027?["국어","영어","전공 1","전공 2"]:["국어","영어","한국사","전공 1","전공 2"]).map(n=>equal(n,year===2027?25:20,100,40)),{rule:"mean",keywords:"공무원 공채"})
}

for (const grade of [1,2]){
  const names=["컴퓨터 일반","스프레드시트 일반","데이터베이스 일반"].slice(0,grade===1?3:2);
  add("it","computer-"+grade,"컴퓨터활용능력",grade+"급 필기","computer",[s("필기",names.length*20)],
    names.map(n=>equal(n,20,100,40)),{...cutAverage,keywords:"컴활"});
  add("it","computer-skill-"+grade,"컴퓨터활용능력",grade+"급 실기","computer",
    grade===1?[s("스프레드시트 실무",45),s("데이터베이스 실무",45)]:[s("스프레드시트 실무",40)],
    ["스프레드시트 실무","데이터베이스 실무"].slice(0,grade===1?2:1).map(n=>manual(n,100,0,70)),{rule:"separate",keywords:"컴활 엑셀 액세스"})
}
add("it","word-written","워드프로세서","필기","word",[s("필기",60)],["워드프로세싱 용어 및 기능","PC 운영체제","PC 기본상식"].map(n=>equal(n,20,100,40)),cutAverage);
single("it","word-practical","워드프로세서","실기","word",30,0,100,80);
add("it","sqld","SQLD","SQL 개발자","sql",[s("필기",90)],[equal("데이터 모델링의 이해",10,20,8),equal("SQL 기본 및 활용",40,80,32)],{target:60});
add("it","adsp","ADsP","데이터분석 준전문가","adsp",[s("필기",90)],[equal("데이터 이해",10,20,8),equal("데이터 분석 기획",10,20,8),equal("데이터 분석",30,60,24)],{target:60});
add("it","bigdata","빅데이터분석기사","필기","data",[s("필기",120)],["분석 기획","탐색","모델링","결과 해석"].map(n=>equal(n,20,100,40)),cutAverage);
single("it","bigdata-p","빅데이터분석기사","실기","data",180,0,100,60);
single("it","sqlp","SQLP","SQL 전문가","sqlp",180,0,100);
for(const [i,name] of ["한글","엑셀","파워포인트","액세스","인터넷"].entries())single("it","itq-"+i,"ITQ",name,"itq",60,0,500,200);
for(const [i,name] of ["Word","Excel","PowerPoint","Word Expert","Excel Expert"].entries())
  single("it","mos-"+i,"MOS 365",name,"mos",50,0,1000,700);
for (const [id,family,n] of [["gtq","GTQ 포토샵",4],["gtqi","GTQi 일러스트",3]] as const)
  for(const grade of [1,2])single("it",id+"-"+grade,family,grade+"급",id,90,n,100,grade===1?70:60,"manual");

for(const grade of [1,2,3]){
  add("commerce","trade-"+grade,"무역영어",grade+"급","trade",[s("필기",90)],
    ["영문해석","영작문","무역실무"].map(n=>equal(n,25,100,grade===1?40:0)),cutAverage);
  single("commerce","retail-"+grade,"유통관리사",grade+"급","retail",grade===3?45:100,[100,90,45][grade-1],100,0,"scale")
}
for(const name of ["FAT","TAT"])for(const grade of [1,2])
  single("commerce",name.toLowerCase()+"-"+grade,name,grade+"급","acc accounting",name==="FAT"?60:90,0,100,70);
single("commerce","tesat","TESAT","한경","tesat",100,80,300);
single("commerce","mk","매경TEST","","mk",90,80,1000,0,"scale");

for(const [i,[r,l,w,o,nr,nl]] of [[45,25,25,10,25,25],[60,40,45,12,25,25],[70,40,60,15,30,30],[70,40,80,20,36,30],[90,50,80,20,40,30]].entries()){
  const option=["A1","A2","B1","B2","C1"][i];
  add("europe","dele-"+option.toLowerCase(),"DELE",option,"dele"+option.toLowerCase(),
    [s("독해",r),s("듣기",l),s("쓰기",w,0,o),s("말하기",o)],
    [f("독해",nr,25),f("듣기",nl,25),manual("쓰기",25),manual("말하기",25)],{keywords:"스페인어 델레",note:"말하기 준비 시간을 포함합니다."});
}
add("europe","dele-c2","DELE","C2","delec2",[s("독해 및 듣기",105),s("통합 쓰기",150,0,30),s("통합 말하기",20)],
  [f("독해 및 듣기",52,33.33),manual("통합 쓰기",33.33),manual("통합 말하기",33.34)],{keywords:"스페인어 델레",rule:"separate"});
for (const [i,[listening,reading,writing,prep,speaking]] of [[20,30,30,10,7],[25,30,45,10,8],[25,45,45,10,15],[30,60,60,30,20],[40,50,150,60,30]].entries()){
  const level=["A1","A2","B1","B2","C1"][i];
  const test=i===4?"DALF":"DELF";
  add("europe",test.toLowerCase()+"-"+level.toLowerCase(),test,level,["dla1","dela2","delb1","delb2 delb2Time","dalc1"][i],
    [s("듣기",listening),s("읽기",reading),s("쓰기",writing,0,prep),s("말하기",speaking)],
    ["듣기","읽기","쓰기","말하기"].map(n=>manual(n,25,0,5)),{target:50,keywords:"프랑스어 델프 달프"});
}
add("europe","tcf","TCF","Tout public","tcf",
  [s("듣기",25),s("언어 구조",15),s("독해",45)],
  [f("필수 영역",76,699)],{keywords:"프랑스어",note:"지필 시험 필수 영역 기준입니다."});
for(const [i,[r,l,w,prep,o]] of [[25,20,20,0,15],[30,30,30,0,15],[65,40,60,15,15],[65,40,75,15,15],[65,40,75,20,20],[80,35,80,15,15]].entries()){
  const level=["A1","A2","B1","B2","C1","C2"][i];
  const rest=i>=2?15:0;
  add("europe","goethe-"+level.toLowerCase(),"Goethe-Zertifikat",level,"go"+level.toLowerCase()+(i===1?" goRule":""),
    [...(i===0?[s("듣기",l),s("읽기",r)]:[s("읽기",r,rest),s("듣기",l,rest)]),s("쓰기",w,rest,prep),s("말하기",o)],
    i>=2?["읽기","듣기","쓰기","말하기"].map(n=>manual(n,100,0,60)):i?[manual("필기",75,0,45),manual("말하기",25,0,15)]:[manual("전체")],
    {keywords:"독일어 괴테",rule:i>=2?"separate":"sum",target:i>=2?0:60})
}
add("europe","testdaf","TestDaF","Digital","daf",
  [s("읽기",55),s("듣기",40),s("쓰기",60),s("말하기",35)],["읽기","듣기","쓰기","말하기"].map(n=>manual(n,5)),
  {keywords:"독일어 테스트다프",rule:"separate",note:approx});

export const papers:readonly Published[]=catalogue;
export const byCode=new Map(papers.map(p=>[p.code,p]));
