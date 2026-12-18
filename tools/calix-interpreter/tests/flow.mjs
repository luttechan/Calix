import {
  assert,
  chromium,
  readFileSync,
  join,
  createHash,
  web,
  root,
  out,
  browser,
  context,
  page,
  errors,
  origin,
  choose,
  id,
  click,
  key,
  wait,
  shot,
  info,
  ready,
  open,
  expectHit,
  chooseText,
  nextDoc,
  doPrint,
  fetches,
} from "./harness.mjs";

const state = async () =>
  await page.evaluate(async () => {
    const { database, transact } = await import("./shelf.js");
    const db = await database();
    const key = (await (await fetch("./initial")).json()).id;
    const record = await transact(db, key);
    db.close();
    return record;
  });
const place = async () =>
  await page.evaluate(() => {
    const frame = document.querySelector("#scroll").getBoundingClientRect();
    const saved = document.querySelector(".saved").getBoundingClientRect();
    return { top: saved.top - frame.top, bottom: frame.bottom - saved.top, width: saved.width };
  });
try {
  for (const [name, n, para] of [
    ["novel.epub", 2, 6],
    ["book.docx", 1, 15],
    ["memo.txt", 1, 15],
  ]) {
    await page.setViewportSize({ width: 1320, height: 815 });
    await nextDoc(name, 1);
    assert.equal(await id("rotate").isVisible(), false);
    assert(!(await page.evaluate(() => window.pwn)));
    assert.equal(await page.locator(".sheet script, .sheet img").count(), 0);
    await key("Control+f");
    await id("query").fill("Chapter paragraph 15:");
    await expectHit("1 / 1건");
    await ready(n);
    await key("Escape");
    await wait(200);
    const phrase = "Chapter paragraph 15:";
    await page
      .locator(".textLayer span", { hasText: phrase })
      .evaluate((t) => t.scrollIntoView({ block: "center" }));
    await wait(100);
    assert.equal(await chooseText(phrase, phrase, 0, 0, n), phrase);
    await click("underline");
    await page.waitForSelector(".saved");
    await chooseText(phrase, phrase, 0, 0, n);
    await click("add-word");
    await id("word-meaning").fill("구절 저장   " + name);
    await click("word-save");
    await page.waitForSelector("#word-dialog", { state: "detached" });
    await click("more");
    await wait(670);
    const before = await state();
    assert.equal(before.marks.length, 1);
    assert.equal(before.marks[0].anchor.chapter, n - 1);
    assert.equal(before.marks[0].anchor.paragraph, para - 1);
    assert.equal(before.position.page, n);
    assert(before.position.anchor.character >= 0);
    await open(name);
    await ready(n);
    await page.setViewportSize({ width: 870, height: 640 });
    await wait(650);
    assert.equal(await id("scale").textContent(), "115%");
    const after = await state();
    assert(Math.abs(before.position.anchor.paragraph - after.position.anchor.paragraph) < 2);
    if (n > 1) await click("previous");
    else await page.locator("#scroll").evaluate((s) => (s.scrollTop = 0));
    await wait(200);
    await click("extras");
    await click("book-open");
    await page.locator(".review-card .quote-source").filter({ hasText: name }).first().click();
    await ready(n);
    await page.waitForSelector(".hit");
    let pos = await place();
    assert(pos.bottom > 0 && pos.top >= -5 && pos.width > 20);
    await click("extras");
    await click("book-open");
    await id("book-category").selectOption("marks");
    assert(
      (await page.locator(".review-card .quote-source").first().innerText()).includes(
        para + "문단",
      ),
    );
    await page.locator(".review-card .quote-source").first().click();
    await wait(230);
    pos = await place();
    assert(pos.bottom > 0 && pos.top >= -5);
    await shot("flow-" + name.split(".")[1]);
    console.log("T12", name, before.position.anchor, after.position.anchor, pos);
  }
  console.log("T12 PASS");
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log("Reader WebView UI PASS. PDF ranges", fetches);
} catch (e) {
  console.log(await info().catch(() => null));
  await shot("failed-flow").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
