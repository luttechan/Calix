"use strict";
const reviewPrefs={
    show_remaining_due_counts:["남은 카드 수 표시"],
    show_intervals_on_buttons:["평가 버튼에 다음 복습 간격 표시"],
    hide_audio_play_buttons:["재생 버튼 숨기기"],
    interrupt_audio_when_answering:["정답을 보면 앞면 음성 중단"],
    load_balancer_enabled:["복습량 분산","비슷한 날짜 중 복습할 카드가 적은 날을 우선합니다."],
    fsrs_short_term_with_steps_enabled:["짧은 복습 간격도 FSRS로 계산","학습 중인 카드의 다음 복습 시각에 영향을 줍니다."],
    adding_defaults_to_current_deck:["카드를 추가할 때 현재 덱 사용"],
    ignore_accents_in_search:["검색할 때 악센트 무시","예를 들어 cafe를 검색하면 café도 찾습니다."],
    paste_strips_formatting:["서식 없이 붙여넣기"],
    paste_images_as_png:["붙여넣은 그림을 PNG로 저장"]
};
let preferencesBefore=null;
async function preferenceForm(){
    const values=await api("preferences");
    preferencesBefore=values;
    const tick=(k)=>tickbox("opt-"+k,reviewPrefs[k][0],values[k],reviewPrefs[k][1]||"");
    const row=(keys)=>`<div class="preference-list">${keys.map(tick).join("")}</div>`;
    const keys=Object.keys(reviewPrefs);
    const minutes=(label,key,max=1440)=>formText(label,"opt-"+key,values[key]/60,
        `type="number" min="0" max="${max}" step="1"`);
    modal("prefs","학습 환경",`<div class="settings-flow">
        <section><h3>하루 기준</h3>${toolGrid(
            optionBox("opt-rollover","다음 날로 넘어가는 시각",Array.from({length:24},(_,n)=>opt(String(n),String(n).padStart(2,"0")+":00",String(values.rollover))).join("")),
            minutes("학습 카드를 미리 볼 시간 (분)","learn_ahead_secs"))}
            ${hint("새 카드가 모두 끝나면 이 시간 안에 다시 볼 학습 카드를 앞당겨 보여 줍니다.")}</section>
        <section><h3>복습 화면</h3>${row(keys.slice(0,4))}
            ${formText("휴식 알림 간격 (분)","opt-time_limit_secs",values.time_limit_secs/60,'type="number" min="0" max="1440" step="1"')}
            ${hint("0이면 휴식 알림을 끕니다.")}</section>
        ${toolGroup("복습 일정",row(keys.slice(4,6)))}
        ${toolGroup("카드 추가와 검색",row(keys.slice(6)))}
        </div>`,saveTool("prefsSave"),"wide");
}
async function preferenceSave(){
    const changes={};
    for(const name of Object.keys(preferencesBefore)){
        const el=one("#opt-"+name);
        if(!el)continue;
        let v=el.type==="checkbox"?el.checked:Number(el.value);
        if(el.type==="number"&&(!el.value||!el.reportValidity()))return;
        if(name.endsWith("_secs"))v=Math.round(v*60);
        if(preferencesBefore[name]!==v)changes[name]=v;
    }
    if(Object.keys(changes).length)await api("setPreferences",{before:preferencesBefore,changes});
    closeDialog();await redraw();
}
function moreToday(id){
    const deck=state.book.decks.find(d=>d.id===id&&!d.filtered)||state.book.decks.find(d=>!d.filtered);
    if(!deck)return;
    modal("extend","오늘 더 공부하기",`<div class="settings-flow">
        ${optionBox("extraDeck","덱",deckOptions(deck.id,false,true))}
        ${toolGrid(formText("새 카드 추가 (장)","extraNew",0,'type="number" min="0" max="9999"'),
            formText("복습 카드 추가 (장)","extraReview",0,'type="number" min="0" max="9999"'))}
        ${hint("이 덱과 상위 덱의 오늘 한도를 늘립니다. 내일은 원래 한도로 돌아갑니다.")}
        </div>`,saveTool("extendSave","한도 늘리기"),"","#extraNew");
}
async function extendToday(){
    const id=one("#extraDeck").value;
    await api("extendDay",{deck:id,new:one("#extraNew").value,review:one("#extraReview").value});
    closeDialog();await refresh();
    const deck=state.book.decks.find(d=>d.id===id);
    if(deck&&amount(deck))return learn({deck:id});
    await today(false);
    notify("이 덱에 지금 더 볼 카드가 없습니다.");
}
function finishMessage(q,practice){
    if(practice)return "복습 일정은 그대로입니다.";
    const c=q.counts||{};
    const notes=[];
    if(c.learning&&c.seconds>0&&c.seconds<86400)notes.push(`약 ${count(Math.ceil(c.seconds/60))}분 뒤에 학습 카드가 있습니다.`);
    if(c.new||c.review)notes.push(`오늘의 ${c.new&&c.review?"학습":c.new?"새 카드":"복습"} 한도에 도달했습니다.`);
    if(c.hidden)notes.push("내일까지 숨긴 카드가 있습니다.");
    if(c.filtered&&!notes.length)notes.push("필터 덱에 남은 카드가 없습니다.");
    return notes.join(" ")||"같은 카드를 더 연습해도 다음 복습일은 바뀌지 않습니다.";
}
function formatMoment(utc,time=true){
    if(!utc)return "기록 없음";
    return new Date(utc*1000).toLocaleString("ko-KR",{year:"numeric",month:"short",day:"numeric",
        ...(time?{hour:"2-digit",minute:"2-digit"}:{})});
}
function elapsedDuration(secs){
    if(secs>=86400)return count(Math.round(secs/86400))+"일";
    if(secs>=3600)return count(Math.floor(secs/3600))+"시간";
    if(secs>=60)return count(Math.floor(secs/60))+"분";
    return count(Math.round(secs*10)/10)+"초";
}
async function cardHistory(id,offset=0){
    const result=await api("cardHistory",{id,offset});
    const r=result;
    const attrs=`data-id="${r.id}"`;
    const metric=(key,v)=>`<div><small>${h(key)}</small><b>${h(v)}</b></div>`;
    const recall=r.fsrs&&r.memory;
    const pool=[
        metric("복습 기록",count(r.reviews)+"회"),
        metric("복습 중 잊은 횟수",count(r.lapses)+"회"),
        metric("평균 응답",elapsedDuration(r.average)),
        metric("총 학습",elapsedDuration(r.total))
    ].join("");
    const logs=r.logs.map(x=>`<tr><td>${formatMoment(x.time)}</td>
        <td>${["일정 변경","다시","어려움","알맞음","쉬움"][x.rating]||"기타"}</td>
        <td>${x.interval?elapsedDuration(x.interval):"—"}</td><td>${elapsedDuration(x.seconds)}</td></tr>`).join("");
    const pager=(offset,label,disabled)=>button("cardHistory",label,"","subtle sm",attrs+` data-offset="${offset}" ${disabled?"disabled":""}`);
    stopMedia();
    modal("history","카드 기록",`<div class="settings-flow">
        <div><p class="eyebrow">${h(deckPath(r.deck))}</p><h3>${h(modelNames[r.model]||r.model)}　/　${h(r.template)}</h3>
        <p class="tip">${r.due?"다음 복습　"+formatMoment(r.due):r.position?"새 카드　"+count(r.position)+"번째":"복습일 미정"}</p></div>
        <div class="history-metrics">${pool}</div>
        ${recall?`<div class="memory-state"><div class="between flex"><strong>지금 떠올릴 확률</strong><b>${Math.round(r.recall*100)}%</b></div>
            <div class="progress-bar"><i style="width:${Math.max(0,Math.min(100,r.recall*100))}%"></i></div>
            <small>기억할 확률이 90%가 되는 시점　학습 후 약 ${count(Math.round(r.memory.stability*10)/10)}일　/　난이도 ${count(Math.round(r.memory.difficulty*10)/10)}점</small>
            ${hint("지금까지의 복습 기록으로 FSRS가 추정한 값입니다.")}</div>`:""}
        ${logs?`<section><h3>최근 학습</h3><table class="history-table"><thead><tr><th>학습일</th><th>평가</th><th>복습 간격</th><th>소요 시간</th></tr></thead><tbody>${logs}</tbody></table>
            ${r.count>50?`<div class="between flex">${pager(r.offset-50,"이전",!r.offset)}<span>${r.offset+1} ~ ${r.offset+r.logs.length} / ${count(r.count)}회</span>${pager(r.offset+50,"다음",r.offset+r.logs.length>=r.count)}</div>`:""}</section>`:""}
        ${toolGroup("상세 정보",`<div class="history-metrics">
            ${metric("저장한 날",formatMoment(r.created,false))}${metric("옵션 그룹",r.preset)}
            ${metric("카드 번호",r.id)}${metric("노트 번호",r.nid)}
        </div>`)}
      </div>`,button("cancel","닫기","","outline")+button("preview","카드 보기","card","primary",attrs),"wide");
}

const pacing={auto:false,timer:0,phase:0,elapsed:0,session:0,nextBreak:0,waiting:false,paused:false};
function clearPacing(){
    clearTimeout(pacing.timer);
    pacing.timer=0;pacing.waiting=false;
}
function newSession(){
    clearPacing();
    Object.assign(pacing,{auto:false,session:performance.now(),nextBreak:0,paused:false});
}
function canAdvance(q){return q.mode==="review"&&!!(q.options?.frontTime||q.options?.backTime);}
function autoSwitch(q){
    return canAdvance(q)?button("autoAdvance","자동 넘김",pacing.auto?"pause":"play","chip sm",
        `aria-pressed="${pacing.auto}" title="덱 설정의 시간과 평가 적용"`):"";
}
function chooseAdvance(){
    const q=state.review;
    if(!q||!canAdvance(q))return;
    const activate=()=>{
        pacing.auto=!pacing.auto;
        one("[data-cmd=autoAdvance]").outerHTML=autoSwitch(q);
        timeReview(q,false);
    };
    if(pacing.auto)return activate();
    const o=q.options,after=["카드를 내일까지 숨깁니다","‘다시’로 기록합니다","‘알맞음’으로 기록합니다","‘어려움’으로 기록합니다","알림을 표시합니다"];
    confirmBox("자동으로 넘길까요?",`
        ${o.frontTime?`<p>앞면을 ${count(o.frontTime)}초 동안 보여 준 뒤 ${o.frontAction?"알림을 표시합니다":"정답을 표시합니다"}.</p>`:""}
        ${o.backTime?`<p>뒷면을 ${count(o.backTime)}초 동안 보여 준 뒤 ${after[o.backAction]||"자동 넘김을 멈춥니다"}.</p>`:""}
        ${o.waitForAudio?"<p>음성이 끝나면 넘어갑니다.</p>":""}`,"자동 넘김 시작",()=>{closeDialog();activate();},"play");
}
function timeReview(q,fresh=false){
    clearPacing();
    if(!q.options||q.mode!=="review")return;
    const o=q.options,clock=one("#elapsed");
    const delay=pacing.auto?Number(q.shown?o.backTime:o.frontTime)*1000:0;
    if(fresh)pacing.elapsed=performance.now();
    const t0=performance.now(),end=o.stopTimer&&q.shown?(q.flippedAt||t0):null;
    const initial=q.shown;
    let last=t0,spent=0;
    const tick=()=>{
        if(q!==state.review||state.page!=="review"||q.shown!==initial)return;
        const now=performance.now();
        const busy=dlg.open||document.hidden||pacing.paused||state.busy||!one(".review .card-face[data-loaded]");
        const delta=now-last;
        if(!busy&&delta<1300)spent+=delta;
        last=now;
        const seconds=Math.max(0,Math.floor(((end||now)-pacing.elapsed)/1000));
        if(clock){
            const v=Math.min(seconds,o.maximum);
            const label=Math.floor(v/60)+":"+String(v%60).padStart(2,"0");
            if(clock.textContent!==label)clock.textContent=label;
            clock.classList.toggle("overtime",seconds>=o.maximum);
        }
        if(delay&&spent>=delay&&!busy){
            const clip=one("#player audio,.face-media video");
            const audio=frames.get(one(".card-face"));
            const wait=o.waitForAudio&&((clip&&!clip.ended&&!clip.paused)||trackQueue||audio?.playing||globalThis.speechSynthesis?.speaking);
            if(!wait){
                const task=q.shown?o.backAction:o.frontAction;
                if(!q.shown&&task===0)return run(()=>flip());
                if(q.shown&&task===0)return run(async()=>displayReview(await api("reviewBury",{token:q.token})));
                if(q.shown&&[1,2,3].includes(task))return run(()=>grade([0,1,3,2][task]));
                notify(q.shown?"다음 카드를 볼 시간입니다.":"정답을 확인할 시간입니다.");
                return;
            }
        }
        if(delay||(clock&&!end&&seconds<o.maximum))pacing.timer=setTimeout(tick,delay?160:Math.max(140,1005-((now-pacing.elapsed)%1000)));
    };
    tick();
}
function pauseOnLimit(q){
    const interval=(q.options?.sessionTime||0)*1000;
    if(!interval||q.mode!=="review"||!pacing.session)return;
    if(!pacing.nextBreak)pacing.nextBreak=pacing.session+interval;
    if(performance.now()<pacing.nextBreak)return;
    pacing.nextBreak=performance.now()+interval;
    modal("rest","잠깐 쉴까요?",`<p>${count(Math.round((performance.now()-pacing.session)/60000))}분 동안 ${count(state.runs)}번 복습했습니다.</p>`,
        button("endSession","오늘의 학습","left","outline")+button("cancel","계속하기","play","primary"));
}
async function compareTyped(q,value){
    const target=one(".typed-result");
    if(!target||!value.trim()||!q.expected)return;
    try{
        const rows=await api("compareAnswer",{actual:value,expected:q.expected,combining:q.combining,ignoreCase:q.ignoreCase});
        if(!target.isConnected||q!==state.review||!rows.length)return;
        q.comparison=rows;
        updateTypedResult(one(".card-face")?.contentDocument,q);
        target.classList.add("comparison");
        target.innerHTML=rows.map((line,i)=>`<span><small>${i?"정답":"내 답"}</small><bdi dir="auto">${line.map(([key,segment])=>`<span class="${h(key)}">${h(segment)}</span>`).join("")}</bdi></span>`).join("");
    }catch{}
}
