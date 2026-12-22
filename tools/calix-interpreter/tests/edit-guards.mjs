import { assert, browser, page, errors, id, click, key, wait, nextDoc } from "./harness.mjs";
import { saveTo, waitForFile } from "./export-fixture.mjs";
import { compactPages, parsePages } from "../web/ranges.js";

const tile = page.locator(".page-tile").first();
const ranges = page.locator(".source-range input");
const order = () =>
  page.locator(".page-tile").evaluateAll((nodes) =>
    nodes.map(({ item }) => item.source.letter + item.n).join(" "),
  );
async function start() {
  await nextDoc("review.pdf");
  await click("pages-edit");
  await page.waitForSelector(".page-tile canvas");
  await tile.click();
}
async function quit() {
  await page.evaluate(() => window.closer({ preventDefault() {} }));
}
async function stay() {
  await page.waitForSelector("#discard-edits[open]");
  await quit();
  assert.equal(await page.locator("#discard-edits").count(), 1);
  await key("Escape");
  await page.waitForSelector("#discard-edits", { state: "detached" });
  assert.equal(await page.evaluate(() => !!window.closedOK), false);
}

try {
  const reverse = Array.from({ length: 20_000 }, (_, index) => 20_000 - index);
  assert.deepEqual(parsePages(compactPages(reverse), 20_000, true), reverse);
  const repeated = Array(20_000).fill(10_000);
  assert.deepEqual(parsePages(compactPages(repeated), 10_000, true), repeated);
  assert.deepEqual(parsePages("3, 1-3, 2", 3), [3, 1, 2]);
  assert.throws(() => parsePages("1-3, 4", 3));
  assert.throws(() => parsePages("1-20000, 1", 20_000, true));
  assert.throws(() => parsePages(" ".repeat(140_001), 3));

  page.setDefaultTimeout(8000);
  await start();
  await click("modify-page");
  await id("edit-canvas").waitFor();
  await click("ink-text-tool");
  await id("ink-text").fill("검토 후 수정");
  await click("ink-pen-tool");
  await quit();
  await stay();
  await click("apply-page");
  assert.equal(await id("ink-text").inputValue(), "검토 후 수정");
  await id("edit-canvas").click();
  await click("apply-page");
  await page.waitForSelector("#page-editor", { state: "detached" });
  assert.equal(await tile.evaluate((node) => node.item.ink[0].text), "검토 후 수정");
  await click("turn-pages");
  await quit();
  await stay();
  await quit();
  await page.locator("#discard-edits .primary").click();
  await page.waitForFunction(() => window.closedOK);

  await start();
  await click("add-pdf");
  await page.waitForSelector(".source-range:nth-child(2)");
  assert.equal(await ranges.count(), 2);
  await click("undo-pages");
  assert.equal(await ranges.count(), 1);
  await click("redo-pages");
  assert.equal(await ranges.count(), 2);
  await click("undo-pages");
  await click("blank-page");
  await page.waitForSelector(".page-tile:nth-child(6)");
  assert.equal(await order(), "A1 B1 A2 A3 A4 A5");
  assert.equal(await ranges.count(), 2);
  assert(await id("redo-pages").isDisabled());
  await ranges.first().fill("1-4");
  await ranges.first().press("Enter");
  assert.equal(await order(), "A1 B1 A2 A3 A4");
  await ranges.first().fill("1,3-5,2,2");
  await ranges.first().press("Enter");
  assert.equal(await order(), "A1 B1 A3 A4 A5 A2 A2");
  await ranges.first().fill("3-5,2");
  await ranges.first().press("Enter");
  assert.equal(await order(), "B1 A3 A4 A5 A2");
  await id("shrink").check();
  assert.equal(await id("recipe-marks").inputValue(), "flat");
  await id("shrink").uncheck();
  assert.equal(await id("recipe-marks").inputValue(), "edit");
  await id("shrink").check();
  await id("recipe-marks").selectOption("none");
  await id("shrink").uncheck();
  assert.equal(await id("recipe-marks").inputValue(), "none");
  await click("preview-result");
  await page.waitForSelector("#save-copy:enabled", { timeout: 30000 });
  saveTo("preserved-edits");
  await page.evaluate(() => {
    const invoke = window.altInvoke;
    window.altInvoke = async (method, args) => {
      if (method === "export_finish") await new Promise((r) => (window.finish = r));
      return invoke(method, args);
    };
  });
  await click("save-copy");
  await page.waitForFunction(() => !!window.finish);
  await quit();
  await wait(120);
  assert.equal(await page.evaluate(() => !!window.closedOK), false);
  assert.equal(await page.locator("#discard-edits").count(), 0);
  await page.evaluate(() => window.finish());
  await waitForFile("pdf");
  await page.waitForSelector("#save-copy:enabled");
  await quit();
  await page.waitForFunction(() => window.closedOK);
  assert.deepEqual(errors, []);
  console.log("PASS OS quit, dirty page, draft, save, source history, interleaved ranges, annotations");
} finally {
  await browser.close();
}
