// node tests/cloud_shortcut_e2e.cjs <python.exe> --work-pay
// Real offline engine and temporary profiles. No existing calendar is opened.
const assert = require("node:assert/strict");

module.exports = async function checkWorkPay({ init, shot, current }) {
  const day = "2026-12-17";
  let page;
  const enter = async (device, theme, width = 1440, height = 940) => {
    await init(device, width, height, { theme, plannerDay: day });
    page = current();
    page.setDefaultTimeout(8500);
  };
  const btn = (name, area = page) => area.getByRole("button", { name, exact: true }).first();
  const dialog = () => page.locator("dialog.wp-dialog[open]").last();
  const click = async (name, area = page) => btn(name, area).click();
  const tab = (name) => click(name, page.locator(".ledger-tabs"));
  const skipCoach = async () => {
    await page.waitForTimeout(300);
    const close = page.locator(".menu-coach .coach-close").first();
    if (await close.isVisible()) await close.click();
  };
  const field = (name, area = dialog()) => area.getByLabel(name, { exact: true }).first();
  const fill = (name, v, area = dialog()) => field(name, area).fill(String(v));
  const choose = (name, v, area = dialog()) => field(name, area).selectOption(v);
  const submit = async () => {
    await dialog().locator('button[type="submit"]').last().click();
    await page.locator("dialog.wp-dialog[open]").waitFor({ state: "detached" });
  };
  const snap = async (name) => {
    await page.evaluate(() => document.querySelector("main").scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(200);
    await shot(name);
  };
  const center = async (element, name) => {
    await element.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(200);
    await shot(name);
  };
  const open = async () => {
    await click("가계부");
    await page.locator(".lg-hero").waitFor();
    const coach = page.locator(".menu-coach .coach-close").first();
    if (await coach.isVisible()) await coach.click();
    await shot("overview-empty");
    const cloud = page.locator(".ledger-cloud");
    await page.locator('.ledger-cloud[data-enabled="false"]').waitFor();
    await cloud.click();
    const privacy = page.locator("dialog.cloud-privacy[open]");
    const optIn = privacy.locator('input[name="finance"]');
    await optIn.waitFor();
    assert.equal(await optIn.isChecked(), false);
    await optIn.check();
    await shot("finance-consent");
    await click("동의하고 계속", privacy);
    await page.locator('.ledger-cloud[data-enabled="true"]').waitFor();
    await page.locator("dialog.cloud-dialog[open] .cloud-panel").waitFor();
    await skipCoach();
    await page.keyboard.press("Escape");
    await page.locator('dialog[open]').waitFor({ state: "detached" });
    await cloud.click();
    await page.locator("dialog.cloud-dialog[open] .cloud-panel").waitFor();
    await page.keyboard.press("Escape");
    await page.locator('dialog[open]').waitFor({ state: "detached" });
    console.log("PASS optional ledger consent and CalixCloud shortcut");
    await click("아르바이트 도우미", page.locator(".ledger-tabs"));
    await page.locator(".wp-intro").waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  await enter("work", "aurora");
  await open();
  const name = page.getByPlaceholder("카페, 교내 도서관");
  await name.fill("캠퍼스 카페");
  await shot("hourly-estimate");
  await click("등록 후 근무 추가");
  await dialog().locator(".wp-period").waitFor();
  await shot("add-shift");
  await click("근무 추가", dialog());
  await page.locator(".wp-row").first().waitFor();
  await click("근무 완료", page.locator(".wp-row").first());
  await dialog().getByText("오늘 연장근무 했나요?", { exact: true }).waitFor();
  await click("예", dialog());
  await dialog().getByLabel("연장 종료", { exact: true }).fill("22:50");
  await dialog().getByLabel("연장 종료", { exact: true }).blur();
  assert.equal(await dialog().locator(".wp-overtime-pay strong").textContent(), "+20,640원");
  await shot("overtime");
  await click("근무 완료", dialog());
  await page.locator(".wp-done").waitFor();
  assert.equal(await page.locator(".wp-takehome h2").textContent(), "72,240원");
  await shot("earnings");
  await click("달력");
  await page.locator("button.work-event").first().waitFor();
  await shot("calendar");
  console.log("PASS payroll estimate, overtime, calendar");
  const tomorrow = page.locator('[data-calendar-date="2026-12-18"]');
  await tomorrow.click({ button: "right" });
  await page.getByRole("menuitem", { name: "근무 추가", exact: true }).click();
  await dialog().locator(".wp-period").waitFor();
  await submit();
  await tomorrow.locator(".work-event").waitFor();
  await tomorrow.locator(".work-event").click({ button: "right" });
  await page.getByRole("menuitem", { name: "근무 삭제", exact: true }).click();
  await click("병가", dialog());
  await submit();
  await tomorrow.locator(".work-event").waitFor({ state: "detached" });
  await click("아르바이트 도우미");
  await click("제외 내역 1", page.locator(".wp-layout"));
  await click("복구", page.locator(".wp-layout"));
  await page.locator(".wp-takehome h2").filter({ hasText: "123,840원" }).waitFor();
  await click("전체", page.locator(".wp-layout"));
  await click("입금 기록", page.locator(".wp-deposits"));
  await fill("입금액", 40000);
  await submit();
  await click("추가 입금", page.locator(".wp-deposits"));
  assert.equal(await field("입금액").inputValue(), "83,840");
  await fill("입금액", 32000);
  await submit();
  await page.locator(".wp-payments summary").click();
  assert.equal(await page.locator(".wp-payments .lg-row").count(), 2);
  await center(page.locator(".wp-deposits"), "pay-receipts");
  await click("전체 기간", page.locator(".wp-period-select"));
  await page.locator(".wp-annual-row").waitFor();
  assert.equal(await page.locator(".wp-receipts strong").innerText(), "72,000원");
  await snap("pay-history");
  await click("급여 계산기", page.locator(".wp-toolbar"));
  assert.equal(await dialog().locator(".wp-annual-row").count(), 2);
  await shot("projection");
  await click("취소", dialog());
  console.log("PASS shift context menus, exclusion, recovery, deposit, term projection");
  await tab("장학금");
  await click("등록금 입력");
  await fill("장학금 감면 전 등록금", 3800000);
  await fill("해당 학기 등록금 대출 잔액", 950000);
  await submit();
  await choose("학자금 지원구간", "b", page);
  assert.ok((await page.locator(".lg-board").innerText()).includes("2,200,000원"));
  const grade = page.locator(".lg-academic");
  await grade.locator("summary").click();
  await fill("직전 학기 이수학점", 15, grade);
  await fill("대학 산출 백분위", 78, grade);
  assert((await grade.innerText()).includes("백분위 기준 미달"));
  await choose("학자금 지원구간", "a", page);
  assert((await grade.innerText()).includes("경고제 심사 가능"));
  await choose("C학점 경고제 사용 횟수", "2", grade);
  assert((await grade.innerText()).includes("경고 2회 사용"));
  await fill("대학 산출 백분위", 85, grade);
  await choose("학자금 지원구간", "b", page);
  assert((await grade.innerText()).includes("입력한 성적 기준 충족"));
  await center(grade, "aid-check");
  await grade.locator("summary").click();
  const housing = page.locator(".lg-housing");
  await housing.locator("summary").click();
  await housing.locator("input[data-money]").nth(1).fill("320000");
  assert.equal(await housing.locator(".lg-metric strong").innerText(), "200,000원");
  await fill("기숙사비 등 일괄 납부액", 800001, housing);
  await click("4개월로 나누기", housing);
  assert.equal(await housing.locator("input[data-money]").nth(1).inputValue(), "200,001");
  assert.equal(await housing.locator(".lg-metric strong").innerText(), "800,000원");
  await center(housing, "housing");
  await housing.locator("input[type=checkbox]").check();
  assert.equal(await housing.locator("input[data-money]").count(), 7);
  await housing.locator("summary").click();
  await click("일정 불러오기");
  await fill("장학 금액", 2200000);
  await shot("award-editor");
  await submit();
  await snap("award-deadlines");
  await tab("한눈에");
  await page.locator(".lg-panel .lg-row").filter({ hasText: "장학금 신청 마감" }).first().waitFor();
  await tab("장학금");
  await page.locator(".lg-award .lg-date-link").first().click();
  const deadline = page.locator('[data-calendar-date="2027-01-07"]');
  await deadline.locator(".ledger-event").waitFor();
  const docs = page.locator('[data-calendar-date="2027-01-14"] .ledger-event');
  assert.equal(await docs.count(), 2);
  assert(!(await docs.first().innerText()).includes("2,200,000"));
  await shot("calendar-scholarship");
  await deadline.locator(".ledger-event").click();
  await click("신청 완료", page.locator(".lg-award"));
  await click("서류 제출", page.locator(".lg-award"));
  await click("가구원 동의", page.locator(".lg-award"));
  await click("선발 확정", page.locator(".lg-award"));
  await click("감면 완료", page.locator(".lg-award"));
  await page.locator(".lg-award").getByText("지급 완료").waitFor();
  assert(
    (
      await page
        .locator(".lg-panel")
        .filter({ has: page.getByRole("heading", { name: "등록금 부담", exact: true }) })
        .locator(".wp-breakdown")
        .innerText()
    ).includes("650,000원"),
  );
  await click("장학금 추가");
  await fill("장학금명", "도서관 생활비 장학금");
  await choose("구분", "school");
  await choose("용도", "living");
  await choose("진행 상태", "won");
  await fill("장학 금액", 300000);
  await submit();
  await click("입금 기록", page.locator(".lg-board"));
  assert.equal(await field("입금액").inputValue(), "300,000");
  await click("입금일", dialog());
  assert(await page.locator('.deadline-calendar-days button[aria-pressed="true"] + button').isDisabled());
  await fill("날짜 입력", "2026-12-18", page);
  assert(await page.locator(".deadline-actions button[type=submit]").isDisabled());
  await page.keyboard.press("Escape");
  await page.locator(".deadline-calendar-days").waitFor({ state: "hidden" });
  await fill("입금액", 300001);
  assert(await dialog().locator('button[type="submit"]').isDisabled());
  await fill("입금액", 100000);
  await submit();
  await page.getByRole("button", { name: "입금 내역", exact: true }).waitFor();
  assert((await page.locator(".lg-award").last().innerText()).includes("200,000원"));
  assert.equal(await page.locator(".lg-summary .lg-metric strong").nth(2).innerText(), "100,000원");
  await snap("scholarship-partial");
  await click("입금 기록", page.locator(".lg-board"));
  assert.equal(await field("입금액").inputValue(), "200,000");
  await submit();
  assert.equal(await page.locator(".lg-summary .lg-metric strong").nth(2).innerText(), "300,000원");
  assert.equal(await page.locator(".lg-award details button.lg-row").count(), 2);
  await snap("scholarships");
  assert(
    (
      await page
        .locator(".lg-panel")
        .filter({ has: page.getByRole("heading", { name: "등록금 부담", exact: true }) })
        .locator(".wp-breakdown")
        .innerText()
    ).includes("650,000원"),
  );
  await tab("한눈에");
  await click("이번 달");
  assert.equal(await page.locator(".lg-cashflow > strong").innerText(), "372,000원");
  console.log("PASS scholarship, calendar links, offset vs cash");
  await click("예산 설정");
  await fill("한도", 450000);
  await submit();
  await click("거래 추가", page.locator(".ledger-page .page-heading"));
  await fill("내용", "학생식당");
  await fill("금액", 5500);
  await submit();
  await tab("계좌와 카드");
  await click("계좌 또는 카드 추가");
  await fill("별칭", "생활비 통장");
  await fill("시작 잔액", 200000);
  await submit();
  await click("계좌 또는 카드 추가");
  await fill("별칭", "교통 카드");
  await choose("구분", "credit");
  await fill("최초 미결제액", 15000);
  await submit();
  await click("대금 결제");
  await submit();
  await btn("결제 내역").waitFor();
  assert.equal(await page.locator(".lg-panel .lg-row").filter({ hasText: "카드 결제일" }).count(), 0);
  assert.equal(await page.locator(".lg-summary .lg-metric strong").first().innerText(), "551,500원");
  await snap("accounts");
  await tab("수입과 지출");
  await click("정기 거래 추가");
  await fill("항목", "스트리밍 구독");
  await fill("금액", 4500);
  await submit();
  await page
    .locator(".lg-row")
    .filter({ hasText: "스트리밍 구독" })
    .filter({ hasText: "기록" })
    .first()
    .click();
  await submit();
  await snap("entries");
  await page.locator(".lg-line").filter({ hasText: "학생식당" }).locator(".lg-row").click();
  await dialog().locator(".danger").click();
  await submit();
  await click("삭제 내역");
  await click("복구", page.locator(".lg-lines"));
  await page.locator(".lg-lines").waitFor({ state: "hidden" });
  await tab("한눈에");
  await snap("overview");
  assert.equal(await page.locator(".lg-cashflow > strong").innerText(), "362,000원");
  console.log("PASS accounts, cards, purchases, monthly budget, repeating, delete + restore");
  await tab("대출");
  await click("대출 추가");
  await fill("상품명", "일반 상환 학자금");
  await fill("대출 원금", 1200000);
  assert.equal(await field("대출 원금").inputValue(),"1,200,000");
  await fill("연이율", 1.7);
  await choose("상환 방식", "flat");
  await submit();
  await click("대출금 입금");
  await submit();
  await click("1회차 기록");
  await submit();
  await snap("loan");
  await tab("예금과 적금");
  await click("예적금 추가");
  await fill("상품명", "여행 적금");
  const contribution=field("월 납입액");
  const editAt=pos=>contribution.evaluate((el,pos)=>el.setSelectionRange(pos,pos),pos);
  const submitButton = dialog().locator('button[type="submit"]').last();
  for (const bad of ["150000.00", "-2500", "1,2,3", "2e4"]) {
    await contribution.fill("");
    await contribution.pressSequentially(bad);
    assert.equal(await contribution.getAttribute("aria-invalid"), "true", bad);
    await contribution.blur();
    assert(await submitButton.isDisabled(), bad);
    assert.equal(await contribution.evaluate((e) => e.validity.valid), false, bad);
    await contribution.press("Enter");
    assert(await dialog().isVisible(), bad);
    if (bad === "150000.00") {
      assert.equal(await contribution.inputValue(), "150,000.00");
      await shot("money-invalid", dialog());
      await contribution.press("End");
      for (let n = 0; n < 3; n++) await contribution.press("Backspace");
      assert.equal(await contribution.inputValue(), "150,000");
      assert(await submitButton.isEnabled());
    }
  }
  await contribution.fill("100000");
  await editAt(1);
  await contribution.press("Backspace");
  await contribution.press("3");
  assert.equal(await contribution.inputValue(), "300,000");
  await contribution.fill("");
  await contribution.pressSequentially("1,250,000");
  assert.equal(await contribution.inputValue(), "1,250,000");
  assert(await submitButton.isEnabled());
  console.log("PASS illegal signs, decimal, incomplete separators and exponents cannot become another amount, leading digit replacement");
  await contribution.fill("");
  await contribution.pressSequentially("1234567");
  assert.equal(await contribution.inputValue(),"1,234,567");
  await editAt(2);await contribution.press("Backspace");
  assert.equal(await contribution.inputValue(),"234,567");
  await editAt(3);await contribution.press("Delete");
  assert.equal(await contribution.inputValue(),"23,467");
  await editAt(1);await contribution.press("9");
  assert.equal(await contribution.inputValue(),"293,467");
  assert.equal(await contribution.evaluate(el=>el.selectionStart),2);
  await contribution.press("ArrowUp");
  assert.equal(await contribution.inputValue(),"293,468");
  const paste=text=>contribution.evaluate((el,text)=>{
    el.select();const clipboardData=new DataTransfer();
    clipboardData.setData("text/plain",text);
    el.dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}));
  },text);
  await paste("12.3");
  assert.equal(await contribution.inputValue(),"293,468");
  await paste("₩ 150,000원");
  assert.equal(await contribution.inputValue(),"150,000");
  console.log("PASS won grouping, caret, Backspace, Delete, paste rejection, currency paste");
  await fill("연이율", 3.4);
  await fill("가입 기간", 2);
  assert.equal(await field("연이율").inputValue(),"3.4");
  assert.equal(await field("가입 기간").inputValue(),"2");
  await contribution.blur();await page.waitForTimeout(240);await shot("money-savings",dialog());
  await submit();
  assert(await btn("만기 수령").isDisabled());
  await click("1회차 기록");
  await submit();
  await click("2회차 기록");
  await submit();
  await click("만기 수령");
  await submit();
  await snap("savings");
  await click("일반형 6%");
  await fill("연이율", 7);
  assert((await dialog().locator(".wp-gross").innerText()).includes("21,101,250원"));
  await fill("월 납입액", 500001);
  assert(await dialog().locator('button[type="submit"]').last().isDisabled());
  await fill("월 납입액", 500000);
  await shot("future-savings");
  assert.equal(await field("월 납입액").inputValue(),"500,000");
  await submit();
  const localMatch = page.locator(".lg-panel").filter({ hasText: "부산청년 기쁨두배통장" }).first();
  await click("24개월", localMatch);
  assert((await dialog().locator(".wp-gross").innerText()).includes("4,800,000원"));
  await submit();
  await tab("세금과 공제");
  await fill("종합소득 과세표준 (소득공제 후)", 20000000, page);
  await fill("기납부세액 (지방세 포함)", 660000, page);
  assert((await page.locator(".wp-gross").innerText()).includes("1,254,000원"));
  await snap("taxes");
  await tab("지원제도");
  await snap("support-list");
  await fill("지원제도 검색", "부산", page);
  assert((await page.locator(".lg-policy").count()) >= 3);
  await field("지원제도 검색", page).blur();
  await snap("support");
  await fill("지원제도 검색", "BUFS 장학", page);
  assert.equal(await page.locator(".lg-policy").count(), 1);
  await fill("지원제도 검색", "기숙사", page);
  await click("장학금 기록", page.locator(".lg-policy").filter({ hasText: "주거안정장학금" }));
  assert.equal(await field("장학금명").inputValue(), "주거안정장학금");
  assert.equal(await field("용도").inputValue(), "living");
  await click("취소", dialog());
  await tab("지원제도");
  for (const [query, label] of [
    ["국가장학금 Ⅰ유형", "국가장학금 Ⅰ유형"],
    ["국장 2유형", "국가장학금 Ⅱ유형"],
    ["희망사다리1유형", "희망사다리 Ⅰ유형"],
  ]) {
    await fill("지원제도 검색", query, page);
    const matches = page.locator(".lg-policy");
    assert.equal(await matches.count(), 1);
    assert((await matches.innerText()).includes(label));
  }
  await fill("지원제도 검색", "국장 1유형", page);
  await click("장학금 기록", page.locator(".lg-policy").first());
  assert.equal(await field("장학금명").inputValue(), "국가장학금 1차");
  await click("취소", dialog());
  console.log("PASS loan, redemption, income tax and policy directory");
  await page.reload();
  await click("가계부");
  await page.locator(".lg-cashflow > strong").waitFor();
  assert.equal(await page.locator(".lg-cashflow > strong").innerText(), "362,000원");
  await snap("overview-full");
  console.log("PASS actual storage after reload");
  await tab("장학금");
  await click("근로 일정 불러오기");
  assert.equal(await field("구분").inputValue(), "work");
  await submit();
  await click("근로장학 근무지 등록");
  assert.equal(await btn("근로장학", dialog()).getAttribute("aria-pressed"), "true");
  assert.equal(await btn("교내", dialog()).getAttribute("aria-pressed"), "true");
  await click("교외", dialog());
  assert.match(await dialog().locator(".wp-wage").innerText(), /12,790원/);
  await dialog().getByPlaceholder("카페, 교내 도서관").fill("지역아동센터");
  await shot("work-study");
  await submit();
  await skipCoach();
  await click("지역아동센터 근무 추가");
  await submit();
  await tab("장학금");
  await page.getByText("근로장학 예상액", { exact: true }).waitFor();
  await page.getByText("63,950원", { exact: true }).first().waitFor();
  const limits = page.locator(".lg-work-check");
  await limits.locator("summary").click();
  assert((await limits.innerText()).includes("635시간"));
  await choose("학기 한도", "800", limits);
  assert((await limits.innerText()).includes("795시간"));
  await choose("학기 한도", "640", limits);
  await center(limits, "study-pay");
  await limits.locator("summary").click();
  await snap("study-summary");
  console.log("PASS work scholarship preset, off-campus rate, term report");
  const workAward = page.locator(".lg-award").filter({ hasText: "국가근로장학금 1차" });
  assert(!(await workAward.innerText()).includes("근로 / 근로"));
  await workAward.locator(".lg-date-link").first().click();
  await deadline.locator(".ledger-event").click();
  const target = page.locator('.lg-award[aria-current="true"]');
  await target.waitFor();
  assert((await target.innerText()).includes("국가근로장학금 1차"));
  assert.equal(await page.locator(".lg-award").first().getAttribute("aria-current"), "true");
  assert.equal(await page.getByLabel("학기", { exact: true }).first().inputValue(), "2027-1");
  await snap("award-arrival");
  console.log("PASS overlapping award dates, exact selection from calendar");
  async function allTabs(width, height, label) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const tabs = page.locator(".ledger-tabs > button");
    assert.equal(await tabs.count(), 9);
    for (let i = 0; i < 9; i++) {
      const button = tabs.nth(i);
      await button.click();
      if (i < 4) await skipCoach();
      await page.waitForTimeout(150);
      const state = await page.locator(".ledger-page").evaluate((el) => {
        const bad = [
          el,
          el.closest("main"),
          el.querySelector(".ledger-tabs"),
          ...el.querySelectorAll(
            ".lg-hero,.lg-summary,.lg-panel,.wp-summary,.wp-contract,.wp-toolbar,.wp-quote,.wp-section",
          ),
        ]
          .filter((e) => e && e.scrollWidth > e.clientWidth + 2)
          .map((e) => [e.className, e.scrollWidth, e.clientWidth]);
        return { tab: el.dataset.tab, bad };
      });
      assert.equal(state.tab, await button.getAttribute("data-tab"));
      assert.deepEqual(state.bad, [], label + " " + state.tab + " " + JSON.stringify(state.bad));
      if ([0, 2, 3, 5].includes(i)) await snap(label + "-" + state.tab);
    }
    console.log("PASS 9 tabs and widths", width, height, label);
  }
  await allTabs(1024, 710, "compact");
  await enter("work-light", "aurora-dawn", 1200, 800);
  await page.evaluate(() =>
    localStorage.setItem(
      "calix-aurora-glass-v1",
      JSON.stringify({
        enabled: true,
        look: "dawn",
        palette: "rose",
        art: "mist",
      }),
    ),
  );
  await page.reload();
  await page
    .locator('html[data-glass-light="true"][data-theme="aurora-dawn"]')
    .waitFor({ state: "attached" });
  await click("가계부");
  await page.locator(".lg-hero").waitFor();
  await skipCoach();
  await allTabs(1200, 800, "light");
};
