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
const dist = path.resolve(__dirname, "../desktop/dist"),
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
  await call("@device", { device, ...options });
  page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block" });
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => err.push(e.message.slice(0, 90)));
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== root) {
      rejected.push(url.origin);
      return route.abort();
    }
    if (url.pathname === "/api") {
      const { method, params } = req.postDataJSON();
      if (method.startsWith("@")) return route.abort();
      try {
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
  await btn().waitFor();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
}
async function show() {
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
    await shot("replace", pop());
    await press("내려받기");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 4, rows: 2 });
    assert.deepEqual(await call("@titles"), ["물리학"]);
    await close();
    await init("second-study", 1024, 700, { seconds: 9720, theme: "aurora" });
    await call("@lesson", { name: "지리학" });
    await show();
    await login("second-study");
    await conflict();
    await shot("conflict-light", pop());
    await press("CalixCloud로 업로드 하기");
    await press("업로드");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 5, rows: 1 });
    await close();
    await init("new-laptop", 1280, 720, { theme: "dark" });
    await show();
    await login("new-laptop");
    await press("동기화");
    await syncDone();
    assert.deepEqual(await call("@stats"), { writes: 5, rows: 1 });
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
    console.error(e.message.slice(0, 850), { failed, err });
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
