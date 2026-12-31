"use strict";

// Anki uses the TeX delimiters below. Native MathML needs no external fonts or network access.
function formulae(html){
    if(typeof katex==="undefined"||!html.includes("\\(")&&!html.includes("\\["))return html;
    const view=document.createElement("template");
    view.innerHTML=html;
    const nodes=document.createTreeWalker(view.content,NodeFilter.SHOW_TEXT);
    const replacements=[];
    const pattern=/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g;
    let total=0;
    for(let t=nodes.nextNode();t&&total<96;t=nodes.nextNode()){
        if(t.parentElement?.closest("pre,code,textarea,style,script,math,svg"))continue;
        const text=t.data;
        let offset=0;
        const part=document.createDocumentFragment();
        for(const m of text.matchAll(pattern)){
            const tex=m[1]??m[2];
            if(!tex.trim()||tex.length>8192||++total>96)continue;
            try{
                const result=katex.renderToString(tex,{displayMode:m[2]!==undefined,output:"mathml",
                    trust:false,throwOnError:true,strict:"ignore",maxSize:25,maxExpand:500});
                const math=document.createElement("template");
                math.innerHTML=result;
                if(m[2]!==undefined)math.content.firstElementChild.style.display="block";
                part.append(text.slice(offset,m.index),math.content);
                offset=m.index+m[0].length;
            }catch{
                // Unsupported extensions must leave the original notation readable.
            }
        }
        if(offset){
            part.append(text.slice(offset));
            replacements.push([t,part]);
        }
    }
    for(const [node,frag] of replacements)node.replaceWith(frag);
    return view.innerHTML;
}

function surface(face,card){
    const dark=document.documentElement.dataset.theme==="dark"||
        (document.documentElement.dataset.theme==="system"&&matchMedia("(prefers-color-scheme:dark)").matches);
    const template=Number(card.template)||1;
    return {
        htmlClass:dark?"night-mode":"",
        bodyClass:`card card${template} isWin fancy${dark?" nightMode night_mode":""}`,
        html:formulae(face.html),
        defaults:ankiDefaults+"\n:root{font-family:'Segoe UI',sans-serif;font-size:13px}body{font-family:inherit}",
        base:card.base,
        answer:!!card.shown
    };
}

function cardDocument(face,card){
    const p=surface(face,card);
    const policy="default-src 'none'; base-uri http://memoria-media.localhost; img-src http://memoria-media.localhost data:; media-src http://memoria-media.localhost; font-src http://memoria-media.localhost data:; form-action 'none'; style-src 'unsafe-inline' http://memoria-media.localhost";
    return `<!doctype html><html lang="ko" class="${p.htmlClass}"><head>
        <meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
        <base href="${h(p.base)}"><style>${p.defaults}</style></head>
        <body class="${p.bodyClass}"><div id="qa" dir="auto">${p.html}</div></body></html>`;
}

const frames=new WeakMap();
function cardSignal(frame,type,value){
    const link=frame&&frames.get(frame);
    if(link){
        link.channel?.postMessage({type,value});
        if(type==="stop")link.playing=false;
        return true;
    }
    return false;
}
function cardKey(key){
    if(![" ","1","2","3","4","r","m","Escape","Enter"].includes(key))return;
    if(dlg.open&&key!=="Escape"||!dlg.open&&state.page!=="review")return;
    main.dispatchEvent(new KeyboardEvent("keydown",{key,code:key===" "?"Space":key==="m"?"KeyM":key==="r"?"KeyR":key,bubbles:true}));
}
function activateCard(frame,face,card,preview=false){
    const old=frames.get(frame);
    if(old){
        old.channel?.close();clearTimeout(old.timeout);frames.delete(frame);
    }
    frame.inert=true;
    const doc=surface(face,card);
    const auto=!preview&&!state.mute&&card.options?.autoplay!==false;
    const ready=()=>{
        if(!frame.isConnected)return;
        frame.inert=false;
        frame.dataset.loaded="true";
        frame.dispatchEvent(new Event("presented"));
    };
    delete frame.dataset.loaded;
    const plain=()=>{
        frame.setAttribute("sandbox","allow-same-origin");
        frame.onload=async()=>{
            if(!frame.isConnected||!frame.contentDocument)return;
            const doc=frame.contentDocument;
            masks(doc);
            embedType(doc,card,preview);
            doc.addEventListener("keydown",e=>{
                if(e.target.closest?.("input,button,select,textarea,summary,[contenteditable]")||
                    e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
                if([" ","1","2","3","4","Enter","r","m","Escape"].includes(e.key)){
                    e.preventDefault();cardKey(e.key);
                }
            });
            await doc.fonts.ready;
            if(!frame.isConnected||doc!==frame.contentDocument)return;
            if(card.shown)doc.getElementById("answer")?.scrollIntoView({block:"start"});
            ready();
        };
        frame.removeAttribute("src");
        frame.srcdoc=cardDocument(face,card);
    };
    if(!face.commands?.length)return plain();

    const link={playing:false,timeout:0,channel:null};
    frames.set(frame,link);
    const active=()=>frame.isConnected&&frames.get(frame)===link;
    const key="card-prefs/"+state.book.profile.id;
    let prefs={};
    try{prefs=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch{}
    const changes=new Map(Object.entries(prefs));
    const retry=()=>{
        if(!active()||!frame.inert)return;
        link.channel?.close();frames.delete(frame);
        plain();
        if(!preview)notify("카드의 일부 동작을 불러오지 못했습니다.",true);
    };
    link.timeout=setTimeout(retry,8000);
    frame.setAttribute("sandbox","allow-scripts");
    frame.onload=()=>{
        if(!active()||link.channel)return;
        const {port1,port2}=new MessageChannel();
        link.channel=port1;
        port1.onmessage=({data})=>{
            if(!active())return port1.close();
            const {type,value}=data;
            if(type==="ready"){clearTimeout(link.timeout);ready();}
            if(type==="sound")link.playing=value===true;
            if(type==="key"&&frame.ownerDocument.activeElement===frame)cardKey(value);
            if(type==="setting"&&Array.isArray(value)){
                const [k,v]=value;
                if(typeof k!=="string"||k.length>128||(!changes.has(k)&&changes.size>=128))return;
                if(v===null)changes.delete(k);
                else if(typeof v==="string"&&v.length<=65536)changes.set(k,v);
                else return;
                try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(changes)));}catch{}
            }
        };
        frame.contentWindow.postMessage({...doc,commands:face.commands,auto,muted:state.mute,prefs},"*",[port2]);
    };
    frame.src="http://memoria-review.localhost/card";
    frame.removeAttribute("srcdoc");
}

// Anki 26.11 image occlusion, normalized cloze geometry from the backend.
// The original image and the note type's CSS remain in the profile.
function masks(doc){
    const host=doc.getElementById("image-occlusion-container");
    const cv=host?.querySelector("canvas#image-occlusion-canvas");
    if(!cv)return;
    const img=host.querySelector("img");
    const face=doc.defaultView;
    const all=Array.from(doc.querySelectorAll("div[data-shape]")).filter(e=>
        e.matches(".cloze,.cloze-highlight,.cloze-inactive[data-occludeinactive='1'],.cloze-inactive[data-shape=text]"));
    const btn=doc.getElementById("toggle");
    const missing=()=>{host.textContent="그림을 찾을 수 없습니다.";};
    const ctx=cv.getContext("2d");
    let open=false;
    const num=(x,d=0)=>Number.isFinite(Number(x))?Number(x):d;
    function draw(){
        const area=cv.getBoundingClientRect();
        if(!ctx||!area.width||!area.height)return;
        const scale=Math.min(face.devicePixelRatio||1,4096/area.width,4096/area.height);
        cv.width=Math.max(1,Math.round(area.width*scale));
        cv.height=Math.max(1,Math.round(area.height*scale));
        ctx.scale(scale,scale);
        const w=area.width,h=area.height,style=face.getComputedStyle(cv);
        for(const [klass,role,defaultFill,defaultEdge] of [
            ["cloze","active","#ff8e8e","#212121"],
            ["cloze-inactive","inactive","#ffeba2","#212121"],
            ["cloze-highlight","highlight","#ff8e8e00","#ff8e8e"]]){
            const fill=style.getPropertyValue("--"+role+"-shape-color").trim()||defaultFill;
            const edge=style.getPropertyValue("--"+role+"-shape-border").trim();
            const width=parseFloat(edge),line=Number.isFinite(width)?Math.max(width,0):1;
            const color=edge.replace(/^\S+\s*/,"").trim()||defaultEdge;
            for(const node of all){
                if(!node.classList.contains(klass))continue;
                const p=node.dataset;
                if(open&&p.shape!=="text")continue;
                ctx.save();
                ctx.translate(w*num(p.left),h*num(p.top));
                ctx.rotate(num(p.angle)%10000*Math.PI/5000);
                ctx.strokeStyle=color;ctx.lineWidth=line;
                ctx.fillStyle=role==="inactive"&&p.fill&&p.fill!=="#ffeba2"?p.fill:fill;
                ctx.beginPath();
                switch(p.shape){
                    case "rect":ctx.rect(0,0,num(p.width)*w,num(p.height)*h);break;
                    case "ellipse":{
                        const rx=Math.abs(num(p.rx)*w),ry=Math.abs(num(p.ry)*h);
                        ctx.ellipse(rx,ry,rx,ry,0,0,2*Math.PI);break;
                    }
                    case "polygon":{
                        const points=(p.points||"").trim().split(/\s+/).map(pair=>pair.split(",").map(x=>num(x)));
                        let left=Infinity,top=Infinity;
                        for(const [x,y] of points){left=Math.min(left,x);top=Math.min(top,y);}
                        for(const [x,y] of points)ctx.lineTo((x-left)*w,(y-top)*h);
                        ctx.closePath();break;
                    }
                    case "text":{
                        const fs=Math.max(1,Math.min(1000,p.fontSize?num(p.fontSize)*h:40));
                        const lines=(p.text||"").split("\n"),k=num(p.scale,1);
                        ctx.scale(k,k);ctx.font=fs+"px Arial";ctx.textBaseline="top";
                        const lh=ctx.measureText("M").actualBoundingBoxAscent+ctx.measureText("M").actualBoundingBoxDescent;
                        const row=lh*1.5||fs;
                        const max=lines.reduce((m,t)=>Math.max(m,ctx.measureText(t).width),0);
                        ctx.fillStyle="#fff";ctx.fillRect(0,0,max+5,row*lines.length+5);
                        ctx.fillStyle=p.fill||"#000";
                        lines.forEach((t,i)=>ctx.fillText(t,0,row*i));
                        break;
                    }
                }
                ctx.fill();if(line)ctx.stroke();ctx.restore();
            }
        }
    }
    function start(){
        if(!img?.naturalWidth||!img.naturalHeight)return missing();
        host.style.aspectRatio=img.naturalWidth+"/"+img.naturalHeight;
        const observer=new face.ResizeObserver(draw);
        observer.observe(cv);
        face.addEventListener("pagehide",()=>observer.disconnect(),{once:true});
        if(btn){
            if(!all.some(e=>e.dataset.occludeinactive==="1"))btn.style.display="none";
            else{
                btn.addEventListener("click",()=>{open=!open;draw();});
                doc.addEventListener("keydown",e=>{
                    if(e.key==="M"&&!e.repeat&&!e.defaultPrevented&&!e.target.closest?.("input,textarea,[contenteditable]")){
                        e.preventDefault();btn.click();
                    }
                });
            }
        }
        draw();
    }
    if(!img||!img.hasAttribute("src"))return missing();
    if(img.complete)start();
    else{
        img.addEventListener("load",start,{once:true});
        img.addEventListener("error",missing,{once:true});
    }
}

function embedType(doc,card,preview){
    const slot=doc.querySelector("[data-memoria-type]");
    if(!slot||card.expected===null)return;
    const host=one(".sheet .type-answer");
    if(preview){
        slot.textContent=card.shown?card.expected:"［답 입력］";
        return;
    }
    if(!host)return;
    if(!card.shown){
        const external=one("#typed");
        const input=doc.createElement("input");
        input.type="text";input.id="typeans";input.dir="auto";input.autocomplete="off";
        input.spellcheck=false;input.setAttribute("aria-label","내 답");
        input.style.fontSize=Math.max(10,Math.min(90,Number(card.typeSize)||20))+"px";
        if(card.typeFont)input.style.fontFamily=String(card.typeFont);
        input.style.maxWidth="100%";input.style.boxSizing="border-box";
        input.value=external.value;
        input.addEventListener("input",()=>{external.value=input.value;});
        input.addEventListener("keydown",e=>{
            if(e.key==="Enter"&&!e.repeat&&!e.isComposing&&e.keyCode!==229&&!e.ctrlKey&&!e.altKey){
                e.preventDefault();external.value=input.value;
                run(()=>flip());
            }
        });
        slot.replaceWith(input);
        if(input.getBoundingClientRect().height<6||input.getBoundingClientRect().width<14)return;
        host.hidden=true;
        if(!dlg.open)input.focus({preventScroll:true});
    }else{
        const result=doc.createElement("code");
        result.id="typeans";result.dir="auto";
        result.style.whiteSpace="pre-wrap";
        result.textContent=(card.given?card.given+"\n↓\n":"")+card.expected;
        slot.replaceWith(result);
        if(result.getBoundingClientRect().height<5)return;
        host.hidden=true;
        updateTypedResult(doc,card);
    }
}
function updateTypedResult(doc,q){
    const result=doc?.querySelector("code#typeans");
    if(!result||!q.comparison?.length)return;
    result.replaceChildren();
    q.comparison.forEach((row,i)=>{
        if(i){
            const arrow=doc.createElement("span");
            arrow.id="typearrow";arrow.textContent="↓";
            result.append(doc.createElement("br"),arrow,doc.createElement("br"));
        }
        for(const [cls,str] of row){
            const word=doc.createElement("span");
            word.className=cls;word.textContent=str;result.append(word);
        }
    });
}
