import { tx } from "../labels";
import {
  useState,
  useMemo,
  useRef,
  useEffect,
  useCallback,
  type KeyboardEvent as RKey,
  type ReactNode,
} from "react";
import {
  Plus,
  Undo2,
  Redo2,
  Download,
  Keyboard,
  ChartSpline,
  Table2,
  NotebookPen,
  Trash2,
  Image,
  FileCode,
  FileSpreadsheet,
  Pause,
  Import,
  Layers,
  SquareFunction,
  ArrowDownToLine,
} from "lucide-react";
import { copy, csv, saveVector, alertUser, report, readCSV, readText } from "../io";
import { useLab, useCell } from "../kit";
import { performanceMode } from "../../performanceMode";
import { relations, type PlotRow, type Knob } from "./relation";
import {
  newSheet,
  newRow,
  isSheet,
  maxRows,
  maxPairs,
  blank,
  emptyRow,
  withExample,
  homeBounds,
  usable,
  type Row,
  type Sheet,
  type GraphPrefs,
  type WindowBox,
  type Cell,
} from "./sheetData";
import {
  changed,
  insert,
  reorder,
  translateDot,
  animateValue,
  framePoints,
  series,
  unitTable,
  asSample,
  knobText,
} from "./editGraph";
import type { View } from "./geometry";
import { GraphView } from "./GraphView";
import GraphLine from "./GraphLine";
import GraphSettings, { MathPad } from "./GraphSettings";
import type { Pt } from "../math/numeric";

type Pop = "add" | "export" | "example" | "options" | "clear" | "";
type Run = { rowId: string; knob: Knob; start: number };
const examples = [
  ["sin", "파동과 계수"],
  ["tangent", "움직이는 접선"],
  ["region", "원과 부등식"],
  ["polar", "극좌표와 매개변수"],
  ["fit", "선형 회귀"],
  ["parts", "구간별 함수"],
];
const maxHistory = 80;
type History = { undo: Sheet[]; redo: Sheet[]; group: string; time: number };
function useBoard() {
  const initial = useMemo(newSheet, []);
  const [base, save] = useCell<Sheet>("board", initial, isSheet);
  const [running, run] = useState<Run[]>([]);
  const [now, tick] = useState(0);
  const history = useRef<History>({ undo: [], redo: [], group: "", time: 0 });
  const low = performanceMode() === "low";
  const sheet = useMemo<Sheet>(
    () =>
      !running.length
        ? base
        : {
            ...base,
            items: base.items.map((r) => {
              const a = running.find((v) => v.rowId === r.id);
              if (!a) return r;
              const value = animateValue(
                a.knob,
                (now - a.start) / 1000,
                r.slider.speed,
                r.slider.bounce,
              );
              return { ...r, text: knobText(a.knob, value) };
            }),
          },
    [now, running, base],
  );
  useEffect(() => {
    if (!running.length) return;
    let raf = 0,
      last = 0;
    const next = (ts: number) => {
      if (ts - last >= (low ? 65 : 28)) {
        last = ts;
        tick(ts);
      }
      raf = requestAnimationFrame(next);
    };
    raf = requestAnimationFrame(next);
    return () => cancelAnimationFrame(raf);
  }, [running, low]);
  const h = history.current;
  function commit(next: Sheet, group = "", continuePlaying = false) {
    if (!isSheet(next)) {
      alertUser(tx("입력 범위를 확인하세요."), true);
      return;
    }
    if (next === base) return;
    const t = performance.now();
    if (!group || h.group !== group || t - h.time > 780) {
      h.undo.push(base);
      if (h.undo.length > maxHistory) h.undo.shift();
    }
    h.redo.length = 0;
    h.group = group;
    h.time = t;
    if (!continuePlaying && running.length) run([]);
    save(next);
  }
  function back(redo: boolean) {
    const value = (redo ? h.redo : h.undo).pop();
    if (!value) return;
    (redo ? h.undo : h.redo).push(base);
    h.group = "";
    run([]);
    save(value);
  }
  function play(rowId: string, knob: Knob) {
    if (running.some((a) => a.rowId === rowId)) {
      commit(sheet, "play", true);
      run(running.filter((a) => a.rowId !== rowId));
    } else {
      const start = performance.now();
      tick(start);
      run([...running, { rowId, knob, start }]);
    }
  }
  return {
    base,
    sheet,
    commit,
    back,
    play,
    running,
    low,
    undo: h.undo.length,
    redo: h.redo.length,
  };
}

export default function GraphDesk() {
  const { project, dark } = useLab();
  const { base, sheet, commit, back, play, running, low, undo, redo } = useBoard();
  const p = sheet.prefs;
  const rows = useMemo(() => relations(sheet.items, p.degrees), [sheet.items, p.degrees]);
  const [current, pick] = useState(sheet.items[0].id);
  const active = sheet.items.some((r) => r.id === current) ? current : sheet.items[0].id;
  const selected = rows.find((r) => r.row.id === active)!;
  const [popup, show] = useState<Pop>("");
  const [panel, open] = useState({ id: "", name: "" });
  const [pad, togglePad] = useState(false);
  const [fold, setFold] = useState(false);
  const [zen, expand] = useState(false);
  const [view, adjust] = useState<View>({ w: 640, h: 480, box: homeBounds });
  const [over, dragTo] = useState("");
  const busy = useRef(false);
  const paper = useRef<SVGSVGElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const latest = useRef(base);
  latest.current = base;
  const n = sheet.items.findIndex((r) => r.id === active);
  const entry = (id: string) =>
    stack.current?.querySelector<HTMLElement>('[data-id="' + id + '"]');
  const field = (id: string) =>
    entry(id)?.querySelector<HTMLInputElement>(
      "input[data-equation],textarea[data-note],input[data-cell]",
    );
  const closeOptions = () => {
    show("");
    desk.current?.querySelector<HTMLButtonElement>("[data-graph-settings]")?.focus({ preventScroll: true });
  };
  const closePanels = () => {
    show("");
    open({ id: "", name: "" });
  };
  const focus = (id: string, pos?: number) => {
    pick(id);
    setFold(false);
    requestAnimationFrame(() => {
      const el = field(id);
      if (!el) return;
      el.focus({ preventScroll: true });
      if (pos !== undefined) el.setSelectionRange(pos, pos);
      el.scrollIntoView({ block: "nearest" });
    });
  };
  const select = (id: string) => {
    if (active !== id) {
      pick(id);
      open({ id: "", name: "" });
    }
  };
  const selectCurve = (id: string) => {
    select(id);
    entry(id)?.scrollIntoView({ block: "nearest" });
  };
  const toggle = (what: Pop) => show(popup === what ? "" : what);
  const onSize = useCallback((v: View) => adjust(v), []);
  const preferences = (v: Partial<GraphPrefs>, group?: string) => {
    commit({ ...base, prefs: { ...base.prefs, ...v } }, group, true);
  };
  const setBox = (bounds: WindowBox, equal = p.equal) => {
    if (!usable(bounds)) return;
    preferences({ bounds, equal }, "position");
  };
  const dragDot = (id: string, index: number, point: Pt) =>
    commit(translateDot(sheet, rows, id, index, point), "dot" + id);
  const push = (fresh: Row[], after = active, replaceEmpty = false) => {
    try {
      const slot = sheet.items.find((r) => r.id === after);
      const from =
        replaceEmpty && slot && blank(slot)
          ? { ...sheet, items: sheet.items.filter((r) => r !== slot) }
          : sheet;
      const next = insert(from, after, fresh);
      commit(next);
      closePanels();
      focus(fresh[0].id);
    } catch (e) {
      report(e);
    }
  };
  const add = (kind: Row["kind"], text = "", id = active, replace = false) => {
    const item = emptyRow(sheet, kind, text);
    if (replace && blank(selected.row)) item.color = selected.row.color;
    push([item], id, replace);
  };
  const remove = (id: string) => {
    const pos = sheet.items.findIndex((r) => r.id === id);
    const items = sheet.items.filter((r) => r.id !== id);
    if (!items.length) items.push(newRow());
    commit({ ...sheet, items });
    closePanels();
    focus(items[Math.max(0, pos - 1)].id);
  };
  const travel = (dir: boolean) => {
    if (running.length) commit(sheet, "play");
    else back(dir);
    closePanels();
  };
  const imported = project.data["graph.eq"];
  const previous = Array.isArray(imported)
    ? imported.filter(
        (e) => e && typeof e.raw === "string" && e.raw.trim() && e.raw.length <= 600,
      )
    : [];
  function restoreRows() {
    const cart = project.data["graph.cart"] as Record<string, string> | undefined;
    const list = previous.map((e, i) => ({
      ...newRow("expression", e.raw, i),
      visible: e.show !== false,
    }));
    for (const key of ["a", "b"]) {
      if (
        cart?.[key] &&
        typeof cart[key] === "string" &&
        cart[key].length < 500 &&
        !rows.some((l) => l.knob?.name === key)
      )
        list.push(newRow("expression", key + "=" + cart[key], list.length));
    }
    push(list, active, true);
  }
  function rowAction(r: PlotRow, pos: number, cmd: string) {
    const row = r.row,
      id = row.id;
    const edit = (items: Row[]) => commit({ ...sheet, items });
    if (cmd === "up" || cmd === "down")
      commit(reorder(sheet, id, pos + (cmd === "up" ? -1 : 1)));
    else if (cmd === "delete") remove(id);
    else if (cmd === "variables" && r.missing?.length) {
      const vars = r.missing.map((name, j) => newRow("expression", name + "=1", pos + j + 1));
      push(vars, id);
      pick(id);
      requestAnimationFrame(() => field(id)?.blur());
    } else if (cmd === "clone") {
      const fresh = emptyRow(sheet, row.kind);
      push([{ ...row, id: fresh.id, index: fresh.index, color: fresh.color }], id);
    } else if (cmd === "values")
      push([{ ...emptyRow(sheet, "table"), points: unitTable(row.text) }], id);
    else if (cmd === "fit") {
      try {
        setBox(framePoints(r.paths[0]?.dots || [], view));
      } catch (e) {
        report(e);
      }
    } else if (cmd === "regression") {
      try {
        add("expression", series(sheet, row), id);
      } catch (e) {
        report(e);
      }
    } else if (cmd === "csv")
      void csv("Calix-Table-" + row.index, [
        ["x_" + row.index, "y_" + row.index],
        ...row.points,
      ]).catch(report);
    else if (cmd.startsWith("paste")) {
      const input = cmd
        .slice(5)
        .trim()
        .split(/\r\n?|\n/)
        .filter((s) => s.trim());
      if (
        input.some((s) => s.length > 600) ||
        sheet.items.length + input.length - 1 > maxRows
      ) {
        report(Error(tx("최대 64개, 수식당 600자")));
        return;
      }
      const el = field(id);
      const first = row.text.slice(0, el?.selectionStart ?? 0) + input[0];
      const rest = row.text.slice(el?.selectionEnd ?? row.text.length);
      const others = input.slice(1).map((text, i) => newRow("expression", text, pos + 1 + i));
      if (!others.length) return;
      others[others.length - 1].text += rest;
      if (first.length > 600 || others.at(-1)!.text.length > 600) {
        report(Error(tx("수식당 최대 600자")));
        return;
      }
      const items = sheet.items.slice();
      items.splice(pos, 1, { ...row, text: first }, ...others);
      edit(items);
      focus(others[others.length - 1].id);
    }
  }

  function insertText(key: string, id = active) {
    const row = sheet.items.find((v) => v.id === id);
    if (!row) return;
    if (key === "enter") return add("expression", "", id);
    const el = field(id);
    if (row.kind !== "expression" || !el) {
      if (key === "back") return;
      add("expression", key.replace("□", ""), id);
      return;
    }
    const a = el.selectionStart ?? row.text.length,
      b = el.selectionEnd ?? a;
    const pair = a === b && ["()", "{}", "[]"].includes(row.text.slice(a - 1, a + 1));
    const { text, pos } =
      key === "back"
        ? asSample(row.text, a === b ? [Math.max(0, a - 1), pair ? b + 1 : b] : [a, b], "")
        : asSample(row.text, [a, b], key);
    if (text.length > 600) {
      report(Error(tx("수식당 최대 600자")));
      return;
    }
    commit(changed(sheet, id, { text }), "text" + id);
    focus(id, pos);
  }
  function inputKey(e: RKey<HTMLInputElement>, row: Row, pos: number) {
    if (e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.currentTarget;
    const a = el.selectionStart ?? 0,
      b = el.selectionEnd ?? 0;
    if (e.key === "Enter") add("expression", "", row.id);
    else if (e.key === "ArrowUp" && pos > 0) focus(sheet.items[pos - 1].id);
    else if (e.key === "ArrowDown")
      pos === sheet.items.length - 1
        ? add("expression", "", row.id)
        : focus(sheet.items[pos + 1].id);
    else if (e.key === "Backspace" && !row.text && sheet.items.length > 1) remove(row.id);
    else if (
      e.key === "Backspace" &&
      a === b &&
      ["()", "{}", "[]"].includes(row.text.slice(a - 1, a + 1))
    )
      insertText("back", row.id);
    else if (e.key === "(" || e.key === "{")
      insertText(e.key + "□" + (e.key === "(" ? ")" : "}"), row.id);
    else if ((e.key === ")" || e.key === "}") && a === b && row.text[a] === e.key)
      el.setSelectionRange(a + 1, a + 1);
    else if (e.key === "Escape") {
      closePanels();
      el.blur();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  function hotkey(e: RKey<HTMLDivElement>) {
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (ctrl && k === "z" && !e.altKey) travel(e.shiftKey);
    else if (ctrl && k === "y" && !e.altKey) travel(true);
    else if (ctrl && e.altKey && k === "t") add("table");
    else if (ctrl && e.altKey && k === "x") add("expression");
    else if (ctrl && e.altKey && k === "o") add("note");
    else if (k === "escape") {
      if (popup === "options") closeOptions();
      else if (popup || panel.name) closePanels();
      else if (pad) togglePad(false);
      else if (zen) expand(false);
      else if (fold) setFold(false);
      else return;
    } else if (!ctrl && e.altKey && k === "k") {
      setFold(false);
      togglePad(!pad);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const q = e.composedPath();
      if (
        q.includes(desk.current!) &&
        !q.some(
          (x) =>
            x instanceof Element &&
            (x.classList.contains("gd-pop") ||
              x.classList.contains("gd-pop-trigger") ||
              x.closest("[data-graph-settings]")),
        )
      )
        show("");
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, []);
  async function readTable(f: File) {
    try {
      const pairs = readCSV(await readText(f, 2), undefined, maxPairs + 1);
      if (pairs[0].length !== 2 || pairs.some((d) => d.some((x) => x.length > 100)))
        throw Error(tx("두 열, 칸당 최대 100자"));
      if (/^x(_?\d+)?$/i.test(pairs[0][0].trim()) && /^y(_?\d+)?$/i.test(pairs[0][1].trim()))
        pairs.shift();
      if (pairs.length > maxPairs || !pairs.length) throw Error(tx("표당 1~1,000행"));
      if (!desk.current || latest.current !== base)
        throw Error(tx("변경된 수식을 저장한 후 파일을 다시 선택하세요."));
      push([{ ...emptyRow(sheet, "table"), points: pairs as Cell[] }], active, true);
    } catch (error) {
      report(error);
    }
  }
  async function exportImage(type: "svg" | "png") {
    show("");
    if (running.length) commit(sheet, "play");
    const deadline = performance.now() + 5000;
    do {
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      const el = paper.current;
      if (!el) return;
      if (!busy.current && el.dataset.plotReady === "error") throw Error(tx("그래프 계산 오류"));
      if (!busy.current && el.dataset.plotReady === "yes" && !el.querySelector("g[transform]")) {
        await saveVector(el, "Calix-Graph", type);
        return;
      }
    } while (performance.now() < deadline);
    throw Error(tx("그래프를 계산 중입니다. 잠시 후 다시 시도하세요."));
  }
  const tool = (
    title: string,
    icon: ReactNode,
    click: () => void,
    disabled = false,
    pop?: Pop,
    children?: ReactNode,
  ) => (
    <button
      type="button"
      aria-label={title}
      title={title}
      onClick={click}
      disabled={disabled}
      className={pop ? "gd-pop-trigger" : undefined}
      aria-expanded={pop ? popup === pop : undefined}
    >
      {icon}
      {children}
    </button>
  );
  const name = {
    add: tx("항목 추가"),
    example: tx("예제"),
    export: tx("내보내기"),
    clear: tx("전체 지우기"),
    options: tx("그래프 설정"),
    "": "",
  }[popup];
  const addRow = (mode: Row["kind"]) => add(mode, "", active, mode !== "expression");
  return (
    <div className="graph-desk" data-zen={zen} data-fold={fold} ref={desk} onKeyDown={hotkey}>
      {!fold && (
        <div className="gd-drawer">
          <div className="gd-tools">
            {tool(
              tx("항목 추가"),
              <Plus />,
              () => toggle("add"),
              sheet.items.length >= maxRows,
              "add",
              <span>{tx("추가")}</span>,
            )}
            {tool(tx("실행 취소"), <Undo2 />, () => travel(false), !undo && !running.length)}
            {tool(tx("다시 실행"), <Redo2 />, () => travel(true), !redo)}
            <div className="gd-space" />
            {tool(
              tx("예제"),
              <Layers />,
              () => toggle("example"),
              false,
              "example",
              <span>{tx("예제")}</span>,
            )}
            {tool(tx("내보내기"), <Download />, () => toggle("export"), false, "export")}
            {popup && popup !== "options" && (
              <div
                className="gd-pop gd-actions"
                key={popup}
                role="group"
                data-menu={popup}
                aria-label={name}
              >
                {popup === "add" && (
                  <>
                    <button onClick={() => addRow("expression")}>
                      <SquareFunction />
                      {tx("수식")}<kbd>↵</kbd>
                    </button>
                    <button onClick={() => addRow("table")}>
                      <Table2 />{tx("표")}
                    </button>
                    <button onClick={() => addRow("note")}>
                      <NotebookPen />
                      {tx("메모")}
                    </button>
                    <button
                      onClick={() => {
                        show("");
                        file.current?.click();
                      }}
                    >
                      <FileSpreadsheet />
                      {tx("CSV 불러오기")}
                    </button>
                    {!!previous.length && (
                      <button onClick={restoreRows}>
                        <Import />
                        {tx("함수 비교에서 가져오기")}
                      </button>
                    )}
                    <button onClick={() => show("clear")}>
                      <Trash2 />
                      {tx("전체 지우기")}
                    </button>
                  </>
                )}
                {popup === "clear" && (
                  <>
                    <strong>{tx("모든 항목을 지울까요?")}</strong>
                    <small>{tx("‘실행 취소’로 복원할 수 있습니다.")}</small>
                    <div className="gd-between">
                      <button onClick={() => show("")}>{tx("취소")}</button>
                      <button
                        className="gd-delete"
                        onClick={() => {
                          const fresh = newSheet();
                          commit(fresh);
                          closePanels();
                          focus(fresh.items[0].id);
                        }}
                      >
                        {tx("전체 지우기")}
                      </button>
                    </div>
                  </>
                )}
                {popup === "example" &&
                  examples.map(([value, label]) => (
                    <button
                      key={value}
                      onClick={() => {
                        const demo = withExample(value);
                        commit(demo);
                        closePanels();
                        pick(demo.items[0].id);
                        stack.current?.scrollTo(0, 0);
                      }}
                    >
                      <ChartSpline />
                      {tx(label)}
                    </button>
                  ))}
                {popup === "export" && (
                  <>
                    <button onClick={() => void exportImage("png").catch(report)}>
                      <Image />
                      PNG
                    </button>
                    <button onClick={() => void exportImage("svg").catch(report)}>
                      <FileCode />
                      SVG
                    </button>
                    <button
                      onClick={() => {
                        show("");
                        void copy(
                          sheet.items
                            .filter((r) => r.kind === "expression" && r.text.trim())
                            .map((r) => r.text)
                            .join("\n"),
                        ).catch(report);
                      }}
                    >
                      <ArrowDownToLine />
                      {tx("수식 복사")}
                    </button>
                  </>
                )}
              </div>
            )}
            <input
              type="file"
              ref={file}
              accept=".csv,.tsv,.txt"
              hidden
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (f) void readTable(f);
              }}
            />
          </div>
          <div
            className="gd-rows"
            aria-label={tx("수식 목록")}
            ref={stack}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("application/x-calix-row")) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              dragTo((e.target as Element).closest<HTMLElement>(".gd-line")?.dataset.id || "");
            }}
            onDrop={(e) => {
              const id = e.dataTransfer.getData("application/x-calix-row");
              if (!id) return;
              e.preventDefault();
              const to = rows.findIndex((r) => r.row.id === over);
              dragTo("");
              commit(reorder(sheet, id, to));
            }}
            onDragEnd={() => dragTo("")}
          >
            {rows.map((r, i) => (
              <div className="gd-slot" key={r.row.id} data-targeted={r.row.id === over}>
                <GraphLine
                  item={r}
                  n={i}
                  count={rows.length}
                  active={r.row.id === active}
                  dark={dark}
                  playing={running.some((a) => a.rowId === r.row.id)}
                  select={() => select(r.row.id)}
                  expanded={panel.id === r.row.id ? panel.name : ""}
                  expand={(name) => {
                    open({ id: r.row.id, name });
                    show("");
                  }}
                  edit={(partial, key) =>
                    commit(changed(sheet, r.row.id, partial), key ? key + r.row.id : "")
                  }
                  inputKey={(e) => inputKey(e, r.row, i)}
                  play={() => r.knob && play(r.row.id, r.knob)}
                  action={(cmd) => rowAction(r, i, cmd)}
                />
              </div>
            ))}
            <button
              className="gd-new"
              disabled={rows.length >= maxRows}
              aria-label={tx("마지막에 수식 추가")}
              onClick={() => add("expression", "", "")}
            >
              <Plus />
              {tx("수식")}
            </button>
          </div>
          {pad && <MathPad close={() => togglePad(false)} press={(key) => insertText(key)} />}
          <div className="gd-bottom">
            <button
              aria-pressed={pad}
              title={tx("수학 자판  Alt K")}
              aria-label={tx("수학 자판")}
              onClick={() => {
                togglePad(!pad);
                if (!pad && selected.row.kind === "expression") focus(active);
              }}
            >
              <Keyboard />
            </button>
            <button title={tx("표 추가")} aria-label={tx("표 추가")} onClick={() => addRow("table")}>
              <Table2 />
            </button>
            <div className="gd-space" />
            {!!running.length && (
              <button aria-label={tx("모두 일시정지")} onClick={() => commit(sheet, "play")}>
                <Pause />
                {running.length}
              </button>
            )}
            <button
              title={tx("각도 단위 전환")}
              aria-label={tx("각도 단위 전환")}
              onClick={() => preferences({ degrees: !p.degrees })}
            >
              {p.degrees ? "DEG" : "RAD"}
            </button>
          </div>
        </div>
      )}
      <GraphView
        paper={paper}
        sheet={sheet}
        active={active}
        rows={rows}
        dark={dark}
        low={low}
        pick={selectCurve}
        setBox={setBox}
        move={dragDot}
        onSize={onSize}
        busy={busy}
        togglePrefs={() => toggle("options")}
        prefsOpen={popup === "options"}
        folded={fold}
        fold={() => {
          setFold(!fold);
          show("");
        }}
        zen={zen}
        expand={() => expand(!zen)}
      />
      {popup === "options" && (
        <GraphSettings box={view.box} p={p} close={closeOptions} update={preferences} />
      )}
    </div>
  );
}
