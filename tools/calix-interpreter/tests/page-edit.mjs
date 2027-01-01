import {
  assert,
  readFileSync,
  join,
  createHash,
  root,
  browser,
  page,
  errors,
  id,
  click,
  key,
  wait,
  shot,
  nextDoc,
} from "./harness.mjs";
import { saveTo, waitForFile } from "./export-fixture.mjs";
const hash = () =>
  createHash("sha256")
    .update(readFileSync(join(root, "interpreter/review.pdf")))
    .digest("hex");
const original = hash();
const tile = (n) => page.locator(".page-tile").nth(n - 1);
const order = async (wanted) => {
  const seen = await page
    .locator(".page-tile")
    .evaluateAll((nodes) => nodes.map((node) => node.item.source.letter + node.item.n));
  assert.deepEqual(
    seen,
    wanted.split(" ").map((n) => (/^[AB]/.test(n) ? n : "A" + n)),
  );
};
const pos = async (node, x, y) => {
  const b = await node.boundingBox();
  return [b.x + b.width * x, b.y + b.height * y];
};
async function drag(a, b, u = 0.5, v = 0.5, x = 0.82, y = 0.5, expected) {
  const from = await pos(a, u, v),
    to = await pos(b, x, y);
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 14 });
  if (expected) {
    assert.equal(await b.getAttribute("data-insert"), expected);
    await shot("PE-drag");
  }
  await page.mouse.up();
  await wait(60);
}
async function preview(name, ext = "pdf") {
  saveTo(name);
  await click("preview-result");
  await page.waitForFunction(() => !document.querySelector("#preview-result").disabled, null, {
    timeout: 60000,
  });
  assert.match(await id("recipe-status").textContent(), /확인 완료/);
  await click("save-copy");
  await waitForFile(ext);
  await page.waitForFunction(() => !document.querySelector("#save-copy").disabled);
}
try {
  page.setDefaultTimeout(8000);
  await nextDoc("review.pdf");
  await click("pages-edit");
  await page.waitForSelector(".page-tile canvas");
  await order("1 2 3 4 5");
  await shot("PE-grid");
  await drag(tile(1), tile(4), 0.5, 0.5, 0.87, 0.5, "after");
  await order("2 3 4 1 5");
  await key("Control+z");
  await order("1 2 3 4 5");
  await key("Control+Shift+z");
  await order("2 3 4 1 5");
  await click("undo-pages");
  await tile(1).click();
  await tile(3).click();
  await click("swap-pages");
  await order("3 2 1 4 5");
  await drag(tile(1), tile(5));
  await order("2 4 5 3 1");
  await id("page-location").fill("0");
  assert.equal(await id("page-location").getAttribute("aria-invalid"), "true");
  assert.match(await id("recipe-status").textContent(), /1~4/);
  await click("move-to");
  await order("2 4 5 3 1");
  await id("page-location").fill("2");
  assert.equal(await id("page-location").getAttribute("aria-invalid"), null);
  await click("move-to");
  await order("2 3 1 4 5");
  await click("unselect");
  await tile(4).click();
  await click("replace-pages");
  const incoming = page.locator("#replacement-dialog input");
  await incoming.fill("12");
  assert(await page.locator("#replacement-dialog .primary").isDisabled());
  await incoming.fill("2");
  await shot("PE-replace");
  await incoming.press("Enter");
  await page.waitForSelector("#replacement-dialog", { state: "detached" });
  await order("2 3 1 B2 5");
  await click("unselect");
  await tile(1).click();
  await click("copy-pages");
  await order("2 2 3 1 B2 5");
  await click("modify-page");
  const canvas = id("edit-canvas");
  await canvas.waitFor();
  await click("ink-text-tool");
  await id("ink-text").fill("수정한 쪽 2   /   이번 주 복습");
  await id("ink-size").selectOption("24");
  await page.mouse.click(...(await pos(canvas, 0.14, 0.65)));
  await key("ArrowRight");
  await id("ink-text").fill("다음 주 복습   /   도표 확인");
  await id("ink-text").press("Enter");
  await click("ink-correct-tool");
  await id("ink-text").fill("교정 시안");
  await drag(canvas, canvas, 0.12, 0.48, 0.30, 0.53);
  assert.match(await id("edit-status").textContent(), /원본/);
  await click("ink-highlight-tool");
  await drag(canvas, canvas, 0.1, 0.087, 0.54, 0.118);
  await click("ink-pen-tool");
  await drag(canvas, canvas, 0.1, 0.72, 0.55, 0.72);
  await click("ink-box-tool");
  await drag(canvas, canvas, 0.08, 0.59, 0.68, 0.75);
  await click("ink-undo");
  await click("ink-redo");
  await click("ink-select-tool");
  await page.mouse.click(...(await pos(canvas, 0.2, 0.66)));
  assert.equal(await id("ink-text").inputValue(), "다음 주 복습   /   도표 확인");
  await shot("PE-editor");
  await click("apply-page");
  await page.waitForSelector("#page-editor", { state: "detached" });
  assert.equal(
    await page
      .locator(".page-tile")
      .evaluateAll((nodes) => nodes.map((x) => x.item.ink?.length || 0).join(",")),
    "0,5,0,0,0,0",
  );
  await click("turn-pages");
  await shot("PE-result");
  await page.setViewportSize({ width: 900, height: 640 });
  await shot("PE-small");
  await page.setViewportSize({ width: 640, height: 480 });
  await shot("PE-smallest");
  await page.setViewportSize({ width: 1440, height: 960 });
  await preview("edited");
  assert.equal(await id("compare-page").inputValue(), "2");
  await shot("PE-compare");
  await page.locator(".page-index-list button").nth(2).click();
  await page.waitForFunction(() => document.querySelector("#compare-page").value === "3");
  await id("compare-page").fill("6");
  await id("compare-page").press("Enter");
  await page.waitForFunction(() => document.querySelector("#compare-next").disabled);
  await click("preview-result");
  await click("unselect");
  await id("recipe-mode").selectOption("split");
  await preview("edited-parts", "zip");
  await click("compare-prev");
  await page.waitForFunction(() => document.querySelector("#compare-page").value === "1");
  await click("preview-result");
  await id("recipe-mode").selectOption("all");
  await id("shrink").check();
  await preview("edited-compressed");
  await click("preview-result");
  await key("Escape");
  await page.waitForSelector("#studio", { state: "detached" });
  await key("Control+Shift+e");
  await tile(3).dblclick();
  await canvas.waitFor();
  await click("ink-pen-tool");
  await drag(canvas, canvas, 0.2, 0.4, 0.4, 0.3);
  await key("Escape");
  await page.locator("#discard-edits .primary").click();
  await page.waitForSelector("#page-editor", { state: "detached" });
  assert(await id("undo-pages").isDisabled());
  await key("Escape");
  await page.waitForSelector("#studio", { state: "detached" });

  await click("pages-edit");
  await tile(2).click();
  await click("blank-page");
  await page.waitForSelector(".page-tile:nth-child(6)");
  await order("1 2 B1 3 4 5");
  await click("modify-page");
  await canvas.waitFor();
  await click("ink-text-tool");
  await id("ink-text").fill("오답 정리");
  await page.mouse.click(...(await pos(canvas, 0.14, 0.14)));
  await click("apply-page");
  await click("unselect");
  await tile(1).dblclick();
  await canvas.waitFor();
  await click("ink-crop-tool");
  await drag(canvas, canvas, 0.068, 0.065, 0.794, 0.52);
  await shot("PE-crop");
  await click("apply-page");
  assert.equal(await tile(1).getAttribute("aria-pressed"), "true");
  for (let i = 0; i < 3; i++) {
    await click("copy-pages");
    await click("turn-pages");
  }
  await order("1 1 1 1 2 B1 3 4 5");
  await click("unselect");
  await preview("cropped");
  await click("preview-result");
  await id("shrink").check();
  await preview("cropped-shrink");
  await click("preview-result");
  await key("Escape");
  await page.waitForSelector("#studio", { state: "detached" });
  assert.equal(original, hash());
  assert.deepEqual(errors, []);
  console.log(
    "PASS same-size blank page, cropped duplicates at all four rotations, page selection, drag, swap, multi-move, replacement, duplicate, text, pen, highlight, box, rotation, history, preview, split, compression, source preservation",
  );
} catch (e) {
  console.error(
    "state",
    await id("recipe-status")
      .textContent({ timeout: 200 })
      .catch(() => null),
    errors,
  );
  await shot("PE-failure");
  throw e;
} finally {
  await browser.close();
}
