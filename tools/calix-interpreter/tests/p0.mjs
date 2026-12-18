import {execFileSync} from "node:child_process";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || "playwright");
import {readFileSync,existsSync,mkdirSync,statSync} from 'node:fs';
import {join,resolve,extname,basename} from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const repo=fileURLToPath(new URL("../../../",import.meta.url));
const root=resolve(repo,"desktop/.build/interpreter-qa");
const web=resolve(repo,"desktop/.build/interpreter-ui");
const out=resolve(root,'tauri-pdf');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true});
const context=await browser.newContext({viewport:{width:1440,height:960},permissions:['clipboard-write','clipboard-read']});
const origin="http://127.0.0.1:31888/";
const allowed=new Set(["학습 데이터 분석 보고서.pdf","password.pdf","reflow.pdf","mixed.pdf","review.pdf","protected.pdf","scan.pdf","raster.pdf","damaged.pdf","book.docx","novel.epub","memo.txt"]);
const errors=[];
let current=null,direct=null,fetches=0;
function choose(file,page=0,rename){
 if(!file){current=null;direct=null;return;}
 assert(allowed.has(file));
 current=readFileSync(join(root,file.endsWith("flow.pdf")||file==="mixed.pdf"?"tauri-pdf":"interpreter",file));
 direct={id:createHash("sha256").update(current).digest("hex"),name:rename||file,page,length:current.length};
}
await context.route("**/*",async route=>{
 const url=route.request().url();
 if(!url.startsWith(origin)){errors.push("Unexpected request: "+url.slice(0,100));return route.abort();}
 const pathname=decodeURIComponent(new URL(url).pathname).slice(1);
 if(pathname==="initial"){
    return route.fulfill({json:direct});
 }
 if(pathname==="read"){
    const {start,end}=JSON.parse(route.request().postData());
    assert(end>start&&end<=current.length&&end-start<=2097152);
    fetches++;
    return route.fulfill({body:current.subarray(start,end),contentType:"application/octet-stream"});
 }
 if(pathname==="favicon.ico")return route.fulfill({status:204});
 const file=resolve(web,pathname||'index.html');
 if(!file.startsWith(join(web,'./'))||!existsSync(file)||!statSync(file).isFile()){
  console.log('Missing',pathname);errors.push("Missing "+pathname);return route.fulfill({status:404});
 }
 const contentType={".js":"application/javascript",".css":"text/css",".html":"text/html",".woff2":"font/woff2",".svg":"image/svg+xml",".wasm":"application/wasm"}[extname(file)]||"application/octet-stream";
 const headers=extname(file)===".html"?{"Content-Security-Policy":JSON.parse(readFileSync(join(repo,'tools/calix-interpreter/tauri.conf.json'))).app.security.csp}:{};
 return route.fulfill({path:file,contentType,headers});
});
await context.addInitScript(()=>{
 const noop=async()=>false;
 window.calls=[];
 window.translations=[];
 window.recent=[];
 window.dropped=false;
 window.printProof=null;
 const orig=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(...a){if(window.failWrite)throw new DOMException("simulated","QuotaExceededError");return orig.apply(this,a);};
 window.__TAURI__={
  core:{invoke:async(method,args)=>{
    if(method==="open_pending"||method==="pick_pdf")return (await fetch("./initial")).json();
    if(method==="read_range")return (await fetch("./read",{method:"POST",body:JSON.stringify(args)})).arrayBuffer();
    if(method==="forget_handle"||method==="remember_document")return;
    if(method==="list_recent")return window.recent;
    if(method==="identify_document")return (await fetch("./initial")).json().then(doc=>doc.id);
    if(method==="translate"){
      window.calls.push(args);
      return new Promise((resolve,reject)=>window.translations.push({resolve,reject}));
    }
    if(method==="cancel_language"){window.canceled=args.ticket;return;}
    if(method==="open_recent"){throw "파일을 찾을 수 없습니다.";}
    if(window.altInvoke)return window.altInvoke(method,args);
    throw Error(method);
  }},
  event:{listen:async(n,cb)=>{(window.events??={})[n]=cb;}},
  window:{getCurrentWindow:()=>({isMaximized:noop,isFullscreen:noop,minimize:noop,setTitle:async t=>{document.title=t},destroy:async()=>{window.closedOK=true;},onCloseRequested:cb=>window.closer=cb})}
 };
 window.print=()=>{window.printProof=[...document.querySelectorAll("#print-pages>div")].map(b=>Number(b.dataset.printPage));};
});
const page=await context.newPage();
page.on("pageerror",e=>{errors.push(e.message);console.log("ERR",e.message);});
page.on("console",msg=>{if(["warning","error"].includes(msg.type()))console.log("console",msg.type(),msg.text().slice(0,235));});
page.setDefaultTimeout(11000);
const id=n=>page.locator("#"+n);
const click=n=>id(n).click();
const key=k=>page.keyboard.press(k);
const wait=ms=>page.waitForTimeout(ms);
const shot=async name=>{await wait(250);await page.screenshot({path:join(out,name+".png")});};
const info=()=>page.evaluate(()=>({phase:document.body.dataset.phase,body:document.body.innerText.slice(0,305),title:document.title,drawn:[...document.querySelectorAll(".sheet")].map(x=>[x.dataset.page,x.innerText.length]),text:[...document.querySelectorAll(".textLayer")].map(t=>t.textContent.length)}));
async function ready(n){
 await page.waitForFunction(n=>document.querySelector("#page").value===String(n)&&document.querySelector('.sheet[data-page="'+n+'"] .textLayer span'),n);
 await wait(250);
}
async function open(file,n,rename){
 choose(file,n,rename);await page.goto(origin);
 await page.evaluate(()=>document.fonts.ready);
}
const expectHit=async text=>{
 await page.waitForFunction(s=>document.querySelector("#matches").textContent===s,text);
 await page.waitForSelector(".hit");await wait(120);
};
const title='scan.pdf';

async function chooseText(start,end,first=0,last=0,n=1){
 const txt=await page.evaluate(({start,end,first,last,n})=>{
    const texts=[...document.querySelectorAll('.sheet[data-page="'+n+'"] .textLayer span')].filter(t=>t.textContent.trim());
    const a=texts.find(x=>x.textContent.includes(start))?.firstChild,b=texts.find(x=>x.textContent.includes(end))?.firstChild;
    if(!a||!b)throw Error("fixture line missing");
    const r=new Range(); r.setStart(a,a.textContent.indexOf(start)+first); r.setEnd(b,b.textContent.indexOf(end)+end.length-last);
    const sel=getSelection();sel.removeAllRanges();sel.addRange(r);
    return sel.toString().trim();
 },{start,end,first,last,n});
 await wait(180);return txt;
}
async function nextDoc(file,n=1,rename){await open(file,n,rename);await ready(n);await page.waitForFunction(()=>!document.querySelector("#status").textContent.includes("문서 확인 중"));}
async function doPrint(range,include=false){
 await key("Control+p");await id("print-mode").selectOption("range");
 for(const bad of ["", "5-1","0,1","1-80000","1,,3","3..4"]){
  await id("print-range").fill(bad);
  assert(await id("accept").isDisabled(),"bad range "+bad);
 }
 await id("print-range").fill(range);
 if(include)await id("print-marks").check();
 await click("accept");
 await page.waitForFunction(()=>window.printProof);
 const result=await page.evaluate(()=>window.printProof);
 await page.evaluate(()=>Promise.all([...document.querySelectorAll("#print-pages img")].map(i=>i.decode())));
 await page.pdf({path:join(out,include?"marked-print.pdf":"range-print.pdf"),format:"A4",printBackground:true});
 const output=execFileSync("pdfinfo",[join(out,include?"marked-print.pdf":"range-print.pdf")],{encoding:"utf8"});
 assert.equal(Number(output.match(/^Pages:\s*(\d+)/m)?.[1]),result.length,"Print output pages");
 await page.evaluate(()=>{window.dispatchEvent(new Event("afterprint"));window.printProof=null;});
 assert.equal(await page.locator("#print-pages img").count(),0);
 return result;
}

try{
 const perf0=performance.now();
 await nextDoc("reflow.pdf",1);console.log("DOC ready ms (includes QA wait)",performance.now()-perf0);
 await key("Control+f");await id("query").fill("최종 분석 결과");
 await expectHit("1 / 1건");await ready(500);
 await shot("T01-search-last");
 const before=await id("scroll").evaluate(e=>e.scrollTop);await key("Escape");
 await wait(250);assert.equal(await id("page").inputValue(),"500");
 const rendered=[];
 for(let i=0;i<4;i++){
  for(const n of [1,500]){
   await key(n===1?"Control+Home":"Control+End");await ready(n);
   rendered.push(await page.locator(".sheet>canvas").count());
  }
 }
 assert(Math.max(...rendered)<=5);
 const result=await doPrint("1, 499-500");assert.deepEqual(result,[1,499,500]);
 console.log("T01 PASS",rendered,result);
 await nextDoc("review.pdf",1);await click("fit");await ready(1);
 const selected=await chooseText("Study groups", "easier.");
 await shot("T02-multiline");
 await click("underline");
 await page.waitForSelector(".saved.underline");
 assert.equal(await page.locator(".saved.underline").count(),2);
 await page.locator('[data-tab="marks"]').click();
 await page.locator('[title="주석 편집"]').click();
 await id("note-body").fill("다음 시간에 다시 검토");
 await page.locator('.swatches button').nth(3).click();await click("accept");await wait(400);
 assert((await id("marks").textContent()).includes("다음 시간"));
 await page.locator('[title="표시 삭제"]').click();await wait(200);assert.equal(await page.locator(".saved").count(),0);
 await click("undo");await wait(240);
 await click("scale");await page.locator("#zoom-menu button",{hasText:"200%"}).click();
 await ready(1);await click("rotate");await ready(1);
 await page.locator(".annotation-main").first().click();await wait(740);await shot("T02-rotated");
 const compareMark=()=>page.evaluate(()=>{
   const a=document.querySelector(".sheet .saved.underline").getBoundingClientRect();
   const span=[...document.querySelectorAll('.sheet .textLayer span')].find(x=>x.textContent.includes("Study groups"));
   const range=new Range();range.selectNodeContents(span);
   const b=range.getBoundingClientRect();
   return [Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.width-b.width),Math.abs(a.height-b.height)];
 });
 const raw=await compareMark();console.log("geometry",raw);
 assert(Math.max(...raw)<6);
 await page.setViewportSize({width:1110,height:790});await wait(640);
 await open("review.pdf",0,"new-file-name.pdf");await ready(1);
 assert.equal(await id("scale").textContent(),"200%");
 await page.locator(".annotation-main").first().click();await wait(360);
 assert(Math.max(...await compareMark())<6);
 await click("fit");await ready(1);
 for(let i=0;i<3;i++){await click("rotate");await ready(1);}
 assert.deepEqual(await doPrint("1",true),[1]);
 console.log("T02 PASS");
 await page.setViewportSize({width:1440,height:960});await wait(360);
 const a=await chooseText("Study groups","comprehension.");await click("translate");
 await id("translation-key").fill("qa-test-key");
 await click("send-translation");assert.equal(await page.evaluate(()=>window.calls.length),0);
 await click("accept");await page.waitForFunction(()=>window.calls.length===1);
 await ready(1);
 const b=await chooseText("The small bird", "book.");await wait(160);
 assert.equal(await id("source-text").inputValue(),b);
 await click("send-translation");await page.waitForFunction(()=>window.calls.length===2);
 await page.evaluate(()=>{window.translations[1].resolve({text:"작은 새가 책을 읽습니다.",source:"EN"});window.translations[0].resolve({text:"이전 응답"});});
 await wait(200);
 assert.equal(await id("translation-result").textContent(),"작은 새가 책을 읽습니다.");
 const calls=await page.evaluate(()=>window.calls);
 assert.equal(calls[0].request.text,a);assert.equal(calls[1].request.text,b);
 assert(!JSON.stringify(calls).includes("must never")&&!JSON.stringify(calls).includes(".pdf"));
 assert.notEqual(calls[0].ticket,calls[1].ticket);
 await shot("T03-translation");
 await id("source-text").fill("edited text");
 await click("send-translation");await page.waitForFunction(()=>window.calls.length===3);
 await page.evaluate(()=>window.translations[2].reject("네트워크 연결 실패"));
 await wait(180);assert((await id("send-translation").textContent()).includes("다시 시도"));
 await click("send-translation");await page.waitForFunction(()=>window.calls.length===4);await click("cancel-translation");
 await click("desk-close");await key("Control+f");await id("query").fill("small bird");await expectHit("1 / 5건");
 await key("Escape");await click("star");await wait(550);assert.equal(await id("star").getAttribute("aria-pressed"),"true");
 console.log("T03 PASS",calls.length);
 await nextDoc("review.pdf",1,"moved.pdf");if(!await page.locator('[data-tab=marks]').isVisible())await click("panel-toggle");await page.locator('[data-tab=marks]').click();assert.equal(await page.locator(".annotation").count(),2);
 await nextDoc("reflow.pdf",1,"moved.pdf");if(!await page.locator('[data-tab=marks]').isVisible())await click("panel-toggle");await page.locator('[data-tab=marks]').click();assert.equal(await page.locator(".annotation").count(),0);
 console.log("T04 PASS");
 await open("raster.pdf",1);await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("이미지"));
 await open("damaged.pdf",0);await page.waitForSelector("#last-error:not(:empty)");
 await open("protected.pdf",0);await page.waitForSelector("#dialog[open]");await click("cancel");await page.waitForSelector("#welcome");
 await open("protected.pdf",0);await page.locator("#dialog input").fill("sample-123");await click("accept");await ready(1);
 await click("fit");await ready(1);
 await chooseText("The student","library.");
 await click("note");await id("note-body").fill("저장 실패 후 다시 저장");
 await page.evaluate(()=>window.failWrite=true);await click("accept");
 await page.waitForSelector("#retry");if(!await page.locator("[data-tab=marks]").isVisible())await click("panel-toggle");await page.locator("[data-tab=marks]").click();
 assert((await id("marks").textContent()).includes("다시 저장"));await shot("T05-retry");
 await page.evaluate(()=>window.failWrite=false);await click("retry");await wait(720);
 assert(!await id("retry").isVisible());
 await open("protected.pdf",0);await page.locator("#dialog input").fill("sample-123");await click("accept");await ready(1);
 if(!await page.locator("[data-tab=marks]").isVisible())await click("panel-toggle");await page.locator("[data-tab=marks]").click();assert((await id("marks").textContent()).includes("다시 저장"));
 await click("close");await page.waitForFunction(()=>window.closedOK);
 console.log("T05 PASS");
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log("Reader WebView UI PASS. PDF ranges",fetches);
}catch(e){
 console.log(await info().catch(()=>null));
 await shot("failed-p0").catch(()=>{});
 throw e;
}finally{await browser.close();}
