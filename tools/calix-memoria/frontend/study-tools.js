"use strict";
// Deck details, FSRS coaching and note types use the same Anki records as study.
let tool=null;
let previewGeneration=0,previewTimeout;
const toolClose=()=>button("cancel","취소","","subtle");
const saveTool=(cmd,title="저장")=>toolClose()+button(cmd,title,"check","primary");
function formText(label,id,value="",attrs=""){
    return `<label class="field"><span>${h(label)}</span><input id="${id}" value="${h(value)}" ${attrs}></label>`;
}
function toolGroup(title,content,open=false){
    return `<details class="tool-section"${open?" open":""}><summary>${h(title)}${ico("down",16)}</summary><div>${content}</div></details>`;
}
function toolGrid(...elements){return `<div class="tool-grid">${elements.join("")}</div>`;}
function toolItem(cmd,title,description,icon,id){
    return `<button type="button" class="tool-item" data-cmd="${cmd}" data-id="${h(id)}">
        <i class="badge">${ico(icon,19)}</i><span><strong>${h(title)}</strong><small>${h(description)}</small></span>${ico("right",16)}</button>`;
}
function hint(msg,type=""){
    return `<p class="tool-hint ${type}">${h(msg)}</p>`;
}
function toolsPage(){
    const rows=state.book.decks;
    const selected=rows.find(d=>d.id===state.book.current&&!d.filtered)||rows.find(d=>!d.filtered);
    usePage("tools",head("덱과 카드",button("deckNew","새 덱","plus","primary"))+
       `<div class="studio-tools">${toolGrid(
        toolItem("studioOptions","복습 간격 맞춤 (FSRS)","기억 목표와 하루 공부량","chart",selected?.id),
        toolItem("studioStyle","카드 디자인","노트 유형, 필드, 앞뒷면과 CSS","theme",state.book.models[0]?.id),
        toolItem("studioFilter","필터 덱 만들기","검색 조건으로 카드 모으기","search",""),
        toolItem("exam","시험 모드","공부를 마친 카드도 자유롭게 반복","study",""),
        toolItem("maskNew","이미지 가리기","그림에서 가릴 곳을 골라 카드 만들기","image",""),
        toolItem("batchDuplicates","중복 노트 찾기","필드별로 같은 내용 비교","card",""),
        toolItem("prefs","학습 환경","하루 기준, 휴식 알림, 평가 버튼과 음성","clock",""),
        toolItem("extend","오늘 더 공부하기","오늘만 새 카드와 복습 한도 늘리기","plus",selected?.id)
       )}</div>
       <div class="section-title"><h2>내 덱 <span>${count(rows.length)}</span></h2>${barButtons()}</div>`+
       `<div class="panel tools-rows">${rows.map(d=>`<div class="deck-setting-row">
            ${renderBranch(d,true)}
            <span>${count(d.total)}장</span>
            ${button(d.filtered?"studioFilter":"studioOptions",d.filtered?"검색 조건":"학습 설정","","outline sm",`data-id="${d.id}"`)}
            ${small("studioDeck","덱 관리","edit","dim",`data-id="${d.id}"`)}</div>`).join("")}</div>`);
    filterBranches();
}
async function studioDone(msg){
    closeDialog();await refresh();
    if(state.page==="tools")toolsPage();
    else if(state.page==="browse"||state.page==="unknown")await browse({...state.filter},state.page==="unknown");
    else await today(false);
    if(msg)notify(msg);
}
async function studioDeck(id){
    const p=await api("deckInfo",{deck:id});
    tool={kind:"deck",p,id};
    const link=(cmd,label,icon,cls="outline sm")=>button(cmd,label,icon,cls,`data-id="${id}"`);
    modal("studio","덱 관리",
      `<div class="flex wrap gap detail-actions">${p.filtered?
        link("studioFilter","검색 조건","search")+link("studioRebuild","다시 모으기","sync")+link("studioEmpty","원래 덱으로","left"):
        link("studioOptions","학습 설정 (FSRS)","chart")+link("studioChild","하위 덱","plus")+link("studioCopy","설정 복사","decks")}
        ${link("studioExam","다시 복습","study")}${link("studioUnbury","숨김 해제","play")}</div>
        ${formText("덱 이름","deckTitle",p.name.split("::").pop(),'maxlength="150"')}
        ${deckLocation(deckParent(id),id)}
        ${p.filtered?"":`<label class="field">덱 설명<textarea id="deckDesc" rows="3" maxlength="1048576">${h(p.desc)}</textarea></label>`}
        <div class="flex between gap summary-line"><span>카드 ${count(p.cards)}장  /  하위 덱 ${count(p.children)}개</span>
         ${id!=="1"?link("studioRemove","덱 삭제","delete","subtle sm danger-text"):""}</div>`,
        saveTool("studioDeckSave"),"wide","#deckTitle");
}
function filterTerm(t,idx,orders){
    return `<div class="filter-term">
      ${formText(idx?"추가 검색식 (선택)":"Anki 검색식","rule"+idx,t.search,'maxlength="8192" placeholder="예: is:due 또는 tag:중간고사" dir="auto"')}
      ${toolGrid(formText("최대 카드 수","max"+idx,t.limit,'type="number" min="1" max="99999"'),
      optionBox("order"+idx,"정렬",orders.map((title,i)=>opt(i,title,t.order)).join("")))}
    </div>`;
}
async function studioFilter(id){
    const p=await api("filterInfo",{deck:id||"0"});
    const title=id?p.name.split("::").pop():"";
    tool={kind:"filter",id:id||"0",p};
    modal("studio",id?"필터 덱 편집":"필터 덱 만들기",
       `${formText("덱 이름","filterTitle",title,'placeholder="예: 월요일 시험" maxlength="150"')}
       ${deckLocation(deckParent(id),id)}
       ${filterTerm(p.terms[0]||{search:"is:due",limit:100,order:1},0,p.order)}
       ${toolGroup("두 번째 조건",filterTerm(p.terms[1]&&id?p.terms[1]:{search:"",limit:20,order:1},1,p.order),!!id&&p.terms.length>1)}
       ${tickbox("filterSchedule","복습 일정에 반영",id&&p.reschedule,"")}
       ${hint("카드를 원래 덱에 둔 채 연습하려면 시험 모드를 이용하세요.")}`,
       saveTool("studioFilterSave",id?"변경":"카드 모으기"),"wide","#filterTitle");
}
const choices={
   new_card_insert_order:["추가한 순서","무작위"],
   new_card_gather_priority:["덱 순서","앞쪽부터","뒤쪽부터","노트 섞기","카드 섞기","덱마다 노트 섞기"],
   new_card_sort_order:["카드 유형순","가져온 순서","유형별로 섞기","노트 섞고 유형순","무작위"],
   new_mix:["복습과 섞기","복습 후","복습 전"],
   interday_learning_mix:["복습과 섞기","복습 후","복습 전"],
   review_order:["복습일순","복습일 → 덱","덱 → 복습일","짧은 간격부터","긴 간격부터","낮은 난이도 계수부터","높은 난이도 계수부터","기억할 가능성이 낮은 순","무작위","먼저 추가한 순","나중에 추가한 순","기억할 가능성이 높은 순","복습일이 많이 지난 순"],
   leech_action:["학습 보류","태그만 추가"],
   question_action:["정답 표시","알림 표시"],
   answer_action:["내일까지 숨기기","다시","알맞음","어려움","알림 표시"]
};
function numeric(key,title,min=0,max=9999,step=1){
    const val=Number(tool.preset.fields[key].toFixed(5));
    return formText(title,"setting-"+key,val,`type="number" data-setting="${key}" min="${min}" max="${max}" step="${step}" required`);
}
function limitEntry(key,label){
    const value=tool.p.limits[key];
    return formText(label,"limit-"+key,value??"",`type="number" data-limit="${key}" min="0" max="9999" step="1" placeholder="설정값 사용"`);
}
function checkOpt(key,label,invert=false){
    const val=!!tool.preset.fields[key];
    return tickbox("setting-"+key,label,invert?!val:val).replace('type="checkbox"',`type="checkbox" data-setting="${key}"${invert?' data-invert="yes"':""}`);
}
function selectOpt(key,label){
    return optionBox("setting-"+key,label,choices[key].map((s,i)=>opt(i,s,tool.preset.fields[key])).join("")).replace("<select ",`<select data-setting="${key}" `);
}
function rangeHint(n){
    return n>97?"목표가 높아 복습이 크게 늘 수 있습니다.":n>=94?"목표를 높이면 복습 횟수가 늘어납니다.":n<85?"복습량은 줄고, 잊은 카드가 늘 수 있습니다.":"무리 없이 시작하기 좋은 목표입니다.";
}
function settingSteps(key,title){
    const steps=tool.preset.fields[key].map(x=>x<1?Math.round(60*x)+"초":x>=1440&&x%1440===0?(x/1440)+"일":x>=60&&x%60===0?x/60+"시간":(Math.round(x*1000)/1000)+"분");
    return formText(title,"setting-"+key,steps.join(" "),`data-setting="${key}" data-steps="1" placeholder="예: 1분 10분"`);
}
function readSteps(value){
    if(!value.trim())return [];
    return value.trim().split(/[\s,]+/).map(x=>{
        const m=x.toLowerCase().match(/^(\d+(?:\.\d+)?)(초|s|분|m|시간|h|일|d)?$/);
        if(!m||Number(m[1])<=0)throw new Error("학습 단계는 1분 10분처럼 띄어 써 주세요.");
        return Number(m[1])*({초:1/60,s:1/60,시간:60,h:60,일:1440,d:1440}[m[2]]||1);
    });
}


async function studioOptions(id){
    const p=await api("deckOptions",{deck:id});
    tool={kind:"options",p,id};
    drawPreset(p.current);
}
function drawPreset(id){
    const {p}=tool, preset=p.presets.find(item=>item.id===id);
    tool.preset=preset;
    tool.costs=null;
    tool.fitted=null;
    tool.dirty=false;
    const deck=state.book.decks.find(d=>d.id===tool.id);
    const base=Math.round((p.limits.desired_retention??preset.fields.desired_retention)*100);
    tool.base=base;
    const learnMode=`<div class="coach">
      <div class="coach-top">
        <div><strong>복습 간격 자동 조절</strong><small>이 서재의 모든 덱에 적용</small></div>
        <label class="mem-toggle"><input type="checkbox" id="fsrs" role="switch" aria-label="FSRS"${toggled(p.fsrs)}><i></i><b></b></label>
      </div>
      <p class="coach-body">자주 틀리는 카드는 더 자주, 잘 기억하는 카드는 간격을 두고 복습합니다.</p>
      <div id="memoryOptions">
        <div class="recall-goal"><div><h3>다음 복습 때의 목표</h3><p id="memoryCards"></p></div>
          <output id="percentText" for="retention"></output></div>
        <div class="hundred" aria-hidden="true">${"<i></i>".repeat(100)}</div>
        <input id="retention" type="range" min="70" max="99" step="1" aria-label="목표 기억 유지율" value="${base}">
        <div class="salary"><span>70% 부담 적게</span><span>99% 더 자주</span></div>
        <div class="percent-buttons">${[[85,"가볍게"],[90,"균형 있게"],[95,"집중해서"]].map(([v,title])=>
          button("studioTarget",title+" "+v+"%","","chip",`data-pct="${v}"`)).join("")}</div>
        <p id="retentionDetails" class="tip"></p>
        <div class="fsrs-diff"><div><span>현재 ${base}% 기준</span><strong id="difference"></strong></div>
            ${button("studioCost","복습량 비교","chart","outline sm")}</div>
        ${tickbox("onlyHere","목표는 이 덱에만 적용",true)}
        <div class="coach-analysis">
          <div><h3>앞으로 한 달</h3><p>이 덱의 현재 설정을 기준으로 계산합니다.</p></div>
          ${button("studioPredict","30일 예상","calendar","outline sm")}
          <div id="predictResult" hidden></div>
        </div>
        <div class="coach-analysis">
          <div><h3>나에게 맞는 간격 찾기</h3>
          <p>같은 설정을 쓰는 덱의 복습 기록으로 간격을 조정합니다. 기록이 적을 때는 기본값으로 시작하세요.</p></div>
          ${button("studioFit","내 기록으로 맞추기","spark","outline sm")}
          <div id="fitResult" hidden></div>
        </div>
        ${toolGroup("계산 기준과 예측 정확도",`
          <p>${preset.weights.length?"맞춤 설정 사용 중":"Anki 기본값 사용 중"}  /  ${preset.count}개 덱 공유</p>
          ${formText("이 날짜부터의 기록 사용","fsrsSince",preset.since,'type="date"')}
          ${preset.search?hint("직접 정한 범위　"+preset.search):""}
          <div class="flex wrap gap">${button("studioEval","예측 오차 보기","chart","outline sm")}
          ${button("studioBest","목표 추천","clock","outline sm")}
          ${button("studioDefaults","기본값으로","","subtle sm")}</div>
          <div id="accuracy" hidden></div>
          <details><summary>FSRS 매개변수</summary><code id="paramValues">${h(weightsText(preset.weights))}</code></details>
          ${tickbox("fsrsReset","기존 카드 날짜까지 다시 계산",false,"오늘 복습할 카드가 갑자기 늘 수 있습니다. 기본적으로 다음 답변부터 적용합니다.")}
        `)}
        <div class="tip memory-tip">틀렸다면 <b>다시</b>, 맞혔지만 오래 걸렸다면 <b>어려움</b>을 누르세요. 시험 모드의 결과는 복습 일정에 영향을 주지 않습니다.</div>
      </div>
      <div id="legacyInfo" hidden>${hint("끄면 기존 Anki 복습 방식으로 공부합니다. 복습 이력은 유지됩니다.")}</div>
    </div>`;
    const daily=`<h3>하루 공부량</h3>
      ${toolGrid(numeric("new_per_day","새 카드"),numeric("reviews_per_day","최대 복습 수"))}
      ${hint("새 카드를 0으로 두면 남은 복습에만 집중할 수 있습니다.")}
      ${toolGroup("오늘만 다르게",toolGrid(limitEntry("new_today","오늘 새 카드"),limitEntry("review_today","오늘 복습 수")),p.limits.new_today!==null||p.limits.review_today!==null)}
      ${toolGroup("이 덱만 다르게",toolGrid(limitEntry("new","하루 새 카드"),limitEntry("review","하루 복습 수")),p.limits.new!==null||p.limits.review!==null)}
      <h3>같은 날 다시 볼 간격</h3>
      ${toolGrid(settingSteps("learn_steps","처음 보는 카드"),settingSteps("relearn_steps","틀린 복습 카드"))}
      ${hint("‘1분 10분’이면 1분 뒤, 그다음 10분 뒤에 봅니다. 비우면 Anki가 간격을 정합니다.")}
      ${toolGrid(numeric("maximum_review_interval","최대 복습 간격 (일)",1,36500),numeric("leech_threshold","자주 틀린 카드 기준 (회)"))}
      ${selectOpt("leech_action","자주 틀리면")}
      <div id="legacyOnly" hidden>${toolGroup("기존 복습 방식 세부값",toolGrid(numeric("graduating_interval_good","학습 완료 후 (일)",1,36500),numeric("graduating_interval_easy","쉬움 (일)",1,36500),
        numeric("minimum_lapse_interval","실패 후 최소 (일)",1,36500),numeric("initial_ease","초기 계수",1.3,5,.01),numeric("easy_multiplier","쉬움 보너스",1,5,.01),
        numeric("hard_multiplier","어려움 계수",.5,1.5,.01),numeric("interval_multiplier","간격 계수",.1,5,.01),numeric("lapse_multiplier","실패 후 비율",0,1,.01)))}</div>`;
    const order=`<h3>학습 순서</h3>
        ${toolGrid(selectOpt("new_card_gather_priority","새 카드 가져오기"),selectOpt("new_card_sort_order","새 카드 표시 순서"),
            selectOpt("new_mix","새 카드와 복습"),selectOpt("review_order","복습 순서"),selectOpt("interday_learning_mix","다음 날로 넘어온 학습"),selectOpt("new_card_insert_order","새 카드 저장 순서"))}
        ${toolGroup("같은 노트의 다른 카드를 내일까지 숨기기",checkOpt("bury_new","새 카드")+checkOpt("bury_reviews","복습 카드")+checkOpt("bury_interday_learning","다음 날로 넘어온 학습"),true)}
        ${toolGroup("소리와 시간",checkOpt("disable_autoplay","소리 자동 재생",true)+checkOpt("skip_question_when_replaying_answer","뒷면 재생 시 앞면 소리 제외")+
        checkOpt("show_timer","풀이 시간 표시")+checkOpt("stop_timer_on_answer","답을 보면 시간 측정 중지")+numeric("cap_answer_time_to_secs","답변 시간 기록 상한 (초)",1)+
        toolGrid(numeric("seconds_to_show_question","앞면 자동 진행 (초)",0,86400,.1),numeric("seconds_to_show_answer","뒷면 자동 진행 (초)",0,86400,.1),
                 selectOpt("question_action","앞면 시간이 지나면"),selectOpt("answer_action","뒷면 시간이 지나면"))+checkOpt("wait_for_audio","소리가 끝날 때까지 대기"))}`;
    modal("studio",deckPath(deck.name),
      `<div class="preset-switch">${optionBox("presetPicker","공유 설정",p.presets.map(row=>opt(row.id,row.name+"  /  "+row.count+"개 덱",id)).join(""))}
        ${tickbox("presetCopy","별도 설정으로 복사",false)}</div>
        <div id="copyNameSlot" hidden>${formText("새 설정 이름","presetName",deck.short+" 전용",'maxlength="150"')}</div>
        <div class="studio-tabs">${["복습 간격 (FSRS)","하루 분량","순서와 재생"].map((t,i)=>button("studioTab",t,"","",`data-index="${i}" aria-pressed="${i===0}"`)).join("")}</div>
        <div class="studio-panel">${learnMode}</div><div class="studio-panel" hidden>${daily}</div><div class="studio-panel" hidden>${order}</div>
        <div id="impact" hidden></div>`,
      `<small class="soft" id="appliedPreset"></small><span class="space"></span>`+saveTool("studioSaveOptions"),"wide preset-modal");
    changedMode();goalUpdate();updatePresetName();
}
function weightsText(values){return values.length?values.map(n=>Number(n.toFixed(5))).join(", "):"기본값";}
function updatePresetName(){
    const cp=one("#presetCopy").checked;
    one("#copyNameSlot").hidden=!cp;
    one("#appliedPreset").textContent=cp?"이 덱 전용":tool.preset.name+"  /  "+tool.preset.count+"개 덱";
}
function changedMode(){
    const on=one("#fsrs").checked;
    one("#memoryOptions").hidden=!on;
    one("#legacyOnly").hidden=on;
    one("#legacyInfo").hidden=on;
    one("#fsrs").nextElementSibling.nextElementSibling.textContent=on?"사용 중":"사용 안 함";
}
function goalUpdate(){
    const goal=Number(one("#retention").value);
    one("#percentText").textContent=goal+"%";
    one("#memoryCards").textContent=`100장 중 ${goal}장 기억하기`;
    all(".hundred i").forEach((v,i)=>v.classList.toggle("on",i<goal));
    all("[data-pct]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.pct)===goal));
    one("#retentionDetails").textContent=rangeHint(goal);
    const ratio=tool.costs?.[goal]/tool.costs?.[tool.base];
    const change=Math.round((ratio-1)*100);
    const el=one("#difference");
    el.textContent=goal===tool.base?"목표 변화 없음":Number.isFinite(change)?
        (change===0?"예상 부담이 비슷합니다":`예상 부담 약 ${Math.abs(change)}% ${change>0?"증가":"감소"}`):
        goal>tool.base?"복습이 더 잦아집니다":"복습 간격이 길어집니다";
    one("#studioCostLabel")?.remove();
    one("#predictResult").hidden=true;
}


function setStudioTab(i){
    all(".studio-tabs button",dlg).forEach((e,j)=>e.setAttribute("aria-pressed",i===j));
    all(".studio-panel",dlg).forEach((e,j)=>e.hidden=i!==j);
    one(".modal-body",dlg).scrollTop=0;
}
function validateSetting(el){
    if(el.checkValidity())return;
    const panel=el.closest(".studio-panel");
    if(panel)setStudioTab(all(".studio-panel",dlg).indexOf(panel));
    for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;
    el.focus();el.reportValidity();
    throw new Error((el.closest("label")?.firstElementChild?.textContent||"설정")+" 값을 확인하세요.");
}
function presetInput(){
    const {id,p,preset}=tool;
    const data={deck:id,preset:preset.id,version:p.version,changes:{},limits:{},
        fsrs:one("#fsrs").checked,percent:Number(one("#retention").value),copy:one("#presetCopy").checked};
    if(data.copy)data.name=one("#presetName").value.trim();
    for(const el of all("[data-setting]",dlg)){
        if(el.dataset.touched!=="1")continue;
        validateSetting(el);
        const k=el.dataset.setting;
        const value=el.type==="checkbox"?(el.dataset.invert?!el.checked:el.checked):
            el.dataset.steps?readSteps(el.value):Number(el.value);
        if(JSON.stringify(value)!==JSON.stringify(preset.fields[k]))data.changes[k]=value;
    }
    for(const el of all("[data-limit]",dlg)){
        validateSetting(el);
        const k=el.dataset.limit,v=el.value===""?null:Number(el.value);
        if(p.limits[k]!==v)data.limits[k]=v;
    }
    if(data.fsrs){
        if(!one("#onlyHere").checked){
            if(p.limits.desired_retention!==null)data.limits.desired_retention=null;
            if(Math.round(preset.fields.desired_retention*100)!==data.percent)data.changes.desired_retention=data.percent/100;
        }else if(data.percent!==tool.base)data.limits.desired_retention=data.percent/100;
        if(tool.fitted!==null)data.weights=tool.fitted;
        if(one("#fsrsSince").dataset.touched){
            validateSetting(one("#fsrsSince"));
            data.since=one("#fsrsSince").value;
        }
        data.reschedule=one("#fsrsReset").checked;
    }
    return data;
}
function displayAnalysis(target,html){
    const el=one("#"+target,dlg);
    el.hidden=false;el.innerHTML=html;
    el.scrollIntoView({block:"nearest"});
}
function forecastBars(r){
    if(r.empty)return hint("카드를 추가한 뒤 예상량을 확인하세요.");
    const sum=ns=>ns.reduce((a,b)=>a+b,0);
    const n=r.reviews.length,peak=Math.max(1,...r.reviews.map((v,i)=>v+r.new[i]));
    const total=sum(r.reviews),fresh=sum(r.new),mins=sum(r.seconds)/60;
    return `<div class="forecast-stats">
       <span>하루 평균 <b>${count(Math.round((total+fresh)/n))}장</b></span>
       <span>하루 <b>${mins&&mins<n?"1분 미만":count(Math.round(mins/n))+"분"}</b></span>
       <span>${n}일간 <b>${count(total+fresh)}장</b></span></div>
       <div class="forecast-bars">${r.reviews.map((v,i)=>`<span title="${i+1}일 차  /  복습 ${v}장  /  새 카드 ${r.new[i]}장">
           <i style="height:${100*r.new[i]/peak}%"></i><i style="height:${100*v/peak}%"></i></span>`).join("")}</div>
       <div class="salary"><span>1일 차</span><span>${n}일 차</span></div>
       <div class="plot-key"><span>복습 ${count(total)}장</span><span>새 카드 ${count(fresh)}장</span></div>
       ${hint("반복해서 푼 횟수도 포함합니다. 오늘 하루만 적용되는 한도는 반영하지 않습니다.")}`;
}
function setFit(values){
    tool.dirty=true;tool.fitted=values;tool.costs=null;
    one("#paramValues").textContent=weightsText(values);
    one("#accuracy").hidden=true;goalUpdate();
}
async function analyzeMemory(cmd){
    if(cmd==="studioDefaults"){
        setFit([]);
        displayAnalysis("fitResult",hint("저장하면 Anki 기본값으로 복원됩니다."));return;
    }
    const params=presetInput();
    const op={studioCost:"memoryWork",studioFit:"memoryFit",studioEval:"memoryEvaluate",
        studioBest:"memoryTarget",studioPredict:"memorySimulate"}[cmd];
    const key={studioCost:"difference",studioFit:"fitResult",studioEval:"accuracy",
        studioBest:"accuracy",studioPredict:"predictResult"}[cmd];
    const box=one("#"+key);
    box.setAttribute("aria-live","polite");
    box.hidden=false;box.textContent="계산 중…";
    let r;
    try{r=await api(op,params);}
    catch(e){box.textContent="계산하지 못했습니다.";throw e;}
    if(JSON.stringify(params)!==JSON.stringify(presetInput())){box.textContent="설정이 바뀌었습니다. 다시 계산하세요.";return;}
    if(cmd==="studioCost"){
        tool.costs=r.cost;goalUpdate();
        const label=document.createElement("div");
        label.id="studioCostLabel";
        const points=[85,90,95].filter(p=>r.cost[p]);
        if(points.length&&r.cost[tool.base]){
            label.innerHTML=points.map(p=>`<span>${p}% <b>${(r.cost[p]/r.cost[tool.base]).toFixed(2)}배</b></span>`).join("");
        }else label.textContent="비교하려면 복습 기록이 더 필요합니다.";
        one(".fsrs-diff").after(label);
    }else if(cmd==="studioPredict")displayAnalysis(key,forecastBars(r));
    else if(cmd==="studioEval"){
        displayAnalysis(key,r.enough?`<strong>예측 오차 ${(100*r.error).toFixed(1)}%p</strong>
           ${hint("기억할 확률과 실제로 맞힌 비율의 차이입니다. 0에 가까울수록 예측이 정확합니다.")}
           <small>RMSE (bins) ${r.error.toFixed(4)}  /  Log loss ${r.loss.toFixed(4)}</small>`:hint("예측 오차를 계산하려면 복습 기록이 더 필요합니다."));
    }else if(cmd==="studioFit"){
        const ready=r.enough&&!r.same&&r.healthy!==false;
        if(ready)setFit(r.params);
        displayAnalysis(key,!r.enough?hint("맞춤 간격을 정하려면 복습 기록이 더 필요합니다."):
           `<strong>복습 기록 ${count(r.items)}건 분석</strong>${hint(r.healthy===false?
               "오류가 커서 기존 값을 유지했습니다. 틀린 카드는 ‘다시’로 평가하세요.":
               r.same?"지금 설정을 그대로 쓰셔도 됩니다.":"저장하면 새 간격이 적용됩니다.")}`);
    }else displayAnalysis(key,r.empty?hint("카드가 없습니다."):
        `<strong>${r.target}%</strong>${hint("공부 시간 대비 기억하는 카드 수를 기준으로 추정한 값입니다.")}
        ${button("studioTarget","목표로 선택","","outline sm",`data-pct="${r.target}" data-return="1"`)}`);
}
function toolConfirm(msg,cmd,text,extra="",danger=false){
    const box=one(".modal-error",dlg);
    box.hidden=false;
    box.innerHTML=`<span>${h(msg)}</span>${button(cmd,text,"",danger?"danger sm":"outline sm",extra)}`;
    box.scrollIntoView({block:"nearest"});
    one("button",box).focus({preventScroll:true});
}
async function saveOptions(approved){
    const v=presetInput(),warnings=[];
    if(v.copy&&!v.name)throw new Error("설정 이름을 입력하세요.");
    if(v.fsrs!==tool.p.fsrs)warnings.push(`이 서재 전체에서 FSRS를 ${v.fsrs?"켭니다":"끕니다"}.`);
    if(!v.copy&&(Object.keys(v.changes).length||v.weights||v.since!==undefined)&&tool.preset.count>1)
        warnings.push(`‘${tool.preset.name}’을 쓰는 ${tool.preset.count}개 덱의 설정도 바뀝니다.`);
    if(v.reschedule)warnings.push("기존 카드의 복습일을 다시 계산합니다.");
    if(warnings.length&&approved!==JSON.stringify(v)){
        tool.pending=JSON.stringify(v);
        return toolConfirm(warnings.join(" "),"studioCommit","확인 후 저장");
    }
    await api("saveOptions",v);await studioDone("학습 설정을 저장했습니다.");
}


const cardSkins=[
    ["종이","font-family:serif; background:#fffbef; color:#43382f; line-height:1.85;"],
    ["맑은 밤","font-family:sans-serif; background:#102139; color:#f0f7ff; line-height:1.7;"],
    ["강의 노트","font-family:sans-serif; text-align:left; line-height:1.75; background:#f2f7ff; color:#233c64;"],
    ["고대비","font-weight:600; background:#101010; color:white; line-height:1.65;"]
];
function codeField(title,id,value,rows=5){
    return `<label class="field">${h(title)}<textarea id="${id}" class="source-text" spellcheck="false" dir="ltr" rows="${rows}">${h(value)}</textarea></label>`;
}
async function styleEdit(id){
    const p=await api("modelInfo",{model:id});
    tool={id,kind:"type",p,draft:structuredClone(p),active:0,tab:0,face:"front",dirty:false};
    renderStyle();
}
function readStyle(){
    const {draft:m,active}=tool;
    m.name=one("#typeName").value;
    m.css=one("#cssCode").value;
    const t=m.templates[active];
    t.name=one("#templateName").value;
    for(const k of ["front","back","browserFront","browserBack","deck"])t[k]=one("#code-"+k).value;
    for(const [i,f] of m.fields.entries()){
        for(const k of ["name","font","size","rtl","sticky"]){
            const el=one(`#field-${k}-${i}`);
            f[k]=el.type==="checkbox"?el.checked:el.type==="number"?Number(el.value):el.value;
        }
    }
    return {...m,model:tool.id,index:active};
}
function renderField(f,i){
    const {fields}=tool.draft;
    const id=k=>"field-"+k+"-"+i;
    const key=k=>`data-idx="${i}" ${k?"disabled":""}`;
    return `<div class="style-field">
        <div class="flex gap"><span>${i+1}</span>
           ${formText("필드 이름",id("name"),f.name,'maxlength="150"')}
           <div class="flex">${small("studioFieldUp","필드 위로","up","",key(!i))}
           ${small("studioFieldDown","필드 아래로","down","",key(i+1===fields.length))}
           ${small("studioFieldRemove",f.protected?"필수 필드":"필드 삭제","delete","danger-text",key(fields.length<2||f.protected))}</div></div>
        ${toolGroup("입력 창에서 표시",toolGrid(formText("글꼴",id("font"),f.font),formText("크기",id("size"),f.size,'type="number" min="1" max="999" required'))+
        tickbox(id("rtl"),"오른쪽에서 왼쪽으로",f.rtl)+tickbox(id("sticky"),"다음 카드에 입력값 유지",f.sticky))}
    </div>`;
}
function renderStyle(){
    const {draft:m,active,tab,face,p}=tool,t=m.templates[active];
    const picker=state.book.models.map(item=>opt(item.id,modelNames[item.name]||item.name,item.id===p.id?p.id:"")).join("");
    const doFields=m.fields.map((f,i)=>button("studioInsert",f.name,"plus","chip tiny",`data-idx="${i}"`)).join("");
    const chooseTemplate=optionBox("templatePicker","카드 서식",m.templates.map((c,i)=>opt(i,c.name,active)).join(""));
    const selectDeck=opt("","노트를 추가한 덱",t.deck)+deckOptions(t.deck,false,true);
    const missing=t.deck&&!state.book.decks.some(d=>d.id===t.deck&&!d.filtered);
    modal("style","카드 디자인",
      `<div class="style-type">${optionBox("modelPicker","노트 유형",picker)}
         <span>노트 ${count(p.count)}개에서 사용</span>
         ${button("studioModelCopy","유형 복제","decks","outline sm")}</div>
       <div class="style-preview">
         <div class="studio-tabs">${["앞면","뒷면","디자인","필드","유형 관리"].map((title,i)=>
            button("studioStyleTab",title,"","",`data-index="${i}" aria-pressed="${i===tab}"`)).join("")}</div>
         <div class="style-workbench">
           <div class="style-sources">
            <div class="style-block" ${tab>1?"hidden":""}>
              ${chooseTemplate}
              ${["front","back"].map((key,i)=>`<div${i===tab?"":" hidden"}>${codeField((i?"뒷면":"앞면")+" HTML","code-"+key,t[key],8)}</div>`).join("")}
              <div class="flex wrap gap inserts">${doFields}</div>
              ${toolGroup("서식별 설정",formText("서식 이름","templateName",t.name)+
                optionBox("code-deck","카드를 만들 덱",selectDeck+(missing?opt(t.deck,"이전 덱 유지",t.deck):""))+
                codeField("탐색용 앞면","code-browserFront",t.browserFront,2)+codeField("탐색용 뒷면","code-browserBack",t.browserBack,2)+
                (m.cloze?"":`<div class="flex wrap gap">${button("studioTemplateAdd","서식 추가","plus","outline sm")}
                  ${button("studioTemplateRemove","서식 삭제","delete","subtle sm danger-text",m.templates.length<2?"disabled":"")}</div>`))}
            </div>
            <div class="style-block" ${tab===2?"":"hidden"}>
              <div class="skin-grid">${cardSkins.map(([title],i)=>button("studioSkin",title,"","skin-"+i,`data-idx="${i}"`)).join("")}</div>
              ${hint("이 유형의 모든 카드에 적용됩니다.")}
              ${codeField("공통 CSS","cssCode",m.css,9)}
              ${button("studioRestoreCss","편집 전 디자인으로","undo","outline sm")}
            </div>
            <div class="style-block" ${tab===3?"":"hidden"}>
              ${m.fields.map(renderField).join("")}
              ${button("studioFieldAdd","필드 추가","plus","outline sm")}
            </div>
            <div class="style-block" ${tab===4?"":"hidden"}>
              ${formText("노트 유형 이름","typeName",m.name,'maxlength="150"')}
              ${hint("이름을 변경해도 기존 노트의 유형은 유지됩니다.")}
              ${button("studioDrop","유형 삭제","delete","outline danger-text",p.count||state.book.models.length<2?"disabled":"")}
              ${p.count?hint("사용 중인 유형은 삭제할 수 없습니다."):""}
            </div>
           </div>
           <div class="style-sample">
              <div class="flex between"><strong>미리 보기</strong><div class="flex gap">${["앞면","뒷면"].map((title,i)=>
                    button("studioFace",title,"","chip tiny",`data-side="${i?"back":"front"}" aria-pressed="${(face==="back")===!!i}"`)).join("")}</div></div>
              <iframe id="stylePreview" title="카드 미리 보기" sandbox="allow-same-origin" referrerpolicy="no-referrer"></iframe>
              <div id="styleWarning" class="tip" role="status"></div>
           </div>
         </div>
       </div>`,
      saveTool("studioStyleSave"),"wide styles-modal");
    schedulePreview(0);
}
function schedulePreview(wait=380){
    const generation=++previewGeneration;
    clearTimeout(previewTimeout);
    previewTimeout=setTimeout(async()=>{
        try{
            const data=readStyle();
            const r=await api("modelPreview",data);
            if(generation!==previewGeneration)return;
            const frame=one("#stylePreview"),fresh=frame.cloneNode(false);
            fresh.removeAttribute("src");fresh.removeAttribute("srcdoc");
            activateCard(fresh,r[tool.face],{...r,shown:tool.face==="back"},true);
            frame.replaceWith(fresh);
            one("#styleWarning").textContent="";
        }catch(e){
            if(generation!==previewGeneration||!one("#styleWarning"))return;
            one("#stylePreview").srcdoc="";
            one("#styleWarning").textContent="미리 볼 수 없습니다. 필드 이름과 서식을 확인하세요.";
        }
    },wait);
}
function styleOperation(cmd,data){
    const i=Number(data.idx);
    const m=readStyle(),fields=m.fields,templates=m.templates;
    if(cmd==="studioStyleTab"){
        tool.tab=Number(data.index);
        if(tool.tab<2)tool.face=tool.tab?"back":"front";
    }else if(cmd==="studioFace"){
        tool.face=data.side;
        for(const b of all("[data-side]",dlg))b.setAttribute("aria-pressed",b.dataset.side===tool.face);
        return schedulePreview(0);
    }else{
        tool.dirty=true;
        if(cmd==="studioInsert"){
            const input=one(tool.tab?"#code-back":"#code-front");
            input.setRangeText("{{"+fields[i].name+"}}",input.selectionStart,input.selectionEnd,"end");
            input.focus();return schedulePreview();
        }
        if(cmd==="studioSkin"||cmd==="studioRestoreCss"){
            const css=one("#cssCode");
            const original=css.value.replace(/\n?\/\* Calix Memoria \*\/\n\.card \{[^\n]*\}$/,"");
            css.value=cmd==="studioSkin"?original+"\n/* Calix Memoria */\n.card { "+cardSkins[i][1]+" }":tool.p.css;
            return schedulePreview();
        }
        if(cmd==="studioFieldUp"||cmd==="studioFieldDown"){
            const j=i+(cmd==="studioFieldUp"?-1:1);
            if(j>=0&&j<fields.length)[fields[i],fields[j]]=[fields[j],fields[i]];
        }else if(cmd==="studioFieldAdd"){
            fields.push({name:"필드 "+(fields.length+1),index:null,font:"Arial",size:20,rtl:false,sticky:false});
        }else if(cmd==="studioFieldRemove")fields.splice(i,1);
        else if(cmd==="studioTemplateAdd"){
            templates.push({...templates[tool.active],name:"카드 "+(templates.length+1),index:null});
            tool.active=templates.length-1;
        }else if(cmd==="studioTemplateRemove"){
            templates.splice(tool.active,1);
            tool.active=Math.max(0,tool.active-1);
        }
    }
    renderStyle();
    if(cmd==="studioFieldAdd")one("#field-name-"+(fields.length-1)).select();
    if(cmd==="studioTemplateAdd"){
        const el=one("#templateName");el.closest("details").open=true;el.select();
    }
}
async function styleSave(force){
    const m=readStyle(),{p}=tool;
    const lost=["fields","templates"].some(k=>p[k].some(t=>!m[k].some(f=>f.index===t.index)));
    const shape=lost||["fields","templates"].some(k=>m[k].some((f,i)=>f.index!==i));
    if(shape&&p.count&&!force){
        return toolConfirm(lost?`노트 ${count(p.count)}개에서 제거한 필드의 내용이나 해당 서식의 카드가 사라집니다. 전체 동기화가 필요할 수 있습니다.`:
            `노트 ${count(p.count)}개의 구성이 바뀝니다. 전체 동기화가 필요할 수 있습니다.`,"studioStyleCommit",lost?"삭제 후 저장":"저장", "",lost);
    }
    ++previewGeneration;clearTimeout(previewTimeout);
    await api("modelSave",{...m,structure:shape,drop:lost?p.name:null});
    await studioDone("카드 디자인을 저장했습니다.");
}


function forgetTool(){
    tool=null;++previewGeneration;clearTimeout(previewTimeout);
}
function toolDirty(){
    return !!(tool?.dirty&&(state.modal==="style"||state.modal==="studio"));
}
function startToolCopy(cmd){
    const {p,id}=tool;
    const model=cmd==="studioModelCopy",sub=cmd==="studioChild";
    const value=sub?"":(model?p.name:p.name.split("::").pop())+" 복사본";
    tool={p,id,kind:"name",action:cmd};
    modal("studio",model?"노트 유형 복제":sub?"하위 덱 만들기":"덱 설정 복사",
        formText(model?"유형 이름":"덱 이름","toolName",value,'maxlength="150"')+
        (model?hint("필드와 서식을 복제합니다. 기존 노트는 그대로 유지됩니다."):deckLocation(sub?id:deckParent(id))+(sub?"":hint("같은 학습 설정으로 빈 덱을 만듭니다."))),
        saveTool("studioCopySave",sub?"만들기":"복제"),"","#toolName");
    const input=one("#toolName");
    input.select();
}
function checkChange(cmd,info){
    if(!toolDirty())return false;
    tool.jump={cmd,info};
    toolConfirm("저장하지 않은 변경 사항이 사라집니다.","studioJump","변경 취소 후 이동","",true);
    return true;
}
async function studioCmd(cmd,data={}){
    const id=data.id||tool?.id;
    if(cmd==="studioJump"){
        const {cmd:next,info}=tool.jump;
        tool.dirty=false;
        return studioCmd(next,info);
    }
    if(["studioOptions","studioFilter","studioStyle","studioPreset","studioExam","studioModelCopy",
           "studioChild","studioCopy","studioDrop","studioRemove","studioUnbury","studioRebuild","studioEmpty"].includes(cmd)&&checkChange(cmd,data))return;
    if(cmd==="studioDeck")return studioDeck(id);
    if(cmd==="studioPreset")return drawPreset(id);
    if(cmd==="studioOptions")return studioOptions(id);
    if(cmd==="studioStyle")return styleEdit(id);
    if(cmd==="studioFilter")return studioFilter(id||"");
    if(cmd==="studioExam")return examPage({deck:id,group:"seen"});
    if(cmd==="studioTab")return setStudioTab(Number(data.index));
    if(cmd==="studioTarget"){
        one("#retention").value=data.pct;
        tool.dirty=true;
        goalUpdate();
        if(data.return)one(".recall-goal").scrollIntoView({block:"nearest"});
        return;
    }
    if(["studioFit","studioPredict","studioCost","studioBest","studioEval","studioDefaults"].includes(cmd))return analyzeMemory(cmd);
    if(cmd==="studioSaveOptions"||cmd==="studioCommit")return saveOptions(cmd==="studioCommit"?tool.pending:null);
    if(cmd==="studioChild"||cmd==="studioCopy"||cmd==="studioModelCopy")return startToolCopy(cmd);
    const {p}=tool;
    const params={deck:id,version:p.version};
    if(cmd==="studioCopySave"){
        const name=tool.action==="studioModelCopy"?one("#toolName").value.trim():deckTitle("toolName");
        if(!name||name.endsWith("::"))throw new Error("이름을 입력하세요.");
        if(tool.action==="studioModelCopy"){
            const r=await api("modelClone",{model:id,version:p.version,name});
            await refresh();return styleEdit(r.id);
        }
        await api(tool.action==="studioChild"?"deckCreate":"deckClone",{...params,name});
        return studioDone("덱을 만들었습니다.");
    }
    if(cmd==="studioRemove")return toolConfirm(
        `삭제할 덱　${deckPath(p.name)}${p.children?` (하위 덱 ${p.children}개 포함)`:""}. `+
        (p.filtered?"필터 덱의 카드는 원래 덱으로 돌아갑니다.":`카드 ${count(p.cards)}장과 다른 카드가 없는 노트도 삭제됩니다.${p.children?"":" 직후 실행 취소로 되돌릴 수 있습니다."}`),
        "studioDelete","덱 삭제","",true);
    if(cmd==="studioDrop")return toolConfirm(`사용하지 않는 ‘${p.name}’ 유형과 서식을 삭제합니다. 전체 동기화가 필요할 수 있습니다.`,
        "studioDestroy","유형 삭제","",true);
    if(cmd==="studioDestroy"){
        await api("modelDrop",{model:id,name:p.name,version:p.version});
        return studioDone("노트 유형을 삭제했습니다.");
    }
    if(cmd==="studioDeckSave"){
        await api("deckSave",{...params,name:deckTitle("deckTitle"),desc:one("#deckDesc")?.value||""});
        return studioDone("덱을 저장했습니다.");
    }
    if(cmd==="studioFilterSave"){
        const terms=[0,1].map(i=>{
            const search=one("#rule"+i).value.trim();
            if(i===1&&!search)return null;
            if(!search)throw new Error("검색식을 입력하세요.");
            validateSetting(one("#max"+i));
            return {search,limit:Number(one("#max"+i).value),order:Number(one("#order"+i).value)};
        }).filter(Boolean);
        await api("filterSave",{...params,terms,name:deckTitle("filterTitle"),reschedule:one("#filterSchedule").checked});
        return studioDone("필터 덱에 카드를 모았습니다.");
    }
    const simple={studioUnbury:["deckUnbury","덱의 숨김을 해제했습니다."],studioRebuild:["deckRebuild","카드를 다시 모았습니다."],
        studioDelete:["deckRemove","덱을 삭제했습니다."],studioEmpty:["deckEmpty","카드를 원래 덱으로 보냈습니다."]};
    if(simple[cmd]){
        await api(simple[cmd][0],{...params,name:p.name});
        return studioDone(simple[cmd][1]);
    }
    if(cmd==="studioStyleSave"||cmd==="studioStyleCommit")return styleSave(cmd==="studioStyleCommit");
    if(tool.kind==="type")return styleOperation(cmd,data);
}
document.addEventListener("input",event=>{
    if(!tool||!dlg.contains(event.target))return;
    const el=event.target;
    if(["modelPicker","templatePicker","presetPicker"].includes(el.id))return;
    tool.dirty=true;
    el.dataset.touched="1";
    one(".modal-error",dlg).hidden=true;
    if(tool.kind==="options"){
        tool.pending=null;
        one("#predictResult").hidden=true;
        if(el.id==="retention")goalUpdate();
        else if(el.id==="presetCopy")updatePresetName();
        else if(el.id==="fsrs")changedMode();
        else if(el.id==="fsrsSince"){
            one("#accuracy").hidden=true;
            if(tool.fitted!==null){
                tool.fitted=null;
                one("#fitResult").hidden=true;
                one("#paramValues").textContent=weightsText(tool.preset.weights);
            }
        }
    }else if(tool.kind==="type"&&!event.isComposing)schedulePreview();
});
document.addEventListener("change",event=>{
    if(!tool||!dlg.contains(event.target))return;
    const el=event.target,id=el.value;
    if(el.id==="templatePicker"){
        readStyle();tool.active=Number(id);renderStyle();
    }else if(el.id==="modelPicker"||el.id==="presetPicker"){
        el.value=el.id==="modelPicker"?tool.id:tool.preset.id;
        run(()=>studioCmd(el.id==="modelPicker"?"studioStyle":"studioPreset",{id}));
    }
});
