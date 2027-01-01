// Run from desktop with Playwright on NODE_PATH. No native profile or remote services.
import { checkFormulas } from "./formulas.mjs";
import { build, preview } from "vite";
import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("./", import.meta.url));
const outDir = resolve(root, "../../.build/scholar-test");
const shots = resolve(process.env.CALIX_QA_OUTPUT ?? ".build/scholar-shots");
await mkdir(shots, { recursive: true });
const options = {
  root,
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  plugins: [
    react(),
    {
      name: "isolate-scholar",
      enforce: "pre",
      resolveId(id, from) {
        if (id === "../App" && from?.endsWith("/scholar/main.tsx")) return "\0mock-host";
        if (id === "./MenuGuide" && from?.endsWith("/ScholarHost.tsx")) return "\0mock-host";
      },
      load(id) {
        if (id === "\0mock-host")
          return "export const useCalix=()=>({leave:()=>{}});export const replayGuide=()=>{};";
      },
    },
  ],
  build: { outDir, emptyOutDir: false, chunkSizeWarningLimit: 3500 },
  preview: { host: "127.0.0.1", port: 0, open: false },
};
await build(options);
const host = await preview(options);
const origin = "http://127.0.0.1:" + host.httpServer.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.TEST_EDGE || undefined, headless: true });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 840 },
    locale: "ko-KR",
    colorScheme: "light",
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(msg.text());
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  const el = (key) => page.locator(key);
  const shot = async (key) => await page.screenshot({ path: join(shots, key + ".png") });
  try {
    await page.goto(origin);
    await el(".page .tabs").waitFor();
    console.log(
      await el(".navrail nav button").allTextContents(),
      await el(".tabs button").allTextContents(),
    );
    const tab = (title) => el(".tabs").getByRole("button", { name: title, exact: true }).click();
    const menu = (title) => el(".navrail nav").getByRole("button", { name: title, exact: true }).click();
    const result = async (expected) => {
      await page.waitForFunction((n) => {
        const x = document
          .querySelector(".scholar-slot")
          .shadowRoot.querySelector('.integral-output[aria-busy="false"] .integral-number strong');
        return x && Math.abs(Number(x.title) - n) < 1e-7;
      }, expected);
    };
    if (process.env.CALIX_FORMULAS_ONLY === "1") {
      await checkFormulas(page, shots);
    } else {
    await el('button[aria-label*="도구 찾기"]').click();
    const query = el('dialog input[role="combobox"]');
    await el('#tool-matches[aria-busy="false"]').waitFor();
    await query.fill("교점   그래프");
    assert((await el('#tool-matches').innerText()).includes("함수 비교"));
    await query.fill("없는 도구 ABCD");
    await el(".finder-empty").waitFor();
    await el("dialog").getByRole("button", { name: "검색어 지우기" }).click();
    assert.equal(await query.inputValue(), "");
    assert(await query.evaluate(input => input.getRootNode().activeElement === input));
    await query.fill("교점 그래프");
    await query.press("Enter");
    await query.waitFor({ state: "hidden" });
    await el(".tabs").getByText("함수 비교", { exact: true }).waitFor();
    await el(".current-project").click();
    await el("dialog").getByRole("button", { name: "이름 변경" }).click();
    const name = el('dialog[aria-label="프로젝트 이름"] input').first();
    await name.waitFor();
    assert(await name.evaluate(input => input.getRootNode().activeElement === input && input.selectionEnd === input.value.length));
    await name.fill("미적분 연습");
    await name.press("Enter");
    await el(".current-project").getByText("미적분 연습").waitFor();
    console.log("PASS tool search, empty results, restore focus, rename with Enter");
    await menu("수학");
    await tab("미적분");
    await el("#sci-f").fill("x^2");
    await el("#sci-g").fill("x");
    const pick = (text) => el(".formula-picks").getByRole("button", { name: text, exact: true }).click();
    await pick("f − g");
    await pick("0 → 1");
    await result(-1 / 6);
    const area = el(".integral-content .metrics > div")
      .filter({ hasText: "두 곡선 사이 넓이" })
      .locator("strong");
    assert.ok(Math.abs(Number(await area.getAttribute("title")) - 1 / 6) < 1e-8);
    console.log("PASS signed difference");
    await el(".primitive-row .katex").waitFor();
    await el('.integral-expression button[aria-label="정확한 값 복사"]').waitFor();
    await shot("subtraction");
    await el(".integral-content .plot").first().waitFor();
    const before = await el(".integral-output").evaluate((p) => p.offsetHeight);
    await el("#sci-g").fill("x^3");
    const editing = await el(".integral-output").evaluate((p) => [
      p.offsetHeight,
      !!p.querySelector(".plot"),
      p.getAttribute("aria-busy"),
      p.querySelector(".integral-content").inert,
    ]);
    assert.equal(editing[1], true);
    if (editing[2] === "true") {
      assert.equal(editing[3], true);
      assert.ok(Math.abs(editing[0] - before) <= 2);
    }
    await result(1 / 12);
    await el("#sci-g").fill("x");
    await result(-1 / 6);
    await el(".science-inputs").getByRole("button", { name: "수식 키패드" }).click();
    await el("#sci-f").selectText();
    await el(".formula-pad").getByRole("button", { name: "x", exact: true }).click();
    assert.equal(await el("#sci-f").inputValue(), "x");
    await result(0);
    await el("#sci-f").fill("x^2");
    await el(".science-inputs").getByRole("button", { name: "수식 키패드" }).click();
    await result(-1 / 6);
    console.log("PASS live edit, integral keypad and input focus");
    await pick("|f − g|");
    await result(1 / 6);
    await el('[aria-label="상하한 바꾸기"]').click();
    await result(-1 / 6);
    assert.ok(Math.abs(Number(await area.getAttribute("title")) - 1 / 6) < 1e-8);
    console.log("PASS area and orientation");
    await el("#sci-expr").fill("integral 0 to infinite exp(-x) dx");
    await result(1);
    assert.equal(await el("#sci-l").inputValue(), "0");
    await el("#sci-expr").press("Enter");
    await result(1);
    await el('[aria-label="어두운 화면"]').click();
    await shot("improper");
    console.log("PASS improper integral");
    await el(".integral-readout").getByRole("button", { name: "공학계산기" }).click();
    const raw = el(".calculator-display input");
    await el(".calc-value strong").waitFor();
    assert.equal(await el(".calc-value strong").innerText(), "1");
    await raw.fill("int(f(x)-g(x),0,1)");
    await raw.press("Enter");
    await el(".calc-value strong").waitFor();
    const calcResult = async (expected) => {
      await page.waitForFunction((n) => {
        const x = document.querySelector(".scholar-slot").shadowRoot.querySelector(".calc-value strong");
        return x && Math.abs(Number(x.textContent.replace("−", "-")) - n) < 1e-8;
      }, expected);
    };
    await calcResult(-1 / 6);
    await shot("calculator");
    console.log("PASS calculator");
    const savedRows = el(".history-list > div");
    const removeRow = el('.history-list button[aria-label="계산 기록 삭제"]').first();
    const undoRow = el("[data-undo-record]");
    await raw.fill("12+7");
    await raw.press("Enter");
    await calcResult(19);
    const savedHistory = await savedRows.allTextContents();
    assert(savedHistory.length >= 2);
    const deleted = 2;
    for (let i = 0; i < deleted; i++) await removeRow.click();
    assert.deepEqual(await savedRows.allTextContents(), savedHistory.slice(deleted));
    for (let i = 0; i < deleted; i++) await undoRow.click();
    assert.deepEqual(await savedRows.allTextContents(), savedHistory);
    assert.equal(await undoRow.count(), 0);
    await removeRow.click();
    await undoRow.waitFor();
    await raw.fill("8*5");
    await raw.press("Enter");
    await calcResult(40);
    assert.equal(await undoRow.count(), 0);
    assert.deepEqual((await savedRows.allTextContents()).slice(1), savedHistory.slice(1));
    await removeRow.click();
    console.log("PASS calculator history undo, original order and new result", deleted);
    await el('.history-list button[title="계산식 불러오기"]').first().click();
    await calcResult(-1 / 6);
    await el(".page-top button").click();
    await menu("수학");
    await el("#sci-f").fill("x^3");
    await result(1);
    await page.keyboard.press("Control+s");
    await page.waitForFunction(() => {
      const w = JSON.parse(sessionStorage.getItem("test.data"));
      return w?.projects[0]?.data["mathematics.calcRaw"] === "x^3" && w.projects[0].notes.length === 1;
    });
    await page.reload();
    await result(1);
    assert.equal(await el("#sci-f").inputValue(), "x^3");
    await menu("연구 기록");
    await el(".record summary").first().click();
    const record = el(".record").first();
    await record.getByRole("button", { name: "삭제", exact: true }).click();
    await record.getByRole("button", { name: "취소", exact: true }).click();
    assert.equal(await record.getByRole("button", { name: "기록 삭제 확인" }).count(), 0);
    await record.getByRole("button", { name: "삭제", exact: true }).click();
    await record.locator("summary").click();
    await record.getByRole("button", { name: "기록 삭제 확인" }).waitFor({ state: "detached" });
    await record.locator("summary").click();
    console.log("PASS cancel delete, collapse and reopen");
    await el(".record").getByRole("button", { name: "복원본 열기" }).first().click();
    await calcResult(-1 / 6);
    assert.equal(await el(".calc-functions input").first().inputValue(), "x^2");
    console.log("PASS saved project, restored function context");
    await menu("수학");
    await tab("미적분");
    await el("#sci-f").fill("int(2t,t,0,1)");
    await result(1);
    assert.equal(await el("#sci-r").inputValue(), "1");
    await el("#sci-f").press("Enter");
    await result(1);
    assert.equal(await el("#sci-f").inputValue(), "(2*x)");
    await el("#sci-f").fill("integral 0 to infinite exp(-x) dx");
    await el("#sci-f").press("Enter");
    await result(1);
    await el(".integral-readout").getByRole("button", { name: "그래프로 보내기" }).click();
    await el(".tabs button[aria-current]").waitFor();
    await el(".page .split").getByRole("button", { name: "미적분", exact: true }).click();
    await result(1);
    assert.equal(await el("#sci-r").inputValue(), "infinite");
    console.log("PASS variable normalisation, graph and calculus round trip");
    await el("#sci-expr").fill("int(1/x,0,inf)");
    await el('.integral-output[aria-busy="false"] .info.warn').waitFor();
    assert.equal(await el(".integral-number").count(), 0);
    await el("#sci-expr").fill("int(exp(-(x-80)^2),-inf,inf)");
    await result(Math.sqrt(Math.PI));
    // A browser navigation bypasses the native close handler. Wait for the
    // tested document's own autosave before starting the locale tour.
    await page.waitForFunction(() => {
      const w = JSON.parse(sessionStorage.getItem("test.data"));
      const p = w?.projects.find((x) => x.id === w.current);
      return p?.data["mathematics.operator"]?.expr === "int(exp(-(x-80)^2),-inf,inf)";
    });
    await page.reload();
    await result(Math.sqrt(Math.PI));
    await shot("shifted");
    console.log("PASS divergent integral and shifted Gaussian");
    const tour = async (lang, width, height) => {
      await page.setViewportSize({ width, height });
      await page.goto(origin + "?lang=" + lang);
      await el(".page .tabs").waitFor();
      const menus = el(".navrail nav").first().locator("button");
      assert.equal(await menus.count(), 7);
      let count = 0;
      const issues = [];
      for (let i = 0; i < 7; i++) {
        const button = menus.nth(i);
        const title = await button.getAttribute("aria-label");
        await button.click();
        await el(".tabs").waitFor();
        const tabs = el(".tabs button");
        const names = await tabs.allTextContents();
        for (let j = 0; j < names.length; j++) {
          const current = tabs.nth(j);
          await current.click();
          await el('.page [aria-busy="true"]').first().waitFor({ state: "hidden" });
          await page.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
          );
          const key = title + "/" + names[j];
          const findings = await el(".page").evaluate((p) => {
            const warning = [...p.querySelectorAll(".info.warn, .katex-error, [role=alert]")].map((a) =>
              a.textContent?.slice(0, 115),
            );
            const picks = [...p.querySelectorAll(".formula-picks button")];
            for (const b of picks) {
              const range = document.createRange();
              range.selectNodeContents(b);
              const rects = range.getClientRects();
              if (
                b.scrollWidth > b.clientWidth + 1 ||
                (rects.length > 1 && rects[rects.length - 1].y - rects[0].y > 5)
              )
                warning.push("wrapped key " + b.textContent);
            }
            const dimensions = [p, p.parentElement, p.closest(".workspace"), p.closest(".scholar")]
              .filter(Boolean)
              .map((x) => x.scrollWidth - x.clientWidth);
            return { warning, width: Math.max(...dimensions) };
          });
          if (findings.warning.length || findings.width > 2) {
            issues.push({ key, ...findings });
            if (issues.length <= 6) await shot("issue-" + lang + "-" + i + "-" + j);
          }
          if (i === 2 && j === 0 && ["ar", "ru", "de"].includes(lang)) await shot("sheet-" + lang);
          count++;
        }
        console.log("TABS", lang, title, names.length);
      }
      console.log("TOUR", lang, width, count, JSON.stringify(issues));
      return { count, issues };
    };
    const issues = [];
    const sizes = [
      ["ko", 1152],
      ["ar", 960],
      ["fr", 880],
      ["ru", 810],
      ["de", 768],
      ["pt-BR", 998],
      ["vi", 1120],
      ["es", 1024],
      ["en", 1280],
      ["ja", 980],
      ["zh-Hans", 1112],
      ["zh-Hant", 900],
    ];
    for (const [lang, width] of sizes) {
      const check = await tour(lang, width, 756);
      assert.ok(check.count >= 49);
      issues.push(...check.issues);
      assert.equal(await el(".scholar-slot").getAttribute("lang"), lang);
    }
    assert.deepEqual(issues, []);
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(
      await el(".page")
        .allInnerTexts()
        .then((a) => a.join(" ").slice(0, 570)),
    );
    await shot("failure");
    throw e;
  }
} finally {
  await browser?.close();
  await host.close();
}
