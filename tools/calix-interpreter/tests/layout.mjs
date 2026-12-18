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
try {
  const check = async (label, selectors) => {
    const issues = await page.evaluate((selectors) => {
      const off = [];
      const box = (e) => e.getBoundingClientRect();
      for (const element of document.querySelectorAll(selectors)) {
        const r = box(element);
        if (!r.width || !r.height) continue;
        if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)
          off.push([
            element.id || element.className,
            Math.round(r.left),
            Math.round(r.right),
            Math.round(r.top),
            Math.round(r.bottom),
          ]);
      }
      return off;
    }, selectors);
    if (issues.length) console.log("overflow", label, issues);
    return issues.length;
  };
  const toolbar = "#titlebar,.tools,.tools button,footer,#desk-close,#panel-toggle,#extras,#scale";
  let problems = 0;
  await nextDoc("review.pdf");
  await click("fit");
  for (const [width, height] of [
    [1366, 768],
    [1000, 700],
    [820, 604],
    [695, 536],
    [560, 355],
  ]) {
    await page.setViewportSize({ width, height });
    await wait(340);
    problems += await check(width + " toolbar", toolbar);
    await click("extras");
    await wait(110);
    problems += await check(width + " menu", "#commands");
    if (width === 560) await shot("small-menu");
    await key("Escape");
    await click("study-toggle");
    await wait(270);
    if (width <= 960) assert(!(await page.locator("aside").isVisible()));
    problems += await check(width + " study", toolbar + ",#desk,#desk-tabs");
    if (width === 560 || width === 820) await shot("small-study-" + width);
    await click("desk-close");
    await wait(260);
  }
  await page.setViewportSize({ width: 670, height: 610 });
  await wait(380);
  await ready(1);
  await chooseText("The small bird", "book.");
  problems += await check("selection", "#copy-tools,#copy-tools button");
  await shot("small-selection");
  await click("show-syntax");
  await page.waitForSelector(".syntax-modal");
  await wait(300);
  problems += await check("tree", ".syntax-modal,.syntax-modal button");
  await shot("small-tree");
  await key("Escape");
  await page.setViewportSize({ width: 1200, height: 720 });
  await wait(500);
  if (await id("desk-close").isVisible()) await click("desk-close");
  await click("theme");
  await wait(350);
  await ready(1);
  await chooseText("학생은", "읽었다.");
  await click("show-syntax");
  await page.waitForSelector(".syntax-modal");
  await wait(400);
  await shot("tree-dark");
  console.log("Problems", problems);
  assert.equal(problems, 0);
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log("Reader WebView UI PASS. PDF ranges", fetches);
} catch (e) {
  console.log(await info().catch(() => null));
  await shot("failed-ui").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
