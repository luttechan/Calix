// node tests/cloud_shortcut_e2e.cjs <python.exe> --planner
// Built frontend, real planner calls, offline disposable profiles only.
const assert = require("node:assert/strict");

module.exports = async function checkPlanner({ init, call, shot, current }) {
  const day = "2026-12-23";
  let page;
  const menu = () => page.locator(".planner-page");
  const button = (name, where = menu()) => where.getByRole("button", { name, exact: true }).first();
  const active = () => page.locator(".agenda-list");
  const quick = () => page.locator(".plan-quick input");
  const entries = () => page.locator(".agenda-entry");
  const clock = () => page.locator(".study-rail");
  const open = async () => {
    await button("플래너", page).click();
    await active().waitFor();
    await page.locator(".memo-dock .memo-grid[aria-busy=false]").waitFor({ state: "attached" });
    await page.evaluate(() => document.fonts.ready);
  };
  const timings = [
    { title: "언어학개론", seconds: 40 * 60, spans: [[7 * 3600 + 15 * 60, 7 * 3600 + 55 * 60]] },
    { title: "선형대수", seconds: 78 * 60, spans: [[9 * 3600, 10 * 3600 + 18 * 60]] },
    { title: "영어 모의고사", seconds: 65 * 60, spans: [[13 * 3600 + 10 * 60, 14 * 3600 + 15 * 60]] },
    { title: "자료구조", seconds: 50 * 60, spans: [[16 * 3600 + 20 * 60, 17 * 3600 + 10 * 60]] },
    {
      title: "Anki / 영단어",
      seconds: 15 * 60,
      spans: [[20 * 3600 + 5 * 60, 20 * 3600 + 20 * 60]],
      review: true,
    },
  ];
  const tasks = [
    {
      title: "구문론 강의노트 정리",
      at: "07:15",
      duration: 45,
      subject: "언어학개론",
      color: "mint",
      done: true,
    },
    {
      title: "행렬 연습문제 12~20번",
      at: "09:00",
      duration: 90,
      subject: "선형대수",
      color: "sky",
      done: true,
    },
    {
      title: "영어 모의고사 오답 풀이",
      at: "13:00",
      duration: 70,
      category: "review",
      color: "iris",
      done: true,
    },
    {
      title: "실습 보고서 초안 쓰기",
      at: "16:20",
      subject: "자료구조",
      category: "assignment",
      duration: 60,
      color: "rose",
      priority: true,
    },
    { title: "내일 발표 대본 소리 내어 읽기", duration: 0, color: "lemon" },
  ];
  const read = (date = day) => call("planner.read", { day: date });
  const seed = async () => {
    await call("@studySpans", { day, entries: timings });
    await call("planner.schedule", {
      rev: (await read()).rev,
      day,
      items: tasks.map((r) => ({ ...r, day, done: false })),
    });
    for (const row of tasks.filter((t) => t.done)) {
      const plan = await read();
      const item = plan.blocks.find((s) => s.title === row.title);
      if (!item.done)
        await call("planner.save", { day, kind: "block", rev: plan.rev, item: { id: item.id, done: true } });
    }
  };
  const start = async (name, theme, width = 1440, height = 900) => {
    await init(name, width, height, { theme, plannerDay: day });
    page = current();
    page.setDefaultTimeout(8500);
  };
  await start("planner", "aurora");
  await open();
  await shot("planner-empty");
  await seed();
  await page.reload();
  await open();
  await entries().first().waitFor();
  await page.mouse.move(1, 1);
  await shot("planner-day");
  console.log("Captured day");
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1080, 768],
    [900, 700],
    [820, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.mouse.move(2, 2);
    await page.evaluate(() => document.fonts.ready);
    await shot("planner-" + width);
    const layout = await menu().evaluate((p) => {
      const nodes = [
        ...p.querySelectorAll(
          ".agenda-notebook, .plan-quick, .agenda-entry, .agenda-actual, .rail-hour, .rail-totals, .agenda-tools, .agenda-reflection",
        ),
      ];
      return nodes
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.scrollWidth, n.clientWidth]);
    });
    assert.deepEqual(layout, [], "Overflow " + width + ": " + JSON.stringify(layout));
    assert.equal(await clock().locator(".rail-hour > time:visible").count(), 20);
    const box = await clock().locator(".rail-hour > time").last().boundingBox();
    console.log("Layout", width, height, "midnight bottom", box.y + box.height);
    assert(box.y + box.height <= height - 25);
  }
  await start("paper", "aurora-dawn");
  await seed();
  await open();
  await shot("planner-light");
  const dateLabel = () => page.locator(".agenda-tools .date-field");
  const last = () => clock().locator(".rail-hour > time").last();
  const waitDay = async (text) => {
    await dateLabel().filter({ hasText: text }).waitFor();
    await menu().locator(".plan-quick input:not([readonly])").waitFor();
    assert.equal(await active().count(), 1);
    assert.equal(await clock().count(), 1);
  };
  await waitDay("수요일");
  assert.equal(await entries().count(), 5);
  assert.equal(await page.locator(".agenda-week, .study-squares, .empty-block, .agenda-linked").count(), 0);
  assert.equal(await clock().locator(".rail-hour").count(), 20);
  assert.equal(await clock().locator(".rail-hour > time").first().innerText(), "05:00");
  assert.equal(await last().innerText(), "24:00");
  assert.equal(await clock().locator(".rail-spine > i").count(), 5);
  assert.equal(await page.locator(".rail-totals strong").innerText(), "4시간 8분");
  for (const subject of ["언어학개론", "자료구조", "선형대수"]) {
    const tone = await entries().filter({ hasText: subject }).getAttribute("data-tone");
    assert(tone);
    assert.equal(
      await clock().locator(".rail-hour").filter({ hasText: subject }).getAttribute("data-tone"),
      tone,
    );
    assert(
      await clock()
        .locator('.rail-spine > i[data-tone="' + tone + '"]')
        .count(),
    );
  }
  await button("학습 내역").click();
  assert.equal(await page.locator(".rail-log li").count(), 5);
  await button("학습 내역").click();
  await button("계획", page.locator(".rail-totals")).click();
  assert.equal(await page.locator(".rail-totals strong").innerText(), "4시간 25분");
  assert.equal(await clock().locator(".rail-spine > i").count(), 4);
  await page.mouse.move(1, 1);
  await shot("planner-planned");
  await button("집중", page.locator(".rail-totals")).click();
  await button("남은 계획").click();
  assert.equal(await entries().count(), 2);
  await button("남은 계획").click();
  await button("이번 주 마감").click();
  await menu().locator(".agenda-linked").waitFor();
  await button("이번 주 마감").click();
  assert.equal(await menu().locator(".agenda-linked").count(), 0);
  await button("주간 보기").click();
  assert.equal(await menu().locator(".week-strip button").count(), 7);
  await menu().evaluate((m) => {
    for (let el = m; el; el = el.parentElement) if (el.scrollTop > 0) el.scrollTop = 0;
  });
  await page.mouse.move(1, 1);
  await shot("planner-week");
  await menu().locator(".week-strip button").nth(3).click();
  await waitDay("목요일");
  assert.equal(await menu().locator(".agenda-week").count(), 0);
  assert.equal(await entries().count(), 0);
  assert.equal(await page.locator(".agenda-reflection").count(), 0);
  await quick().fill("목요일의 할 일");
  await button("이전 날").click();
  await waitDay("수요일");
  assert.equal(await quick().inputValue(), "");
  await quick().fill("  오늘 필기 정리  ");
  await button("다음 날").click();
  await waitDay("목요일");
  assert.equal(await quick().inputValue(), "목요일의 할 일");
  await button("할 일 추가").click();
  await entries().filter({ hasText: "목요일의 할 일" }).waitFor();
  assert(await entries().locator(".block-toggle").isDisabled());
  await button("오늘").click();
  await waitDay("수요일");
  assert.equal(await quick().inputValue(), "  오늘 필기 정리  ");
  await quick().dispatchEvent("keydown", { key: "Enter", code: "Enter", isComposing: true, bubbles: true });
  assert.equal(await entries().count(), 5);
  await quick().press("Enter");
  const row = entries().filter({ hasText: "오늘 필기 정리" });
  await row.waitFor();
  assert.equal(await quick().inputValue(), "");
  assert(await quick().evaluate((input) => document.activeElement === input));
  const today = await read();
  const added = today.blocks.filter((b) => b.day === day && b.title === "오늘 필기 정리");
  assert.equal(added.length, 1);
  assert.equal(added[0].duration, 0);
  assert.equal(added[0].at, "");
  await row.locator(".block-toggle").click();
  await row.locator('.block-toggle[aria-pressed="true"]').waitFor();
  await row.locator(".block-toggle").click();
  await row.locator('.block-toggle[aria-pressed="false"]').waitFor();
  await quick().fill("공부할 단어 고르기");
  await button("세부 설정").click();
  const popup = () => page.locator("dialog[open]").last();
  const title = () => popup().getByRole("textbox", { name: "할 일", exact: true });
  assert.equal(await title().inputValue(), "공부할 단어 고르기");
  await button("취소", popup()).click();
  assert.equal(await quick().inputValue(), "공부할 단어 고르기");
  await button("세부 설정").click();
  await popup().locator("input[type=time]").fill("22:00");
  await popup().locator("input[type=number]").fill("35");
  await popup().locator("button[type=submit]").click();
  await entries().filter({ hasText: "공부할 단어 고르기" }).waitFor();
  assert.equal(await quick().inputValue(), "");
  assert.equal((await read()).blocks.find((b) => b.title === "공부할 단어 고르기").at, "22:00");
  await menu().locator(".agenda-line").click();
  await popup().locator(".memo-one-line input").fill("공부하고 한강 걷기");
  await popup().locator("button[type=submit]").click();
  await menu().locator(".agenda-line").filter({ hasText: "한강 걷기" }).waitFor();
  await button("주간 보기").click();
  await button("다음 주").click();
  await waitDay("30일 수요일");
  await button("지난주에서 가져오기").click();
  await popup().locator(".block-copy button").first().waitFor();
  await popup().locator("button[type=submit]").click();
  await entries().filter({ hasText: "오늘 필기 정리" }).waitFor();
  assert.equal(await entries().locator('.block-toggle[aria-pressed="true"]').count(), 0);
  await button("주간 보기").click();
  await dateLabel().click();
  await popup().locator('input[aria-label="날짜 입력"]').fill("2200-01-01");
  assert(await popup().locator("button[type=submit]").isDisabled());
  await popup().locator('input[aria-label="날짜 입력"]').fill(day);
  await popup().locator("button[type=submit]").click();
  await waitDay("23일 수요일");
  assert.equal(await entries().count(), 7);
  console.log(
    "PASS: single day, drafts, direct and detailed entry, one-line journal, filters, weekly copy, picker",
  );

  // Simulate an unseen concurrent planner edit. Failed quick saves must leave the input intact.
  await call("planner.save", {
    day,
    kind: "block",
    rev: (await read()).rev,
    item: { day, title: "새로 동기화된 계획" },
  });
  await quick().fill("저장 재시도");
  await quick().press("Enter");
  await menu().locator(".plan-alert").waitFor();
  assert.equal(await quick().inputValue(), "저장 재시도");
  await button("새로고침", menu().locator(".plan-alert")).click();
  await entries().filter({ hasText: "새로 동기화된 계획" }).waitFor();
  await quick().press("Enter");
  await entries().filter({ hasText: "저장 재시도" }).waitFor();
  await call("@studySpans", {
    day: "2026-12-22",
    entries: [
      {
        title: "자정부터",
        seconds: 450,
        spans: [
          [0, 300],
          [1440, 1590],
        ],
      },
      { title: "구버전 학습", seconds: 2700 },
      { title: "늦은 저녁", seconds: 900, spans: [[85500, 86400]] },
    ],
  });
  await button("이전 날").click();
  await waitDay("화요일");
  assert.equal(await clock().locator(".rail-hour > time").first().innerText(), "00:00");
  assert.equal(await last().innerText(), "24:00");
  assert.equal(await page.locator(".rail-untimed").innerText(), "시간대 미기록 45분");
  assert.equal(await page.locator(".rail-session small").innerText(), "+1");
  assert.equal(await clock().locator(".rail-spine > i").count(), 3);
  await shot("planner-midnight");
  await button("학습 내역").click();
  assert.equal(await page.locator(".rail-log li").count(), 3);
  await button("오늘").click();
  await waitDay("수요일");
  assert.equal(await page.locator(".rail-totals strong").innerText(), "4시간 8분");
  console.log("PASS: retry, untimed archive, adjacent days, midnight spans, dense hours and same-day totals");

  await start("longDay", "aurora-dusk", 820, 640);
  const longTask = "실험 설계 및 연구 방법론 논문 발표 초안 검토 ".repeat(3).trim();
  const longSubject = "한국어형태론과통사론의이해".repeat(3);
  const shortSpans = Array.from({ length: 24 }, (_, hour) => ({
    title: longSubject + " " + (hour + 1),
    seconds: 35,
    spans: [[hour * 3600 + 5, hour * 3600 + 40]],
  }));
  await call("@studySpans", { day, entries: shortSpans });
  await call("planner.save", {
    day,
    kind: "block",
    rev: (await read()).rev,
    item: {
      day,
      title: longTask,
      subject: longSubject,
      color: "rose",
      priority: true,
      at: "08:30",
      duration: 140,
    },
  });
  await open();
  await entries().first().waitFor();
  await button("주간 보기").click();
  await menu().locator(".week-strip").waitFor();
  await page.mouse.move(0, 0);
  const sizes = async () =>
    menu().evaluate((p) => {
      const nodes = [
        ...p.querySelectorAll(
          ".agenda-layout, .agenda-tools, .agenda-nav, .week-strip, .week-strip button, .agenda-week, .agenda-week > header, .plan-quick, .agenda-entry, .entry-caption, .agenda-actual, .rail-hour, .rail-session, .rail-log li",
        ),
      ];
      return nodes
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.scrollWidth, n.clientWidth])
        .slice(0, 5);
    });
  for (const [width, height] of [
    [820, 640],
    [1024, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await shot("test-dense-" + width);
    assert.deepEqual(await sizes(), []);
    const end = await last().boundingBox();
    assert(end.y + end.height <= height - 25, "midnight cut off at " + width + "x" + height);
    assert.equal(await page.locator(".rail-hour > time:visible").count(), 25);
    if (width === 820) assert.equal(await menu().locator(".rail-session time").first().innerText(), "35초");
    console.log("PASS: dense", width, "last hour", end.y + end.height);
    await button("주간 보기").click();
    await entries().filter({ hasText: longTask }).waitFor();
    await shot("test-long-" + width);
    assert.deepEqual(await sizes(), []);
    await button("주간 보기").click();
  }
  assert.equal(await clock().locator(".rail-hour > time").count(), 25);
  await button("학습 내역").click();
  assert.equal(await menu().locator(".rail-log li").count(), 24);
  assert.deepEqual(await sizes(), []);

  for (const [language, planner, placeholder] of [
    ["en", "Planner", "Enter a task"],
    ["ja", "プランナー", "やることを入力"],
    ["zh-Hans", "计划本", "输入待办事项"],
    ["zh-Hant", "計畫本", "輸入待辦事項"],
  ]) {
    await init("planner" + language, 1024, 700, { language, theme: "aurora", plannerDay: day });
    page = current();
    page.setDefaultTimeout(8500);
    await seed();
    await button(planner, page).click();
    await active().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await quick().getAttribute("placeholder"), placeholder);
    const over = await menu().evaluate((m) =>
      [
        ...m.querySelectorAll(
          ".agenda-layout, .plan-quick, .agenda-tools, .agenda-entry, .rail-totals, .rail-hour, .agenda-actual, .agenda-list>header",
        ),
      ]
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => n.className),
    );
    await shot("planner-" + language);
    assert.deepEqual(over, [], language + " horizontal overflow: " + JSON.stringify(over));
    assert.equal(await last().innerText(), "24:00");
    console.log("PASS: " + language + " planner layout");
  }
};
