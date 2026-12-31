import { assert, browser, click, errors, expectHit, id, key, nextDoc, page, ready, wait } from "./harness.mjs";

try {
  await nextDoc("review.pdf");
  await key("Control+f");
  await id("query").fill("Learning in context");
  await expectHit("1 / 5건");
  await click("after");
  await expectHit("2 / 5건");
  await wait(200);
  const chosen = await id("page").inputValue();
  await id("query").focus();
  await key("Control+Home");
  await wait(180);
  const caret = await page.evaluate(() => document.getElementById("query").selectionStart);
  const here = await id("page").inputValue();
  await key("Escape");
  await key("Control+End");
  await ready(5);
  await key("Control+f");
  await wait(540);
  const reopened = await id("matches").innerText();
  assert.equal(await id("page").inputValue(), "5");
  await click("after");
  await expectHit("3 / 5건");
  await ready(3);
  console.log({ chosen, here, caret, reopened });

  const matches = await page.evaluate(async () => {
    const { Finder } = await import("./finder.js");
    const results = [];
    const view = {
      length: 1, hits: new Map(), repaint() {}, decorate() {}, locate() {},
      content: async () => ({ items: [{ str: "🎓 Oﬃce  A\u030Angstro\u0308m  가\u200b나  한글  Ｃａｌｉｘ  パン ΟΣ\n" }] }),
    };
    const search = new Finder(view);
    for (const key of ["office", "Ångström", "가나", "한글", "calix", "パン", "ΟΣ"]) {
      document.querySelector("#query").value = key;
      search.queue(true);
      await new Promise(done => setTimeout(done, 45));
      results.push(search.hits.map(x => [x.match, x.from, x.to]));
    }
    view.content = async () => ({ items: [{ str: "X ".repeat(10001) }] });
    document.querySelector("#query").value = "X";
    search.queue(true);
    await new Promise(done => setTimeout(done, 100));
    search.step(-1);
    const mounted = document.querySelector("#results").childElementCount;
    const prev = search.index;
    search.step(1);
    return { results, mounted, prev, next: search.index };
  });
  console.log(JSON.stringify(matches));
  assert.equal(here, chosen);
  assert.equal(caret, 0);
  assert.equal(reopened, "2 / 5건");
  assert.deepEqual(matches.results.map(h => h.map(([s]) => s)), [
    ["Oﬃce"], ["A\u030Angstro\u0308m"], ["가\u200b나"], ["한글"], ["Ｃａｌｉｘ"], ["パン"], ["ΟΣ"],
  ]);
  assert.deepEqual(matches.results[0][0].slice(1), [3, 7]);
  assert(matches.mounted < 250);
  assert.equal(matches.prev, 9999);
  assert.equal(matches.next, 0);
  assert.deepEqual(errors, []);
  console.log("Search position, text offsets, canonical matching and bounded navigation PASS");
} finally {
  await browser.close();
}
