import { page,browser,errors,assert,nextDoc,key,click,id } from "./harness.mjs";
page.setDefaultTimeout(7000);
await page.addInitScript(()=>{
  window.exportsSeen=0;
  window.altInvoke=async method=>{
    if(method==="export_start"){
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return true;
    }
    if(method==="export_append")return;
    if(method==="export_finish"){window.exportsSeen++;return "done";}
    throw Error(method);
  };
});
const failures=[];
function check(id,actual,expected){
  try{assert.equal(actual,expected);console.log("PASS",id);}
  catch{failures.push({id,actual,expected});console.log("FAIL",id,actual,expected);}
}
try{
  await nextDoc("memo.txt");
  await key("Control+n");
  const editor=page.locator("#w-page .w-text");
  await editor.waitFor();
  await page.waitForFunction(()=>document.activeElement?.classList.contains("w-text"));
  await page.keyboard.insertText("문서 작성");
  await key("Control+a");
  const focused = await page.evaluate(()=>{
    const menu=document.getElementById("w-heading");
    menu.focus();
    menu.value="1";
    menu.dispatchEvent(new Event("change",{bubbles:true}));
    return document.activeElement.classList.contains("w-text");
  });
  check("RC23 toolbar focus before the next keystroke",focused,true);
  await click("w-source");
  await id("w-raw").fill("# 새 제목\n\n수정한 내용");
  await key("Control+s");
  await page.waitForFunction(()=>window.exportsSeen===1 && !document.getElementById("w-save").disabled);
  check("RC25 keyboard save restores text editing",await page.evaluate(()=>document.activeElement.id),"w-raw");
  await click("w-source");
  check("RC24 switching back after a successful source save does not create a new edit",await page.locator(".w-dirty").textContent(),"");
  assert.ok((await editor.innerText()).includes("수정한 내용"));
  await editor.click();
  await key("Control+End");
  await page.keyboard.insertText(" 다시 수정");
  assert.notEqual(await page.locator(".w-dirty").textContent(),"");
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
}finally{await browser.close();}
