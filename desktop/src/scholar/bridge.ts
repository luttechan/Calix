import { tx } from "./labels";
import { make, type Project, type Id, type Bag, bag, stamp } from "./model";
import { type Cell } from "./io";
import { dataset } from "./statistics/stats";

const quote = (v: Cell) => {
  if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "";
  const s = String(v);
  return /[,"\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
};
export type Provenance = {
  id: string;
  title: string;
  tool: Id;
  tab: string;
  created: string;
  table: string;
  detail: string;
};
export function tableProject(
  source: Project,
  tool: Id,
  tab: string,
  title: string,
  head: string[],
  rows: Cell[][],
  detail = "",
) {
  if (rows.length === 0) throw Error(tx("분석할 관측값이 없습니다."));
  if (
    head.length > 150 ||
    rows.length > 30000 ||
    head.length * rows.length > 900000
  )
    throw Error(
      tx("통계 분석 한도는 30,000행, 150열, 90만 칸입니다. 분석 범위를 줄이세요."),
    );
  if (rows.some((r) => r.length !== head.length))
    throw Error(tx("결과표에 열 수가 다른 행이 있습니다."));
  // Internal transfer uses the original strings. Escaping for Excel applies
  // only at the external CSV boundary.
  const raw = [head, ...rows].map((r) => r.map(quote).join(",")).join("\r\n");
  if (raw.length > 8_000_000)
    throw Error(tx("원자료가 800만 자를 넘습니다. 분석 범위를 줄이세요."));
  const d = dataset(raw, true, ",");
  if (d.src.length !== rows.length)
    throw Error(tx("완전히 비어 있는 행을 확인하세요."));
  const link: Provenance = {
    id: source.id,
    title: source.title,
    tool,
    tab,
    table: title,
    created: stamp(),
    detail,
  };
  const p = make(
    (source.title.slice(0, 48) + " / " + title).slice(0, 89),
    "statistics",
  );
  p.data = {
    "statistics.raw": raw,
    "statistics.header": true,
    "statistics.delimiter": ",",
    "statistics.source": link,
  };
  p.tabs.statistics = "data";
  return p;
}
export function provenance(data: Bag) {
  const l = data["statistics.source"];
  if (
    !bag(l) ||
    !["id", "title", "tool", "tab", "created", "table", "detail"].every(
      (k) => typeof l[k] === "string",
    )
  )
    return undefined;
  return l as Provenance;
}
