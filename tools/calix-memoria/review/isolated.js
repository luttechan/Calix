(()=>{
    "use strict";
    const nonce=document.currentScript.nonce;
    document.currentScript.remove();
    let started=false;
    addEventListener("message",function boot(event){
        if(started||event.source!==parent||event.origin!=="http://tauri.localhost"||!event.ports[0])return;
        const data=event.data;
        if(!data||!/^http:\/\/memoria-media\.localhost\/[0-9a-f]{32}\/$/.test(data.base))return;
        started=true;removeEventListener("message",boot);
        const pipe=event.ports[0],send=(type,value)=>pipe.postMessage({type,value});
        const base=document.createElement("base");base.href=data.base;
        document.head.append(base);
        let muted=!!data.muted, playing=false, allowed=!!data.auto;
        // Real localStorage is unavailable in an opaque sandbox. Only card
        // preferences for the selected profile are passed through this port.
        const values=new Map(Object.entries(data.prefs||{}));
        const store=Object.freeze({
            getItem:k=>values.get(String(k))??null,
            setItem:(k,v)=>{
                k=String(k);v=String(v);
                if(k.length>128||v.length>65536||(!values.has(k)&&values.size>=128))return;
                values.set(k,v);send("setting",[k,v]);
            },
            removeItem:k=>{values.delete(String(k));send("setting",[String(k),null]);},
            get length(){return values.size;},
            key:i=>Array.from(values.keys())[i]??null
        });
        try{Object.defineProperty(window,"localStorage",{value:store,configurable:false});}catch{}
        const audio=new Set();
        const finish=el=>{audio.delete(el);if(!audio.size){playing=false;send("sound",false);}};
        const play=HTMLMediaElement.prototype.play;
        const noteGesture=e=>{if(e.isTrusted)allowed=true;};
        addEventListener("click",noteGesture,true);
        addEventListener("keydown",noteGesture,true);
        HTMLMediaElement.prototype.play=function(){
            if(!allowed||muted){
                setTimeout(()=>this.dispatchEvent(new Event("ended")),0);
                return Promise.resolve();
            }
            if(!audio.has(this)){
                this.addEventListener("ended",()=>finish(this),{once:true});
                this.addEventListener("pause",()=>finish(this),{once:true});
                this.addEventListener("error",()=>finish(this),{once:true});
            }
            audio.add(this);
            if(!playing){send("sound",true);playing=true;}
            return play.call(this).catch(err=>{finish(this);throw err;});
        };
        if("speechSynthesis" in window){
            const speak=speechSynthesis.speak.bind(speechSynthesis);
            speechSynthesis.speak=line=>{
                if(!allowed||muted){
                    setTimeout(()=>line.dispatchEvent(new Event("end")),0);
                    return;
                }
                const ended=()=>send("sound",false);
                line.addEventListener("end",ended,{once:true});line.addEventListener("error",ended,{once:true});
                send("sound",true);speak(line);
            };
        }
        function stop(){
            for(const el of audio)el.pause();
            audio.clear();playing=false;
            if("speechSynthesis" in window)speechSynthesis.cancel();
        }
        addEventListener("pagehide",stop);
        pipe.onmessage=({data:m})=>{
            if(m.type==="stop"||m.type==="mute"){
                if(m.type==="mute")muted=!!m.value;
                stop();return;
            }
            if(m.type==="replay"&&!muted){
                allowed=true;document.querySelector("#replay-word,#q-play-word,[data-replay],.cl-play")?.click();
            }
        };
        document.addEventListener("click",e=>{
            const link=e.target.closest?.("a");
            if(link)e.preventDefault();
        },true);
        document.addEventListener("keydown",e=>{
            if(e.repeat||e.defaultPrevented||e.isComposing||e.metaKey||e.altKey||e.ctrlKey||
                e.target.closest?.('input,button,select,textarea,summary,[contenteditable="true"]'))return;
            if([" ","1","2","3","4","r","m","Escape","Enter"].includes(e.key)){
                e.preventDefault();send("key",e.key);
            }
        });
        // Only pre-screened template actions are passed here. HTML from
        // note fields stays inert, including all event attributes.
        const sheet=document.createElement("style");
        sheet.textContent=data.defaults;
        document.head.append(sheet);
        document.documentElement.className=data.htmlClass;
        document.body.className=data.bodyClass;
        const qa=document.createElement("div");
        qa.id="qa";qa.dir="auto";qa.innerHTML=data.html;
        document.body.append(qa);
        for(const code of data.commands){
            const script=document.createElement("script");
            script.nonce=nonce;script.text=code;
            document.body.append(script);script.remove();
        }
        document.dispatchEvent(new Event("DOMContentLoaded",{bubbles:true}));
        window.dispatchEvent(new Event("load"));
        // Make the first visible face match the deck, including local fonts.
        void qa.offsetHeight;
        const images=Array.from(qa.querySelectorAll('img:not([loading="lazy"])'));
        Promise.allSettled([document.fonts.ready,...images.map(img=>img.decode())]).then(()=>{
            if(data.answer)document.getElementById("answer")?.scrollIntoView({block:"start"});
            send("ready",true);
        });
    });
})();
