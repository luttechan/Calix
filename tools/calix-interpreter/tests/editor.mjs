import { writeFileSync } from "node:fs";
import { page,browser,errors,assert,root,out,join,readFileSync,id,nextDoc,key,click,shot,wait } from "./harness.mjs";
const path=name=>join(root,"interpreter","writer."+name);
const md=[
  "# 달의 바다","",
  "이곳은 **바다**입니다. 저곳은 바다입니다.","","- 첫 단락","- 두 번째 단락","",
  "| 대상 | 분류 |","| --- | --- |","| 달 | 위성 |","",
  "> 구름 너머","","[자료](https://example.invalid/source)","",
  "![사진](https://example.invalid/image.png)","",
  "<svg onload=window.pwn=1></svg>","","\x60\x60\x60js","console.log('코드');","\x60\x60\x60",""
].join("\n");
writeFileSync(path("markdown"),md);
page.setDefaultTimeout(7500);
await page.addInitScript(()=>{
  window.altInvoke=async(method,args)=>{
    if(method==="export_start"){window.meta=args;window.result=[];return !window.cancelFile;}
    if(method==="export_append"){if(window.failFile)throw "저장 오류";window.result.push(...args);return;}
    if(method==="export_finish")return "done";
    if(method==="export_cancel"){window.canceledExport=true;return;}
    throw Error(method);
  };
});
const enter=async (create=false)=>{
  await key(create?"Control+n":"Control+e");
  await page.locator("#w-page .w-text").waitFor();await wait(100);
};
const save=async type=>{
  await id("w-format").selectOption(type);
  await click("w-save");
  await page.waitForFunction(()=>document.querySelector(".w-note").textContent.startsWith("저장 완료"));
  const [data,meta]=await page.evaluate(()=>[window.result,window.meta]);
  assert.equal(meta.extension,type);
  assert.equal(meta.length,data.length);
  writeFileSync(path(type),Buffer.from(data));
};
try{
  await nextDoc("writer.markdown");
  assert.equal(await page.evaluate(()=>window.pwn),undefined);
  assert.equal(await page.locator(".sheet script,.sheet img").count(),0);
  await shot("md-reader");
  await enter();
  const seen=await page.locator("#w-page h1").textContent();
  assert.equal(seen,"달의 바다");
  assert.equal(await page.locator("#w-page table tr").count(),2);
  assert.equal(await page.locator("#w-page a,#w-page img,#w-page svg").count(),0);
  await click("w-source");
  assert.equal(await id("w-raw").inputValue(),md);
  await id("w-raw").fill(md+"\n새 문단\n");
  await save("md");
  assert.equal(readFileSync(path("md"),"utf8"),md+"\n새 문단\n");
  await click("w-source");
  await key("Control+h");
  await id("w-query").fill("바다입니다.");
  await id("w-replace").fill("초원입니다.");
  await page.getByRole("button",{name:"모두 바꾸기",exact:true}).click();
  assert.equal(await page.locator("#w-page p").filter({hasText:"이곳은 초원입니다. 저곳은 초원입니다."}).count(),1);
  await key("Escape");
  await page.locator("#w-page h1").click();
  await id("w-align").selectOption("center");
  assert.equal(await page.locator("#w-page h1").evaluate(e=>e.style.textAlign),"center");
  await page.locator("#w-page td").first().click();
  await id("w-table").selectOption("row");
  assert.equal(await page.locator("#w-page table tr").count(),3);
  await key("Control+z");assert.equal(await page.locator("#w-page table tr").count(),2);
  await key("Control+y");assert.equal(await page.locator("#w-page table tr").count(),3);
  await key("Control+s");
  await shot("writer");
  await page.evaluate(()=>window.failFile=true);
  await click("w-save");
  await page.waitForFunction(()=>window.canceledExport);
  assert((await id("w-page").innerText()).includes("새 문단"));
  await page.evaluate(()=>window.failFile=false);
  for (const type of ["docx","epub","txt"])await save(type);
  await click("w-print");
  assert((await id("print-pages").textContent()).includes("새 문단"));
  await page.pdf({path:join(out,"writer.pdf"),preferCSSPageSize:true,printBackground:true});
  await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
  await click("w-exit");
  for(const f of ["writer.docx","writer.epub","writer.txt","writer.md","novel.epub","book.docx","memo.txt","review.pdf"]){
    await nextDoc(f);
    await enter();
    if(f.startsWith("writer."))assert((await id("w-page").innerText()).includes("새 문단"),f);
    if(f==="writer.docx")assert.equal(await page.locator("#w-page table tr").count(),3);
    await page.locator("#w-page .w-text").click();await key("Control+End");
    await page.keyboard.insertText("변경");
    await click("w-exit");await page.getByText("계속 편집",{exact:true}).click();
    assert((await id("w-page").innerText()).includes("변경"));
    await click("w-exit");await page.getByText("버리기",{exact:true}).click();
    console.log("editable",f);
  }
  await page.setViewportSize({width:860,height:620});
  await enter(true);await page.keyboard.insertText("새 문서 작성");
  await key("Control+a");await key("Control+b");
  await id("w-size").selectOption("18pt");
  await id("w-heading").selectOption("1");
  await key("Control+End");await key("Enter");
  await id("w-table").selectOption("insert");
  await shot("new-document");
  assert.equal(await page.locator("#w-page table tr").count(),3);
  assert((await id("w-page").innerText()).includes("새 문서 작성"));
  assert.deepEqual(errors,[]);
  console.log("Writer PASS  /  Markdown, DOCX, EPUB, TXT, PDF, blank, save retry, discard, print, inert media");
} catch(e) {
  await shot("writer-error").catch(()=>{});
  console.log(await page.evaluate(()=>document.body.innerText.slice(-335)));
  throw e;
} finally{await browser.close()}
