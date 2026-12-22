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
await page.exposeFunction("scanned", async (start, end) => Array.from(bytesSrc.subarray(start, end)));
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

await context.addInitScript(() => {
  const prior = window.altInvoke;
  window.analysisRequests = [];
  window.altInvoke = async (method, args) => {
    if (method !== "analyze_excerpt") return prior(method, args);
    window.analysisRequests.push(args);
    const row = args.request.excerpts.findIndex((s) => s.includes("sunlight"));
    const source = window.badCitation ? 999 : row + 1;
    if (args.request.kind === "summary")
      return { items: [{ summary: "식물은 햇빛을 이용해 당을 만든다.", source }] };
    return {
      items: [
        {
          source,
          question: "식물이 당을 만드는 데 쓰는 에너지원은 무엇인가?",
          answer: "햇빛",
          explanation: "광합성 과정에서 빛에너지를 이용한다.",
        },
      ],
    };
  };
});
const requests = () => page.evaluate(() => window.analysisRequests);
try {
  await nextDoc("review.pdf");
  await click("fit");
  await ready(1);
  const modal = page.locator("dialog.syntax-modal");
  for (const [a, b, lang] of [
    ["The student", "library.", "en"],
    ["학생은", "읽었다.", "ko"],
    ["私は", "だ。", "ja"],
  ]) {
    const s = await chooseText(a, b);
    await click("show-syntax");
    await modal.waitFor();
    const labels = await modal.locator(".tag").allTextContents();
    const tokens = await modal.locator(".tree-word").allTextContents();
    console.log(lang, s, labels.join(","), tokens.join(" "));
    assert(!s.includes("\0"));
    assert.equal(tokens.join(""), s.replace(/\s+/gu, ""));
    assert(labels.includes("S"));
    if (lang === "en") {
      for (const name of ["NP", "VP", "PP"]) assert(labels.includes(name));
      await shot("syntax-en");
      const group = modal.locator('g[aria-expanded="true"]').first();
      await group.focus();
      await key("Enter");
      assert((await modal.locator('g[aria-expanded="false"]').count()) > 0);
      await modal.getByText("모두 펼치기").click();
      assert.equal(await modal.locator(".tree-word").count(), tokens.length);
      saveAs = "diagram";
      await modal.getByText("PNG 저장").click();
      await waitForFile("png");
    } else {
      assert(labels.some((x) => x === "PRED" || x === "VP"));
      if (lang === "ko") {
        assert.deepEqual(tokens, ["학생", "은", "어제", "도서관", "에서", "책", "을", "읽었다", "."]);
        assert(
          labels.includes("PART") &&
            labels.includes("TOP") &&
            labels.includes("NP") &&
            labels.includes("OBJ"),
        );
        await modal.getByText("한글 표기").click();
        assert((await modal.locator(".tag").allTextContents()).includes("목적어"));
        const topic = modal.locator("g[aria-label^='주제']").first();
        assert((await topic.getAttribute("aria-label")).includes("학생은"));
      }
      await shot("syntax-" + lang);
    }
    await key("Escape");
    await modal.waitFor({ state: "detached" });
  }
  assert.equal((await requests()).length, 0);
  await id("analysis-scope").selectOption("range");
  await id("analysis-kind").selectOption("quiz");
  await id("analysis-pages").fill("2");
  await id("analysis-method").selectOption("model");
  await id("analysis-model").fill("test-local");
  await click("analyze");
  await page.locator(".answer-card summary").click();
  const tx = (await requests())[0];
  assert(tx.request.excerpts.some((s) => s.includes("sunlight")));
  assert(!tx.request.excerpts.some((s) => /Learning in context|Reader lab/u.test(s)));
  assert(
    !/moon|Physics explains|review\.pdf|merge test|An index|Source [1345]/i.test(
      JSON.stringify(tx.request),
    ),
  );
  assert.deepEqual(Object.keys(tx.request).sort(), ["excerpts", "kind", "model"]);
  await page.locator(".evidence-link").click();
  await ready(2);
  await page.waitForSelector('.sheet[data-page="2"] .hit');
  await shot("evidence");
  assert.equal(await page.locator(".evidence-link").getAttribute("data-source"), "2");
  assert.match(await id("analysis-result").innerText(), /햇빛/);
  await id("analysis-kind").selectOption("summary");
  await click("analyze");
  await page.locator(".evidence-link").waitFor();
  assert.equal(await page.locator(".evidence-link").getAttribute("data-source"), "2");
  await page.evaluate(() => (window.badCitation = true));
  await click("analyze");
  await wait(160);
  assert.equal(await page.locator(".evidence-link").count(), 0);
  assert.match(await id("analysis-status").textContent(), /출처/);
  await id("analysis-scope").selectOption("all");
  await click("analyze");
  await id("dialog").waitFor();
  await click("cancel");
  await wait(200);
  assert.equal((await requests()).length, 3);
  await id("analysis-method").selectOption("basic");
  await id("analysis-scope").selectOption("range");
  await click("analyze");
  await page.locator(".evidence-link").first().waitFor();
  assert.equal((await requests()).length, 3);
  console.log(
    "T10 PASS. Syntax EN/KO/JA, PNG, page 2 scoped answers, invalid source rejected, whole document opt-in, local extraction.",
  );
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log("Reader WebView UI PASS. PDF ranges", fetches);
} catch (e) {
  console.log(await info().catch(() => null));
  await shot("failed-p2").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
