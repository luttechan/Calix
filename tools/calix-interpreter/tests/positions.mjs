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

const docId = createHash("sha256")
  .update(readFileSync(join(root, "interpreter/review.pdf")))
  .digest("hex");
const data = [
  { pageIndex: 0, offset: 0, aurora: 2, vesper: 0, updatedAt: 1779200066000 },
  { pageIndex: 3, offset: 121000, aurora: 1, vesper: 1, updatedAt: 1779100055000 },
];
await context.addInitScript(
  ({ data, id }) => {
    window.rows = JSON.parse(localStorage.getItem("test-reader") || JSON.stringify(data));
    window.wire = [];
    window.inbox = { [id]: window.rows };
    window.positionRpc = async (change) => {
      if (change) {
        window.wire.push(change);
        if (change.resolve && window.rows.length !== 2) throw Error("stale");
        window.rows = change.forget
          ? []
          : [
              {
                pageIndex: change.pageIndex,
                offset: change.offset,
                aurora: Math.max(0, ...change.base.map((r) => r.aurora)) + 1,
                vesper: Math.max(0, ...change.base.map((r) => r.vesper)),
                updatedAt: Date.now(),
              },
            ];
        localStorage.setItem("test-reader", JSON.stringify(window.rows));
      }
      return window.rows;
    };
  },
  { data, id: docId },
);
try {
  await open(null);
  await page.locator("#reader-inbox summary").click();
  assert.match(await id("reader-inbox").innerText(), /파일 연결/);
  choose("review.pdf");
  await page.locator(".inbox-file").click();
  await ready(1);
  await id("dialog").waitFor();
  assert.equal(await page.locator(".device-location").count(), 2);
  assert(await id("accept").isDisabled());
  const cards = await page.locator(".device-location").evaluateAll((rows) =>
    rows.map((row) => {
      const size = (sel) => row.querySelector(sel).getBoundingClientRect();
      return {
        radio: size("input").width,
        fits:
          size("strong").right < row.getBoundingClientRect().right &&
          size("strong").left > size("time").right,
        singleLine: size("time").height < 26 && size("strong").height < 34,
      };
    }),
  );
  for (const card of cards) {
    assert.equal(card.radio, 17);
    assert(card.fits && card.singleLine);
  }
  await shot("T11-choice");
  await click("cancel");
  await wait(150);
  await click("reader-positions");
  assert.match(await id("dialog-body").innerText(), /4쪽/);
  await page.locator(".device-location").last().click();
  await click("accept");
  await ready(4);
  await wait(740);
  const wire = await page.evaluate(() => window.wire);
  assert.equal(wire.filter((x) => x.resolve).length, 1);
  assert(
    !JSON.stringify(wire).match(/review|title|file|\.pdf|text|original|lecture|quote|rects|sunlight/i),
  );
  await open("review.pdf");
  await ready(4);
  assert(!(await id("dialog").isVisible()));
  await click("previous");
  await ready(3);
  await wait(650);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("test-reader")));
  assert.equal(saved[0].pageIndex, 2);
  await page.evaluate(() => {
    const p = window.rows[0],
      mobile = { ...p, pageIndex: 1, vesper: p.vesper + 1, updatedAt: Date.now() };
    localStorage.setItem("test-reader", JSON.stringify([mobile]));
  });
  await open("review.pdf");
  await ready(2);
  assert(!(await id("dialog").isVisible()));
  await open("review.pdf", 5);
  await ready(5);
  console.log(
    "T11 UI PASS: relink, two positions and dates, defer, choose, offline progress, reopen, skip to direct source.",
  );
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log("Reader WebView UI PASS. PDF ranges", fetches);
} catch (e) {
  console.log(await info().catch(() => null));
  await shot("failed-pos").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
