"use strict";

function exportList(selection){
    const mode=selection?"선택한 카드 내보내기":"표로 내보내기";
    const choices=selection?{apkg:"Anki 덱 (.apkg)",notes:"노트 (.tsv)",cards:"카드 앞뒷면 (.tsv)"}:
        {notes:"노트 (.tsv)",cards:"카드 앞뒷면 (.tsv)"};
    modal("tableOut",mode,`<div class="settings-flow">
        ${selection?`<p>선택한 카드　${count(selectedCount())}장</p>`:optionBox("outDeck","대상",deckOptions("",true))}
        ${optionBox("outKind","파일 형식",pickOption(choices,selection?"apkg":"notes"))}
        <div id="outOptions"></div></div>`,toolClose()+button("tableWrite","내보내기","arrowOut","primary"));
    const kind=one("#outKind");
    kind.onchange=()=>{
        const packageMode=kind.value==="apkg";
        one("#outOptions").innerHTML=`<div class="settings-flow">${packageMode?
            tickbox("outHistory","복습 기록과 덱 설정 포함",false)+tickbox("outMedia","미디어 포함",true)+
            hint("선택한 카드와 같은 노트에서 만든 다른 카드도 들어갑니다."):
            tickbox("outHtml","HTML 서식 유지",true)+(kind.value==="notes"?tickbox("outGuid","노트 식별자 포함",true):"")+
            hint("탭으로 열을 구분합니다. 미디어 원본과 복습 기록은 들어가지 않습니다.")}</div>`;
    };
    kind.onchange();
}
async function writeList(){
    const kind=one("#outKind").value;
    const options=one("#outDeck")?{deck:one("#outDeck").value}:{selection:true,...selectParams()};
    const payload={...options,history:!!one("#outHistory")?.checked,media:!!one("#outMedia")?.checked,
        guid:!!one("#outGuid")?.checked,cards:kind==="cards",html:!!one("#outHtml")?.checked};
    const r=await api(kind==="apkg"?"exportSelection":"exportCsv",payload);
    if(!r)return;
    closeDialog();notify(`${r.name} 저장 완료`);
}
async function previewTable(options=null){
    const info=options?await api("csvRemap",options):await api("csvPreview");
    if(!info)return;
    const colOptions=(i)=>opt("0","연결 안 함",String(i))+
        Array.from({length:info.width},(_,j)=>opt(String(j+1),
            `${j+1}열　${info.labels[j]||info.rows[0][j]?.slice(0,28)||""}`,String(i))).join("");
    const models=state.book.models.filter(m=>!m.occlusion);
    const model=info.byModel?"":models.find(m=>m.id===info.model)?.id||models[0]?.id;
    const summary=`<div class="table-sample"><table><thead><tr>${Array.from({length:info.width},(_,i)=>
        `<th>${i+1}열　${h(info.labels[i])}</th>`).join("")}</tr></thead><tbody>${info.rows.map(row=>
            `<tr>${row.map((s,j)=>`<td dir="auto">${h(j+1===info.byDeck?deckPath(s):s)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    const separators=["탭","세로줄 (|)","세미콜론 (;)","콜론 (:)","쉼표 (,)","공백"];
    modal("tableIn","표 가져오기",`<div class="settings-flow"><strong>${h(info.name)}</strong>${summary}
        ${toolGrid(optionBox("delimiter","구분 기호",pickOption(separators,info.delimiter)),
           info.byDeck?hint(`${info.byDeck}열의 덱 이름을 사용합니다.`):optionBox("tableDeck","덱",deckOptions(info.deck,false,true)))}
        ${info.byModel?hint(`${info.byModel}열의 노트 유형과 파일에 지정된 열 순서를 따릅니다.`):
            optionBox("tableModel","노트 유형",models.map(m=>opt(m.id,modelNames[m.name]||m.name,model)).join(""))}
        <div class="tool-grid" id="mapping"></div>
        ${optionBox("dupeChoice","같은 노트를 찾으면",pickOption(["기존 노트 수정","기존 노트 유지","별도 노트로 추가"],1))}
        ${tickbox("tableHtml","HTML 서식 사용",info.html)}
        <p id="importCaution" class="tip"></p></div>`,
        toolClose()+button("tableDo","가져오기","arrowIn","primary",`data-id="${h(info.token)}"`),"wide");
    const delimiter=one("#delimiter");
    delimiter.disabled=info.force;
    delimiter.onchange=()=>run(()=>previewTable({token:info.token,delimiter:Number(delimiter.value)}));
    const type=one("#tableModel");
    if(type){
        type.onchange=()=>{
            const labels=info.labels.map(x=>x.trim().toLowerCase());
            const fields=models.find(x=>x.id===type.value).fields;
            const reserved=new Set([info.byDeck,info.guid]);
            const tag=labels.findIndex(x=>/^(tag|tags|태그)$/.test(x))+1||
                (info.tags>fields.length&&info.tags<=info.width?info.tags:0);
            if(tag)reserved.add(tag);
            const picks=fields.map(field=>{
                const col=labels.findIndex((x,j)=>!reserved.has(j+1)&&x&&
                    (x===field.toLowerCase()||x===fieldNames[field]))+1;
                if(col)reserved.add(col);
                return col;
            });
            const available=Array.from({length:info.width},(_,i)=>i+1).filter(i=>!reserved.has(i));
            one("#mapping").innerHTML=fields.map((f,i)=>optionBox("tableCol"+i,fieldLabel(f,fields),
                colOptions(picks[i]||available.shift()||0))).join("")+optionBox("tableTags","태그",colOptions(tag));
        };
        type.onchange();
    }
    const choice=one("#dupeChoice");
    choice.onchange=()=>one("#importCaution").textContent=choice.value==="0"?
        "같은 노트의 기존 내용을 덮어씁니다. 가져오기 전에 서재를 백업하세요.":"";
    choice.onchange();
}
async function importTable(token){
    const props={token,deck:one("#tableDeck")?.value,model:one("#tableModel")?.value,
        columns:all("#mapping select[id^=tableCol]").map(el=>Number(el.value)),tags:Number(one("#tableTags")?.value||0),
        duplicates:Number(one("#dupeChoice").value),html:one("#tableHtml").checked};
    const next=async()=>{
        const r=await api("csvApply",props);
        await redraw();
        const results=[["추가",r.added],["수정",r.updated],["중복",r.duplicates],["다른 유형",r.conflict],
           ["첫 필드 일치",r.first],["빈 첫 필드",r.empty],["덱 없음",r.missingDeck],["유형 없음",r.missingType]];
        modal("tableDone","가져오기 결과",`<div class="history-metrics">${results.filter(([_,n],i)=>n||i===0).map(([s,n])=>
          `<div><small>${s}</small><b>${count(n)}개</b></div>`).join("")}</div>`,button("cancel","닫기","","primary"));
    };
    if(props.duplicates===0)return confirmBox("기존 노트를 수정할까요?",
        "<p>같은 노트의 내용이 바뀝니다. 다음 동기화 때 다른 기기에도 반영됩니다.</p>","수정",next,"edit",true);
    return next();
}
async function tableCommand(cmd,id){
    if(cmd==="tableIn")return previewTable();
    if(cmd==="tableDo")return importTable(id);
    if(cmd==="tableOut"||cmd==="tableSelected")return exportList(cmd==="tableSelected");
    if(cmd==="tableWrite")return writeList();
    if(cmd==="tableBackup"){
        const save=async()=>{
            if(dlg.open)closeDialog();
            const file=await api("exportCollection");
            if(file){await refresh();notify(`${file.name} 백업 완료　/　${count(file.count)}장`);}
        };
        if(state.book.undo||state.book.redo)return confirmBox("전체 백업을 만들까요?",
            "<p>백업 후에는 지금까지의 편집을 되돌릴 수 없습니다. 카드와 복습 기록은 유지됩니다.</p>","백업",save,"arrowOut");
        return save();
    }
}
