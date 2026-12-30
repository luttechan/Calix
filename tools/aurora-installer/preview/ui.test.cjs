// Render the actual embedded setup files with the two Tauri commands replaced by fixtures.
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const folder = path.resolve(process.argv[2]);
const destination = path.resolve(process.argv[3]);
fs.mkdirSync(destination, { recursive: true });
const addr = pathToFileURL(path.join(folder, "index.html")).href;
const appName = "Calix Aurora 2.0 Beta";

async function render() {
  const browser = await chromium.launch({ headless: true, ...(process.env.TEST_EDGE ?
    { executablePath: process.env.TEST_EDGE } : {}) });
  const errors = [];
  const reports = {};
  try {
    for (const mode of ["install", "remove", "failure", "reduced", "finish", "notices", "open", "retry", "pending", "unverified"]) {
      const page = await browser.newPage({ viewport: { width: 624, height: 366 },
        deviceScaleFactor: mode === "reduced" ? 1.5 : 1,
        reducedMotion: mode === "reduced" ? "reduce" : "no-preference" });
      page.setDefaultTimeout(6500);
      page.on("pageerror", err => errors.push(err.message));
      page.on("requestfailed", request => errors.push(request.url()));
      await page.addInitScript(({mode, appName}) => {
        window.done = 0;
        window.started = 0;
        window.launches = 0;
        window.__TAURI__ = {
          core: { invoke: async name => {
            if (name === "setup_mode") return [mode === "remove" || mode === "failure" ? "remove" : "install", appName];
            if (name === "close_setup") return ++window.done;
            if (name === "launch_installed") {
              window.launches++;
              if (mode === "retry" && window.launches === 1) throw "Calix 시작 중 오류가 발생했습니다.";
              return new Promise(resolve => { window.ready = resolve; });
            }
            if (name !== "perform_setup") throw Error(name);
            ++window.started;
            return new Promise((resolve,reject) => { window.finish = resolve; window.fail = reject; });
          } },
          event: { listen: async (type, callback) => {
            if (type !== "setup-phase") throw Error(type);
            window.emit = payload => callback({payload});
            return () => {window.emit = null;};
          } },
          window: { getCurrentWindow: () => ({ startDragging: async () => {} }) },
        };
      }, { mode, appName });
      await page.goto(addr);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => img.decode()));
      });
      const capture = async file => page.screenshot({path:path.join(destination,file + ".png")});
      const bounds = () => page.evaluate(() => {
        const rect = selector => {
          const {x, y, width, height} = document.querySelector(selector).getBoundingClientRect();
          return [x,y,width,height].map(n => Math.round(n*10)/10);
        };
        return { caption: rect(".caption"), title: rect("h1"), signature: rect(".signature"), progress: rect(".progress"),
                 height: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth };
      });
      const emit = state => page.evaluate(value => window.emit(value),state);
      if (mode === "remove" || mode === "failure") {
        await page.locator("#confirm").waitFor();
        await page.waitForTimeout(420);
        await capture("remove");
        assert.equal(await page.evaluate(() => window.started),0);
        assert.equal(await page.locator("#title").innerText(),appName + "를 제거할까요?");
        assert.equal(await page.evaluate(() => document.activeElement.id),"close");
        await page.locator("#show-rights").click();
        await page.keyboard.press("Escape");
        await page.locator("#rights").waitFor({state:"hidden"});
        assert.equal(await page.evaluate(() => window.done), 0);
        if (mode === "remove") {
          await page.keyboard.press("Escape");
          assert.equal(await page.evaluate(() => window.done),1);
          assert.equal(await page.evaluate(() => window.started),0);
        } else {
          await page.locator("#confirm").click();
          await page.waitForFunction(() => window.started === 1);
          await emit("removing");
          await page.keyboard.press("Escape");
          assert.equal(await page.evaluate(() => window.done),0);
          await page.evaluate(() => window.fail("베타와 문서 도구를 종료한 뒤 다시 시도하세요. (오류 13)"));
          await page.locator("[data-result=error]").waitFor();
          await page.waitForTimeout(410);
          await capture("error");
          assert.equal(await page.locator("#confirm").textContent(),"다시 시도");
          await page.locator("#confirm").click();
          await page.waitForFunction(() => window.started === 2);
          await emit("complete");
          await page.evaluate(() => window.finish());
          await page.locator("[data-result=success]").waitFor();
          await page.waitForTimeout(380);
          await capture("removed");
          await page.waitForFunction(() => window.done === 1);
        }
      } else {
        await page.waitForFunction(() => window.started === 1);
        await emit("installing");
        await emit("copy:37");
        assert.equal(await page.locator(".progress").getAttribute("aria-valuenow"), "37");
        assert.equal(await page.locator("#amount").innerText(), "37%");
        await emit("copy:111");
        assert.equal(await page.locator(".progress").getAttribute("aria-valuenow"), "37");
        await page.waitForTimeout(590);
        if (mode === "reduced") {
          assert.equal(await page.evaluate(() => document.querySelector(".scene").getAnimations({subtree:true}).length),0);
          await capture("reduced");
        } else if (mode === "notices") {
          await page.locator("#show-rights").click();
          await page.locator("#rights[open]").waitFor();
          const rights = await page.locator("#rights").textContent();
          assert(rights.includes("GNU AFFERO GENERAL PUBLIC LICENSE"));
          assert(rights.includes("Copyright (c) 2026 Lutté Laurent"));
          assert(rights.includes("GNU AGPLv3"));
          assert.equal(await page.locator("#source-url").inputValue(), "https://github.com/luttechan/Calix/archive/refs/tags/v2.0.0-beta.3.zip");
          await capture("notices");
          await page.locator(".rights-body summary").nth(1).click();
          await page.evaluate(() => window.finish());
          await page.locator("[data-result=success]").waitFor();
          await page.waitForTimeout(1630);
          assert.equal(await page.evaluate(() => window.done), 0);
          await page.keyboard.press("Escape");
          await page.locator("#rights").waitFor({state:"hidden"});
          assert.equal(await page.evaluate(() => window.done), 0);
          await page.locator("#close").click();
          await page.waitForFunction(() => window.done === 1);
        } else if (mode === "pending" || mode === "unverified") {
          await emit("complete");
          await page.evaluate(() => window.finish(true));
          await page.waitForFunction(() => !!window.ready);
          await page.evaluate(m => { window.ready(m); window.ready = null; }, mode);
          await page.locator("#close:enabled").waitFor();
          await page.waitForTimeout(1500);
          assert.equal(await page.evaluate(() => window.done), 0);
          await capture(mode);
          if (mode === "pending") {
            assert.equal(await page.locator("#confirm").textContent(), "정리 재시도");
            await page.locator("#confirm").click();
            await page.waitForFunction(() => !!window.ready);
            assert.equal(await page.locator("#status").innerText(), "1.x 실행 파일 정리 중");
            await page.evaluate(() => window.ready("retired"));
            await page.waitForFunction(() => window.done === 1);
            assert.match(await page.locator("#status").innerText(), /기존 기록/);
            assert.equal(await page.evaluate(() => window.started), 1);
          } else {
            assert.equal(await page.locator("#confirm").isVisible(), false);
            assert.match(await page.locator("#status").innerText(), /1\.x 실행 파일은 보존/);
          }
        } else if (mode === "retry" || mode === "open") {
          await emit("complete");
          await page.evaluate(() => window.finish(true));
          if (mode === "retry") {
            await page.locator("#confirm:visible").waitFor();
            assert.equal(await page.locator("#title").innerText(), "설치 완료");
            assert.equal(await page.locator("#confirm").innerText(), "다시 열기");
            await capture("retry");
            await page.locator("#confirm").click();
          }
          await page.waitForFunction(() => !!window.ready);
          assert.equal(await page.locator("#status").innerText(), "Calix 여는 중");
          await page.waitForTimeout(1500);
          assert.equal(await page.evaluate(() => window.done), 0);
          assert.equal(await page.evaluate(() => window.started), 1);
          assert.equal(await page.evaluate(() => window.launches), mode === "retry" ? 2 : 1);
          await page.evaluate(() => window.ready());
          await page.waitForFunction(() => window.done === 1);
          assert.equal(await page.locator("#status").innerText(), "Calix를 열었습니다.");
        } else if (mode === "install") {
          let previous;
          reports.timeline = [];
          for (const ms of [0,430,1080,1660,2520,3610,4500,4800,7320]) {
            const sample = await page.evaluate(async t => {
              const anims = document.querySelector(".scene").getAnimations({subtree:true});
              for(const a of anims) {a.pause();a.currentTime=t;}
              await new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
              const style = selector => getComputedStyle(document.querySelector(selector));
              const b=document.querySelector(".mark").getBoundingClientRect();
              return {ms:t, animations:anims.length, sky:+style(".horizon").opacity, icon:+style(".mark").opacity,
                brand:+style(".signature").opacity, word:+style("strong").opacity,
                markX:Math.round(b.x + b.width / 2), clip:style(".reveal").clipPath,
                font:document.fonts.check('880 64px "Calix Wordmark"')};
            }, ms);
            assert.equal(sample.animations,5);
            assert(sample.font);
            if(ms===0||ms===4500||ms===4800) assert.equal(sample.sky * 2 + sample.icon * sample.brand,0);
            if(ms===430) assert(sample.sky>0 && sample.icon===0);
            if(ms===1080) assert(Math.abs(sample.markX-312) < 1 && sample.clip.includes("100%"));
            if(ms===2520 || ms===7320) assert(sample.word===1 && sample.brand===1 && sample.sky>.85);
            reports.timeline.push(sample);
            const box = await bounds();
            if(previous) assert.deepEqual(box.progress,previous);
            previous=box.progress;
            await capture("frame-"+ms);
          }
        } else {
          await emit("finishing");
          await page.evaluate(() => window.finish());
          await page.locator("[data-result=success]").waitFor();
          await page.waitForTimeout(400);
          await capture("installed");
          await page.waitForFunction(() => window.done === 1);
        }
      }
      reports[mode] = await bounds();
      if (!["retry", "open", "pending", "unverified"].includes(mode)) assert.equal(await page.evaluate(() => window.launches), 0);
      assert(reports[mode].height <= 366 && reports[mode].width <= 624);
      await page.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(destination,"report.json"), JSON.stringify(reports,null,2));
    console.log("PASS theme timeline, loop, font, fixed progress, reduced motion, setup, confirmation, cancel, retry, remove");
  } finally {
    await browser.close();
  }
}
render().catch(e=>{console.error(e);process.exitCode=1});
