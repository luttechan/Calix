import { scholarLocale, tx } from "../labels";
/** Convert exported files only. Never load or alter the producing app's storage. */
const split = "<br><br>";
const token: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#9;": "\t",
  "&#35;": "#",
  "<br>": "\n",
};
// One pass only. Literal markup in a quotation must stay plain text.
function plain(value: string) {
  if (value.replaceAll("<br>", "").includes("<"))
    throw Error(tx("Interpreter 단어장의 내보내기 형식을 확인하세요."));
  return value.replace(
    /&(?:amp|lt|gt|quot|#39|#9|#35);|<br>/g,
    (m) => token[m],
  );
}
export function vocabularyTable(body: string) {
  const lines = body
    .replace(/^\ufeff/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  if (lines[0] !== "#separator:tab" || lines[1] !== "#html:true")
    return undefined;
  const rows: string[][] = [];
  let uncertain = 0,
    skipped = 0;
  if (body.length > 12_000_000 || lines.length > 30003)
    throw Error(tx("단어장이 너무 큽니다. 문서별로 나누어 가져오세요."));
  for (const [i, line] of lines.slice(2).entries()) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    if (parts.length !== 2 || !parts[0])
      throw Error(tx("{0}행의 표제어와 내용을 확인하세요.", i + 3));
    const word = plain(parts[0]);
    const delimiter = parts[1].indexOf(split);
    const end = "<br><small>";
    if (delimiter < 0 || !parts[1].includes(end)) {
      if (parts[1].includes("<small>"))
        throw Error(tx("{0}행의 예문 구분을 확인하세요.", i + 3));
      skipped++;
      continue;
    }
    const meaning = plain(parts[1].slice(0, delimiter));
    let rest = parts[1].slice(delimiter + split.length),
      k = 0;
    while (rest) {
      const at = rest.indexOf(end);
      const cut = rest.indexOf("</small>", at + end.length);
      if (at < 0 || cut < 0)
        throw Error(tx("{0}행의 출처 구분을 확인하세요.", i + 3));
      const text = plain(rest.slice(0, at)),
        source = plain(rest.slice(at + end.length, cut));
      if (!k && rest.slice(0, at).includes(split)) uncertain++;
      k++;
      const title = source.split(" — ")[0] || word;
      if (text.trim())
        rows.push([word + " " + k, word, text, source, title, meaning]);
      else skipped++;
      if (rows.length > 5000)
        throw Error(tx("가져올 예문은 5,000개 이하여야 합니다."));
      rest = rest.slice(cut + "</small>".length);
      if (rest && !rest.startsWith(split))
        throw Error(tx("{0}행에 알 수 없는 형식이 있습니다.", i + 3));
      rest = rest.slice(split.length);
    }
  }
  if (!rows.length)
    throw Error(
      tx("출처가 표시된 예문이 없습니다. Interpreter에서 예문과 함께 내보내세요."),
    );
  const detail =
    tx("Calix Interpreter 단어장 / 예문 {0}개", rows.length.toLocaleString(scholarLocale())) +
    (skipped ? (" " + tx("/ 예문이 비어 있는 항목 {0}개 제외", skipped)) : "") +
    (uncertain
      ? (" " + tx("/ 첫 예문에 빈 줄이 있는 {0}개는 뜻과 예문 사이 경계를 확인하세요.", uncertain))
      : "");
  return {
    head: [tx("문서"), tx("표제어"), tx("예문"), tx("출처"), tx("원본 문서"), tx("뜻")],
    rows,
    mapping: { title: "0", group: "1", body: "2", source: "3" },
    detail,
  };
}
export function auroraTable(cols: string[], rows: string[][]) {
  const arxiv = cols.length === 13 && cols[5].trim().toLowerCase() === "arxiv";
  if (
    (cols.length !== 12 && !arxiv) ||
    cols[4].trim().toUpperCase() !== "DOI" ||
    !rows.length
  )
    return undefined;
  // Read earlier twelve-column exports as well as the newer arXiv column.
  if (
    !/^(?:논문|title|paper|論文|文献|论文|論文名|论文标题|paper title|Artikel|Artículo|Article|Artigo|Bài nghiên cứu|Статья|بحث)$/iu.test(
      cols[0].trim(),
    )
  )
    return undefined;
  const items = rows.map((row) => {
    const r = row.map((c) =>
      c.replace(/^'(?=[\s\u0000-\u001f]*[=+\-@＝＋－＠]|[\t\r\n])/, ""),
    );
    const source = [r[1], r[2], r[0], r[3], r[4] && "DOI " + r[4],
      arxiv && r[5]?.trim() ? "arXiv " + r[5] : ""]
      .map((t) => t.trim())
      .filter(Boolean)
      .join(", ");
    return [...r, source];
  });
  const index =
    (arxiv ? [11, 9, 7, 8, 12, 0] : [10, 8, 6, 7, 11, 0]).find((i) => items.some((r) => r[i].trim())) ?? 0;
  return {
    head: [...cols, tx("출처")],
    rows: items,
    mapping: { title: "0", group: "2", body: String(index), source: String(cols.length) },
    detail:
      tx("Calix Aurora 논문 목록 / 논문별로 분석할 열을 하나 선택하세요. 인용 구절과 메모는 구분됩니다."),
  };
}
