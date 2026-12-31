import { trn, dateLocale, calendarEra } from "./language-ui.js";
import { $, button, el, invoke, reason } from "./ui.js";

const position = (p) => ({
  pageIndex: p.page - 1,
  offset: Math.min(1_000_000, Math.max(0, Math.round(p.offset * 1_000_000))),
});
const same = (a, b) => a && b && a.pageIndex === b.pageIndex && Math.abs(a.offset - b.offset) < 900;
const eraNames = {
  "ko": ["단기","불기"],
  "ja": ["檀紀","仏紀"],
  "en": ["Dangi","Buddhist era"],
  "zh-Hans": ["檀纪","佛历"],
  "zh-Hant": ["檀紀","佛曆"],
  "de": ["Dangi","Buddhistische Ära"],
  "es": ["Dangi","Era budista"],
  "fr": ["Dangi","Ère bouddhique"],
  "pt-BR": ["Dangi","Era budista"],
  "vi": ["Lịch Dangi","Phật lịch"],
  "ru": ["Танги","Буддийская эра"],
  "ar-u-nu-latn": ["دانغي الكوري","العصر البوذي"],
};
let timestamp;
function date(ms) {
  if (!Number.isFinite(ms)) return "—";
  timestamp ??= new Intl.DateTimeFormat(dateLocale, {
    calendar: calendarEra === "japanese" ? "japanese" : "gregory",
    year: "numeric", month: calendarEra === "gregorian" ? "numeric" : "short", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  if (calendarEra !== "buddhist" && calendarEra !== "dangi") return timestamp.format(ms);
  const names = eraNames[dateLocale] || eraNames.ko;
  const buddhist = calendarEra === "buddhist";
  return timestamp.formatToParts(ms).map(p => p.type !== "year" ? p.value :
    names[buddhist ? 1 : 0] + " " + (Number(p.value) + (buddhist ? 544 : 2333))).join("");
}
const place = (p) =>
  trn("{0}쪽   /   {1}%", (p.pageIndex + 1).toLocaleString(), Math.round(p.offset / 10000));
const stamp = (rows) =>
  rows.map((p) => [p.aurora, p.vesper, p.pageIndex, p.offset, p.updatedAt].join("-")).join("/");
const read = (change) => invoke("reading_position", { change: change || null });

export async function incoming(open, known) {
  const pane = $("reader-inbox");
  pane.replaceChildren();
  pane.hidden = true;
  let incoming;
  try {
    incoming = await invoke("reading_inbox");
  } catch {
    return;
  }
  const rows = Object.entries(incoming || {})
    .filter(([id, locations]) => !known.has(id) && locations.length)
    .sort((a, b) => b[1][0].updatedAt - a[1][0].updatedAt);
  if (!rows.length) return;
  pane.hidden = false;
  const title = el("summary", "", trn("Vesper에서 읽던 PDF   {0}", rows.length));
  const list = el("div", "unlinked-files");
  pane.append(title, el("p", "", trn("같은 PDF를 선택해 읽기 위치를 복원하세요.")), list);
  for (const [id, locations] of rows) {
    const item = button("", () => open("pick_pdf", {}, id), "inbox-file", "file");
    item.append(
      el(
        "span",
        "",
        id.slice(0, 8).toUpperCase() +
          "   /   " +
          locations.map((p) => trn("{0}쪽", p.pageIndex + 1)).join(" " + trn("또는") + " "),
      ),
      el("time", "", date(locations[0].updatedAt)),
      el("b", "", trn("파일 연결")),
    );
    list.append(item);
  }
}

export function readingLink(ctx) {
  const { view, info, hint } = ctx;
  if (view.flow) return null;
  const flag = $("reader-positions");
  let base = [],
    last,
    active = false,
    failed = false,
    dismissed = "",
    timer,
    closed = false,
    reset = false;
  let operations = Promise.resolve();
  function render() {
    flag.hidden = !failed && base.length < 2;
    flag.textContent = failed ? trn("진도 재시도") : trn("읽던 위치 2곳");
    flag.title = failed ? trn("기기 연동용 진도 다시 확인") : trn("PC와 iPhone에서 읽던 위치 선택");
  }
  function fail() {
    failed = true;
    render();
  }
  function move(p) {
    if (!p || p.pageIndex >= view.length) return;
    view.target = { ...view.anchor(), page: p.pageIndex + 1, offset: p.offset / 1_000_000 };
    view.go(view.target.page, view.target.offset, false);
    last = position(view.anchor());
  }
  function adopt(rows) {
    if (
      !Array.isArray(rows) ||
      rows.some(
        (p) => !Number.isInteger(p.pageIndex) || p.pageIndex < 0 || p.pageIndex >= view.length,
      )
    )
      throw Error("invalid position");
    base = rows;
    failed = false;
    render();
  }
  async function prompt() {
    if (closed || base.length !== 2 || document.querySelector("dialog[open]")) return;
    const positions = base.slice();
    dismissed = stamp(positions);
    const fields = el("div", "choose-positions");
    fields.append(el("p", "", trn("이어 읽을 위치를 선택하세요. 다음 동기화 시 양쪽 기기에 적용합니다.")));
    const radios = positions.map((p, i) => {
      const row = el("label", "device-location");
      const radio = el("input");
      radio.type = "radio";
      radio.name = "reader-choice";
      radio.value = i;
      const text = el("div");
      text.append(
        el("b", "", i === 0 ? "Aurora   /   PC" : "Vesper   /   iPhone"),
        el("strong", "", place(p)),
        el("time", "", date(p.updatedAt)),
      );
      radio.onchange = () => {
        $("accept").disabled = false;
      };
      row.append(radio, text);
      fields.append(row);
      return radio;
    });
    const answer = ctx.dialog(trn("두 기기에서 읽던 위치가 달라요"), fields, trn("여기서 계속"));
    $("accept").disabled = true;
    let ok;
    try {
      ok = await answer;
    } finally {
      $("accept").disabled = false;
    }
    const selected = positions[radios.findIndex((r) => r.checked)];
    if (!ok || !selected || closed) return;
    try {
      adopt(
        await read({
          base: positions,
          pageIndex: selected.pageIndex,
          offset: selected.offset,
          resolve: true,
          forget: false,
        }),
      );
      if (base.length === 1) move(base[0]);
    } catch (e) {
      dismissed = "";
      fail();
      hint(reason(e, trn("위치를 다시 확인하세요.")));
    }
  }
  function queue(fn) {
    operations = operations
      .then(async () => {
        if (!closed && view.shelf.initialized && !reset) await fn();
      })
      .catch(fail);
    return operations;
  }
  async function persist(point) {
    if (!active || base.length > 1 || same(point, last) || reset || view.shelf.erased) return;
    const next = await read({ base, ...point, resolve: false, forget: false });
    adopt(next);
    last = point;
  }
  async function check(initial, manual, resume = true) {
    if (!info.id || closed) return;
    if (active) await persist(position(view.anchor()));
    const before = stamp(base);
    const rows = await read();
    if (closed) return;
    const point = position(view.anchor());
    adopt(rows);
    if (!active) {
      last = point;
      active = true;
    }
    if (base.length === 1 && resume && before !== stamp(base) && !same(point, base[0])) {
      // Honor an explicit "go to page" from the paper library and exact
      // local zoom/anchor when no newer Vesper version has arrived.
      if (initial && !info.page && base[0].vesper > 0) {
        move(base[0]);
        hint(trn("Vesper에서 읽던 {0}쪽", base[0].pageIndex + 1));
      } else if (!initial) {
        const other = base[0];
        const body = el("p", "", place(other) + "   /   " + date(other.updatedAt));
        if (
          !document.querySelector("dialog[open]") &&
          (await ctx.dialog(trn("동기화한 위치로 이동할까요?"), body, trn("이동")))
        )
          move(other);
        else last = null;
      }
    }
    if (!base.length && initial && resume && !view.shelf.failed) {
      last = null;
      await persist(point);
    }
    if (base.length > 1 && (manual || dismissed !== stamp(base))) void prompt();
  }
  const refresh = () => queue(() => check(false, false));
  const focus = () => {
    if (active && !document.hidden && !document.querySelector("dialog[open]")) void refresh();
  };
  flag.onclick = () => queue(() => check(!active, true));
  window.addEventListener("focus", focus);
  timer = setInterval(focus, 16000);
  return {
    begin: (resume) => queue(() => check(true, false, resume)),
    save: (p) => queue(() => persist(position(p))),
    forget: () =>
      queue(async () => {
        if (!active) adopt(await read());
        adopt(await read({ base, pageIndex: 0, offset: 0, resolve: false, forget: true }));
        reset = true;
      }),
    dispose() {
      closed = true;
      clearInterval(timer);
      window.removeEventListener("focus", focus);
    },
  };
}
