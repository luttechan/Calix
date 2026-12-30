import { assert, browser, click, errors, id, key, nextDoc, page, ready, wait } from "./harness.mjs";

try {
  await nextDoc("review.pdf");
  await id("scroll").focus();
  await key("ArrowLeft");
  await wait(60);
  assert(await id("back").isDisabled(), "out-of-range navigation added a history entry");

  for (let i = 0; i < 4; i++) await click("more");
  await ready(1);
  const left = await page.evaluate(() => {
    const el = document.querySelector("#scroll");
    el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.75;
    el.scrollTop = 135;
    return el.scrollLeft;
  });
  assert(left > 20);
  await wait(150);
  await page.evaluate(() => {
    window.kept = document.querySelector('.sheet[data-page="1"] canvas');
    window.rewrites = 0;
    new MutationObserver(rows => { window.rewrites += rows.length; })
      .observe(document.querySelector("#position"), {childList:true});
  });
  for (const step of [13, 47, 53, 100, 80]) {
    await id("scroll").evaluate((el, n) => { el.scrollTop = n; }, step);
    await wait(42);
  }
  assert.equal(await page.evaluate(() => window.rewrites), 0, "toolbar rewritten within a single page");
  await page.setViewportSize({width: 1380, height: 960});
  await ready(1);
  assert(await page.evaluate(() => window.kept === document.querySelector('.sheet[data-page="1"] canvas')));
  await id("scroll").evaluate((el, x) => { el.scrollLeft = x; }, left);
  await click("next");
  await ready(2);
  await id("scroll").evaluate(el => { el.scrollLeft = 0; });
  await click("back");
  await ready(1);
  const restored = await id("scroll").evaluate(el => el.scrollLeft);
  assert(Math.abs(restored - left) < 2, "back did not restore the horizontal position");
  await key("Alt+ArrowRight");
  await ready(2);
  assert.equal(await id("scroll").evaluate(el => el.scrollLeft), 0);

  const checks = await page.evaluate(async () => {
    const {View} = await import("./view.js");
    const {Finder} = await import("./finder.js");
    let attempts = 0;
    const source = {
      shelf: {ocr: {}}, textCache: new Map(),
      pdf: {getPage: async () => {
        if (++attempts === 1) throw Error("temporary document read error");
        return {getTextContent: async () => ({items: [{str:"Alpha"}]})};
      }},
    };
    const raw = () => View.prototype.content.call(source, 1);
    const first = await raw().then(() => false, () => true);
    const second = await raw().then(v => v.items[0].str, () => "");
    await raw().catch(() => {});
    const view = {
      length: 2, hits: new Map(), repaint() {}, decorate() {}, locate() {},
      async content(n) {
        if (n === 2) throw Error("unavailable page");
        return {items: [{str:"🍋" + "a".repeat(57) + "XYZ" + "b".repeat(77) + "🌈"}]};
      },
    };
    document.getElementById("query").value = "XYZ";
    const search = new Finder(view);
    search.reset();
    search.preferred = 0;
    await search.run("xyz",search.generation);
    const [hit] = search.hits;
    return { first, second, attempts, count:search.count, skipped:search.skipped,
      status:document.getElementById("matches").textContent,
      before:hit.before, after:hit.after };
  });
  assert(checks.first && checks.second === "Alpha" && checks.attempts === 2);
  assert(checks.count === 2 && checks.skipped === 1 && /1쪽/.test(checks.status));
  assert(checks.before.includes("🍋") && checks.after.includes("🌈"));
  assert.deepEqual(errors, []);
  console.log("Viewport retention, history, scroll, failed reads and search completeness PASS");
} finally {
  await browser.close();
}
