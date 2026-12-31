// Exercise real locale chunks and the same controls with mixed-direction document text.
import {
  browser, page, errors, origin, choose, id, click, key, ready, assert, wait, shot,
} from "./harness.mjs";

const report = [];
async function checkLayout(phase) {
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(() => {
    const overflows = [];
    const remains = [];
    for (const node of document.querySelectorAll("button,nav,aside,.tools,footer,dialog,.studio-side,.desk-head,.fields,.panel-tabs,#welcome-commands,.arrange,.studio-foot,.w-top")) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height || node.closest(".sheet,.w-text,.annotation-main,#results,#thumbs,#outline,#recent-items")) continue;
      if (node.matches("button") && /[가-힣]/.test([node.innerText,node.title,node.getAttribute("aria-label")].join(""))) {
        remains.push(node.id || node.innerText);
      }
      if (node.scrollWidth > node.clientWidth + 2 || (node.matches("button") && node.scrollHeight > node.clientHeight+2)) {
        overflows.push([node.id || node.className || node.tagName, node.scrollWidth-node.clientWidth, node.scrollHeight-node.clientHeight]);
      }
      if (box.left < -1 || box.right > innerWidth + 1) overflows.push([node.id || node.className || node.tagName, Math.round(box.left), Math.round(box.right)]);
    }
    return {lang:document.documentElement.lang,width:innerWidth, overflows,remains};
  });
  report.push({phase,...result});
  if (result.overflows.length || result.remains.length) console.log(phase, JSON.stringify(result));
}
try {
  for (const lang of ["ar", "de", "ru", "vi", "pt-BR", "es", "fr"]) {
    const name = "내 표시-페이지 편집-2026.pdf";
    const code = lang === "pt-BR" ? "PT" : lang.toUpperCase();
    await page.setViewportSize({width:990,height:714});
    choose(null);
    await page.goto(origin + "?locale=" + lang);
    await id("new-draft").waitFor({state:"visible"});
    assert.equal(await page.getAttribute("html","lang"),lang);
    assert.equal(await page.getAttribute("html","dir"),lang === "ar" ? "rtl" : "ltr");
    assert(!(await id("new-draft").innerText()).includes("새 문서"));
    await checkLayout("welcome");
    choose("review.pdf",1,name);
    await page.locator("#welcome [data-open]").click();
    await ready(1);
    assert.equal(await id("filename").innerText(), name);
    assert.equal(await id("scroll").evaluate(el=>getComputedStyle(el).direction), "ltr");
    assert(await id("page").evaluate(node => node.getBoundingClientRect().left < document.getElementById("count").getBoundingClientRect().left));
    await checkLayout("read");
    if (lang==="ar") await shot("i18n-ar-read");
    await click("next");
    await ready(2);
    await id("page").fill(lang === "ar" ? "٣" : "3");
    await key("Enter");
    await ready(3);
    await key("Control+f");
    await id("query").fill("Learning in context");
    await page.waitForSelector(".hit");
    await checkLayout("find");
    await key("Escape");
    await key("Control+p");
    await id("print-mode").selectOption("range");
    await id("print-range").fill("2-1");
    assert(await id("accept").isDisabled());
    await id("print-range").fill("١، ۲-۳");
    assert(!(await id("accept").isDisabled()));
    await checkLayout("print");
    await click("cancel");
    await click("study-toggle");
    assert.equal(await id("target-language").inputValue(), code);
    const original = "공부 계획 · Lesson 1 — ملاحظات";
    await id("source-text").fill(original);
    await checkLayout("translate");
    assert.equal(await id("source-text").inputValue(),original);
    if (lang==="ar"||lang==="de") await shot("i18n-"+lang+"-translate");
    await click("desk-close");
    await click("extras");
    await checkLayout("more");
    await key("Escape");
    await page.setViewportSize({width:1220,height:788});
    await checkLayout("wide");
    await key("Control+Shift+e");
    await page.waitForSelector(".page-tile");
    assert.equal(await id("output-order").evaluate(node => getComputedStyle(node).direction), "ltr");
    await checkLayout("pages");
    if (lang==="ar"||lang==="de") await shot("i18n-"+lang+"-pages");
    await key("Escape");
    await id("studio").waitFor({state:"hidden"});
    await key("Control+e");
    await page.waitForSelector(".w-text");
    await checkLayout("edit");
    if (lang==="ar") await shot("i18n-ar-write");
    await page.setViewportSize({width:820,height:594});
    await wait(90);
    await checkLayout("small");
    assert.equal(await page.evaluate(()=>window.calls.length),0);
    console.log("checked",lang);
  }
  for (const [lang, era, expected] of [
    ["ko", "japanese", "레이와 8년"], ["ko", "dangi", "단기 4359년"],
    ["ko", "buddhist", "불기 2570년"], ["de", "japanese", "Reiwa"],
    ["ar", "buddhist", "العصر البوذي 2570"], ["ko", "gregorian", "2026"],
  ]) {
    choose(null);
    await page.goto(origin + "?locale=" + lang + "&era=" + era);
    await id("new-draft").waitFor({state:"visible"});
    const label = await page.evaluate(async () => {
      window.inbox = { ["a".repeat(64)]: [{pageIndex:2, updatedAt:Date.UTC(2026, 11, 21)}] };
      const { incoming } = await import("./progress.js");
      await incoming(() => {}, new Set());
      return document.querySelector("#reader-inbox time")?.textContent;
    });
    assert(label?.includes(expected), lang + " " + era + " " + label);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(report.filter(x=>x.remains.length||x.overflows.length),[]);
  console.log("Validated",report.length,"localized views");
} finally {
  await browser.close();
}
