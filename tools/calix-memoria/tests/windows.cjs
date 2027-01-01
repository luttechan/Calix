// Run after tools/calix-memoria/build.py --engine <checkout> --app.
// Uses the actual packaged engine, with only native dialogs and window controls
// replaced. Test data is confined to a new temporary Windows user directory.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),
    {spawn}=require("node:child_process"), readline=require("node:readline"),
    assert=require("node:assert/strict"), {chromium}=require("playwright");
const project=path.resolve(__dirname,"../../..");
const app=process.env.MEMORIA_TEST_ENGINE||path.join(project,"desktop/src-tauri/engine/memoria/memoria-core.exe");
const folder=path.join(project,"desktop/.build/memoria-ui");
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"Memoria-QA-"));
const out=process.argv[2]||path.join(temp,"screens");
fs.mkdirSync(out,{recursive:true});
const env={...process.env,APPDATA:path.join(temp,"Roaming"),LOCALAPPDATA:path.join(temp,"Local"),
  HOME:temp,USERPROFILE:temp,ANKI_BASE:"",PYINSTALLER_RESET_ENVIRONMENT:"1"};
const queue=[],exceptions=[];
let errors="", closed=false, mediaRoot;
const engine=spawn(process.env.MEMORIA_TEST_PY||app,process.env.MEMORIA_TEST_PY?["-B",path.join(project,"tools/calix-memoria/engine/memoria_core.py")]:[],{env,cwd:temp,stdio:["pipe","pipe","pipe"],windowsHide:true});
engine.stderr.on("data",d=>errors+=d.toString());
const done=new Promise(resolve=>{
 engine.on("close",code=>{closed=true;queue.splice(0).forEach(item=>item.reject(Error("core exit "+code+" "+errors)));resolve(code);});
});
readline.createInterface({input:engine.stdout}).on("line",s=>{
 const op=queue.shift(); if(!op)return;
 try{op.resolve(JSON.parse(s))}catch(e){op.reject(e)}
});
const request=({action,args,selected=null})=>new Promise((resolve,reject)=>{
 if(closed)return reject(Error("engine closed "+errors));
 queue.push({resolve,reject});
 engine.stdin.write(JSON.stringify({action,args,selected})+"\n");
});
const sizes=[[1176,800],[820,640],[720,520],[1480,920]];
const sampleMedia=path.join(temp,"소리와 그림","collection.media");
const file=path.join(sampleMedia,"이미지 #1.png"),sound=path.join(sampleMedia,"발음.wav");
fs.mkdirSync(sampleMedia,{recursive:true});
fs.copyFileSync(path.join(project,"asset/icons/memoria.svg"),path.join(sampleMedia,"로고.svg"));
const waveform=Buffer.alloc(44+16000);
waveform.write("RIFF");waveform.writeUInt32LE(waveform.length-8,4);waveform.write("WAVEfmt ",8);
waveform.writeUInt32LE(16,16);waveform.writeUInt16LE(1,20);waveform.writeUInt16LE(1,22);
waveform.writeUInt32LE(8000,24);waveform.writeUInt32LE(16000,28);waveform.writeUInt16LE(2,32);
waveform.writeUInt16LE(16,34);waveform.write("data",36);waveform.writeUInt32LE(16000,40);
fs.writeFileSync(sound,waveform);
const packageFile=path.join(temp,"테스트.apkg");
(async()=>{
 let browser;
 try{
   const status=await request({action:"libraries",args:{}});
   assert.equal(status.ok,true);assert.equal(status.result.libraries.length,0);
   const newBook=await request({action:"create",args:{name:"연습장"}});
   assert.equal(newBook.ok,true,JSON.stringify(newBook));
   const {session,models,profile}=newBook.result;
   const raw=async(action,data={})=>{
     const response=await request({action,args:{session,...data}});
     assert(response.ok,action+JSON.stringify(response));return response.result;
   };
   assert(profile.media.startsWith(temp));
   mediaRoot=profile.media;
   const decks=[];
   for(const name of ["일본어 능력시험 N2","일본어 능력시험 N2::혼동하기 쉬운 한자","여행 영어","인지심리학","독일어 표현"]){
     decks.push((await raw("deckCreate",{name})).id);
   }
   const notes=[
     ["木漏れ日","나뭇잎 사이로 비치는 햇빛"],["見守る","지켜보다"],["懐かしい","그립다, 정겹다"],["零れる","쏟아지다, 흘러넘치다"],
     ["木陰","나무 그늘"],["黄昏","황혼, 해 질 녘"],["辿り着く","애써 도달하다"],["一目","한눈, 잠깐 봄"],["満開","활짝 핌"],["銀河","은하"],
     ["隙間","틈새"],["黄昏れる","날이 저물다"],["瞬き","눈 깜빡임"],
     ["a layover","경유, 환승 대기"],["a window seat","창가 좌석"],["luggage","수하물"],["platform","승강장"],
     ["간격 효과","시간을 두고 나누어 학습할 때 기억이 더 오래 유지되는 현상"],["인출 연습","기억을 직접 떠올리는 학습 방법"],
     ["Wie geht es dir?","잘 지내?"],["nachschlagen","찾아보다"]
   ];
   for(let [i,fields] of notes.entries())await raw("save",{model:models[0].id,fields,tags:i%3===0?"Memoria::모름 단어":"단어",deck:decks[i<10?0:i<13?1:i<17?2:i<19?3:4]});
   let study=await raw("start",{deck:decks[0]});
   for(let i=0;i<5;i++)study=await raw("answer",{token:study.token,rating:i===0?1:4});
   await raw("close");
   browser=await chromium.launch({executablePath:process.env.TEST_EDGE||undefined,headless:true});
   const page=await browser.newPage({viewport:{width:1176,height:800},acceptDownloads:false,locale:"ko-KR"});
   page.setDefaultTimeout(13000);
   page.on("requestfailed",r=>exceptions.push([r.url(),r.failure()?.errorText].join(" ")));
   page.on("pageerror",e=>exceptions.push(e.message));
   page.on("console",m=>{ if(m.type()==="error")exceptions.push(m.text().slice(0,300)); });
   await page.context().route("**/*",async route=>{
      const url=new URL(route.request().url());
      const name=decodeURIComponent(url.pathname.split("/").at(-1))||"index.html";
      assert.equal(name,path.basename(name));
      if(url.hostname==="memoria-review.localhost"&&url.pathname==="/card"){
        const js=fs.readFileSync(path.join(__dirname,"../review/isolated.js"),"utf8");
        const nonce=require("node:crypto").randomUUID().replaceAll("-","");
        const csp="sandbox allow-scripts; default-src 'none'; base-uri http://memoria-media.localhost; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline' http://memoria-media.localhost; img-src http://memoria-media.localhost data:; font-src http://memoria-media.localhost data:; media-src http://memoria-media.localhost data:; connect-src http://memoria-media.localhost; frame-ancestors http://tauri.localhost; frame-src 'none'; form-action 'none'; object-src 'none'; worker-src 'none'";
        return route.fulfill({contentType:"text/html; charset=utf-8",headers:{"Content-Security-Policy":csp},body:'<!doctype html><html lang="ko"><head><meta charset=utf-8></head><body><script nonce="'+nonce+'">'+js+'</script></body></html>'});
      }
      if(url.hostname==="tauri.localhost"){
        return route.fulfill({path:path.join(folder,name)});
      }
      if(url.hostname==="memoria-media.localhost"){
        assert(mediaRoot.startsWith(temp+path.sep));
        if(!fs.existsSync(path.join(mediaRoot,name))){
          console.log("missing media",name);return route.fulfill({status:404,body:"",headers:{"Access-Control-Allow-Origin":"*"}});
        }
        return route.fulfill({path:path.join(mediaRoot,name),headers:{"Access-Control-Allow-Origin":"*"}});
      }
      exceptions.push("external "+url.hostname);return route.abort();
   });
   const inputCsv=path.join(temp,"기본 영어.csv"),outputTsv=path.join(temp,"영어.tsv"),colpkg=path.join(temp,"학습 내용.colpkg");
   fs.writeFileSync(inputCsv,"#separator:comma\n#columns:word,meaning,tags\nJanuary,1월,달력\nMarch,3월,달력\n","utf8");
   let attachFile=file;
   await page.exposeFunction("__test_cmd",async(name,args)=>{
      assert.equal(name,"memoria");
      assert(!["sync","syncCheck","syncWait","startAnki","notices","license","reveal","recovery"].includes(args.action));
      const selected={csvPreview:inputCsv,exportCsv:outputTsv,exportCollection:colpkg,importCollection:colpkg,attach:attachFile,mediaPlan:sampleMedia,exportPackage:packageFile,importPackage:packageFile,
        chooseFolder:profile.media,chooseFile:path.join(profile.path,"collection.anki2")}[args.action];
      if(["chooseFolder","chooseFile"].includes(args.action))args.action="choose";
      const reply=await request({...args,selected});
      if(reply.ok&&reply.result?.profile?.media)mediaRoot=reply.result.profile.media;
      if(!reply.ok&&!["duplicate","busy","confirmLoss"].includes(reply.code))console.log("request error",args.action,JSON.stringify(reply));
      return reply;
   });
   await page.addInitScript(()=>{
     if(window!==top)return;
     window.entryAudit=[];
     window.__TAURI__={core:{invoke:async(name,req)=>{
        const loader=document.querySelector("#entry");
        const visible=!!loader?.getClientRects().length;
        window.entryAudit.push([req.action,visible,loader?.textContent.trim()]);
        // Stub just the official app's status events. Never invoke a real sync.
        if(window.traceSync){
            if(req.action==="syncInfo"){
                return {ok:true,result:{available:true,install:true,lastSync:1735711234000}};
            }
            if(req.action==="sync"){
                window.transfers.push([req.args.autoLink,req.args.openDialog]);
                const profile=state.book.profile;
                const closed=await window.__test_cmd(name,{action:"close",args:{session:req.args.session}});
                if(!closed.ok)return closed;
                return {ok:true,result:{profile,token:"test",launched:true,auto:true}};
            }
            if(req.action==="syncWait"){
                return {ok:true,result:{status:window.traceSync.shift()||"check"}};
            }
        }
        if(window.rejectOnce===req.action){
            window.rejectOnce=null;
            return {ok:false,code:"simulated",error:"테스트 요청 실패"};
        }
        if(window.holdOnce===req.action){
            window.holdOnce=null;
            await new Promise(resolve=>window.releaseRequest=resolve);
        }
        const reply=await window.__test_cmd(name,req);
        if(req.action==="edit"&&window.legacyMaskLabels&&reply.result?.masks){
            const labels=["ヘッダー","裏面追記","コメント"];
            reply.result.fields.slice(2,5).forEach((field,index)=>{field.name=labels[index]});
        }
        return reply;
     }},window:{getCurrentWindow(){return {onCloseRequested(){},isFullscreen(){return false},setFullscreen(){}}}}};
   });
   await page.goto("http://tauri.localhost/index.html");
   const click=async cmd=>{await page.locator('[data-cmd="'+cmd+'"]:visible').first().click()};
   const ready=async()=>{await page.waitForFunction(()=>!state.busy&&operationCount===0);};
   const see=async selector=>{await page.locator(selector).first().waitFor();await ready()};
   const snap=async(name,check=true)=>{
     await ready();await page.evaluate(()=>document.fonts.ready);
     await page.waitForTimeout(240);
     if(check){
       const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll("#main,#side,.heading,.modal-body,.modal-bottom,.deck-row,.filterrow,.summary,.selection-actions,.cardrow,.feature,.review-top,.grades,.nav,.welcome,.quick,.resource,.file-info,.studio-tabs,.tool-grid,.style-workbench,.style-sources,.forecast-bars,.coach,.deck-setting-row")).filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+3).map(el=>[el.className,el.scrollWidth,el.clientWidth]));
       if(overflow.length)exceptions.push([name,overflow]);
     }
     await page.screenshot({path:path.join(out,name+".png")});
   };
   await page.locator(".profile-entry").waitFor();
   await page.waitForTimeout(2000);
   const png=await page.locator("img[src='memoria.svg']").last().screenshot({type:"png"});
   fs.writeFileSync(file,png);
   await see(".profile-entry");await page.waitForTimeout(950);
   if(!process.env.MEMORIA_ONLY_IRIS){
   await page.evaluate(({png,session})=>{
      const preview=document.createElement("iframe");
      preview.id="maskCheck";preview.style.cssText="position:fixed;inset:0;z-index:9999;width:500px;height:400px";
      const html='<div class="cloze" data-shape="rect" data-left=".1" data-top=".1" data-width=".35" data-height=".35"></div>'
        +'<div class="cloze-inactive" data-occludeinactive="1" data-shape="ellipse" data-left=".55" data-top=".55" data-rx=".2" data-ry=".2"></div>'
        +'<div id="image-occlusion-container"><img src="data:image/png;base64,'+png+'"/><canvas id="image-occlusion-canvas"></canvas></div>'
        +'<button id="toggle">가리기</button>';
      activateCard(preview,{html},{base:"http://memoria-media.localhost/"+session+"/",template:1,shown:true},true);
      document.body.append(preview);
   },{png:png.toString("base64"),session});
   await page.waitForFunction(()=>{
      const cv=document.getElementById("maskCheck").contentDocument?.querySelector("canvas");
      return cv&&cv.width>0&&cv.getContext("2d").getImageData(cv.width*.25,cv.height*.25,1,1).data[3]===255;
   });
   await page.evaluate(()=>{
      const frame=document.getElementById("maskCheck"),doc=frame.contentDocument;
      const cv=doc.querySelector("canvas"),get=()=>cv.getContext("2d").getImageData(cv.width*.7,cv.height*.7,1,1).data[3];
      if(!get())throw new Error("missing secondary mask");
      doc.querySelector("#toggle").click();
      if(get())throw new Error("masks remain");
      doc.querySelector("#toggle").click();
      if(!get())throw new Error("masks not restored");
      frame.remove();
   });
   await snap("01-open");
   assert.deepEqual(await page.evaluate(()=>entryAudit[0].slice(0,2)),["libraries",true]);
   await click("pickSync");await see("#syncName");
   await page.evaluate(()=>{window.rejectOnce="syncInfo"});
   await click("syncOpen");await ready();
   assert.equal(await page.evaluate(()=>state.page),"sync");
   assert.equal(await page.locator("#entry").isVisible(),false);
   await page.locator('#main [data-cmd="sync"]').click();await see(".sync-actions");
   assert.equal(await page.locator("input[type=password]").count(),0);
   await snap("01-login");
   assert.equal(await page.locator("[data-cmd=syncStart]").count(),1);
   assert.equal(await page.locator("[data-cmd=linkConsent]").count(),0);
   assert.ok(await page.locator(".sync-meta").isVisible());
   await page.evaluate(()=>{window.transfers=[];window.traceSync=["login","cancelled"]});
   await page.locator('#main [data-cmd="sync"]').click();await ready();
   assert.equal(await page.locator(".sync-meta dd").last().textContent(),"자동 설치");
   assert.equal(await page.locator("[data-cmd=syncManual]").count(),1);
   await click("syncStart");await see("#syncMessage[data-status=login]");
   assert(await page.locator("[data-cmd=resume]").isDisabled());
   await see("#syncMessage[data-status=cancelled]");
   assert(!await page.locator("[data-cmd=resume]").isDisabled());
   await click("resume");await see(".feature");
   const syncProfile=await page.evaluate(()=>state.book.profile.id);
   await page.evaluate(()=>{window.traceSync=["syncing","media","complete"]});
   await click("sync");await see(".sync-panel");await click("syncStart");
   await see("#syncMessage[data-status=media]");
   await see(".feature");
   assert.equal(await page.evaluate(()=>state.book.profile.id),syncProfile);
   assert.deepEqual(await page.evaluate(()=>window.transfers),[[true,true],[true,true]]);
   await page.evaluate(()=>{window.traceSync=null});
   await click("sync");await see(".sync-panel");
   await click("switch");await see(".profile-entry");
   await click("open");await see(".feature");
   assert.equal(await page.evaluate(()=>entryAudit.filter(x=>x[0]==="open").every(x=>x[1])),true);
   const switches=await page.evaluate(async()=>{
       const auditStart=entryAudit.length, ms=[];
       let flashes=0;
       const observer=new MutationObserver(()=>{if(!entry.hidden)flashes++});
       observer.observe(entry,{attributes:true,attributeFilter:["hidden"]});
       const moves=["tools","home","stats","home","browse","home","unknown","home"];
       for(let i=0;i<3;i++)for(const key of moves){
           const start=performance.now();
           await run(()=>act(key),commandLabel(key));
           main.getBoundingClientRect();
           if(state.page!==key)throw Error("navigation failed: "+key+" -> "+state.page);
           ms.push(performance.now()-start);
       }
       observer.disconnect();
       ms.sort((a,b)=>a-b);
       return {count:ms.length,median:ms[Math.floor(ms.length/2)],p95:ms[Math.ceil(ms.length*.95)-1],
               overview:entryAudit.slice(auditStart).filter(x=>x[0]==="overview").length,flashes};
   });
   console.log("MENU BENCHMARK",JSON.stringify(switches));
   assert(switches.overview<=1,"menu switches should reuse a current private snapshot");
   await page.evaluate(()=>{window.rejectOnce="statistics"});
   await click("stats");await ready();
   assert.equal(await page.locator("#entry").isVisible(),false);
   assert.equal(await page.locator("#message").isVisible(),true);
   await click("dismiss");await ready();
   assert.deepEqual(await page.evaluate(()=>["ヘッダー","裏面追記","コメント","表面","未知の欄","constructor"].map(n=>fieldLabel(n,[n]))),["제목","뒷면 추가","메모","앞면","未知の欄","constructor"]);
   assert.deepEqual(await page.evaluate(()=>["表面","Front","앞면"].map(n=>fieldLabel(n,["表面","Front","앞면"]))),["앞면 (表面)","앞면 (Front)","앞면"]);
   const openDeck=async deck=>{
       await page.locator('[data-cmd="deckCards"][data-id="'+deck+'"]').click();
       await see("#under-"+deck+' .pick-card');
   };
   const deckPanel=page.locator("#under-"+decks[0]);
   await openDeck(decks[0]);
   assert.equal(await deckPanel.locator(".under-card").count(),8);
   await deckPanel.scrollIntoViewIfNeeded();
   await snap("02-inline");
   for(const [width,height] of [[720,520],[820,640],[1176,800]]){
       await page.setViewportSize({width,height});
       const bounds=await deckPanel.evaluate(el=>{
           const nodes=[el,el.querySelector(".under-head"),el.querySelector(".under-card"),el.querySelector(".pager")];
           return nodes.map(n=>n.scrollWidth-n.clientWidth);
       });
       assert.ok(bounds.every(n=>n<=1),JSON.stringify({width,bounds}));
   }
   await page.evaluate(()=>{window.rejectOnce="search"});
   await deckPanel.locator('[aria-label="다음 카드"]').click();await ready();
   assert.equal(await deckPanel.locator('[data-cmd="deckSlice"]').getAttribute("data-offset"),"8");
   await click("dismiss");await deckPanel.locator('[data-cmd="deckSlice"]').click();await ready();
   assert.equal(await deckPanel.locator(".under-card").count(),5);
   assert.equal(await deckPanel.locator('[data-cmd="deckAdd"]').count(),0);
   await deckPanel.locator('[data-cmd="preview"]').first().click();await see("iframe[data-loaded]");
   await click("cancel");await ready();
   const editTarget=deckPanel.locator("button.pick-card").first();
   const selectedCard=await editTarget.getAttribute("data-id");
   const front=await editTarget.locator(".front strong").innerText();
   const back=await editTarget.locator(".secondary-text").innerText();
   const cardButton='button.pick-card[data-id="'+selectedCard+'"]';
   const checkEdit=async(a,b)=>{
       await see("#f-0");
       assert.equal(await page.locator("#popupHeading").innerText(),"카드 수정");
       assert.equal(await page.locator("dialog [data-cmd=save]").innerText(),"변경 사항 저장");
       assert.equal(await page.locator("dialog [data-cmd=saveMore]").count(),0);
       assert.equal(await page.locator("#f-0").inputValue(),a);
       assert.equal(await page.locator("#f-1").inputValue(),b);
       assert.equal(await page.evaluate(()=>state.draft.id),selectedCard);
       return page.evaluate(()=>[state.draft.nid,state.draft.deck,state.draft.model,state.draft.tags]);
   };
   await editTarget.locator(".front strong").click();
   const identity=await checkEdit(front,back);
   assert.ok(identity[0]);
   await snap("02-edit-card");
   assert(await page.isEnabled("#noteDeck"));assert(await page.isEnabled("#noteType"));
   const typingId=models.find(m=>m.name==="Basic (type in the answer)").id;
   const pairId=models.find(m=>m.name==="Basic (and reversed card)").id;
   const optionalId=models.find(m=>m.name==="Basic (optional reversed card)").id;
   const chooseType=async type=>{
       await page.selectOption("#noteType",type);await ready();
       assert.equal(await page.inputValue("#noteType"),type);
       assert.equal(await page.evaluate(()=>state.draft.id),selectedCard);
   };
   await page.selectOption("#noteDeck",decks[2]);
   await page.fill("#f-0",front+" 임시");await page.fill("#tags","예시 단어");
   await chooseType(optionalId);await page.fill("#f-2","역방향");
   await chooseType(typingId);await chooseType(optionalId);
   assert.equal(await page.inputValue("#f-2"),"역방향");
   await page.fill("#f-2","");await chooseType(typingId);
   assert.equal(await page.inputValue("#tags"),"예시 단어");
   assert.equal(await page.inputValue("#noteDeck"),decks[2]);
   await page.locator(".field-mapping summary").click();
   await page.selectOption('[data-map-field="0"]',"1");
   await checkEdit(back,front+" 임시");
   await page.selectOption('[data-map-field="0"]',"0");
   await checkEdit(front+" 임시",back);
   await snap("02-mapping");
   await page.setViewportSize({width:720,height:520});await snap("02-mapping-small");
   await page.setViewportSize({width:1176,height:800});
   await page.keyboard.press("Control+Enter");await ready();
   const savedCard=()=>page.evaluate(id=>api("edit",{id}),selectedCard);
   let placed=await savedCard();
   assert.equal(placed.deck,decks[2]);assert.equal(placed.model,typingId);
   assert.equal(placed.nid,identity[0]);assert.equal(placed.fields[0].value,front+" 임시");
   assert.equal(await deckPanel.locator(cardButton).count(),0);
   await click("undo");await ready();
   placed=await savedCard();
   assert.equal(placed.deck,identity[1]);assert.equal(placed.model,identity[2]);
   assert.equal(placed.nid,identity[0]);assert.equal(placed.fields[0].value,front);
   await deckPanel.locator(cardButton).click();await checkEdit(front,back);
   await chooseType(pairId);await click("save");await ready();
   assert.equal((await savedCard()).cardCount,2);
   await deckPanel.locator(cardButton).click();await see("#f-0");
   await chooseType(identity[2]);await click("save");await see("[data-cmd=confirmTypeLoss]");
   assert.equal((await savedCard()).cardCount,2);
   await snap("02-confirm-removal");
   await click("reviewMapping");await ready();
   assert(await page.locator(".field-mapping").evaluate(x=>x.open));
   await click("confirmTypeLoss");await ready();
   assert.equal((await savedCard()).cardCount,1);
   await click("undo");await ready();await click("undo");await ready();
   await deckPanel.locator(cardButton).click();await checkEdit(front,back);
   await page.selectOption("#noteDeck",decks[2]);await click("cancel");await see("[data-cmd=discard]");
   await click("discard");await ready();assert.equal((await savedCard()).deck,identity[1]);
   await deckPanel.locator(cardButton).click();await checkEdit(front,back);
   const revisedFront=front+" (1)",revisedBack=back+" (2)";
   await page.fill("#f-0",revisedFront);await page.fill("#f-1",revisedBack);
   await page.evaluate(()=>{window.rejectOnce="save"});
   await click("save");await see("dialog .modal-error");
   assert.deepEqual(await checkEdit(revisedFront,revisedBack),identity);
   await click("save");await ready();
   assert.equal(await deckPanel.getAttribute("data-offset"),"8");
   assert.equal(await deckPanel.locator(".under-card").count(),5);
   const updated=deckPanel.locator(cardButton);
   assert.equal(await updated.locator(".front strong").innerText(),revisedFront);
   assert.equal(await updated.locator(".secondary-text").innerText(),revisedBack);
   assert.ok(await updated.evaluate(el=>document.activeElement===el));
   await updated.locator(".edit-label").click();
   assert.deepEqual(await checkEdit(revisedFront,revisedBack),identity);
   assert.equal(await page.locator("#fieldJump").inputValue(),"f-0");
   await click("cancel");await ready();
   await deckPanel.locator('[data-cmd="deck"]').click();await see("#results .pick-card");
   assert.equal(await page.locator("#deckFilter").inputValue(),decks[0]);
   assert.equal(await page.locator("#results button.pick-card").count(),13);
   const fromSearch=page.locator("#results "+cardButton);
   await fromSearch.press("Enter");
   assert.deepEqual(await checkEdit(revisedFront,revisedBack),identity);
   await page.fill("#f-0",front);await page.fill("#f-1",back);
   await page.keyboard.press("Control+Enter");await ready();
   assert.equal(await page.locator("#results button.pick-card").count(),13);
   assert.equal(await fromSearch.locator(".front strong").innerText(),front);
   assert.equal(await fromSearch.locator(".secondary-text").innerText(),back);
   await fromSearch.locator(".secondary-text").click();
   assert.deepEqual(await checkEdit(front,back),identity);
   assert.equal(await page.evaluate(()=>document.activeElement.id),"f-1");
   await click("cancel");await ready();
   await click("tools");await see(".deck-setting-row");await openDeck(decks[0]);
   const fold=page.locator('[data-cmd="deckCards"][data-id="'+decks[0]+'"]');
   await fold.click();await ready();
   assert.equal(await deckPanel.count(),0);
   await openDeck(decks[0]);
   await page.locator('.deck-name[data-id="'+decks[0]+'"]').click();await see("#results .pick-card");
   assert.equal(await page.locator("#results button.pick-card").count(),13);
   await click("home");await see(".feature");
   for(const [width,height] of sizes){await page.setViewportSize({width,height});await snap("02-today-"+width);}
   await page.setViewportSize({width:1176,height:800});
   await click("exam");await see(".exam-front");await snap("02-repeat");
   // Keep the old rows visible but inert while a new search is pending.
   assert(await page.evaluate(()=>{
       const el=document.getElementById("examSearch"), old=document.querySelector(".exam-front");
       el.value="__no_such_example_849023__";el.dispatchEvent(new Event("input",{bubbles:true}));
       return old.isConnected&&old.closest("#examList").inert&&document.querySelector('[data-cmd="examSetup"]').disabled;
   }));
   await see('[data-cmd="examReset"]');
   await click("examReset");await see(".exam-front");
   assert.equal(await page.inputValue("#examSearch"),"");
   assert.equal(await page.evaluate(()=>exam.group),"seen");
   assert.equal(await page.evaluate(()=>document.activeElement.id),"examSearch");
   await click("examTab");await see(".exam-front");
   await page.locator("[data-key=today]").click();await see(".exam-front");
   await page.locator('input[data-exam-pick]').first().check();
   await click("examSetup");await see("#examGoal");
   await page.selectOption("#examGoal","2");await page.check("#examTyped");
   await snap("02-exam-setup");await click("examGo");await see("#examInput");
   await page.fill("#examInput","연습");await page.keyboard.press("Enter");await see(".grades.practice");
   assert.equal(await page.getAttribute('[data-cmd="examNo"]','aria-keyshortcuts'),'1');
   assert.equal(await page.getAttribute('[data-cmd="examYes"]','aria-keyshortcuts'),'2');
   await page.keyboard.press("1");await see(".exam-summary");await snap("02-exam-again");
   await click("examWrong");await see("#examInput");await click("answer");await click("examYes");
   await see(".exam-summary");await click("examNextRound");await click("answer");await click("examYes");
   await see(".exam-summary");assert.equal(await page.locator(".exam-summary h1").innerText(),"1장 중 1장 정답");
   assert.equal(await page.locator('[data-cmd="examNextRound"],[data-cmd="examWrong"]').count(),0);
   await see('.exam-summary [data-cmd="examAllAgain"].primary');
   await click("examAllAgain");await see("#examInput");await click("examExit");await see(".exam-front");
   await click("unknown");await see("[data-row]");await snap("03-unknown");
   const startCount=await page.locator("[data-row]").count();
   await page.fill("#needle","__no_such_example_849023__");
   await see('#results [data-cmd="searchReset"]');
   assert(await page.isDisabled('[data-cmd="drill"]'));
   await page.click('#results [data-cmd="searchReset"]');await see("#checkall");
   assert.equal(await page.evaluate(()=>document.activeElement.id),"needle");
   assert.equal(await page.evaluate(()=>state.filter.filter),"unknown");
   assert.equal(await page.locator("[data-row]").count(),startCount);
   assert.equal(await page.evaluate(()=>document.querySelector("#results").inert),false);
   await page.selectOption("#field","Back");
   await page.fill("#needle","햇빛");await page.waitForFunction(()=>document.querySelectorAll("[data-row]").length===1);
   await click("drill");await see("#marker");
   assert.equal(await page.evaluate(()=>state.review.remaining),1);
   await page.keyboard.press("Space");await see(".grades.practice");
   await click("learned");await see(".finish");await click("home");await see(".feature");
   await click("unknown");await see("[data-row]");
   assert.equal(await page.locator("[data-row]").count(),startCount-1);
   await click("browse");await see("[data-row]");await click("preview");await see("dialog iframe");await click("flip");
   await snap("04-preview");await click("cancel");
   await page.locator('[data-row] [data-cmd="edit"]').first().click();await see('dialog textarea[data-index]');
   const editField=page.locator('dialog textarea[data-index]').first(),beforeEdit=await editField.inputValue();
   await editField.fill(beforeEdit+" QA");
   await page.keyboard.press("Escape");await see('[data-cmd="resumeEdit"]');
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.cmd),"resumeEdit");
   await click("resumeEdit");await ready();
   assert.equal(await editField.inputValue(),beforeEdit+" QA");
   await page.keyboard.press("Escape");await click("discard");await ready();
   assert.equal(await page.locator("dialog[open]").count(),0);
   await page.selectOption("#kind","review");
   await page.waitForTimeout(350);await see("#checkall");
   await page.check("#checkall");await click("postpone");await see("#days");
   await page.fill("#days","10");await click("previewDelay");await see(".figures");
   await snap("05-postpone");await click("confirm");await ready();
   assert.equal(await page.evaluate(()=>state.list.items[0].due),10);
   await click("undo");await ready();assert((await page.evaluate(()=>state.list.items[0].due))<10);
   await click("searchReset");await see("#checkall");await page.check("#checkall");
   for(const [width,height] of sizes.slice(0,3)){await page.setViewportSize({width,height});await snap("06-cards-"+width);}
   await click("actions");await see(".action-grid");await snap("07-actions");
   await page.click('[data-action="addTags"]');await see("#batchTags");
   await page.fill("#batchTags","중간고사");await click("batchCheck");await see(".batch-diff");await click("confirm");await ready();
   assert.equal(await page.evaluate(async()=>(await api("search",{q:"tag:중간고사",advanced:true})).total),await page.evaluate(()=>state.list.total));
   await click("undo");await ready();
   assert.equal(await page.evaluate(async()=>(await api("search",{q:"tag:중간고사",advanced:true})).total),0);
   await page.setViewportSize({width:1176,height:800});
   await click("files");await see(".file-info");await click("media");await see("dialog .figures");
   await click("confirm");await see("dialog #popupHeading");await ready();
   assert(fs.existsSync(path.join(profile.media,"발음.wav")));await click("cancel");
   await snap("08-media");await click("home");await see(".feature");
   await click("add");await see("#f-0");await page.fill("#f-0","새로운 단어");
   await page.locator("[data-cmd=attach]").first().click();await ready();
   attachFile=sound;
   await page.locator("[data-cmd=attach]").first().click();await ready();
   await page.fill("#f-1","뜻과 예문");await snap("09-editor");
   await click("save");await see(".feature");
   await click("browse");await see("[data-row]");await page.fill("#needle","새로운 단어");
   await page.waitForFunction(()=>document.querySelectorAll("[data-row]").length===1);
   await click("preview");await see(".card-face");
   await page.frameLocator(".card-face").locator("img").waitFor();
   const rendered=await page.frameLocator(".card-face").locator("img").evaluate(async el=>{
      try{await el.decode();}catch{}
      return {src:el.getAttribute("src"),width:el.naturalWidth,html:el.ownerDocument.body.innerHTML.slice(0,350)};
   });
   assert(rendered.width>0,JSON.stringify(rendered));
   await page.waitForFunction(()=>document.querySelector("#player audio")?.readyState>=2);
   await snap("10-preview-media");await click("cancel");
   await click("edit");await see("#f-1");
   await page.fill("#f-1","수정한 뜻");await page.keyboard.press("Control+Enter");await ready();
   await page.getByText("수정한 뜻",{exact:true}).first().waitFor();
   await click("home");await see(".feature");
   await page.evaluate(()=>window.holdOnce="start");
   await click("study");await page.waitForFunction(()=>window.releaseRequest!==undefined);
   await page.locator("#entry.compact:visible").waitFor();
   assert.equal(await page.locator(".card-face").count(),0);
   await page.screenshot({path:path.join(out,"11-loading.png")});
   await page.evaluate(()=>window.releaseRequest());await see(".card-face[data-loaded]");
   assert.equal(await page.locator("#entry").isVisible(),false);
   await snap("11-question");await page.keyboard.press("m");await ready();await page.keyboard.press("Space");
   await see(".grade");await snap("12-answer");
   assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll(".grade strong"),s=>s.textContent)),await page.evaluate(()=>state.review.choices.map(reviewInterval)));
   assert.equal(await page.evaluate(()=>reviewInterval("<10분")),"10분 미만");
   assert.equal(await page.locator(".grade .hint").count(),0);
   await page.evaluate(()=>setTheme("dark"));
   for(const [width,height] of sizes){
       await page.setViewportSize({width,height});
       const metrics=await page.locator(".grade").evaluateAll(els=>els.map(el=>{
           const bounds=el.getBoundingClientRect();
           return {key:el.dataset.rate,top:el.firstElementChild.getBoundingClientRect().top-bounds.top,
               bottom:bounds.bottom-el.lastElementChild.getBoundingClientRect().bottom,
               fits:bounds.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight};
       }));
       assert.equal(metrics.length,4);
       assert(metrics.every(({key,top,bottom,fits},i)=>key===String(i+1)&&top>=6&&bottom>=6&&Math.abs(top-bottom)<3&&fits),JSON.stringify({width,height,metrics}));
       if(width===1176||width===720)await page.locator("#grades").screenshot({path:path.join(out,"12-grades-"+width+".png")});
   }
   await page.setViewportSize({width:1176,height:800});await page.evaluate(()=>setTheme("light"));
   const pendingToken=await page.evaluate(()=>{one(".card-face").inert=true;return state.review.token});
   await page.keyboard.press("3");await ready();
   assert.equal(await page.evaluate(()=>state.review.token),pendingToken);
   await page.evaluate(()=>{one(".card-face").inert=false});
   await page.keyboard.press("3");await ready();await click("home");await see(".feature");
   await click("stats");await see(".chart");await snap("13-stats");
   await click("tools");await see(".tool-item");await snap("13-tools");
   await click("studioOptions");await see("#fsrs");
   if(!await page.isChecked("#fsrs"))await page.locator(".mem-toggle i").click();
   await see(".hundred");
   await page.locator("[data-pct='95']").click();await snap("13-fsrs");
   await click("studioCost");await see("#studioCostLabel");
   await page.locator("[data-pct='85']").click();
   assert.equal(await page.getAttribute("#retention","aria-valuetext"),"85%");
   await see("#studioCostLabel");
   await page.locator("[data-pct='95']").click();
   await click("studioCost");await ready();assert.equal(await page.locator("#studioCostLabel").count(),1);
   await click("studioPredict");await see("#predictResult");await snap("13-forecast");
   await click("studioFit");await see("#fitResult");await snap("13-fit");
   await page.locator(".studio-tabs button").nth(1).click();await see("#setting-new_per_day");
   await page.fill("#setting-new_per_day","23");await snap("13-daily");
   await page.locator(".studio-tabs button").nth(2).click();await see("#setting-review_order");await snap("13-order");
   await page.check("#presetCopy");await page.fill("#presetName","통상학 설정");
   await click("studioSaveOptions");await ready();
   if(await page.locator("button[data-cmd=studioCommit]:visible").count()){await click("studioCommit");await ready();}
   assert(!await page.locator("dialog[open]").count());
   await click("studioOptions");await see("#fsrs");assert(await page.isChecked("#fsrs"));
   assert.equal(await page.inputValue("#retention"),"95");
   assert.equal(await page.inputValue("#setting-new_per_day"),"23");
   await click("cancel");await click("studioStyle");await see("#modelPicker");
   await page.waitForFunction(()=>document.getElementById("stylePreview")?.srcdoc.includes("doctype"));
   await snap("13-design");
   await click("studioModelCopy");await see("#toolName");
   await page.fill("#toolName","통상학 양식");await click("studioCopySave");
   await see("#modelPicker");await page.locator(".studio-tabs button").nth(2).click();
   await click("studioSkin");await page.waitForFunction(()=>document.getElementById("stylePreview")?.srcdoc.includes("fffbef"));
   await snap("13-paper");
   await page.locator(".studio-tabs button").nth(3).click();await click("studioFieldAdd");
   await page.locator(".style-field input[id^=field-name]").last().fill("따로 암기");
   await snap("13-fields");await click("studioStyleSave");await ready();
   assert(!await page.locator("dialog[open]").count());
   assert(await page.evaluate(()=>state.book.models.some(m=>m.name==="통상학 양식"&&m.fields.includes("따로 암기"))));
   await click("studioDeck");await see("#deckTitle");await snap("13-deck");
   await click("studioChild");await see("#toolName");
   const dName="기출";
   assert.equal(await page.inputValue("#toolName"),"");assert(await page.inputValue("#parentDeck"));
   await page.fill("#toolName",dName);await click("studioCopySave");await ready();
   assert(await page.evaluate(name=>state.book.decks.some(d=>d.short===name&&d.level>1),dName));
   await click("foldDeck");await ready();
   assert(await page.locator(".deck-setting-row").filter({hasText:"기출"}).first().isHidden());
   await click("home");await see(".feature");
   assert(await page.locator(".deck-row").filter({hasText:"기출"}).first().isHidden());
   await page.fill("#deck-search","기출");await see(".branch-key.sub");assert(await page.getByText("기출",{exact:true}).isVisible());
   await page.fill("#deck-search","");await click("foldDeck");await ready();
   await see(".branch-key.sub");assert(!(await page.locator("#main").innerText()).includes("::"));
   await snap("13-branches");await click("credits");await see(".credit-names li");
   assert.equal(await page.locator(".credit-names li").count(),143);
   await snap("13-credits");await click("tools");await see(".tool-item");
   await click("studioFilter");await see("#filterTitle");
   await page.fill("#filterTitle","복습 연습");await page.fill("#rule0","is:review");
   await snap("13-filter");await click("studioFilterSave");await ready();assert(!await page.locator("dialog[open]").count());
   const tmpDeck=await page.evaluate(()=>state.book.decks.find(d=>d.filtered&&d.name==="복습 연습"));
   const pickTmp=async()=>{await page.locator('[data-cmd="studioDeck"][data-id="'+tmpDeck.id+'"]').first().click();await see("#deckTitle")};
   await pickTmp();await click("studioEmpty");await ready();
   await pickTmp();await click("studioRebuild");await ready();
   await pickTmp();await click("studioRemove");await click("studioDelete");await ready();
   assert(!await page.evaluate(()=>state.book.decks.some(d=>d.filtered&&d.name==="복습 연습")));
   await click("prefs");await see("#opt-rollover");
   await page.selectOption("#opt-rollover","2");
   await page.uncheck("#opt-show_intervals_on_buttons");
   await snap("13-collection");await click("prefsSave");await ready();
   assert.equal(await page.evaluate(()=>state.book.prefs.rollover),2);
   await click("sync");await see(".sync-panel");await snap("14-sync");
   await page.selectOption("#theme","dark");await click("home");await see(".feature");await snap("15-dark");
   await click("files");await see(".file-info");await click("export");await ready();assert(fs.statSync(packageFile).size>0);
   await click("switch");await see(".profile-entry");await click("newLibrary");await see("#name");await page.fill("#name","별도 서재");
   await page.keyboard.press("Enter");await see(".feature");await snap("16-empty");
   await click("files");await see(".file-info");await click("import");await see("#popupHeading");await click("confirm");
   await see(".feature");
   assert.equal(await page.evaluate(()=>state.book.score.total),22);
   await click("switch");await see(".profile-entry");
   await click("chooseFolder");await see(".book-id");await ready();
   if(await page.locator("dialog[open]").count())await click("confirm");
   await see(".feature");assert.equal(await page.evaluate(()=>state.book.profile.name),"연습장");
   await click("switch");await see(".profile-entry");
   await click("newLibrary");await see("#name");await page.fill("#name","입력식 학습");
   await page.keyboard.press("Enter");await see(".feature");
   await page.evaluate(async()=>{
       const p=await api("preferences");
       await api("setPreferences",{before:p,changes:{show_intervals_on_buttons:false}});
       const model=state.book.models.find(m=>m.name.includes("type in"));
       await api("save",{model:model.id,deck:state.book.current,tags:"",fields:["카페 \\(\\sqrt{2} \\times \\sin(\\pi/4)\\)","café"]});
       await today();
   });
   await see(".feature");await click("tools");await see(".tool-item");await click("extend");await see("#extraNew");
   await page.fill("#extraNew","3");await click("extendSave");await see(".card-face");
   const answerBox=page.frameLocator(".card-face").locator("input#typeans");await answerBox.waitFor();
   assert(!await page.locator("#typed").isVisible());
   await page.frameLocator(".card-face").locator("math msqrt").first().waitFor();
   await answerBox.fill("cafè");await snap("17-typed");await answerBox.press("Enter");await see(".grade");
   assert.equal(await page.locator(".grade strong").count(),0);
   const side=page.frameLocator(".card-face");
   await side.locator("code#typeans span.typeMissed").waitFor();
   assert.equal(await side.locator("code#typeans span.typeBad").innerText(),"è");
   await snap("18-compare");
   await page.keyboard.press("4");await see(".finish");await click("home");await see(".feature");
   await click("browse");await see("[data-row]");await click("preview");await see("dialog iframe");
   await click("cardHistory");await see(".history-table");
   assert.equal(await page.locator(".history-table tbody tr").count(),1);
   await snap("18-history");await click("cancel");
   await page.evaluate(async()=>{
       const model=state.book.models.find(m=>m.name==="Basic");
       await api("save",{model:model.id,deck:state.book.current,fields:["다시","again"],tags:""});
       await api("save",{model:model.id,deck:state.book.current,fields:["다시","あらためて"],tags:"",allowDuplicate:true});
       await today();
   });
   await click("tools");await see(".tool-item");await click("batchDuplicates");await see("#targetField");
   await page.selectOption("#targetField","Front");await click("batchFind");await see(".dupe-row");await snap("18-duplicates");
   await click("batchList");await see("[data-row]");assert.equal(await page.locator("[data-row]").count(),2);
   await click("tools");await see(".tool-item");
   await click("maskNew");await see("#maskCanvas");
   attachFile=path.join(sampleMedia,"로고.svg");await click("maskFile");await ready();
   await page.waitForFunction(()=>document.querySelector("#maskPic")?.naturalWidth>0);
   await page.locator("#maskLayer").scrollIntoViewIfNeeded();
   const dragMask=async(x,y,w,h)=>{
      const b=await page.locator("#maskLayer").boundingBox();
      const a=b.x+x*b.width,c=b.y+y*b.height;
      await page.mouse.move(a,c);await page.mouse.down();
      await page.mouse.move(a+b.width*w,c+b.height*h,{steps:6});await page.mouse.up();
   };
   await dragMask(.15,.12,.30,.22);
   await click("maskEllipse");await dragMask(.39,.55,.43,.29);
   assert.equal(await page.locator(".mask-box").count(),2);
   await dragMask(.25,.22,.06,.08);await click("maskUndo");
   await page.fill("#f-2","Memoria 아이콘");await page.locator("#maskCanvas").scrollIntoViewIfNeeded();
   await snap("19-masks");
   await click("save");await ready();
   await click("browse");await see("[data-row]");await page.fill("#needle","Memoria 아이콘");
   await page.waitForFunction(()=>!operationCount&&state.list.total===2&&state.list.items[0].first==="Memoria 아이콘");
   await page.evaluate(()=>{window.legacyMaskLabels=true});
   await click("edit");await see(".mask-box");
   await page.evaluate(()=>{window.legacyMaskLabels=false});
   assert.deepEqual(await page.locator("#fieldInputs .note-field label[for^='f-']").evaluateAll(list=>
       list.filter(x=>['f-2','f-3','f-4'].includes(x.htmlFor)).map(x=>[x.textContent,x.title])),
       [["제목","ヘッダー"],["뒷면 추가","裏面追記"],["메모","コメント"]]);
   await page.locator("#f-4").scrollIntoViewIfNeeded();
   await snap("19-field-labels");
   assert.deepEqual(await page.locator("#fieldJump option").allTextContents(),["그림과 가림 영역","제목","뒷면 추가","메모","태그"]);
   await page.selectOption("#fieldJump","f-3");await page.fill("#f-3","학습 자료");
   await page.selectOption("#fieldJump","maskCanvas");
   assert.equal(await page.evaluate(()=>document.activeElement.id),"maskCanvas");
   await page.locator("#maskCanvas").scrollIntoViewIfNeeded();
   assert.equal(await page.locator(".mask-box").count(),2);
   await dragMask(.24,.24,.07,.08);await click("save");await ready();
   await click("preview");await see(".card-face");
   const maskedScreen=page.frameLocator(".card-face").locator("canvas#image-occlusion-canvas");
   await maskedScreen.waitFor();
   await page.waitForTimeout(380);await snap("19-mask-preview");
   assert(await maskedScreen.evaluate(el=>el.width>1&&el.getContext("2d").getImageData(0,0,el.width,el.height).data.some((n,i)=>i%4===3&&n>0)));
   await click("cancel");
   await click("add");await see("#f-0");
   await page.fill("#f-0","Français");
   await page.locator("#f-0").press("Control+a");await page.locator("#f-0").press("Control+b");
   assert.equal(await page.inputValue("#f-0"),"<b>Français</b>");
   await page.evaluate(()=>{
      const clipboardData=new DataTransfer();
      clipboardData.setData("text/html",'<b onclick="err()">프랑스어</b><script>alert(1)</script>');
      document.querySelector("#f-1").dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}));
   });
   await ready();assert.equal(await page.inputValue("#f-1"),"<b>프랑스어</b>");
   await page.evaluate(async()=>{
      const c=document.createElement("canvas");c.width=c.height=50;
      const ctx=c.getContext("2d");ctx.fillStyle="red";ctx.fillRect(0,0,25,25);
      const clipboardData=new DataTransfer();
      clipboardData.items.add(new File([await new Promise(r=>c.toBlob(r))],"paste.png",{type:"image/png"}));
      document.querySelector("#f-1").dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}));
   });
   await ready();assert.match(await page.inputValue("#f-1"),/paste-[a-f0-9]{32}\.(jpg|png)/);
   await click("save");await ready();
   await click("files");await see(".file-info");await click("tableIn");await see("#tableTags");
   await page.selectOption("#tableModel",await page.evaluate(()=>state.book.models.find(m=>m.name==="Basic").id));
   assert.deepEqual(await page.evaluate(()=>all("#mapping select").map(el=>el.value)),["1","2","3"]);
   await snap("20-csv");await click("tableDo");await see(".history-metrics");await click("cancel");
   await click("tableOut");await see("#outKind");await click("tableWrite");await ready();
   assert(fs.readFileSync(outputTsv,"utf8").includes("January"));
   // Synthetic content owned by the disposable Anki profile, never by Memoria.
   const originalMedia=mediaRoot;
   const qaFont="_서재 원본.ttf";
   fs.copyFileSync(path.join(project,"asset/style/PretendardVariable.ttf"),path.join(originalMedia,qaFont));
   fs.writeFileSync(path.join(originalMedia,"_sample.png"),png);
   fs.copyFileSync(sound,path.join(originalMedia,"example.wav"));
   const custom=await page.evaluate(async()=>{
       const model=state.book.models.find(m=>m.name==="Basic").id;
       const {version}=await api("modelInfo",{model});
       const clone=await api("modelClone",{model,version,name:"일본어 어휘"});
       const form=await api("modelInfo",{model:clone.id});
       for(const name of ["읽는 법","예문","뜻풀이","발음","참고"])
           form.fields.push({index:null,name});
       await api("modelSave",{...form,model:clone.id,structure:true});
       await refresh();
       const fields=["海辺","바닷가","うみべ","海辺を歩く。","<b>해변</b> &amp; 해안<br/>바다 근처","[sound:example.wav]","\n첫 줄은 비워 둡니다.\r\n다음 줄"];
       await api("save",{model:clone.id,deck:state.book.current,fields,tags:"지리"});
       await refresh();
       const row=(await api("search",{q:"海辺"})).items[0];
       return api("edit",{id:row.id});
   });
   await click("browse");await see("[data-row]");await page.fill("#needle","海辺");
   await page.waitForFunction(()=>state.list?.total===1&&state.list.items[0].first==="海辺");
   const customRow=page.locator('#results button.pick-card[data-id="'+custom.id+'"]');
   await customRow.click();await see("#f-6");
   assert.deepEqual(await page.locator("#fieldJump option").allTextContents(),["앞면","뒷면","읽는 법","예문","뜻풀이","발음","참고","태그"]);
   await page.selectOption("#fieldJump","f-6");
   assert.equal(await page.evaluate(()=>document.activeElement.id),"f-6");
   assert(!await page.evaluate(()=>state.draft.dirty));
   assert.equal(await page.inputValue("#f-6"),custom.fields[6].value.replace(/\r\n?/g,"\n"));
   await page.selectOption("#fieldJump","f-3");
   const sentence="夕方、海辺を歩いた。";
   await page.fill("#f-3",sentence);
   await page.fill("#f-2","元に戻す");
   await page.locator('[data-cmd=restoreField][data-idx="2"]').click();await ready();
   assert.equal(await page.inputValue("#f-2"),"うみべ");
   assert.equal(await page.inputValue("#f-3"),sentence);
   assert.equal(await page.locator(".field-reset:visible").count(),1);
   await page.focus("#f-3");
   await snap("20-custom-field");
   await click("save");await ready();
   await customRow.click();await see("#f-6");
   const changed=await page.evaluate(()=>state.draft.fields);
   assert.deepEqual(changed,custom.fields.map((field,i)=>i===3?{...field,value:sentence}:field));
   assert.deepEqual(await page.evaluate(()=>[state.draft.nid,state.draft.tags,state.draft.deck]),[custom.nid,custom.tags,custom.deck]);
   await click("cancel");await ready();
   await click("files");await see(".file-info");
   await page.evaluate(async()=>{
       const model=state.book.models.find(m=>m.name==="Basic").id;
       const form=await api("modelInfo",{model});
       const face=form.templates[0];
       face.front='<article id="qa-local">'+face.front+'<img src="_sample.png"></article>';
       form.css+='\n@font-face{font-family:LocalTest;src:url("_서재%20원본.ttf")} #qa-local{font-family:LocalTest;color:rgb(36, 66, 115)}';
       await api("modelSave",{...form,model});await refresh();
   });
   await click("tableBackup");await ready();if(await page.locator("dialog [data-cmd=confirm]").count())await click("confirm");await ready();assert(fs.statSync(colpkg).size>0);
   const saved=await page.evaluate(()=>({total:state.book.score.total,profile:state.book.profile.id}));
   await click("switch");await see(".profile-entry");await click("otherPc");await see("dialog [data-cmd=pickSync]");await page.click("dialog [data-cmd=fullRestore]");await see("#name");
   await page.fill("#name","새 PC");await page.keyboard.press("Enter");await see(".feature");
   assert.equal(await page.evaluate(()=>state.book.score.total),saved.total);
   assert.notEqual(await page.evaluate(()=>state.book.profile.id),saved.profile);
   assert.notEqual(mediaRoot,originalMedia);
   assert(fs.readFileSync(path.join(originalMedia,qaFont)).equals(fs.readFileSync(path.join(mediaRoot,qaFont))));
   assert(fs.readFileSync(sound).equals(fs.readFileSync(path.join(mediaRoot,"example.wav"))));
   fs.renameSync(originalMedia,originalMedia+"-not-mounted");
   await click("browse");await see("[data-row]");await page.fill("#needle","January");
   await page.waitForFunction(()=>state.list?.total===1&&state.list.items[0].first==="January");
   await click("preview");await see("dialog .card-face[data-loaded=true]");
   const restored=page.frameLocator("dialog .card-face");
   await restored.locator("#qa-local").waitFor();
   const style=await restored.locator("#qa-local").evaluate(async el=>{
       const doc=el.ownerDocument;
       await doc.fonts.ready;
       const img=el.querySelector("img");
       await img.decode();
       return {font:[...doc.fonts].some(f=>f.family==="LocalTest"&&f.status==="loaded"),
         color:getComputedStyle(el).color,image:img.naturalWidth>0};
   });
   assert.deepEqual(style,{font:true,color:"rgb(36, 66, 115)",image:true});
   await click("cancel");await click("files");await see(".file-info");await snap("20-portable");await page.click("summary");await see(".path-detail code");await click("switch");await see(".profile-entry");
   }
   if(process.env.MEMORIA_TEST_IRIS==="1"){
     await click("newLibrary");await see("#name");await page.fill("#name","아이리스 시험");
     await page.keyboard.press("Enter");await see(".feature");
     await page.selectOption("#theme","light");
     await click("iris");await see(".iris-intro");await page.locator('[data-cmd=irisGet][data-kind="new"]').waitFor({timeout:30000});
     await snap("17-iris-install");
     await click("irisGet");await page.locator("[data-cmd=irisApply]").waitFor({timeout:210000});await click("irisApply");
     await page.waitForFunction(()=>state.book.score.total===3917,null,{timeout:40000});
     await see(".local-iris");await snap("17-iris-added");
     assert.equal(await page.evaluate(()=>iris.local.edition),"public");
     assert.equal(await page.locator('[data-cmd=irisGet][data-kind="new"]').count(),0);
     await see("#irisAssets [data-cmd=styleFiles]");await click("styleFiles");await see(".style-files");
     assert(await page.locator(".style-files .missing-file").count()>0);
     assert(await page.locator(".style-files").getByText(/Pretendard|Lora|Noto/).count()>0);
     await click("cancel");await page.uncheck("#irisAuto");await ready();
     await click("deck");await see("[data-row]");await page.fill("#needle","benefit");
     await page.waitForFunction(()=>state.list.items[0]?.first?.toLowerCase()==="benefit");
     await click("preview");await see(".card-face");
     const frame=page.frameLocator(".card-face");
     await frame.locator(".cl-ko").waitFor();
     assert.equal(await page.locator(".card-face").getAttribute("sandbox"),"allow-scripts");
     await page.locator(".card-face[data-loaded=true]").waitFor();
     assert(!await frame.locator("#cl-ko-hint").isVisible());
     await frame.locator(".cl-ko").click();
     await frame.locator("#cl-ko-hint").waitFor({state:"visible",timeout:2500});
     await frame.locator(".cl-en").click();await frame.locator("#cl-ko-hint").waitFor({state:"hidden",timeout:2500});
     assert(await frame.locator(".ir-bands").isVisible());await snap("18-hint");
     await frame.locator(".cl-gear").click();await frame.locator('[data-step="10"]').click();
     assert.equal(await frame.locator('[data-step="0"]').textContent(),"110%");
     await frame.locator("#audio-speed").selectOption("0.9");await frame.locator("#toggle-sound").click();
     await click("flip");await page.locator(".card-face[data-loaded=true]").waitFor();
     await frame.locator(".cl-ex-toggle").click();
     assert(await frame.locator(".ir-tabs button").count()>=2);await frame.locator(".ir-tabs button").nth(1).click();
     assert(await frame.locator(".ir-entry").nth(1).isVisible());
     await snap("19-iris-example");await click("cancel");await click("switch");await see(".profile-entry");
     console.log("PASS: iris studio delivery, deck, 3917 cards, native hints, audio controls, levels, examples");
   }
   assert.deepEqual(exceptions,[]);
   if(!process.env.MEMORIA_ONLY_IRIS)console.log("PASS: CSV, TSV, full collection restore, image occlusion, clipboard, preferences, batch actions, typed answer, history, FSRS configuration, forecast, custom type, models, filters, subdecks, exam rounds,",process.env.MEMORIA_TEST_PY?"source":"frozen","engine, profiles, real review, drill, field search, mark, postpone/undo, media, edit, stats, export/import, resize, theme");
 }catch(e){
   console.error(e.message,exceptions,errors.slice(-400));process.exitCode=1;
   if(browser?.contexts()[0]?.pages()[0]){
     const p=browser.contexts()[0].pages()[0];
     await p.screenshot({path:path.join(out,"error.png")}).catch(()=>{});
     console.log((await p.locator("body").innerText().catch(()=>"")).slice(-480));
   }
   console.log(e.stack?.split("\n").slice(-3).join("\n"));
 }finally{
   if(browser)await browser.close();
   engine.stdin.end();
   assert.equal(await done,0);
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
