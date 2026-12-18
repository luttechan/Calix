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
const exportsMade = [];
const bytesSrc = readFileSync(join(root, "interpreter/scan.pdf"));
let chunks = [],
  kind,
  saveAs;
await page.exposeFunction("scanned", async (start, end) =>
  Array.from(bytesSrc.subarray(start, end)),
);
await page.exposeFunction("pushResult", async (cmd, args) => {
  if (cmd === "export_start") {
    kind = args;
    chunks = [];
    return true;
  }
  if (cmd === "export_append") {
    chunks.push(Buffer.from(args, "base64"));
    return;
  }
  if (cmd === "export_finish") {
    const data = Buffer.concat(chunks);
    assert.equal(data.length, kind.length);
    const name = saveAs + "." + kind.extension;
    (await import("node:fs")).writeFileSync(join(out, name), data);
    exportsMade.push(name);
    return name;
  }
  if (cmd === "pick_source") return { name: "scan.pdf", length: bytesSrc.length };
  if (cmd === "source_close" || cmd === "export_cancel") return;
  throw Error(cmd);
});
await context.addInitScript(() => {
  window.altInvoke = async (method, args) => {
    if (method === "source_range")
      return new Uint8Array(await window.scanned(args.start, args.end)).buffer;
    if (method === "export_append") {
      let out = "";
      for (let i = 0; i < args.length; i += 16384)
        out += String.fromCharCode(...args.subarray(i, i + 16384));
      return window.pushResult(method, btoa(out));
    }
    return window.pushResult(method, args);
  };
});
const waitForFile = async (ext) => {
  for (let i = 0; i < 80; i++) {
    if (exportsMade.includes(saveAs + "." + ext)) return;
    await wait(100);
  }
  throw Error(saveAs + " failed");
};
try {
  await nextDoc("review.pdf");
  await click("fit");
  await ready(1);
  await chooseText("Study groups", "easier.");
  await click("note");
  await id("note-body").fill("중요한 문장 두 줄");
  await click("accept");
  await wait(300);
  await page.locator('[data-tab="pages"]').click();
  await page.locator('[data-thumb="1"]').click({ modifiers: ["Control"] });
  await page.locator('[data-thumb="2"]').click({ modifiers: ["Shift"] });
  await click("open-studio");
  assert.equal(await id("recipe-mode").inputValue(), "selected");
  assert.equal(await page.locator(".page-tile[aria-pressed=true]").count(), 2);
  await id("recipe-mode").selectOption("all");
  await click("unselect");
  await click("add-pdf");
  await page.waitForSelector(".source-range:nth-child(2)");
  async function include(ix, s) {
    const input = page.locator(".source-range input").nth(ix);
    await input.fill(s);
    await input.press("Enter");
  }
  await include(1, "3, 1");
  await include(0, "1-4");
  await page.locator('[title="파일 앞으로"]').last().click();
  await page.locator(".page-tile").nth(3).click();
  await click("remove-pages");
  await page.locator(".page-tile").nth(2).click();
  await click("turn-pages");
  await click("earlier");
  await click("unselect");
  console.log("order", await id("output-order").textContent());
  assert.equal(await page.locator(".page-tile").count(), 5);
  await shot("T06-arrange");
  for (const [action, ann, mode, comp] of [
    ["editable", "edit", "all", false],
    ["fixed", "flat", "all", false],
    ["parts", "flat", "split", false],
    ["shrink", "flat", "all", true],
  ]) {
    saveAs = action;
    await id("recipe-marks").selectOption(ann);
    await id("recipe-mode").selectOption(mode);
    if (comp) {
      await id("shrink").check();
      await id("pdf-quality").fill("55");
    }
    await click("preview-result");
    await page.waitForFunction(() => !document.querySelector("#preview-result").disabled, null, {
      timeout: 60000,
    });
    const status = await id("recipe-status").textContent();
    console.log(action, status, await page.locator(".before-after strong").textContent());
    assert(status.includes("확인 완료"));
    if (comp) await shot("T06-compress");
    else if (action === "editable") await shot("T06-compare");
    await click("save-copy");
    await waitForFile(mode === "split" ? "zip" : "pdf");
    await click("preview-result");
  }
  await key("Escape");
  await wait(180);
  console.log("T06 exported", exportsMade);

  {
    await nextDoc("review.pdf");
    await click("fit");
    await ready(1);
    saveAs = "selection";
    const chosen = await chooseText("The small bird", "book.");
    await click("save-text");
    await waitForFile("txt");
    assert.equal(readFileSync(join(out, "selection.txt"), "utf8"), chosen);
    await key("Escape");
    async function exportMode(m) {
      await click("extras");
      await click("extract");
      await id("extract-mode").selectOption(m);
    }
    await exportMode("text");
    await id("extract-range").fill("1,3");
    saveAs = "chapters";
    await click("extract-write");
    await waitForFile("txt");
    const data = readFileSync(join(out, "chapters.txt"), "utf8");
    assert(data.includes("Source 1") && data.includes("Source 3") && !data.includes("Source 2"));
    await exportMode("original");
    await page.locator("#extract-modal button", { hasText: "이미지 목록 확인" }).click();
    await page.waitForSelector(".asset-select input");
    console.log("original pixels", await page.locator(".asset-select").textContent());
    saveAs = "native-pixels";
    await click("extract-write");
    await waitForFile("png");
    await exportMode("area");
    const crop = page.locator(".crop-box canvas");
    await crop.waitFor();
    const rect = await crop.boundingBox();
    await page.mouse.move(rect.x + rect.width * 0.1, rect.y + rect.height * 0.56);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width * 0.87, rect.y + rect.height * 0.88);
    await page.mouse.up();
    await shot("T06-crop");
    saveAs = "crop";
    await click("extract-write");
    await waitForFile("png");
    console.log("T06 extras", exportsMade);
  }
  await page.evaluate(async () => {
    const { database, transact } = await import("./shelf.js");
    const db = await database();
    await transact(db, "@lexicon", () => null);
    await transact(db, (await (await fetch("./initial")).json()).id, () => null);
    db.close();
  });
  {
    await nextDoc("review.pdf");
    await click("fit");
    await ready(1);
    const openExample = async (para, definition) => {
      const text = await chooseText(para, para);
      await click("add-word");
      await id("word-head").fill("study");
      if (definition) await id("word-meaning").fill(definition);
      else {
        await page.waitForFunction(() =>
          document.querySelector("#word-save").textContent.includes("예문 추가"),
        );
        assert.equal(await id("word-meaning").inputValue(), "공부하다");
      }
      return text;
    };
    await openExample("Study groups", "공부하다");
    assert((await id("word-example").inputValue()).includes("comprehension"));
    await id("word-example").fill(
      'Study groups\timprove reading\ncomprehension. <sample> "x" & #1.',
    );
    await page.evaluate(() => (window.failWrite = true));
    await click("word-save");
    await wait(130);
    assert((await id("word-save").textContent()).includes("재시도"));
    await page.evaluate(() => (window.failWrite = false));
    await click("word-save");
    await wait(230);
    await click("next");
    await ready(2);
    await chooseText("A simple study", "easier.", 0, 0, 2);
    await click("add-word");
    await id("word-head").fill("study");
    await page.waitForFunction(() =>
      document.querySelector("#word-save").textContent.includes("예문 추가"),
    );
    assert.equal(await id("word-meaning").inputValue(), "공부하다");
    await click("word-save");
    await wait(250);
    await click("extras");
    await click("book-open");
    await page.waitForSelector(".review-card");
    assert.equal(await page.locator(".review-card").count(), 1);
    assert.equal(await page.locator(".review-card blockquote").count(), 2);
    await shot("T08-book");
    saveAs = "anki";
    await click("anki-export");
    await waitForFile("tsv");
    const tsv = readFileSync(join(out, "anki.tsv"), "utf8");
    const notes = tsv.split("\n").filter((s) => s && !s.startsWith("#"));
    assert.equal(notes.length, 1);
    assert.equal(notes[0].split("\t").length, 2);
    assert(notes[0].includes("1쪽") && notes[0].includes("2쪽"));
    await page.locator(".quote-source").first().click();
    await ready(1);
    await page.waitForSelector(".sheet[data-page='1'] .hit");
    await chooseText("The small bird", "book.");
    await click("highlight");
    await id("book-category").selectOption("marks");
    assert.equal(await page.locator(".review-card").count(), 1);
    await click("next");
    await ready(2);
    await page.locator(".quote-source").first().click();
    await ready(1);
    console.log("T08 UI PASS", notes.length);
  }
  {
    await nextDoc("scan.pdf");
    await click("extras");
    await click("ocr");
    for (const [n, lang, match] of [
      [1, "kor", "도서관"],
      [2, "jpn", "図書館"],
      [3, "eng", "quick"],
      [4, "jpn_vert", "本"],
    ]) {
      await id("ocr-language").selectOption(lang);
      await id("ocr-pages").fill(String(n));
      await click("ocr-run");
      await page.waitForFunction(() => !document.querySelector("#ocr-run").disabled);
      const content = await id("ocr-edit").inputValue();
      console.log("OCR", n, lang, await id("ocr-state").textContent(), content.slice(0, 90));
      assert(content.includes(match));
      assert(!content.includes("Existing"));
      await shot("T07-ocr-" + lang);
    }
    await id("ocr-completed").selectOption("1");
    await wait(200);
    const corrected = "도서관에서 책을 읽었습니다. 교정한 문장";
    await id("ocr-edit").fill(corrected);
    await click("ocr-save");
    await wait(550);
    await click("desk-close");
    await key("Control+f");
    await id("query").fill("교정한 문장");
    await expectHit("1 / 1건");
    await ready(1);
    assert.equal(
      await page
        .locator(".sheet[data-page='1'] .textLayer")
        .evaluate((e) => e.textContent.split("Existing").length - 1),
      1,
    );
    await shot("T07-ocr-search");
    await key("Escape");
    await click("extras");
    await click("ocr");
    await id("ocr-completed").selectOption("1");
    await wait(220);
    await page.locator("#tool-ocr .quiet").filter({ hasText: "번역" }).click();
    assert((await id("source-text").inputValue()).includes("교정한 문장"));
    await page.locator("#desk-tabs button").filter({ hasText: "OCR" }).click();
    await id("ocr-language").selectOption("eng");
    await id("ocr-pages").fill("3, 1-2");
    await click("ocr-run");
    await click("accept");
    await page.waitForFunction(() =>
      document.querySelector("#ocr-state").textContent.includes("1쪽 완료"),
    );
    await click("ocr-cancel");
    await page.waitForFunction(() =>
      document.querySelector("#ocr-state").textContent.includes("중단"),
    );
    await nextDoc("scan.pdf", 1);
    await click("extras");
    await click("ocr");
    await id("ocr-completed").selectOption("3");
    assert((await id("ocr-edit").inputValue()).includes("quick"));
    await id("ocr-completed").selectOption("1");
    assert((await id("ocr-edit").inputValue()).includes("교정한 문장"));
    console.log("T07 PASS");
  }
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log("Reader WebView UI PASS. PDF ranges", fetches);
} catch (e) {
  console.log(await info().catch(() => null));
  await shot("failed-p1").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
