import { tx } from "../labels";
import { syntax, type SyntaxNode } from "./syntax.js";
export type Branch = { label: string; children: Branch[]; word?: string };
export function surface(t: Branch): string {
  return t.word !== undefined ? t.word : t.children.map(surface).join(" ");
}
export const compareWords = (a: string, b: string) => {
  const bare = (s: string) => s.normalize("NFC").replace(/[\p{P}\s]/gu, "");
  return bare(a) === bare(b);
};
export function draft(text: string) {
  const tree = syntax(text, null);
  function copy(t: SyntaxNode): Branch {
    return t.word !== undefined
      ? { label: t.label, word: t.word, children: [] }
      : { label: t.label, children: t.children.map(copy) };
  }
  return serialize(copy(tree.root));
}
function quote(s: string) {
  return /[()\s"\\]/.test(s) ? JSON.stringify(s) : s;
}
export function serialize(t: Branch, depth = 0): string {
  return (
    "(" +
    quote(t.label) +
    " " +
    (t.word !== undefined
      ? quote(t.word)
      : t.children
          .map((n) => serialize(n, depth + 1))
          .join("\n" + "  ".repeat(depth + 1))) +
    ")"
  );
}
export function parseTree(s: string) {
  if (s.length > 30000)
    throw Error(tx("수형도당 최대 3만 자입니다."));
  const re = /\s+|[()]|"(?:[^"\\]|\\.)*"|[^\s()"]+/gy,
    ts: string[] = [];
  let pos = 0;
  while (pos < s.length) {
    re.lastIndex = pos;
    const a = re.exec(s);
    if (!a) throw Error(tx("따옴표를 확인하세요. {0}번째 문자", pos + 1));
    pos = re.lastIndex;
    if (a[0].trim()) ts.push(a[0]);
  }
  let i = 0,
    nodes = 0,
    leaves = 0;
  const read = () => {
    const token = ts[i++];
    if (!token || token === "(" || token === ")")
      throw Error(tx("{0}번째 토큰에 범주명 또는 단어가 필요합니다.", i));
    let name = token;
    if (token[0] === '"')
      try {
        name = JSON.parse(token);
      } catch {
        throw Error(tx("인용 기호를 확인하세요."));
      }
    if (!name.trim() || name.length > 140 || /[\u0000-\u001F]/.test(name))
      throw Error(tx("범주명과 단어는 줄바꿈 없이 140자 이내입니다."));
    return name;
  };
  function readNode(depth: number): Branch {
    if (depth > 45 || ++nodes > 900)
      throw Error(tx("긴 문장은 나누어 분석하세요."));
    if (ts[i++] !== "(")
      throw Error(tx("시작 괄호가 필요합니다. {0}번째 토큰", i));
    const label = read(),
      children: Branch[] = [];
    let word: string | undefined;
    if (ts[i] === "(") {
      while (ts[i] === "(") children.push(readNode(depth + 1));
    } else {
      word = read();
      if (++leaves > 220) throw Error(tx("말단 노드는 220개까지 표시합니다."));
    }
    if (ts[i++] !== ")")
      throw Error(
        tx("닫는 괄호가 필요합니다. {0}번째 토큰. 띄어쓴 단어는 큰따옴표로 묶으세요.", i),
      );
    return { label, children, word };
  }
  const tree = readNode(0);
  if (i !== ts.length) throw Error(tx("최상위 마디는 하나여야 합니다."));
  return tree;
}
export function changeTree(
  t: Branch,
  path: number[],
  label: string,
  word?: string,
): Branch {
  if (!path.length)
    return { ...t, label, word: t.word === undefined ? undefined : word };
  return {
    ...t,
    children: t.children.map((c, i) =>
      i === path[0] ? changeTree(c, path.slice(1), label, word) : c,
    ),
  };
}
export function forest(t: Branch) {
  const escape = (s: string) =>
    s.replace(/[\\{}#$%&_~^]/g, (k) =>
      k === "\\"
        ? "\\textbackslash{}"
        : k === "^"
          ? "\\textasciicircum{}"
          : k === "~"
            ? "\\textasciitilde{}"
            : "\\" + k,
    );
  const row = (n: Branch): string =>
    "[{" +
    escape(n.label) +
    "} " +
    (n.word !== undefined
      ? "[{" + escape(n.word) + "}]"
      : n.children.map(row).join(" ")) +
    "]";
  return (
    "\\begin{forest}\nfor tree={align=center}\n" + row(t) + "\n\\end{forest}"
  );
}
export function widthFor(s: string) {
  return [...s].reduce(
    (w, a) =>
      w +
      (/\p{M}/u.test(a)
        ? 0
        : /[^\x00-\x7F]/u.test(a)
          ? 16
          : /[WwMm]/.test(a)
            ? 14
            : 9.5),
    0,
  );
}
export function treeLayout(t: Branch, align = true) {
  type Node = {
    n: Branch;
    path: number[];
    x: number;
    y: number;
    w: number;
    wordY: number;
  };
  const nodes: Node[] = [],
    links: [number, number, number, number][] = [];
  let maxDepth = 0;
  function measure(n: Branch, depth: number): Measured {
    maxDepth = Math.max(maxDepth, depth);
    const width = Math.max(
      66,
      widthFor(n.label) + 40,
      widthFor(n.word || "") + 30,
    );
    return {
      width,
      children: n.children.map((c) => measure(c, depth + 1)),
    } as Measured;
  }
  type Measured = { width: number; children: Measured[]; full?: number };
  const m = measure(t, 0);
  function breadth(q: Measured): number {
    return (q.full = Math.max(
      q.width,
      q.children.reduce((u, c) => u + breadth(c), 0),
    ));
  }
  const width = breadth(m) + 36,
    height = 55 * maxDepth + 115;
  function place(
    n: Branch,
    q: Measured,
    left: number,
    depth: number,
    path: number[],
  ) {
    const x = left + q.full! / 2,
      y = 31 + 55 * depth;
    nodes.push({
      n,
      path,
      x,
      y,
      w: q.width - 14,
      wordY: 55 * (align ? maxDepth : depth) + 80,
    });
    let offset =
      left + (q.full! - q.children.reduce((r, c) => r + c.full!, 0)) / 2;
    q.children.forEach((child, i) => {
      links.push([x, y + 14, offset + child.full! / 2, y + 40]);
      place(n.children[i], child, offset, depth + 1, [...path, i]);
      offset += child.full!;
    });
  }
  place(t, m, 18, 0, []);
  return { width, height, nodes, links, maxDepth };
}
