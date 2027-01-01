// Run with a production bundle using cloud_shortcut_e2e.cjs <python.exe> --work-selection.
// Only synthetic profiles from the existing offline test fixture are used.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const id = () => randomUUID().replaceAll("-", "");
module.exports = async function workSelection({ init, call, shot, current }) {
  const today = "2027-01-07";
  const device = "work-selection";
  let page;
  let context;
  async function enter(theme = "aurora", width = 1440, height = 920) {
    await init(device, width, height, { theme, plannerDay: today });
    page = current();
    page.setDefaultTimeout(8000);
    page.on("request", (req) => {
      if (!req.url().endsWith("/api")) return;
      const { method, params } = req.postDataJSON();
      if (method === "workPay.read") context = params.context;
    });
  }
  const button = (name, area = page) => area.getByRole("button", { name, exact: true }).first();
  const click = (name, area) => button(name, area).click();
  const active = () => page.locator("dialog.wp-dialog[open]").last();
  const board = () => page.locator(".wp-visual");
  const table = () => page.locator(".wp-records");
  const tab = (name) => click(name, page.locator(".ledger-tabs"));
  const skip = async () => {
    const coach = page.locator(".menu-coach .coach-close").first();
    await page.waitForTimeout(280);
    if (await coach.isVisible()) await coach.click();
  };
  const work = async () => {
    await click("가계부");
    await page.locator(".lg-hero").waitFor();
    await skip();
    await tab("아르바이트 도우미");
    await skip();
    await page.evaluate(() => document.fonts.ready);
  };
  const submit = async () => {
    await active().locator('button[type="submit"]').last().click();
    await page.locator("dialog.wp-dialog[open]").waitFor({ state: "detached" });
  };
  const read = (m = "workPay") => call(m + ".read", { context });
  const change = async (m, change) => {
    const { rev } = await read(m);
    return call(m + ".change", { context, rev, change });
  };
  const rows = async () => (await read()).shifts.filter((s) => !s.reason);
  const date = (n) => (typeof n === "number" ? "2027-01-" + String(n).padStart(2, "0") : n);
  const cell = (n) => board().locator('[data-wp-day="' + date(n) + '"]');
  const drag = async (a, b) => {
    await board().scrollIntoViewIfNeeded();
    await page.waitForTimeout(265);
    const from = await cell(a).boundingBox(),
      to = await cell(b).boundingBox();
    const pointer = (p, steps) => page.mouse.move(p.x + p.width / 2, p.y + p.height / 2, { steps });
    await pointer(from, 1);
    await page.mouse.down();
    await pointer(to, 22);
    await page.mouse.up();
  };
  const capture = async (name, locator = board()) => {
    await locator.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shot(name, locator);
  };
  const checked = () => table().locator(".wp-select-box:checked");
  const nSelected = async (n) => assert.equal(await checked().count(), n);
  const undo = async () => {
    const feedback = page.locator(".work-feedback");
    await click("실행 취소", feedback);
    await feedback.waitFor({ state: "detached" });
  };
  await enter();
  await work();
  await page.getByPlaceholder("카페, 교내 도서관").fill("캠퍼스 카페");
  await click("등록 후 근무 추가");
  await active().locator(".wp-period").waitFor();
  await submit();
  await board().waitFor();
  const initial = await read();
  const first = initial.shifts[0];
  const days = [1, 4, 5, 6, 8, 11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 25, 26, 27, 28, 29];
  const shifts = days.map((n) => ({ ...first, id: id(), day: date(n), done: n < 7, note: "근무 메모 " + n }));
  const independent = { ...shifts[1], id: id(), start: "09:00", end: "12:00", pauseAt: 60, note: "오전" };
  const nextMonth = { ...first, id: id(), day: "2027-02-02" };
  await change("workPay", { addShifts: [...shifts, independent, nextMonth] });
  const entries = Array.from({ length: 47 }, (_, i) => ({
    id: id(),
    day: date(2 + (i % 25)),
    title: "식사 " + String(i + 1).padStart(2, "0"),
    kind: "out",
    account: "",
    to: "",
    amount: 10000 + i * 50,
    principal: 0,
    category: "식비",
    note: i % 3 === 0 ? "점심" : "저녁",
    origin: "manual",
    ref: "",
    stamp: "",
    removed: false,
  }));
  for (const group of [entries.slice(0, 25), entries.slice(25)]) {
    await change("ledger", { writes: group.map((record) => ({ table: "entries", record })) });
  }
  await enter();
  await click("달력");
  await skip();
  const grid = page.locator(".calendar-panel").first();
  const marked = (n) => grid.locator('[data-calendar-date="' + date(n) + '"]');
  await marked(1).locator(".work-chip").waitFor();
  const labels = await marked(1)
    .locator(".day-heading")
    .evaluate((node) => Array.from(node.children).map((c) => c.textContent.trim()));
  assert.deepEqual(labels.slice(0, 3), ["1", "신정", "알바"]);
  assert.equal(await marked(4).locator(".work-chip").count(), 1);
  assert.match(await marked(4).locator(".work-chip").innerText(), /×2/);
  assert(!(await marked(4).innerText()).includes("카페"));
  assert(!(await marked(4).locator(".work-chip").getAttribute("title")).includes("오전"));
  await capture("month-work", grid);
  const calendarTools = page.locator(".calendar-work-tools");
  await click("근무", page.locator(".calendar-toolbar"));
  await click("수정", calendarTools);
  await marked(4).locator(".work-chip").click();
  assert.match(await calendarTools.innerText(), /2건 선택/);
  await marked(6).locator(".work-chip").click();
  assert.match(await calendarTools.innerText(), /3건 선택/);
  await click("선택 삭제", calendarTools);
  await capture("calendar-batch", active());
  await active().locator(".wp-changes .icon-button").first().click();
  await click("2건 삭제", active());
  await active().waitFor({ state: "detached" });
  assert.equal((await rows()).length, 21);
  await undo();
  assert.equal((await rows()).length, 23);
  await click("수정 마치기", calendarTools);
  await grid.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const a = await marked(10).boundingBox(),
    b = await marked(9).boundingBox();
  await page.mouse.move(a.x + 32, a.y + 50);
  await page.mouse.down();
  await page.mouse.move(b.x + 32, b.y + 50, { steps: 12 });
  await page.mouse.up();
  await active().locator(".wp-totals").waitFor();
  await submit();
  const dragged = (await rows()).filter((s) => [date(9), date(10)].includes(s.day));
  assert.equal(dragged.length, 2);
  assert(dragged.every((s) => !s.done));
  await undo();
  console.log("PASS calendar work tab, checked deletion, exceptions, day range registration and undo");
  await click("전체", page.locator(".calendar-toolbar"));
  await marked(4).locator(".work-chip").click();
  assert.equal(await page.locator(".work-day-row").count(), 2);
  await work();
  await capture("work-calendar");
  await drag(4, 6);
  assert.equal(await board().locator('[data-wp-day][aria-pressed="true"]').count(), 3);
  await click("선택 해제", board());
  await click("수정", board());
  await drag(6, 4);
  await nSelected(4);
  await capture("work-edit");
  const selectRow = (s) => table().locator('[data-id="' + s.id + '"] .wp-select-box');
  await selectRow(independent).uncheck();
  await nSelected(3);
  assert.equal(await cell(4).getAttribute("aria-pressed"), "mixed");
  await selectRow(shifts[2]).uncheck();
  await nSelected(2);
  await click("선택 삭제", table());
  await capture("work-review", active());
  await click("취소", active());
  await nSelected(2);
  await click("선택 삭제", table());
  await submit();
  const remaining = await rows();
  assert.equal(remaining.length, 21);
  for (const s of [independent, shifts[2], nextMonth])
    assert.deepEqual(
      remaining.find((r) => r.id === s.id),
      s,
    );
  await undo();
  assert.equal((await rows()).length, 23);
  await nSelected(0);
  await board().locator(".wp-select-all input").check();
  await nSelected(22);
  await table().getByLabel("근무 검색").fill("카페 오전");
  await nSelected(0);
  assert.equal(await table().locator(".wp-row").count(), 1);
  await click("필터 초기화", table());
  await nSelected(0);
  console.log(
    "PASS labels, multiple shifts, reverse drag, atomic checked-only deletion, preserved notes, undo, filters",
  );

  await drag(5, 6);
  await nSelected(2);
  await click("일괄 수정", board());
  await active().getByLabel("변경 항목").selectOption("note");
  await active().getByLabel("새 메모").fill("검토");
  await submit();
  const reviewed = await rows();
  assert.equal(reviewed.filter((s) => s.note.endsWith("\n검토")).length, 2);
  assert.deepEqual(
    reviewed.find((s) => s.id === independent.id),
    independent,
  );
  await undo();
  await drag(8, 8);
  await nSelected(1);
  await click("복사", board());
  assert.match(await active().locator('[role="alert"]').innerText(), /확인이 필요한/);
  assert(await active().locator('[type="submit"]').isDisabled());
  await click("+1일", active());
  await submit();
  assert.equal((await rows()).filter((s) => s.day === date(9) && !s.done && !s.note).length, 1);
  await undo();
  await click("수정 마치기", board());
  await cell(2).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Shift+ArrowRight");
  assert.equal(await board().locator('[data-wp-day][aria-pressed="true"]').count(), 2);
  await click("근무 기록", board());
  await capture("work-two-days", active());
  await active().locator(".wp-set-time summary").click();
  const brush = active().locator(".wp-brush-line");
  await brush.scrollIntoViewIfNeeded();
  const rect = await brush.boundingBox();
  await page.mouse.move(rect.x + rect.width * 0.4, rect.y + 14);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.625, rect.y + 14, { steps: 14 });
  await page.mouse.up();
  assert.match(await active().getByLabel("퇴근", { exact: true }).first().inputValue(), /15:00|오후 03:00/);
  await capture("work-time-brush", active());
  await submit();
  const entered = (await rows()).filter((s) => [date(2), date(3)].includes(s.day));
  assert.equal(entered.length, 2);
  assert(entered.every((s) => s.done && s.end === "15:00"));
  await undo();
  await drag(9, 6);
  await click("근무 기록", board());
  await active().locator(".wp-conflicts").waitFor();
  assert(await active().locator('button[type="submit"]').isDisabled());
  await click("겹친 날짜 제외", active());
  await submit();
  const openDate = (await rows()).filter((s) => s.day === date(9));
  assert.equal(openDate.length, 1);
  assert(!openDate[0].done);
  await undo();
  await click("평일", board());
  assert.equal(await board().locator('[data-wp-day][aria-pressed="true"]').count(), 21);
  await click("공휴일 제외", board());
  assert.equal(await cell(1).getAttribute("aria-pressed"), "false");
  await click("선택 해제", board());
  await table().getByLabel("근무 검색").fill("카페 오전");
  await board().locator(".wp-reset").click();
  await submit();
  assert.equal((await rows()).length, 22);
  assert(!(await rows()).some((row) => row.id === independent.id));
  await undo();
  await click("필터 초기화", table());
  await drag(11, 13);
  await click("초기화", board());
  await submit();
  assert.equal((await rows()).length, 20);
  assert.equal((await rows()).filter((s) => s.day >= date(11) && s.day <= date(13)).length, 0);
  await undo();
  await click("초기화", board());
  await submit();
  assert.deepEqual(await rows(), [nextMonth]);
  assert.equal((await read("ledger")).entries.filter((e) => !e.removed).length, 47);
  await undo();
  assert.equal((await rows()).length, 23);
  console.log(
    "PASS bulk edit, copy, conflict prevention, calendar keyboard, time brush, completion, selection reset, month reset, undo",
  );

  await tab("수입과 지출");
  const list = page.locator(".lg-panel").filter({ has: page.getByLabel("거래 검색") });
  const lines = list.locator("[data-entry]");
  const find = list.getByLabel("거래 검색");
  const eCheck = list.locator(".lg-entry-check");
  await lines.first().waitFor();
  assert.equal(await lines.count(), 40);
  await click("수정", list);
  await eCheck.nth(0).check();
  await eCheck.nth(2).check();
  const ids = await list
    .locator('[data-selected="true"]')
    .evaluateAll((els) => els.map((e) => e.dataset.entry));
  assert.equal(ids.length, 2);
  await capture("ledger-select", list.locator(".lg-select-tools"));
  await click("선택 삭제", list);
  await click("2건 삭제", active());
  await active().waitFor({ state: "detached" });
  let raw = (await read("ledger")).entries;
  assert.deepEqual(
    raw
      .filter((e) => e.removed)
      .map((e) => e.id)
      .sort(),
    ids.sort(),
  );
  await undo();
  assert.equal((await read("ledger")).entries.filter((e) => e.removed).length, 0);
  await click("수정", list);
  await list.locator(".lg-select-tools input").check();
  assert.equal(await eCheck.count(), 40);
  assert.match(await list.locator(".lg-selection-sums").innerText(), /47건/);
  await find.fill("식사 점심");
  assert.equal(await list.locator(".lg-entry-check:checked").count(), 0);
  assert.equal(await eCheck.count(), 16);
  await find.fill("10,000원");
  assert.equal(await eCheck.count(), 1);
  await find.fill("QAZXSWEDC9087");
  await list.getByText("검색 결과 없음", { exact: true }).waitFor();
  await click("필터 초기화", list);
  assert.equal(await find.evaluate(node => document.activeElement === node), true);
  await list.locator(".lg-select-tools input").check();
  await click("선택 삭제", list);
  await click("47건 삭제", active());
  await list.getByText("거래 내역이 없습니다.").waitFor();
  await click("삭제 내역", list);
  await click("수정", list);
  await list.locator(".lg-select-tools input").check();
  await click("선택 복구", list);
  await click("47건 복구", active());
  await active().waitFor({ state: "detached" });
  await list.getByText("삭제 내역이 없습니다.", { exact: true }).waitFor();
  assert.deepEqual((await read("ledger")).entries, entries);
  console.log("PASS 47 ledger entries, filtered selection, mutation, undo, restore with identities");
  const workplace = { ...initial.jobs[0], kind: "scholarship", name: "도서관", id: id() };
  await change("workPay", { job: workplace });
  const changes = (await rows())
    .filter((row) =>
      [1, 5, 6, 8, 12, 13, 15, 18, 19, 21, 22, 25, 26, 28, 29].some((day) => row.day === date(day)),
    )
    .map((row) => {
      const cover = [6, 15, 22, 26].some((day) => row.day === date(day));
      return { ...row, job: workplace.id, cover };
    });
  await change("workPay", { editShifts: changes });
  await change("workPay", {
    addShifts: [
      { ...independent, day: date(11), job: workplace.id, id: id(), done: false },
      { ...independent, day: date(20), job: workplace.id, id: id(), done: false, cover: true },
      { ...independent, day: date(27), job: workplace.id, id: id(), done: false },
      { ...independent, day: date(27), id: id(), done: false, cover: true, start: "12:30", end: "15:30" },
    ],
  });
  await enter("aurora", 1440, 920);
  await click("달력");
  await skip();
  const panel = page.locator(".calendar-panel").first();
  const dayTag = (n) => panel.locator('[data-calendar-date="' + date(n) + '"]');
  await dayTag(1).locator('.work-chip[data-duty="work"]').waitFor();
  assert.deepEqual(await dayTag(27).locator(".work-chip").allTextContents(), ["근무", "알바", "대타"]);
  const colors = await dayTag(27)
    .locator(".work-chip")
    .evaluateAll((es) => es.map((e) => getComputedStyle(e).backgroundColor));
  assert.equal(new Set(colors).size, 3);
  await page.waitForTimeout(550);
  await skip();
  await capture("work-colors", panel);
  await click("근무", page.locator(".calendar-toolbar"));
  await page.waitForTimeout(500);
  await skip();
  const bar = page.locator(".calendar-work-tools");
  await capture("work-colors-tab", bar);
  await click("수정", bar);
  const coverGroup = bar.locator('button[data-duty="cover"]');
  await coverGroup.click();
  await capture("calendar-cover-edit", bar);
  assert.match(await bar.innerText(), /6건 선택/);
  await dayTag(27).locator('[data-duty="part"]').click();
  assert.match(await bar.innerText(), /7건 선택/);
  await dayTag(27).locator("[data-calendar-add]").click();
  assert.match(await bar.innerText(), /8건 선택/);
  assert.equal(await active().count(), 0);
  await dayTag(27).locator("[data-calendar-add]").click();
  assert.match(await bar.innerText(), /5건 선택/);
  await click("수정 마치기", bar);
  // Cover a mid-selection change in ordinary hours. The source shift IDs and actual time stay unchanged.
  const previous = initial.jobs[0],
    oldTerm = previous.terms.at(-1);
  const newTerm = { ...oldTerm, from: date(3), start: "09:00", end: "13:00", pause: 0 };
  await change("workPay", { job: { ...previous, terms: [...previous.terms, newTerm] } });
  await enter();
  await work();
  await page.waitForTimeout(600);
  await skip();
  await page.getByLabel("근무지 필터", { exact: true }).selectOption(previous.id);
  await drag(2, 3);
  await click("근무 기록", board());
  assert.equal(await active().locator(".wp-contract-times li").count(), 2);
  await click("같은 시간", active());
  await active().locator(".wp-period").first().waitFor();
  await click("날짜별 기본 시간", active());
  await capture("contract-selection", active());
  await submit();
  const differentHours = (await rows()).filter((row) => row.day === date(2) || row.day === date(3));
  assert.equal(differentHours.length, 2);
  assert.equal(differentHours.find((r) => r.day === date(2)).start, oldTerm.start);
  assert.equal(differentHours.find((r) => r.day === date(3)).start, "09:00");
  await undo();
  assert(!(await rows()).some((row) => [date(2), date(3)].includes(row.day)));
  console.log("PASS daily contract times on either side of a pay agreement, override, save and revert");
  console.log("PASS 3 independently selectable shift tags, same-day mixtures, date in edit mode");
  for (const [theme, width, height] of [
    ["light", 1200, 800],
    ["dark", 1024, 710],
    ["aurora", 870, 744],
  ]) {
    await enter(theme === "light" ? "aurora-dawn" : theme, width, height);
    if (theme === "light") {
      await page.evaluate(() =>
        localStorage.setItem(
          "calix-aurora-glass-v1",
          JSON.stringify({ enabled: true, look: "dawn", palette: "rose", art: "mist" }),
        ),
      );
      await page.reload();
      await page.locator('html[data-glass-light="true"]').waitFor({ state: "attached" });
    }
    if (theme === "dark") {
      await page.evaluate(() =>
        localStorage.setItem("calix-aurora-glass-v1", JSON.stringify({ enabled: false })),
      );
      await page.reload();
    }

    await click("달력");
    await skip();
    const pane = page.locator(".calendar-panel").first();
    const holiday = pane.locator('[data-calendar-date="2027-01-01"]');
    await holiday.locator(".work-chip").waitFor();
    await capture("month-" + theme, pane);
    const overlap = await holiday.locator(".day-heading").evaluate((el) => {
      const rects = Array.from(el.children, (e) => e.getBoundingClientRect());
      return (
        rects.some((a, i) =>
          rects
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) > Math.max(a.left, b.left) + 0.5 &&
                Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 0.5,
            ),
        ) || Array.from(el.children).some((e) => e.scrollWidth > e.clientWidth + 2)
      );
    });
    assert(!overlap, theme + " holiday label");
    const widerDays = await pane
      .locator(".day-heading:has(.work-chip)")
      .evaluateAll((heads) =>
        heads
          .filter(
            (head) =>
              head.scrollWidth > head.clientWidth + 2 ||
              Array.from(head.querySelectorAll(".work-chip>span")).some(
                (e) => e.scrollWidth > e.clientWidth + 1,
              ),
          )
          .map((e) => e.textContent),
      );
    assert.deepEqual(widerDays, [], theme + " clipped work labels " + widerDays);
    await work();
    await page.waitForTimeout(600);
    await skip();
    await capture("board-" + theme);
    await click("수정", board());
    await cell(4).click();
    await nSelected(2);
    await capture("edit-" + theme);
    await click("선택 삭제", board());
    await capture("confirm-" + theme, active());
    await click("취소", active());
    const wider = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          ".wp-visual,.wp-grid,.wp-layout,.wp-row,.wp-records,.wp-row-buttons,.wp-list-tools",
        ),
      )
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.className),
    );
    assert.deepEqual(wider, []);
  }
  console.log("PASS work markers, selection and dialogs at 1200, 1024 and 870 with light, dark and glass");
};
