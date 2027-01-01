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
  const perf0 = performance.now();
  await nextDoc("reflow.pdf", 1);
  console.log("DOC ready ms (includes QA wait)", performance.now() - perf0);
  await key("Control+f");
  await id("query").fill("최종 분석 결과");
  await expectHit("1 / 1건");
  await ready(500);
  await shot("T01-search-last");
  const before = await id("scroll").evaluate((e) => e.scrollTop);
  await key("Escape");
  await wait(250);
  assert.equal(await id("page").inputValue(), "500");
  const rendered = [];
  for (let i = 0; i < 4; i++) {
    for (const n of [1, 500]) {
      await key(n === 1 ? "Control+Home" : "Control+End");
      await ready(n);
      rendered.push(await page.locator(".sheet>canvas").count());
    }
  }
  assert(Math.max(...rendered) <= 5);
  const result = await doPrint("1, 499-500");
  assert.deepEqual(result, [1, 499, 500]);
  console.log("T01 PASS", rendered, result);
  await nextDoc("review.pdf", 1);
  await click("fit");
  await ready(1);
  // Even at a small zoom, the toolbar must follow the hit, not an adjacent page.
  await click("scale");
  await page.locator("#zoom-menu button", { hasText: /^25%$/ }).click();
  await key("Control+f");
  await id("query").fill("Learning in context");
  await expectHit("1 / 5건");
  await click("after");
  await expectHit("2 / 5건");
  await wait(440);
  assert.equal(
    await id("page").inputValue(),
    "2",
    "The link near the top of page 2 must select page 2",
  );
  await key("Escape");
  await key("Control+End");
  await wait(450);
  assert.equal(
    await id("page").inputValue(),
    "5",
    "Last page remains selected when it fits alongside preceding pages",
  );
  await key("Control+Home");
  await click("fit");
  await ready(1);
  if (!(await page.locator("[data-tab=marks]").isVisible())) {
    await click("panel-toggle");
    await ready(1);
    await wait(150);
  }
  const selected = await chooseText("Study groups", "easier.");
  await shot("T02-multiline");
  await click("underline");
  await page.waitForSelector(".saved.underline");
  assert.equal(await page.locator(".saved.underline").count(), 2);
  await page.locator('[data-tab="marks"]').click();
  await page.locator('[title="주석 편집"]').click();
  await id("note-body").fill("다음 시간에 다시 검토");
  await page.locator(".swatches button").nth(3).click();
  await click("accept");
  await wait(400);
  assert((await id("marks").textContent()).includes("다음 시간"));
  await page.locator('[title="표시 삭제"]').click();
  await wait(200);
  assert.equal(await page.locator(".saved").count(), 0);
  await click("undo");
  await wait(240);
  await click("scale");
  await page.locator("#zoom-menu button", { hasText: "200%" }).click();
  await ready(1);
  await click("rotate");
  await ready(1);
  // An autosave replaces mark objects while the panel keeps the original row.
  // Force the quote off screen so a page-only jump cannot pass this check.
  const revisit = async () => {
    const hitsWindow = () =>
      page.evaluate(() => {
        const clip = document.querySelector("#scroll").getBoundingClientRect();
        const mark = document.querySelector(".saved.underline").getBoundingClientRect();
        return (
          Math.min(clip.right, mark.right) - Math.max(clip.left, mark.left) > 6 &&
          Math.min(clip.bottom, mark.bottom) - Math.max(clip.top, mark.top) > 26
        );
      });
    await id("scroll").evaluate((el) => {
      el.scrollLeft = 0;
    });
    await wait(850);
    assert.equal(await hitsWindow(), false, "The target must initially be outside the reading area");
    await page.locator(".annotation-main").first().click();
    await wait(400);
    assert.equal(await hitsWindow(), true, "The saved quote was not brought back into view");
  };
  await revisit();
  await shot("T02-rotated");
  const compareMark = () =>
    page.evaluate(() => {
      const a = document.querySelector(".sheet .saved.underline").getBoundingClientRect();
      const span = [...document.querySelectorAll(".sheet .textLayer span")].find((x) =>
        x.textContent.includes("Study groups"),
      );
      const range = new Range();
      range.selectNodeContents(span);
      const b = range.getBoundingClientRect();
      return [
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
        Math.abs(a.width - b.width),
        Math.abs(a.height - b.height),
      ];
    });
  const raw = await compareMark();
  console.log("geometry", raw);
  assert(Math.max(...raw) < 6);
  await page.setViewportSize({ width: 1110, height: 790 });
  await wait(640);
  await open("review.pdf", 0, "new-file-name.pdf");
  await ready(1);
  assert.equal(await id("scale").textContent(), "200%");
  await revisit();
  assert(Math.max(...(await compareMark())) < 6);
  await click("fit");
  await ready(1);
  for (let i = 0; i < 3; i++) {
    await click("rotate");
    await ready(1);
  }
  assert.deepEqual(await doPrint("1", true), [1]);
  console.log("T02 PASS");
  await page.setViewportSize({ width: 1440, height: 960 });
  await wait(360);
  const a = await chooseText("Study groups", "comprehension.");
  await click("translate");
  await id("translation-key").fill("qa-test-key");
  await click("send-translation");
  assert.equal(await page.evaluate(() => window.calls.length), 0);
  await click("accept");
  await page.waitForFunction(() => window.calls.length === 1);
  await ready(1);
  const b = await chooseText("The small bird", "book.");
  await wait(160);
  assert.equal(await id("source-text").inputValue(), b);
  await click("send-translation");
  await page.waitForFunction(() => window.calls.length === 2);
  await page.evaluate(() => {
    window.translations[1].resolve({ text: "작은 새가 책을 읽습니다.", source: "EN" });
    window.translations[0].resolve({ text: "이전 응답" });
  });
  await wait(200);
  assert.equal(await id("translation-result").textContent(), "작은 새가 책을 읽습니다.");
  const calls = await page.evaluate(() => window.calls);
  assert.equal(calls[0].request.text, a);
  assert.equal(calls[1].request.text, b);
  assert(!JSON.stringify(calls).includes("must never") && !JSON.stringify(calls).includes(".pdf"));
  assert.notEqual(calls[0].ticket, calls[1].ticket);
  await shot("T03-translation");
  await id("source-text").fill("edited text");
  await click("send-translation");
  await page.waitForFunction(() => window.calls.length === 3);
  await page.evaluate(() => window.translations[2].reject("네트워크 연결 실패"));
  await wait(180);
  assert((await id("send-translation").textContent()).includes("다시 시도"));
  await click("send-translation");
  await page.waitForFunction(() => window.calls.length === 4);
  await click("cancel-translation");
  await click("desk-close");
  await key("Control+f");
  await id("query").fill("small bird");
  await expectHit("1 / 5건");
  await key("Escape");
  await click("star");
  await wait(550);
  assert.equal(await id("star").getAttribute("aria-pressed"), "true");
  console.log("T03 PASS", calls.length);
  await nextDoc("review.pdf", 1, "moved.pdf");
  if (!(await page.locator("[data-tab=marks]").isVisible())) await click("panel-toggle");
  await page.locator("[data-tab=marks]").click();
  assert.equal(await page.locator(".annotation").count(), 2);
  await nextDoc("reflow.pdf", 1, "moved.pdf");
  if (!(await page.locator("[data-tab=marks]").isVisible())) await click("panel-toggle");
  await page.locator("[data-tab=marks]").click();
  assert.equal(await page.locator(".annotation").count(), 0);
  console.log("T04 PASS");
  await open("raster.pdf", 1);
  await page.waitForSelector("#scan-ocr:visible");
  assert.match(await id("status").textContent(), /본문.*없.*문자.*인식/);
  await open("damaged.pdf", 0);
  await page.waitForSelector("#last-error:not(:empty)");
  await open("protected.pdf", 0);
  await page.waitForSelector("#dialog[open]");
  const password = page.locator("#dialog-body input[type=password]");
  assert.equal(await id("dialog-body").innerText(), "");
  assert.equal(await password.getAttribute("aria-label"), "문서 비밀번호");
  await password.fill("wrong-password");
  await click("accept");
  await page.waitForSelector("#dialog[open] #dialog-body:has(input)");
  assert.equal(await id("dialog-body").innerText(), "비밀번호가 일치하지 않습니다.");
  assert.equal(await password.inputValue(), "");
  await click("cancel");
  await page.waitForSelector("#welcome");
  await open("protected.pdf", 0);
  await page.locator("#dialog input").fill("sample-123");
  await click("accept");
  await ready(1);
  await click("fit");
  await ready(1);
  await chooseText("The student", "library.");
  await click("note");
  await id("note-body").fill("저장 실패 후 다시 저장");
  await page.evaluate(() => (window.failWrite = true));
  await click("accept");
  await page.waitForSelector("#retry");
  if (!(await page.locator("[data-tab=marks]").isVisible())) await click("panel-toggle");
  await page.locator("[data-tab=marks]").click();
  assert((await id("marks").textContent()).includes("다시 저장"));
  await shot("T05-retry");
  await page.evaluate(() => (window.failWrite = false));
  await click("retry");
  await wait(720);
  assert(!(await id("retry").isVisible()));
  await click("extras");
  await click("reset");
  const warning = await id("dialog-body").innerText();
  assert.match(warning, /책갈피.*형광펜.*밑줄.*메모.*읽기 위치.*삭제합니다/);
  assert.match(warning, /원본.*단어장.*문자 인식 결과.*보존합니다/);
  assert.match(warning, /되돌릴 수 없습니다/);
  assert.equal(await id("dialog").getAttribute("aria-describedby"), "dialog-body");
  assert(await id("cancel").evaluate((b) => b === document.activeElement));
  await page.keyboard.press("Enter");
  await id("dialog").waitFor({ state: "hidden" });
  assert((await id("marks").textContent()).includes("다시 저장"));
  await open("protected.pdf", 0);
  await page.locator("#dialog input").fill("sample-123");
  await click("accept");
  await ready(1);
  if (!(await page.locator("[data-tab=marks]").isVisible())) await click("panel-toggle");
  await page.locator("[data-tab=marks]").click();
  assert((await id("marks").textContent()).includes("다시 저장"));
  await click("close");
  await page.waitForFunction(() => window.closedOK);
  console.log("T05 PASS");
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log("Reader WebView UI PASS. PDF ranges", fetches);
} catch (e) {
  console.log(await info().catch(() => null));
  await shot("failed-p0").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
