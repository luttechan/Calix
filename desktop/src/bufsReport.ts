import type { AreaKey, Check, Measure, Report } from "./bufsModel";
export type Cell = { s: string; x: number; y: number; w: number };
export type GridPage = { width: number; height: number; items: Cell[] };
export const formFor = (basis: number) =>
  basis >= 2024 ? 24 : basis === 2023 ? 23 : basis >= 2021 ? 21 : 0;
// Centres in the landscape A4 portal export. The second number is used when
// the heading spans multiple cells but the earned value has its own column.
type Centres = Partial<Record<AreaKey, number | [number, number]>>;
const columns: Record<number, Centres> = {
  21: {
    total: 664,
    general: 297,
    chapel: 62,
    growth: 80,
    service: 98,
    basic: 148,
    balance: 237,
    job: 318,
    major: 412,
    core: 338,
    advanced: 356,
    elective: 374,
    teaching: 393,
    free: 448,
    second: 624,
    minor: 505,
    minor2: 525,
    double: 545,
    double2: 564,
    design: 584,
    micro: 604,
    transfer: 644,
  },
  23: {
    total: 676,
    general: 282,
    chapel: 64,
    growth: 82,
    service: 102,
    basic: 144,
    balance: 223,
    global: 303,
    job: 326,
    major: 425,
    core: 346,
    advanced: 364,
    elective: 384,
    teaching: 404,
    free: 464,
    second: 640,
    minor: 522,
    minor2: 542,
    double: 562,
    double2: 581,
    design: 601,
    micro: 621,
    transfer: 659,
  },
  24: {
    total: 781,
    general: 345,
    chapel: 67,
    psc: 89,
    civic: 110,
    leader: 131,
    service: 152,
    basic: 195,
    balance: 281,
    global: 370,
    career: 396,
    explore: 422,
    major: 498,
    elective: [460, 448],
    teaching: 473,
    second: 651,
    minor: 524,
    minor2: 549,
    double: 575,
    design: 600,
    micro: 626,
    free: 702,
    transfer: 754,
  },
};
const flags: Record<number, Partial<Record<Check, number>>> = {
  21: {
    primary: 707,
    double: 728,
    linked: 749,
    design: 769,
    startup: 790,
    service: 811,
  },
  23: {
    primary: 712,
    double: 732,
    linked: 752,
    design: 772,
    startup: 792,
    service: 812,
  },
  24: {},
};
const simple = (s: string) => s.normalize("NFKC").replace(/\s+/g, "");
const error = () => new Error("부산외대 학업성적사정표 인식 실패");
const amount = (n: number) => Math.round(n * 100) / 100;
export function parseReport(pages: GridPage[]) {
  if (!pages.length || pages.length > 24) throw error();
  let first: Report | undefined,
    form = 0,
    pendingCredits = 0,
    unclassified = false;
  const pending = new Set<string>();
  let rows = 0;
  for (const page of pages) {
    if (
      !Number.isFinite(page.width) ||
      Math.abs(page.width / page.height - 842 / 595) > 0.025
    )
      throw error();
    const items = page.items.map((m) => ({
      ...m,
      x: (m.x * 842) / page.width,
      w: (m.w * 842) / page.width,
      y: (m.y * 595) / page.height,
    }));
    const heading = items
      .filter((m) => m.y < 65)
      .map((m) => simple(m.s))
      .join("");
    const meta = heading.match(/(\d{4})학년도([12])학기학업성적사정표/);
    if (!meta) throw error();
    const term = meta[1] + "-" + meta[2];
    const head = items
      .filter((m) => m.y > 128 && m.y < 181)
      .map((m) => simple(m.s))
      .join("");
    if (
      !head.includes("교양") ||
      !head.includes("총계") ||
      !head.includes("평점")
    )
      throw error();
    const layout =
      head.includes("제1전공") || head.includes("PSC")
        ? 24
        : head.includes("글로벌")
          ? 23
          : 21;
    const anchors = ["졸업(기준)", "취득학점", "부족학점"].map(
      (name) =>
        items.find(
          (m) => m.x < 55 && m.y > 180 && m.y < 232 && simple(m.s) === name,
        )?.y,
    );
    if (anchors.some((a, i) => !a || Math.abs(a - 191 - 16.6 * i) > 3))
      throw error();
    function read(col: number, line: number) {
      // Long decimals wrap vertically in the narrow 2023 total column.
      return items
        .filter(
          (m) =>
            Math.abs(m.x + m.w / 2 - col) < 6.5 &&
            Math.abs(m.y - anchors[line]!) < 7.5,
        )
        .sort((a, b) => (Math.abs(a.y - b.y) > 1 ? a.y - b.y : a.x - b.x))
        .map((m) => simple(m.s))
        .join("");
    }
    function num(col: number, line: number) {
      const s = read(col, line);
      if (!s) return null;
      if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(s)) throw error();
      return Number(s);
    }
    const cells: Report["cells"] = {};
    for (const [k, v] of Object.entries(columns[layout])) {
      const [targetCol, creditCol] = Array.isArray(v) ? v : [v!, v!];
      const target = num(targetCol, 0),
        credit = num(creditCol, 1),
        gap = num(targetCol, 2);
      if (credit === null) {
        if (target || gap) throw error();
        continue;
      }
      cells[k as AreaKey] = [target, credit, gap] as Measure;
    }
    if (
      !cells.total?.[0] ||
      !cells.general ||
      !cells.major ||
      cells.total[2] === null ||
      amount(Math.max(0, cells.total[0] - cells.total[1])) !== cells.total[2]
    )
      throw error();
    const state: Report["flags"] = {};
    for (const [k, x] of Object.entries(flags[layout])) {
      const value = read(x!, 1);
      if (value === "Y" || value === "N") state[k as Check] = value === "Y";
    }
    if (
      first &&
      (form !== layout ||
        first.term !== term ||
        JSON.stringify(first.cells) !== JSON.stringify(cells) ||
        JSON.stringify(first.flags) !== JSON.stringify(state))
    )
      throw Error("PDF 내 사정표 불일치");
    form = layout;
    first = {
      term,
      cells,
      flags: state,
      pending: [],
      pendingCredits: 0,
      unclassified: false,
    };
    for (const cell of items) {
      if (cell.y < 245 || cell.y > 570 || !/^\d{4}\/[12]$/.test(simple(cell.s)))
        continue;
      const origin = cell.x > 520 ? 401 : 0;
      if (Math.abs(cell.x - origin - 323) > 16) continue;
      rows++;
      const near = (left: number, right: number) =>
        items
          .filter(
            (i) =>
              Math.abs(i.y - cell.y) < 4.8 &&
              i.x >= left + origin &&
              i.x < right + origin,
          )
          .sort((a, b) => a.x - b.x)
          .map((i) => simple(i.s))
          .join("");
      const grade = near(390, 420);
      if (grade || simple(cell.s).replace("/", "-") !== term) continue;
      const code = near(52, 104).toUpperCase(),
        point = near(355, 390);
      if (
        !/^[A-Z0-9_-]{3,18}$/.test(code) ||
        !/^\d{1,2}(\.\d{1,2})?$/.test(point) ||
        pending.has(code)
      ) {
        unclassified = true;
        continue;
      }
      pending.add(code);
      pendingCredits += Number(point);
    }
  }
  if (!first || pending.size > 120 || pendingCredits > 999) throw error();
  first.pending = Array.from(pending).sort();
  first.pendingCredits = amount(pendingCredits);
  first.unclassified = unclassified || (!rows && first.cells.total![1] > 0);
  return { form, report: first };
}
export type Import = {
  name: string;
  basis: number;
  form: number;
  report: Report;
};
export function compatible(a: Report, b: Report) {
  return (
    a.term === b.term &&
    a.cells.total?.[1] === b.cells.total?.[1] &&
    a.cells.total?.[0] === b.cells.total?.[0] &&
    a.pending.join() === b.pending.join()
  );
}
export function batchError(items: Import[]) {
  if (!items.length) return "";
  if (items.some((x) => !compatible(items[0].report, x.report)))
    return "조회 학기, 총학점 또는 수강 과목 불일치";
  if (items.some((x) => formFor(x.basis) !== x.form))
    return "사정표 양식과 기준연도 불일치";
  if (new Set(items.map((x) => x.basis)).size !== items.length)
    return "사정기준연도 중복";
  return "";
}
