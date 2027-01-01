// Windows, built desktop/dist, pytest dependencies and Playwright with Chromium.
// From the repository root: node tests/cloud_shortcut_e2e.cjs <python.exe>
const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright"),
  { spawn } = require("node:child_process"),
  readline = require("node:readline");
const child = spawn(
  process.argv[2] || "python",
  ["-B", "-u", path.join(__dirname, "cloud_shortcut_e2e.py")],
  { windowsHide: true, stdio: ["pipe", "pipe", "inherit"] },
);
const queue = [];
let stopped = false;
function stop(message) {
  stopped = true;
  while (queue.length) queue.shift().reject(Error(message));
}
child.on("error", (err) => stop(err.message));
readline.createInterface({ input: child.stdout }).on("line", (s) => {
  if (s.startsWith("[")) {
    const [kind, data] = JSON.parse(s),
      task = queue.shift();
    if (!task) return;
    if (kind === "ok") task.resolve(data);
    else task.reject(Error(task.method + ": " + data));
  }
});
child.on("exit", (code) => {
  stop("Fixture exited with code " + code);
});
function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    if (stopped) return reject(Error("Fixture not running"));
    queue.push({ method, resolve, reject });
    child.stdin.write(JSON.stringify([method, params]) + "\n");
  });
}
// Third argument: --planner, --work-pay, --work-selection, --weather, --guide or the extracted Orchard directory.
const workSelection = process.argv[3] === "--work-selection";
const workPay = workSelection || process.argv[3] === "--work-pay";
const weather = process.argv[3] === "--weather";
const plannerDay = process.argv[3] === "--planner" || workPay || weather;
const checkGuide = process.argv[3] === "--guide";
const orchard = !plannerDay && !checkGuide && process.argv[3] && path.resolve(process.argv[3]);
const dist = path.resolve(__dirname, process.env.CALIX_QA_DIST || "../desktop/dist"),
  root = "http://localhost:41495";
const err = [],
  failed = [],
  rejected = [];
let page, browser;
const shot = async (name, el = page) => {
  if (name !== "qa-error" && el !== page) {
    const bounds = await el.evaluate((s) => ({
      hidden: s.scrollHeight - s.clientHeight,
      overflow: s.scrollWidth - s.clientWidth,
    }));

    assert(bounds.overflow <= 2, name + " has horizontal overflow");
    if (["aurora-dialog", "login-dialog", "preview", "merge-form", "completed", "reopened", "dated-conflict", "conflict", "replace", "conflict-light"].includes(name))
      assert(bounds.hidden <= 2, name + " actions below fold");
  }
  if (process.env.CALIX_QA_OUTPUT) {
    fs.mkdirSync(process.env.CALIX_QA_OUTPUT, { recursive: true });
    await el.screenshot({
      animations: "disabled",
      path: path.join(process.env.CALIX_QA_OUTPUT, name + ".png"),
    });
  }
};
const pop = () => page.getByRole("dialog", { name: "CalixCloud", exact: true }).first();
const press = (label) => pop().getByRole("button", { name: label, exact: true }).click();
const btn = () => page.locator('.top-actions button[aria-label="CalixCloud"]');
async function init(device, width, height, options = {}) {
  if (page) await page.close();
  const {waitForCloud: _localGate, ...fixture} = options;
  await call("@device", { device, ...fixture });
  page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block" });
  if (options.plannerDay) await page.clock.setFixedTime(new Date(options.plannerDay + "T21:30:00+09:00"));
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => err.push(e.message.slice(0, 90)));
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (orchard && url.origin === "http://orchard.localhost") {
      const file = path.resolve(orchard, path.basename(decodeURIComponent(url.pathname)));
      assert.equal(path.dirname(file), orchard);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
    }
    if (url.origin !== root) {
      rejected.push(url.origin);
      return route.abort();
    }
    if (url.pathname === "/api") {
      const { method, params } = req.postDataJSON();
      if (method.startsWith("@")) return route.abort();
      if (orchard && method === "orchard.status") {
        return route.fulfill({ json: { result: { enabled: true, installed: true, busy: false, failed: false } } });
      }
      try {
        if (options.waitForCloud && method === "cloud.status") await options.waitForCloud;
        const result = await call(method, params);
        return route.fulfill({ json: { result } });
      } catch (e) {
        if (method.startsWith("cloud.")) failed.push(e.message);
        return route.fulfill({ json: { error: e.message } });
      }
    }
    const file = path.resolve(
      dist,
      "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (file.startsWith(dist + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile())
      return route.fulfill({ path: file });
    return route.fulfill({ status: 404, body: "missing" });
  });
  await page.goto(root + "/", { waitUntil: "domcontentloaded" });
  await btn().waitFor({ state: "attached" });
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
}
async function exposeCloud() {
  // The narrow toolbar groups extra actions under the ellipsis button.
  if (!await btn().isVisible()) {
    await page.locator(".header-extras-slot button:visible").first().click();
  }
  await btn().waitFor();
}
async function show() {
  await exposeCloud();
  await btn().click();
  await pop().waitFor();
  await pop().locator(".cloud-panel[aria-busy=false]").waitFor();
}
async function login(device, name = "ada@example.invalid", pw = "fixture-only-spring", switching = false) {
  const id = pop().locator("input[name=email]");
  const secret = pop().locator("input[name=password]");
  await id.waitFor();
  assert(await id.evaluate((el) => el === document.activeElement));
  await id.evaluate((el) => {
    el.dataset.mark = "first";
    window.blurs = 0;
    el.addEventListener("blur", () => window.blurs++);
  });
  await id.pressSequentially(name, { delay: 28 });
  await page.waitForTimeout(650);
  assert.deepEqual(
    await id.evaluate((el) => [el.dataset.mark, el === document.activeElement, window.blurs]),
    ["first", true, 0],
  );
  await page.keyboard.press("Tab");
  assert(await secret.evaluate((el) => el === document.activeElement));
  await secret.fill(pw);
  await page.keyboard.press("Enter");
  await pop().getByText(name, { exact: true }).first().waitFor();
  if (switching) {
    await pop().locator(".account-switch").waitFor();
    return;
  }
  await pop().getByRole("button", { name: "동기화", exact: true }).waitFor();
  assert((await pop().locator("input[name=password]").count()) === 0);
  console.log(device, "login, focus, tab and Enter passed");
}
async function close() {
  const hint = page.locator('.menu-coach[data-guide-id="cloud"] .coach-close');
  if (await hint.isVisible()) {
    await hint.click();
    assert(await pop().isVisible());
  }
  await page.keyboard.press("Escape");
  await pop().waitFor({ state: "detached" });
}
async function syncDone() {
  await pop()
    .locator(".cloud-state")
    .filter({ hasText: /완료|변경 사항 없음|실패|오류/ })
    .waitFor();
  assert(
    (await pop().locator(".cloud-state .danger").count()) === 0,
    await pop().locator(".cloud-state").innerText(),
  );
  await pop().locator(".cloud-panel[aria-busy=false]").waitFor();
}
(async () => {
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.QA_CHROME,
      args: ["--disable-background-networking"],
    });
    if (checkGuide) {
      // A first visit must not be consumed by the short-lived pending login button.
      let resume;
      const waitForCloud = new Promise(resolve => { resume = resolve; });
      await init("guide-account", 1180, 745, { seconds: 1800, theme: "aurora", waitForCloud });
      const guide = page.locator('.menu-coach[data-ready][data-guide-id="cloud"]');
      try {
        await page.locator('.menu-coach[data-guide-id="home"] .coach-close').click();
        await btn().click();
        await pop().locator(".cloud-panel[aria-busy=true]").waitFor();
        await page.waitForTimeout(1000);
        assert.equal(await guide.count(), 0, "Guide appeared before account status");
      } finally {
        resume();
      }
      await guide.waitFor({timeout: 7000});
      const email = pop().locator("input[name=email]");
      const id = await guide.locator('p[role="status"]').getAttribute("id");
      assert((await email.getAttribute("aria-describedby"))?.split(" ").includes(id));
      await guide.locator(".coach-advance").click();
      await guide.waitFor({ state: "detached" });
      await close();
      await show();
      await page.waitForTimeout(750);
      assert.equal(await guide.count(), 0, "Already seen");
      await page.keyboard.press("F1");
      await guide.waitFor({timeout: 7000});
      await page.keyboard.press("Escape");
      await guide.waitFor({ state: "detached" });
      assert(await pop().isVisible());
      await close();
      assert.deepEqual([...failed, ...err, ...rejected], []);
      console.log("PASS delayed account status, email target, first visit, skip, F1 and Escape");
      return;
    }
    if (plannerDay) {
      const check = weather ? require("./weather_e2e.cjs") :
        workSelection ? require("./work_selection_e2e.cjs") :
        workPay ? require("./work_pay_e2e.cjs") : require("./planner_day_e2e.cjs");
      await check({ init, call, shot, current: () => page });
      assert.deepEqual(failed, []);
      assert.deepEqual(err, []);
      assert.deepEqual(rejected, []);
      return;
    }
    if (orchard) {
      await orchardPromotions();
      assert.deepEqual(failed, []);
      assert.deepEqual(err, []);
      assert.deepEqual(rejected, []);
      return;
    }
    await init("alpha", 1440, 900, { seconds: 1800, theme: "aurora" });
    await show();
    await shot("login");
    await shot("login-dialog", pop());
    await login("alpha");
    assert.deepEqual(await call("@stats"), { writes: 0, rows: 1 });
    const times = () => pop().locator(".cloud-sync-times time");
    assert.equal(await times().count(), 0);
    assert.match(await pop().locator(".cloud-sync-times").innerText(), /기록 없음/);
    await shot("account", pop());
    await press("동기화");
    await syncDone();
    assert.equal(await times().count(), 2);
    const firstTime = await times().first().getAttribute("datetime");
    assert(Number.isFinite(Date.parse(firstTime)));
    assert.notEqual(firstTime, await times().last().getAttribute("datetime"));
    await close();
    await btn().hover();
    await page.waitForTimeout(450);
    await shot("top", page.locator("header.topbar"));
    assert.match(await btn().getAttribute("aria-description"), /마지막 동기화.*\d\d:\d\d:\d\d/);
    if (process.env.CALIX_QA_OUTPUT) {
      const box = await btn().boundingBox();
      await page.screenshot({path:path.join(process.env.CALIX_QA_OUTPUT, "clock-hint.png"),
        clip:{x:Math.max(0,box.x-300),y:0,width:400,height:134}});
    }
    assert.equal(await btn().getAttribute("data-cloud-state"), "online");
    assert.equal(await page.locator("[data-sync-action]").getAttribute("aria-label"), "e-Class 동기화");
    assert.match(await page.locator("footer.statusbar").innerText(), /e-Class 동기화 기록 없음/);
    assert.deepEqual(await call("@stats"), { writes: 1, rows: 1 });
    await show();
    assert((await pop().locator("input[name=email]").count()) === 0);
    assert.equal(await times().count(), 1);
    assert.equal(await times().first().getAttribute("datetime"), firstTime);
    await shot("reopened",pop());
    await close();
    await init("beta", 1024, 700, { theme: "aurora" });
    await btn().blur();
    await page.mouse.move(20, 60);
    await shot("bar", page.locator("header.topbar"));
    await exposeCloud();
    await btn().focus();
    await page.keyboard.press("Enter");
    await pop().locator("input[name=email]").waitFor();
    await shot("small");
    await shot("aurora-dialog", pop());
    await press("계정 만들기");
    await pop().locator("input[autocomplete=new-password]").waitFor();
    await shot("signup", pop());
    await press("로그인");
    await pop().locator("input[autocomplete=username]").waitFor();
    await pop().locator("input[name=email]").fill("abc@example.invalid");
    await pop().locator("input[name=password]").fill("fixture-only-wrong");
    await page.keyboard.press("Enter");
    await pop().locator(".cloud-state .danger").waitFor();
    assert.equal(await pop().locator("input[name=password]").inputValue(), "");
    await pop().locator("input[name=email]").fill("");
    await pop().locator("input[name=email]").focus();
    await login("beta");
    assert.deepEqual(await call("@stats"), { writes: 1, rows: 0 });
    await press("동기화");
    await syncDone();
    await shot("completed", pop());
    assert.deepEqual(await call("@stats"), { writes: 1, rows: 1 });
    await press("로그아웃");
    await pop().locator("input[name=email]").waitFor();
    await close();
    await show();
    await login("beta", "bee@example.invalid", "fixture-only-winter", true);
    assert.equal(await times().count(), 0);
    assert.doesNotMatch(await btn().getAttribute("aria-description"), /마지막 동기화/);
    await shot("switch", pop());
    await press("로그아웃");
    await pop().locator("input[name=email]").waitFor();
    await close();
    await init("donor", 1210, 820, { seconds: 2500, theme: "aurora-dawn" });
    await show();
    await shot("dawn", pop());
    await close();
    await show();
    await login("donor", "bee@example.invalid", "fixture-only-winter");
    await press("동기화");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 2, rows: 1 });
    await close();
    await init("pin", 1024, 700, { pin: true, theme: "dark" });
    await show();
    await login("locked");
    await press("동기화");
    await pop().locator(".cloud-app-lock").waitFor();
    assert.match(await pop().locator(".cloud-app-lock").innerText(), /시간표, 학점/);
    await shot("pin", pop());
    await page.keyboard.type("0193", { delay: 100 });
    await page.keyboard.press("Enter");
    await syncDone();
    await press("다른 계정의 기록 합치기");
    await pop().locator("input[name=sourceEmail]").waitFor();
    assert.equal(await call("@theme"), "aurora");
    await shot("merge-form", pop());
    await pop().locator("input[name=password]").fill("fixture-only-spring");
    await pop().locator("input[name=sourceEmail]").fill("bee@example.invalid");
    await pop().locator("input[name=sourcePassword]").fill("fixture-only-winter");
    await press("병합 미리보기");
    await pop().locator(".account-merge table").waitFor();
    await shot("preview", pop());
    assert.deepEqual(await call("@stats"), { writes: 2, rows: 1 });
    await press("이 계정에 합치기");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 3, rows: 2 });
    assert.deepEqual(await call("@locked"), []);
    await shot("merged", pop());
    await close();
    await show();
    await press("동기화");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 3, rows: 2 });
    await close();
    // The same account can run on arbitrary PCs. A conflict never writes by itself.
    await call("@lesson", { name: "물리학" });
    await show();
    await press("동기화");
    await syncDone();
    await close();
    const conflict = async () => {
      await press("동기화");
      await pop().getByText("CalixCloud에 있는 데이터가 서로 충돌합니다.", { exact: true }).waitFor();
      await pop().locator(".cloud-panel[aria-busy=false]").waitFor();
      assert.equal(await pop().locator("input").count(), 0);
      assert.equal(await pop().locator(".sync-route").count(), 2);
      assert.doesNotMatch(await pop().innerText(), /복구 ?키|연결 키|Recovery key/);
    };
    // Reopen a previously synced desktop after a second one changed the timetable.
    await init("alpha", 820, 640, {theme: "aurora"});
    await call("@lesson", { name: "음악사" });
    await show();
    assert.equal(await times().first().getAttribute("datetime"), firstTime);
    await conflict();
    assert.equal(await times().count(), 2);
    assert.equal(await times().first().getAttribute("datetime"), firstTime);
    await shot("dated-conflict",pop());
    await press("취소");
    assert.equal(await times().first().getAttribute("datetime"), firstTime);
    await close();
    console.log("PASS: sync time persists on reopen, tooltip, restart and conflict cancellation");
    await init("traveller", 820, 640, { seconds: 3661, theme: "dark" });
    await call("@lesson", { name: "대수학" });
    await show();
    await login("traveller");
    await conflict();
    await shot("conflict", pop());
    await press("CalixCloud로 업로드 하기");
    await press("뒤로");
    await press("취소");
    assert.deepEqual(await call("@stats"), { writes: 4, rows: 1 });
    assert.deepEqual(await call("@titles"), ["대수학"]);
    await conflict();
    await press("CalixCloud에서 내려받기");
    assert.match(await pop().innerText(), /충돌한 항목은 CalixCloud 기록을 우선/);
    await shot("replace", pop());
    await press("내려받기");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 5, rows: 3 });
    assert.deepEqual(await call("@titles"), ["물리학"]);
    await close();
    await init("second-study", 1024, 700, { seconds: 9720, theme: "aurora" });
    await call("@lesson", { name: "지리학" });
    await show();
    await login("second-study");
    await conflict();
    await shot("conflict-light", pop());
    await press("CalixCloud로 업로드 하기");
    assert.match(await pop().innerText(), /충돌한 항목은 이 PC의 기록을 우선/);
    await press("업로드");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 6, rows: 4 });
    await close();
    await init("new-laptop", 1280, 720, { theme: "dark" });
    await show();
    await login("new-laptop");
    await press("동기화");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 6, rows: 4 });
    assert.deepEqual(await call("@titles"), ["지리학"]);
    await close();
    console.log("PASS: cancel, explicit download, explicit upload, new PC retrieval and no recovery prompts");
    for (const language of ["en", "ja", "zh-Hans", "zh-Hant"]) {
      await init("locale" + language, 1024, 700, { theme: "aurora", language });
      await show();
      await pop().locator("input[name=email]").waitFor();
      await shot("cloud-" + language, pop());
      await close();
    }
    assert.deepEqual(failed, []);
    assert.deepEqual(err, []);
    assert.deepEqual(rejected, []);
    console.log(
      "PASS: focus, login, account switch, transfer, locked data, preview, merge, logout and 5 languages",
    );
  } catch (e) {
    console.error((e.stack || e.message).slice(0, 850), { failed, err });
    if (page) await shot("qa-error").catch(() => {});
    process.exitCode = 1;
  } finally {
    // A final indicator refresh can still be in flight after the dialog closes.
    // Drain browser requests before cutting off the engine fixture's input.
    try {
      if (browser) await browser.close();
    } finally {
      stopped = true;
      child.stdin.end();
    }
  }
})();

async function orchardPromotions() {
  const images = new Set();
  async function inspect(level) {
    await page.waitForFunction(
      (v) => document.querySelector(".focus-pet-title span")?.textContent.trim() === "Lv. " + v, level,
    );
    await page.locator(".focus-pet-figure canvas").first().waitFor({ state: "attached" });
    const view = await page.evaluate(() => {
      const fruit = (host) => {
        const el = document.querySelector(host + " canvas.focus-pixel-fruit");
        const pixels = el.getContext("2d").getImageData(0, 0, el.width, el.height).data;
        return [el.getAttribute("aria-label"), pixels.some((n) => n) ? el.toDataURL() : null];
      };
      return {
        name: document.querySelector(".focus-pet-title strong").textContent,
        profile: fruit(".orchard-profile-perch"),
        shortcut: fruit(".orchard-shortcut"),
        hero: fruit(".focus-pet-figure"),
      };
    });
    for (const [label, art] of [view.hero, view.profile, view.shortcut]) {
      assert.equal(label, view.name);
      assert(art, "Empty fruit canvas at Lv. " + level);
    }
    assert(view.hero[1] === view.profile[1], "Wrong profile fruit at Lv. " + level);
    images.add(view.hero[1]);
    return view;
  }

  for (const legacyFruit of [true, false]) {
    await init("existing-banana", 1440, 900, { legacyFruit, theme: legacyFruit ? "sky" : "aurora" });
    await page.locator("button.orchard-shortcut").click();
    await page.locator(".focus-orchard-fruit .focus-pet-figure canvas").first().waitFor();
    const title = (which) => page.locator(which + " .focus-pet-title").first().allTextContents();
    await shot(legacyFruit ? "existing" : "restarted");
    const header = await title(".orchard-profile-card");
    const body = await title(".focus-orchard-fruit");
    assert.deepEqual(header, ["Lv. 2바나나"]);
    assert.deepEqual(body, header, "Previously promoted save shows a stale fruit");
    await inspect(2);
    const info = await call("focus.rewards");
    assert.equal(info.appearance, null);
    assert.equal(info.growth, 34);
    assert.equal(info.balance, 0);
    assert.equal(info.fed, 1);
    assert.equal(info.pets_left, 0);
    assert(info.watered_today);
  }
  console.log("PASS: existing Lv. 2, 10/46, zero points, no feeding, restart");
  const feed = () => page.locator('.orchard-care-tile[data-action="feed"] button').first().click();
  for (let n = 1; n < 30; n++) {
    await init("fruit" + n, 1600, 900, { feedTarget: n });
    await page.locator("button.orchard-shortcut").click();
    const before = await inspect(n);
    if (n === 1) await shot("fruit-level-1");
    await feed();
    const after = await inspect(n + 1);
    if (n >= 7) {
      const scene = page.locator("dialog.soyosan-arrival, dialog.growth-stage-scene, dialog.focus-ending");
      await scene.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      if (n === 19 || n === 29) {
        await page.locator(".focus-ending-credits").waitFor();
        await page.keyboard.press("Escape");
      }
      await scene.waitFor({ state: "detached" });
      assert.deepEqual((await inspect(n + 1)).hero, after.hero, "Fruit reverted after scene " + n);
    }
    if ([1, 7, 19, 20, 29].includes(n)) await shot("fruit-level-" + (n + 1));
    assert(before.hero[1] !== after.hero[1], "Scene stuck at Lv. " + n);
    assert(before.shortcut[1] !== after.shortcut[1], "Menu stuck at Lv. " + n);
    if (n === 1) assert.deepEqual([before.name, after.name], ["토마토", "바나나"]);
    assert.equal((await call("focus.rewards")).appearance, null);
  }
  assert.equal(images.size, 30);
  console.log("PASS: 29 promotions, 30 distinct sprites, profile, stage and menu");

  const levels = async () => {
    await page.locator(".hud-switch button").filter({ hasText: "성장 단계" }).click();
    await page.locator(".wardrobe-toggle").waitFor();
  };
  await init("previous-form", 1300, 770, { feedTarget: 1 });
  await page.locator("button.orchard-shortcut").click();
  await feed();
  await inspect(2);
  await levels();
  await page.locator(".wardrobe-toggle").click();
  await page.locator('.wardrobe-grid button[aria-label="Lv. 1 토마토"]').click();
  await page.locator(".wardrobe-follow").waitFor();
  await page.locator('.focus-pet-figure canvas[aria-label="토마토"]').waitFor();
  await page.locator('.orchard-profile-perch canvas[aria-label="바나나"]').waitFor();
  assert.equal((await call("focus.rewards")).appearance, "0");
  assert.equal(await page.locator(".focus-orchard-fruit .focus-pet-title span").textContent(), "펫 외형");
  await shot("prior-look");
  await page.reload();
  await page.locator("button.orchard-shortcut").click();
  await levels();
  await page.locator(".wardrobe-follow").click();
  await page.locator('.focus-pet-figure canvas[aria-label="바나나"]').waitFor();
  await inspect(2);
  assert.equal((await call("focus.rewards")).appearance, null);
  await shot("follow-active");

  await init("wardrobe-limits", 1280, 800, { highForm: true, theme: "aurora-dusk", look: "dusk" });
  const dismissGuide = page.locator(".menu-coach .coach-close").first();
  const finishGuide = async () => {
    if (await dismissGuide.isVisible()) {
      await dismissGuide.click();
      await dismissGuide.waitFor({ state: "hidden" });
    }
  };
  await finishGuide();
  await page.locator("button.orchard-shortcut").click();
  await page.locator(".hud-switch button").first().waitFor();
  await dismissGuide.waitFor({ timeout: 2400 }).catch(() => {});
  await finishGuide();
  await levels();
  const openWardrobe = async () => {
    await finishGuide();
    await page.locator(".wardrobe-toggle").click();
    await page.locator("dialog.pet-wardrobe[open]").waitFor();
  };
  const wardrobe = page.locator(".pet-wardrobe");
  const forms = wardrobe.locator(".wardrobe-grid button");
  const auto = wardrobe.locator(".wardrobe-auto");
  const updateLevel = async (tier) => {
    const state = await call("@previewLevel", { tier });
    assert.equal(state.earnedTier, 29);
    assert.equal(state.appearanceTier, tier ?? 29);
    await page.evaluate(() => window.dispatchEvent(new Event("calix:focus-rewards-changed")));
    return state;
  };
  await openWardrobe();
  await forms.nth(29).waitFor();
  assert.equal(await forms.nth(19).getAttribute("aria-pressed"), "true");
  await forms.nth(19).focus();
  await shot("wardrobe-initial", wardrobe);
  assert.equal((await updateLevel(8)).appearance, null);
  await forms.nth(9).waitFor({ state: "detached" });
  assert.equal(await forms.count(), 9);
  assert.equal(await auto.getAttribute("aria-pressed"), "true");
  assert.match(await auto.innerText(), /월하백련/);
  await shot("wardrobe-level-9", wardrobe);
  await page.keyboard.press("Escape");
  await wardrobe.waitFor({ state: "detached" });
  await page.locator('.focus-pet-figure canvas[aria-label="월하백련"]').waitFor();
  await page.reload();
  await page.locator("button.orchard-shortcut").click();
  await levels();
  await openWardrobe();
  await forms.nth(8).waitFor();
  assert.equal(await forms.count(), 9);
  await forms.nth(2).click();
  await page.locator('.focus-pet-figure canvas[aria-label="망고"]').waitFor();
  await openWardrobe();
  await updateLevel(0);
  await forms.nth(1).waitFor({ state: "detached" });
  assert.equal(await forms.count(), 1);
  await shot("wardrobe-level-1", wardrobe);
  assert.equal((await updateLevel(null)).appearance, "19");
  await forms.nth(29).waitFor();
  assert.equal(await forms.nth(19).getAttribute("aria-pressed"), "true");
  await shot("wardrobe-restored", wardrobe);
  await page.keyboard.press("Escape");
  console.log("PASS: live wardrobe Lv.30 to Lv.9, reload, lower pin, Lv.1 and restore Lv.20");
  console.log("PASS: previous form, reload and follow current stage");
}
