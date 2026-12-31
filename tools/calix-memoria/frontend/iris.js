"use strict";
const iris={local:null,enabled:false,feed:null,session:null,watch:0,autoTimer:0,nextCheck:0,kind:"",token:null};
function irisStopWatch(){
    clearTimeout(iris.watch);clearTimeout(iris.autoTimer);iris.nextCheck=0;iris.session=null;iris.feed=null;
    iris.local=null;iris.token=null;
}
async function irisOpen(jump=false){
    const active=state.book?.session;
    if(!active)return;
    if(!jump&&!state.book.decks.some(d=>d.name.endsWith("TOEIC & TEPS"))&&
        !state.book.models.some(m=>m.name.toLowerCase().includes("iris")))return;
    const result=await api("irisInfo");
    if(state.book?.session!==active)return;
    iris.local=result.local;iris.enabled=result.auto;iris.session=active;
    if(jump){
        irisPage();
        if(iris.local.installed)await irisAssets();
    }
    if(jump||iris.local.installed&&iris.enabled)await irisFetch(false);
}
async function irisAssets(){
    const container=one("#irisAssets");
    if(!container)return;
    const files=await api("styleFiles",{iris:true});
    const lost=files.filter(f=>!f.present);
    if(!lost.length){container.replaceChildren();return;}
    container.innerHTML=`<div class="panel local-iris iris-missing">
        <div><strong>이 PC에 없는 양식 파일 ${count(lost.length)}개</strong>
        <p>${h(lost.slice(0,3).map(f=>f.name).join(", "))}${lost.length>3?" 외 "+count(lost.length-3)+"개":""}</p></div>
        ${button("styleFiles","파일 확인","folder","outline sm")}</div>`;
}
function laterVersion(current,next){
    if(!current||!next)return false;
    const a=current.split(".").map(Number),b=next.split(".").map(Number);
    for(let i=0;i<4;i++)if((a[i]||0)!==(b[i]||0))return (b[i]||0)>(a[i]||0);
    return false;
}
function irisUpdate(){
    const pack=iris.feed?.versions?.new;
    const local=iris.local;
    return !!(local?.installed&&pack&&(laterVersion(local.version,pack.version)||
        (local.blob&&pack.version===local.version&&pack.blob!==local.blob)));
}
function irisBadge(){
    const nav=one("#side [data-cmd=iris]");
    if(nav)nav.classList.toggle("needs-update",irisUpdate());
}
function irisSchedule(){
    clearTimeout(iris.autoTimer);
    if(!iris.local?.installed||!iris.enabled||iris.feed?.job||iris.feed?.state==="checking")return;
    const token=iris.session;
    iris.autoTimer=setTimeout(()=>{
        if(token===state.book?.session&&token===iris.session&&iris.enabled&&!iris.feed?.job)
            irisFetch(false).catch(()=>{});
    },Math.max(1000,Math.min(6*3600000,iris.nextCheck-Date.now())));
}
function irisRefresh(status){
    if(!iris.session||state.book?.session!==iris.session)return;
    iris.feed=status;
    clearTimeout(iris.watch);
    if(status.state==="checking"||status.job?.state==="loading"){
        const token=iris.session;
        iris.watch=setTimeout(async()=>{
            if(token!==state.book?.session)return;
            try{const r=await api("irisStatus");if(token===iris.session)irisRefresh(r);}
            catch(e){if(state.page==="iris")fail(e);}
        },450);
    }
    if(status.state==="offline")iris.nextCheck=Date.now()+1800000;
    else if(status.checked)iris.nextCheck=Math.min(Date.now()+21600000,status.checked*1000+21601000);
    irisSchedule();irisBadge();
    if(state.page==="iris")irisDraw();
}
async function irisFetch(force){
    const token=iris.session;
    const r=await api("irisCheck",{force});
    if(token===iris.session){
        iris.nextCheck=Date.now()+(r.state==="offline"?1800000:6*3600000);
        irisRefresh(r);
    }
}
function irisPage(){
    usePage("iris",head("아이리스",button("irisCheck","업데이트 확인","sync","outline sm"))+
        `<div class="panel iris-intro"><div><p>TOEIC &amp; TEPS</p><h2>iris</h2>
        <p>한 단어의 여러 뜻을 한 장에</p></div>
        <svg viewBox="-17 -17 34 34" aria-hidden="true">${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30})" d="M0 -3C-9 -11 -1 -17 4 -13C9 -9 4 -4 0 -3Z"/>`).join("")}</svg></div>
        <div id="irisLocal"></div><div id="irisAssets" role="status"></div>
        <div class="panel iris-delivery"><div id="irisFeed"></div>
         <div id="irisActions"></div>
         <div class="iris-check">${tickbox("irisAuto","새 버전 자동 확인",iris.enabled,"아이리스가 설치된 서재에서만 확인합니다.")}</div>
        </div>`);
    const {installed,variant,version,deck,cards,edition}=iris.local;
    const name=edition==="public"?"공개판":edition==="personal"&&variant?"개인용":"";
    const type=variant==="plain"?"Deck":variant==="hint"&&edition!=="public"?"Deck Gana":"";
    one("#irisLocal").innerHTML=`<div class="section-title"><h2>${installed?"내 아이리스":"새 덱 설치"}</h2></div>`+
       (installed?`<div class="panel local-iris">
        <div><strong>${h([name,type,version].filter(Boolean).join(" ")||"기존 덱")}</strong>
        <p>${deck?deckPath("Deck::2026::영어::TOEIC &amp; TEPS")+"　"+count(cards)+"장":"기존 아이리스 서식이 있습니다."}</p></div>
        ${deck?button("deck","카드 보기","right","outline sm",`data-id="${deck}"`):""}</div>`:"");
    irisDraw();
}
function irisDraw(){
    if(!one("#irisFeed"))return;
    const feed=iris.feed,loading=!feed||feed.state==="checking",files=feed?.versions||{},job=feed?.job;
    const local=iris.local;
    one("[data-cmd=irisCheck]",main).disabled=loading||!!job;
    const line=loading?"배포 버전을 확인하고 있습니다.":feed.state==="offline"?"업데이트를 확인할 수 없습니다. 잠시 후 다시 시도하세요.":
        irisUpdate()?"새 덱 버전이 있습니다.":local.installed&&local.version===files.new?.version?"최신 덱입니다.":local.installed?"설치된 버전을 확인할 수 없습니다. 설치기에서 변경 내역을 확인하세요.":"설치할 서재　"+state.book.profile.name;
    one("#irisFeed").innerHTML=`<div class="iris-versions"><strong>${h(line)}</strong><small>${files.new?`덱 ${h(files.new.version)}　설치기 ${h(files.personal.version)}`:""}</small></div>`;
    const box=one("#irisActions");
    if(job){
        const pct=Math.round(100*job.loaded/job.entry.size);
        const desc=job.state==="ready"?"파일을 확인했습니다.":job.state==="error"?job.message:`내려받는 중　${pct}%`;
        box.innerHTML=`<div class="iris-job"><span aria-live="polite">${h(desc)}</span>
            <div class="progress-bar"><i style="width:${pct}%"></i></div><div class="flex gap">
            ${button("irisStop",job.state==="error"?"닫기":"취소","","outline sm")}
            ${job.state==="ready"?button("irisApply",job.kind==="new"?"덱 설치":"서재 닫고 설치기 열기","arrow","primary sm"):""}</div></div>`;
        return;
    }
    if(loading||feed.state!=="ready"){box.replaceChildren();return;}
    if(state.book.live){
        box.innerHTML="<p>설치하거나 업데이트하려면 Anki를 닫은 뒤 Memoria에서 서재를 다시 열어 주세요.</p>";
        return;
    }
    const item=(kind,title,desc,icon)=>`<div class="resource"><i class="badge">${ico(icon)}</i>
        <div><h3>${title}</h3><p>${desc}</p></div>
        ${button("irisGet",kind==="new"?"덱 받기":"설치기 받기","arrowIn","outline sm",`data-kind="${kind}"`)}
        </div>`;
    box.innerHTML=local.installed?
        item("personal","Deck / Deck Gana","개인용 설치기에서 사용할 덱을 고르세요.","decks")+
        item("public","공개판","스튜디오 홈페이지에서 받은 덱","card")+
        hint("설치기에서 보존할 진도와 삭제할 카드를 확인한 뒤 백업하고 전환합니다."):
        item("new","TOEIC &amp; TEPS 영어 단어장","이 서재에 공개판을 추가합니다.","study");
}
function irisEnd(r){
    irisStopWatch();closeDialog();state.book=null;
    const profile=r.profile;
    usePage("irisWait",`<div class="panel handoff">${formatProfile(profile)}
        <h2>${r.launched?"아이리스 설치기를 열었습니다.":"설치기를 열지 못했습니다."}</h2>
        ${r.launched?"<p>Anki를 종료한 상태에서 덱을 업데이트하세요. 설치기를 닫은 뒤 서재를 다시 열 수 있습니다.</p>":""}
        ${button("irisBack","서재 다시 열기","sync","primary")}</div>`,false);
}
async function irisCmd(cmd,data){
    if(cmd==="iris")return irisOpen(true);
    if(cmd==="irisCheck")return irisFetch(true);
    if(cmd==="irisStop")return irisRefresh(await api("irisStop"));
    if(cmd==="irisGet"){
        const kind=data.kind;
        irisRefresh(await api("irisGet",{kind,blob:iris.feed.versions[kind].blob}));
    }else if(cmd==="irisApply"){
        const {kind,token}=iris.feed.job;
        const r=await api("irisApply",{kind,token,launch:kind!=="new"});
        if(r.installed){
            await refresh();await irisOpen(true);
            notify(`아이리스 카드 ${count(r.added)}장을 추가했습니다.`);
        }else irisEnd(r);
    }else if(cmd==="irisBack"){
        const r=await api("irisWait");
        if(!r.exit)return notify("설치기를 닫은 뒤 다시 시도하세요.");
        return openLibrary(r.profile.id);
    }
}
window.addEventListener("focus",()=>{
    if(iris.session&&iris.local?.installed&&iris.enabled&&iris.feed?.state!=="checking"&&!iris.feed?.job&&Date.now()>iris.nextCheck)
        irisFetch(false).catch(()=>{});
});
document.addEventListener("change",e=>{
    const el=e.target;
    if(el.id==="irisAuto"){
        el.disabled=true;
        api("irisAuto",{enabled:el.checked}).then(()=>{iris.enabled=el.checked;irisSchedule();}).catch(err=>{
            el.checked=iris.enabled;fail(err);
        }).finally(()=>{el.disabled=false;});
    }
});
