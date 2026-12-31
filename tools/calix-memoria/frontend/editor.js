"use strict";

function setupFieldNavigation(names){
    const inputs=all(".note-field:not([hidden]) textarea",dlg);
    if(inputs.length<2&&!state.draft.maskEditor)return;
    const choices=inputs.map(input=>{
        const name=names[Number(input.dataset.index)];
        return opt(input.id,fieldLabel(name,names),document.activeElement?.id);
    });
    if(state.draft.maskEditor)choices.unshift(opt("maskCanvas","그림과 가림 영역","maskCanvas"));
    choices.push(opt("tags","태그"));
    one("#popupHeading",dlg).insertAdjacentHTML("afterend",
        `<label class="field-jump">필드 이동<select id="fieldJump">${choices.join("")}</select></label>`);
    const jump=one("#fieldJump",dlg);
    for(const input of [...inputs,one("#tags",dlg),one("#maskCanvas",dlg)]){
        input?.addEventListener("focus",()=>{jump.value=input.id;});
    }
    jump.onchange=()=>{
        const input=document.getElementById(jump.value);
        input.focus({preventScroll:true});
        const row=input.closest(".note-field,.mask-tools,.field")||input;
        row.scrollIntoView({block:"nearest"});
    };
}
function originalField(index,input){
    return state.draft.html[index]===state.draft.initialHtml[index]&&input.value===input.defaultValue;
}
function fieldChanged(index){
    const draft=state.draft;
    if(!draft.id){draft.dirty=true;return;}
    const input=one("#f-"+index);
    one(".field-reset",input.closest(".note-field")).hidden=originalField(index,input);
    draft.dirty=!!one(".field-reset:not([hidden])",dlg)||one("#tags").value!==draft.tags||
        !!(draft.maskEditor?.history.length||draft.maskEditor?.imgMarkup);
}
function restoreField(index){
    const input=one("#f-"+index);
    if(!state.draft?.id||!input)return;
    const raw=state.draft.initialHtml[index];
    input.value=input.defaultValue;
    state.draft.html[index]=raw;
    input.classList.toggle("raw",raw);
    one(`[data-cmd=html][data-idx="${index}"]`,dlg).setAttribute("aria-pressed",String(raw));
    fieldChanged(index);
    one(".modal-error",dlg).hidden=true;
    input.focus();
}

const toField = s=>h(s).replaceAll("\n","<br>");
function replaceFragment(index,fragment,range,highlight=false){
    const el=one("#f-"+index);
    if(!el||!state.draft)return;
    const [first,last]=range||[el.selectionStart,el.selectionEnd];
    let prefix=el.value.slice(0,first), suffix=el.value.slice(last);
    if(!state.draft.html[index]){
        prefix=toField(prefix);
        suffix=toField(suffix);
        state.draft.html[index]=true;
        el.classList.add("raw");
        one(`[data-cmd=html][data-idx="${index}"]`,dlg).setAttribute("aria-pressed","true");
    }
    el.value=prefix+fragment+suffix;
    const end=prefix.length+fragment.length;
    el.setSelectionRange(highlight?prefix.length:end,end);
    fieldChanged(index);
    el.focus();
}
function formatSelection(index,type){
    if(!["b","i","u","sup","sub"].includes(type))return;
    const el=one("#f-"+index);
    if(!el)return;
    const selection=el.value.slice(el.selectionStart,el.selectionEnd);
    const text=state.draft.html[index]?selection:toField(selection);
    replaceFragment(index,`<${type}>${text}</${type}>`,null,true);
    const first=el.selectionStart+type.length+2;
    el.setSelectionRange(first,first+text.length);
}
async function bitmap(file){
    if(!file||!/^image\/(png|jpe?g|webp|bmp|gif)$/i.test(file.type)||file.size>20*1024*1024)
        throw new Error("지원하는 그림 파일을 선택하세요. 큰 이미지는 파일로 첨부할 수 있습니다.");
    const png=state.book.prefs?.paste_images_as_png;
    const pic=await createImageBitmap(file);
    let encoded;
    try{
        if(!pic.width||!pic.height||pic.width*pic.height>24000000)
            throw new Error("큰 이미지는 파일로 첨부하세요.");
        const plane=document.createElement("canvas");
        plane.width=pic.width;plane.height=pic.height;
        const ctx=plane.getContext("2d");
        if(!png){ctx.fillStyle="#fff";ctx.fillRect(0,0,pic.width,pic.height);}
        ctx.drawImage(pic,0,0);
        encoded=plane.toDataURL(png?"image/png":"image/jpeg",0.95).split(",")[1];
    }finally{pic.close();}
    return api("pasteImage",{data:encoded});
}
document.addEventListener("paste",e=>{
    if(state.modal!=="edit"||!state.draft||!e.clipboardData)return;
    const el=e.target, draft=state.draft;
    const img=Array.from(e.clipboardData.files).find(f=>f.type.startsWith("image/"));
    const isField=el.matches("textarea[data-index]");
    if(img&&draft.maskEditor&&!isField&&!el.matches("input,textarea,select")){
        e.preventDefault();
        run(async()=>setMaskImage(await bitmap(img)));
        return;
    }
    if(!isField)return;
    const i=Number(el.dataset.index);
    const rich=e.clipboardData.getData("text/html");
    if(!img&&(!rich||draft.html[i]||state.book.prefs?.paste_strips_formatting))return;
    e.preventDefault();
    const original=el.value,range=[el.selectionStart,el.selectionEnd];
    const text=e.clipboardData.getData("text/plain");
    run(async()=>{
        const fragment=img?(await bitmap(img)).markup:await api("pasteRich",{html:rich});
        if(draft!==state.draft||!el.isConnected)return;
        if(original!==el.value)throw new Error("내용이 바뀌었습니다. 다시 붙여넣으세요.");
        if(fragment)replaceFragment(i,fragment,range);
        else if(text){el.setRangeText(text,...range,"end");fieldChanged(i);}
    });
});
document.addEventListener("keydown",e=>{
    if(state.modal!=="edit"||e.defaultPrevented||e.isComposing||!e.target.matches("textarea[data-index]")||
       !(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey)return;
    const key=e.key.toLowerCase();
    if(["b","i","u"].includes(key)){
        e.preventDefault();
        formatSelection(Number(e.target.dataset.index),key);
    }
});

// Preserve foreign shapes and the exact original cloze numbers. Existing cards retain their review history.
function readMasks(raw){
    const shapes=[];
    const pattern=/\{\{c(\d+)::image-occlusion:([a-z]+):([^{}]*)\}\}/gi;
    for(const match of raw.matchAll(pattern)){
        const attrs=Object.fromEntries(match[3].split(":").map(pair=>pair.split("=")));
        const kind=match[2],num=k=>Number(attrs[k]);
        const x=num("left"),y=num("top"),w=kind==="rect"?num("width"):num("rx")*2,
              h=kind==="rect"?num("height"):num("ry")*2;
        const movable=["rect","ellipse"].includes(kind)&&!num("angle")&&x>=0&&y>=0&&x+w<=1.0001&&y+h<=1.0001&&w>0&&h>0;
        shapes.push({kind,id:Number(match[1]),x,y,w,h,movable,original:match[0],start:match.index});
    }
    return shapes;
}
function maskData(s){
    const f=n=>Number(n.toFixed(6));
    if(s.original){
        if(!s.moved)return s.original;
        return s.original.replace(/:left=[^:}]+/,":left="+f(s.x)).replace(/:top=[^:}]+/,":top="+f(s.y));
    }
    const size=s.kind==="rect"?`width=${f(s.w)}:height=${f(s.h)}`:`rx=${f(s.w/2)}:ry=${f(s.h/2)}`;
    return `{{c${s.id}::image-occlusion:${s.kind}:left=${f(s.x)}:top=${f(s.y)}:${size}:oi=${s.others?1:0}}}`;
}
function maskValues(values){
    const edit=state.draft.maskEditor;
    if(!edit)return;
    if(!edit.file)throw new Error("먼저 그림을 선택하세요.");
    if(!edit.raw&&!edit.shapes.length)throw new Error("가릴 곳을 한 군데 이상 표시하세요.");
    let original=edit.raw;
    for(const s of [...edit.shapes].reverse()){
        if(s.original&&s.moved){
            original=original.slice(0,s.start)+maskData(s)+original.slice(s.start+s.original.length);
        }
    }
    values[edit.slots.shapes]=[original,...edit.shapes.filter(s=>!s.original).map(maskData)].filter(Boolean).join("<br>");
    if(edit.imgMarkup)values[edit.slots.image]=edit.imgMarkup;
}
function setMaskImage(pic){
    const edit=state.draft?.maskEditor;
    if(!edit||!pic)return;
    if(!pic.markup.startsWith("<img "))throw new Error("그림 파일을 선택하세요.");
    edit.file=pic.name;edit.imgMarkup=pic.markup;state.draft.dirty=true;
    showMaskImage(edit);
}
function showMaskImage(edit){
    if(!edit.file)return;
    const el=one("#maskPic");
    one("#maskHint").hidden=true;
    el.onerror=()=>{one("#maskHint").hidden=false;one("#maskHint").textContent="미디어 폴더에 이 그림이 있는지 확인하세요.";};
    el.src="http://memoria-media.localhost/"+state.book.session+"/"+encodeURIComponent(edit.file);
    el.parentElement.hidden=false;
    drawMasks(edit);
}
function drawMasks(edit){
    const layer=one("#maskLayer");
    if(!layer)return;
    const all=edit.preview?[...edit.shapes,edit.preview]:edit.shapes;
    const pct=n=>(100*n).toFixed(4)+"%";
    layer.innerHTML=all.map((s,i)=>s.movable?
        `<span class="mask-box ${s.kind==="ellipse"?"round":""}" data-shape-index="${i}"
        style="left:${pct(s.x)};top:${pct(s.y)};width:${pct(s.w)};height:${pct(s.h)}">${s.id}</span>`:"").join("");
    const ids=new Set(edit.shapes.filter(s=>s.id>0).map(s=>s.id));
    one("#maskTotal").textContent=`${ids.size}장`;
    one("[data-cmd=maskUndo]").disabled=!edit.history.length;
}
function setupMaskEditor(data){
    const slots=data.masks,raw=data.fields[slots.shapes].value;
    const shapes=readMasks(raw);
    const edit={slots,raw,shapes,file:slots.filename,kind:"rect",history:[],preview:null};
    state.draft.maskEditor=edit;
    for(const index of [slots.shapes,slots.image])one("#f-"+index).closest(".note-field").hidden=true;
    const unsupported=shapes.some(s=>!s.movable);
    one("#fieldInputs").insertAdjacentHTML("afterbegin",
        `<section class="mask-tools">
          <div class="flex wrap gap">
            ${button("maskFile",data.id?"그림 교체":"그림 선택","image","outline sm")}
            ${button("maskRect","사각형","","chip sm",'aria-pressed="true"')}
            ${button("maskEllipse","타원","","chip sm",'aria-pressed="false"')}
            ${small("maskUndo","영역 편집 취소","undo","", "disabled")}
            <strong id="maskTotal">0장</strong>
          </div>
          <div id="maskCanvas" tabindex="0" aria-label="이미지 가리기">
            <p id="maskHint">그림을 붙여넣거나 파일을 선택하세요.</p>
            <div id="maskPaper" hidden><img id="maskPic" alt="가릴 그림" draggable="false"><div id="maskLayer"></div></div>
          </div>
          ${tickbox("hideOthers","질문에서 나머지 영역도 가리기",true)}
          ${hint("가릴 곳을 드래그하면 영역마다 카드 한 장이 생깁니다. 그린 영역을 끌어 옮길 수 있습니다.")}
          ${unsupported?hint("다각형과 글자, 회전한 영역은 원래대로 유지합니다. 해당 영역은 Anki에서 편집하세요."):""}
        </section>`);
    showMaskImage(edit);
    const layer=one("#maskLayer");
    const limit=n=>Math.max(0,Math.min(1,n));
    let drag=null;
    const pos=e=>{
        const a=layer.getBoundingClientRect();
        return {x:limit((e.clientX-a.left)/a.width),y:limit((e.clientY-a.top)/a.height)};
    };
    layer.onpointerdown=e=>{
        if(e.button!==0||drag||!one("#maskPic").naturalWidth)return;
        e.preventDefault();
        layer.setPointerCapture(e.pointerId);
        const i=Number(e.target.dataset.shapeIndex);
        drag={from:pos(e),index:i,old:edit.shapes[i],pointer:e.pointerId};
    };
    layer.onpointermove=e=>{
        if(!drag||e.pointerId!==drag.pointer)return;
        const {x,y}=pos(e),a=drag.from,s=drag.old;
        if(s){
            edit.shapes[drag.index]={...s,moved:true,x:Math.min(1-s.w,limit(s.x+x-a.x)),y:Math.min(1-s.h,limit(s.y+y-a.y))};
        }else{
            const next=1+edit.shapes.reduce((n,r)=>Math.max(n,r.id),0);
            edit.preview={kind:edit.kind,id:next,x:Math.min(a.x,x),y:Math.min(a.y,y),
                          w:Math.abs(x-a.x),h:Math.abs(y-a.y),others:one("#hideOthers").checked,movable:true};
        }
        drawMasks(edit);
    };
    layer.onpointerup=e=>{
        if(!drag||e.pointerId!==drag.pointer)return;
        layer.onpointermove(e);
        const s=edit.preview;
        if(drag.old){
            if(drag.old!==edit.shapes[drag.index])edit.history.push(drag);
        }else if(s&&s.w>=0.006&&s.h>=0.006&&s.id<=500){
            edit.shapes.push(s);edit.history.push({added:true});
        }else if(s?.id>500){fail("그림 한 장에 영역을 500개까지 추가할 수 있습니다.");}
        if(edit.history.length)state.draft.dirty=true;
        edit.preview=null;drag=null;drawMasks(edit);
    };
    layer.onlostpointercapture=()=>{
        if(!drag)return;
        if(drag.old)edit.shapes[drag.index]=drag.old;
        edit.preview=null;drag=null;drawMasks(edit);
    };
}
async function maskCommand(cmd){
    if(cmd==="maskNew"){
        if(!state.book.models.some(m=>m.occlusion)){
            await api("maskModel");await refresh();
        }
        const m=state.book.models.find(m=>m.occlusion);
        if(!m)throw new Error("이미지 가리기 유형을 찾지 못했습니다.");
        return editor(null,m.id);
    }
    const edit=state.draft?.maskEditor;
    if(!edit)return;
    if(cmd==="maskFile")return setMaskImage(await api("attach",{imageOnly:true}));
    if(cmd==="maskUndo"){
        const last=edit.history.pop();
        if(last?.added)edit.shapes.pop();
        else if(last)edit.shapes[last.index]=last.old;
        drawMasks(edit);return;
    }
    edit.kind=cmd==="maskEllipse"?"ellipse":"rect";
    one("[data-cmd=maskEllipse]").setAttribute("aria-pressed",String(edit.kind==="ellipse"));
    one("[data-cmd=maskRect]").setAttribute("aria-pressed",String(edit.kind==="rect"));
}
