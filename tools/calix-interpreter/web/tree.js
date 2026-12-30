import { trn } from "./language-ui.js";
import { el, glyph, row, button } from "./ui.js";
import { labels } from "./syntax.js";
import { canvasBytes, saveNew, stem } from "./files.js";

const groupColor = {
  NP: "blue",
  SBJ: "blue",
  TOP: "blue",
  N: "blue",
  PRON: "blue",
  VP: "purple",
  V: "purple",
  PRED: "purple",
  AUX: "purple",
  PP: "cyan",
  ADV: "cyan",
  ADVP: "cyan",
  P: "cyan",
  MOD: "cyan",
  AP: "cyan",
  OBJ: "orange",
};
const palette = {
  blue: ["#1e58a0", "#e6f1ff"],
  purple: ["#7345a5", "#f3eafa"],
  cyan: ["#146958", "#e0f4ef"],
  orange: ["#944c19", "#fdf0de"],
  base: ["#33465f", "#eef1f8"],
};
const rect = (x, y, w, h, r = 9) => ({ x: x - w / 2, y, width: w, height: h, rx: r });
const svg = (tag, attrs = {}, text) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text) node.textContent = text;
  return node;
};
// Brackets use the complete tree, independent of folding or screen size.
export function bracketTree(root) {
  const node = (item) => {
    if (item.word !== undefined) {
      const word = item.word.replace(/[\\[\]]/g, (letter) => "\\" + letter);
      return item.label === "W" ? word : "[" + item.label + " " + word + "]";
    }
    return "[" + item.label + " " + item.children.map(node).join(" ") + "]";
  };
  return node(root);
}
export function treeLayout(tree, collapsed, measure, korean = false) {
  const nodes = [],
    edges = [];
  const phonetic = tree.lang === "ja" || tree.lang === "zh";
  function plan(item, level) {
    const summary = collapsed.has(item);
    const text =
      tree.surface?.(item.from, item.to) ??
      tree.tokens
        .slice(item.from, item.to)
        .join(phonetic ? "" : " ")
        .replace(/\s+([.!?:,;。，、])/gu, "$1");
    const value = item.word || (summary ? text : "");
    const kids =
      summary || !item.children ? [] : item.children.map((child) => plan(child, level + 1));
    const visible = value.length > 40 ? value.slice(0, 37) + "…" : value;
    const inner = kids.reduce((sum, v) => sum + v.width, 0);
    const tag = item.label === "W" ? "" : korean ? labels[item.label] : item.label;
    const header = tag + (summary ? "  +" : "");
    const tagWidth = Math.max(measure(header) + 22, 42);
    const width = Math.max(inner, tagWidth + 12, measure(visible) + 22);
    return { item, summary, kids, text, width, tagWidth, visible, header, level };
  }
  const layout = plan(tree.root, 0);
  let height = 0;
  function place(node, left) {
    const x = left + node.width / 2,
      y = 18 + node.level * 73;
    const { tagWidth, visible, header, kids, item, summary } = node;
    const valueY = y + (header ? 48 : 19);
    const placed = {
      x,
      y,
      header,
      tagWidth,
      visible,
      valueY,
      item,
      summary,
      hasKids: !!item.children?.length,
      text: node.text,
      hue: groupColor[item.label] || "base",
    };
    nodes.push(placed);
    height = Math.max(height, (visible ? valueY : y + 26) + 26);
    let start = left + (node.width - kids.reduce((s, k) => s + k.width, 0)) / 2;
    for (const child of kids) {
      const next = place(child, start);
      start += child.width;
      edges.push({ x1: x, y1: y + 27, x2: next.x, y2: next.y });
    }
    return placed;
  }
  place(layout, 11);
  return { nodes, edges, width: layout.width + 22, height };
}
function diagram(ctx, tree, place, expanded) {
  const board = el("div", "syntax-board");
  const controls = el("div", "syntax-controls");
  const scale = el("span", "syntax-scale");
  const track = el("div", "tree-track");
  track.tabIndex = 0;
  track.setAttribute("aria-label", trn("수형도 스크롤"));
  const legend = el("p", "tree-legend");
  let zoom = expanded ? null : 0.88,
    model;
  const collapsed = new Set();
  let korean = false;
  const measure = el("canvas").getContext("2d");
  measure.font = "600 15px Calix, sans-serif";
  function resize() {
    const graph = track.firstChild;
    if (!graph || !model) return;
    const z = zoom ?? Math.max(0.55, Math.min(1.28, (track.clientWidth - 16) / model.width));
    graph.style.width = Math.ceil(model.width * z) + "px";
    graph.style.height = Math.ceil(model.height * z) + "px";
    scale.textContent = Math.round(z * 100) + "%";
  }
  const move = (delta) => {
    zoom = Math.max(
      0.38,
      Math.min(2.5, (zoom ?? (Number.parseFloat(scale.textContent) || 100) / 100) + delta),
    );
    resize();
  };
  const fit = button(
    trn("맞춤"),
    () => {
      zoom = null;
      resize();
    },
    "quiet",
  );
  controls.append(
    glyph("minus", trn("수형도 축소"), () => move(-0.12)),
    scale,
    glyph("add", trn("수형도 확대"), () => move(0.12)),
    fit,
  );
  if (!expanded) {
    controls.append(button(trn("크게 보기"), () => openTree(ctx, tree, place), "quiet", "expand"));
  } else {
    const toggle = button(
      trn("한글 표기"),
      () => {
        korean = !korean;
        toggle.setAttribute("aria-pressed", String(korean));
        draw();
      },
      "quiet",
    );
    toggle.setAttribute("aria-pressed", "false");
    controls.append(toggle);
    const copy = button(
      trn("괄호식 복사"),
      async () => {
        const value = bracketTree(tree.root);
        try {
          await navigator.clipboard.writeText(value);
          legend.textContent = trn("괄호식 복사 완료");
        } catch {
          legend.textContent = value;
        }
      },
      "quiet",
    );
    controls.append(copy);
    controls.append(
      button(
        trn("모두 펼치기"),
        () => {
          collapsed.clear();
          draw();
        },
        "quiet",
      ),
      button(trn("PNG 저장"), download, "quiet", "folder"),
    );
  }
  board.append(controls, track, legend);
  function draw() {
    model = treeLayout(tree, collapsed, (s) => measure.measureText(s).width, korean);
    const content = svg("svg", {
      viewBox: "0 0 " + model.width + " " + model.height,
      role: "group",
      "aria-label": trn("문장 구조"),
    });
    for (const edge of model.edges) content.append(svg("line", edge));
    const concepts = [...new Set(model.nodes.filter((n) => n.hasKids).map((n) => n.item.label))];
    const reset = () => {
      legend.textContent = expanded
        ? concepts
            .slice(0, 10)
            .map((k) => k + " " + labels[k])
            .join("    /    ")
        : trn("구를 선택해 하위 구조를 접거나 펼치세요.");
    };
    reset();
    for (const node of model.nodes) {
      const { x, y, header, tagWidth, visible, valueY, item, hue, hasKids, summary, text } = node;
      const desc = labels[item.label] + "   " + text;
      const group = svg("g", { class: "branch " + hue, "aria-label": desc });
      group.append(svg("title", {}, desc));
      if (header) {
        group.append(
          svg("rect", rect(x, y, tagWidth, 27)),
          svg("text", { x, y: y + 18, class: "tag" }, header),
        );
      }
      if (visible) group.append(svg("text", { x, y: valueY, class: "tree-word" }, visible));
      const focus = () => {
        legend.textContent =
          (item.label === "W" ? "" : item.label + " ") + labels[item.label] + "   /   " + text;
        for (const other of model.nodes)
          other.g?.classList.toggle(
            "subtree",
            other.item.from >= item.from && other.item.to <= item.to,
          );
      };
      const blur = () => {
        for (const other of model.nodes) other.g?.classList.remove("subtree");
        reset();
      };
      group.onpointerenter = focus;
      group.onpointerleave = blur;
      if (hasKids) {
        group.setAttribute("role", "button");
        group.setAttribute("tabindex", "0");
        group.setAttribute("aria-expanded", String(!summary));
        group.onfocus = focus;
        group.onblur = blur;
        const toggle = () => {
          if (summary) collapsed.delete(item);
          else collapsed.add(item);
          const scroll = track.scrollLeft;
          draw();
          const active = model.nodes.find((s) => s.item === item)?.g;
          if (active) {
            active.focus({ preventScroll: true });
            track.scrollLeft = scroll;
            active.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        };
        group.onclick = toggle;
        group.onkeydown = (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        };
      }
      node.g = group;
      content.append(group);
    }
    track.replaceChildren(content);
    resize();
  }
  async function download() {
    const ratio = Math.min(
      2,
      12500 / model.width,
      9000 / model.height,
      Math.sqrt(18000000 / model.width / model.height),
    );
    const canvas = el("canvas");
    canvas.width = Math.ceil(ratio * model.width);
    canvas.height = Math.ceil(ratio * model.height);
    const c = canvas.getContext("2d");
    c.scale(ratio, ratio);
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, model.width, model.height);
    c.lineWidth = 1.3;
    c.strokeStyle = "#9aacc8";
    c.textAlign = "center";
    for (const e of model.edges) {
      c.beginPath();
      c.moveTo(e.x1, e.y1);
      c.lineTo(e.x2, e.y2);
      c.stroke();
    }
    for (const node of model.nodes) {
      const { x, y, header, tagWidth, visible, valueY, hue } = node;
      const [ink, fill] = palette[hue];
      if (header) {
        c.fillStyle = fill;
        c.beginPath();
        c.roundRect(x - tagWidth / 2, y, tagWidth, 27, 9);
        c.fill();
        c.fillStyle = ink;
        c.font = "bold 13px Calix, sans-serif";
        c.fillText(header, x, y + 18);
      }
      if (visible) {
        c.fillStyle = "#1b2d4a";
        c.font = "600 15px Calix, sans-serif";
        c.fillText(visible, x, valueY);
      }
    }
    try {
      const done = await saveNew(trn("{0}-수형도.png", stem(ctx.info.name)), await canvasBytes(canvas));
      if (done) legend.textContent = trn("{0} 저장 완료", done);
    } catch {
      legend.textContent = trn("사본을 저장하지 못했습니다. 다른 위치를 선택하세요.");
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  draw();
  requestAnimationFrame(resize);
  if (expanded) {
    const watcher = new ResizeObserver(resize);
    watcher.observe(track);
    board.dispose = () => watcher.disconnect();
  }
  return board;
}
export function openTree(ctx, tree, place) {
  const dialog = el("dialog", "syntax-modal");
  const heading = row(
    el("h2", "", trn("통사론 수형도")),
    el("span", "notice", place + "    /    " + (tree.description ? trn("AI 분석") : trn("기본 분석 (추정)"))),
    glyph("x", trn("수형도 닫기"), () => dialog.close()),
  );
  const text = el("p", "example-head", tree.sentence);
  const chart = diagram(ctx, tree, place, true);
  dialog.append(heading, text, chart);
  if (tree.description) dialog.append(el("p", "tree-description", tree.description));
  dialog.onclose = () => {
    chart.dispose?.();
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
}
export function diagramPreview(ctx, tree, place) {
  const node = el("section", "tree-preview");
  node.append(diagram(ctx, tree, place, false));
  if (tree.description) node.append(el("p", "tree-description", tree.description));
  return node;
}
