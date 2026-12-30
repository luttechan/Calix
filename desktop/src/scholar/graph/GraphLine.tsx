import { tx, txSuffix } from "../labels";
import { useState, type KeyboardEvent as RKey, type CSSProperties } from "react";
import {
  Check,
  Pause,
  Play,
  X,
  ChevronDown,
  ChevronUp,
  Copy,
  Trash2,
  GripVertical,
  Ellipsis,
  Table2,
  Spline,
  Crosshair,
  ChartNoAxesCombined,
  ChevronRight,
  Plus,
  EyeOff,
  Settings2,
  ChartSpline,
} from "lucide-react";
import { TeX } from "../kit";
import { report } from "../io";
import { type Row, type Cell, type Slider, maxPairs, cellsOf, themes } from "./sheetData";
import { type PlotRow, type Knob } from "./relation";
import { knobText, unitTable } from "./editGraph";
import { ink } from "./GraphView";
type Props = {
  item: PlotRow;
  n: number;
  count: number;
  dark: boolean;
  active: boolean;
  expanded: string;
  playing: boolean;
  select: () => void;
  expand: (panel: string) => void;
  edit: (patch: Partial<Row>, group?: string) => void;
  action: (cmd: string) => void;
  play: () => void;
  inputKey: (e: RKey<HTMLInputElement>) => void;
};
function Segment({
  list,
  value,
  onChange,
  label,
}: {
  list: readonly (readonly [string, string])[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="gd-seg" role="group" aria-label={label}>
      {list.map(([id, text]) => (
        <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}
export { Segment };
function Limits({ row, edit, polar }: { row: Row; edit: Props["edit"]; polar: boolean }) {
  return (
    <div className="gd-limits">
      <input
        aria-label={tx("매개변수 시작")}
        maxLength={42}
        placeholder="0"
        value={row.start}
        onChange={(e) => edit({ start: e.target.value }, "left")}
      />
      <span>≤ {polar ? "θ" : "t"} ≤</span>
      <input
        aria-label={tx("매개변수 끝")}
        maxLength={42}
        placeholder={tx("자동")}
        value={row.end}
        onChange={(e) => edit({ end: e.target.value }, "right")}
      />
    </div>
  );
}
function SliderLine({ knob, props }: { knob: Knob; props: Props }) {
  const { item, edit, play, playing, expanded, expand } = props;
  const { row } = item;
  const { scale, name, value, warning } = knob;
  const slider = row.slider;
  const update = (patch: Partial<Slider>) => edit({ slider: { ...slider, ...patch } }, "setup");
  const config = expanded === "slider";
  return (
    <>
      <div className="gd-slider">
        <button
          disabled={!scale}
          className="gd-play"
          aria-label={name + (playing ? (" " + tx("일시정지")) : (" " + tx("재생")))}
          onClick={play}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <input
          aria-label={tx("{0} 슬라이더", name)}
          type="range"
          disabled={!scale}
          min={scale?.min ?? -10}
          max={scale?.max ?? 10}
          step={scale?.step || "any"}
          value={value}
          onChange={(e) => edit({ text: knobText(knob, +e.target.value) }, "slider")}
        />
        <button
          aria-label={tx("{0} 슬라이더 설정", name)}
          title={tx("범위와 속도")}
          onClick={() => expand(config ? "" : "slider")}
          aria-expanded={config}
        >
          <Settings2 />
        </button>
      </div>
      {warning && <small className="gd-error">{warning}</small>}
      {config && (
        <div className="gd-parameters">
          {(["min", "max", "step"] as const).map((id, i) => (
            <label key={id}>
              {[tx("최솟값"), tx("최댓값"), tx("간격")][i]}
              <input
                aria-label={name + " " + [tx("최솟값"), tx("최댓값"), tx("간격")][i]}
                maxLength={42}
                value={slider[id]}
                placeholder={tx("자동")}
                onChange={(e) => update({ [id]: e.target.value })}
              />
            </label>
          ))}
          <div className="gd-between">
            <select
              aria-label={tx("재생 속도")}
              value={slider.speed}
              onChange={(e) => update({ speed: +e.target.value })}
            >
              {[0.125, 0.25, 0.5, 1, 2, 4, 8].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
            <Segment
              list={[
                ["yes", tx("왕복")],
                ["no", tx("반복")],
              ]}
              label={tx("재생 방식")}
              value={slider.bounce ? "yes" : "no"}
              onChange={(v) => update({ bounce: v === "yes" })}
            />
          </div>
        </div>
      )}
    </>
  );
}
function PointTable({ props }: { props: Props }) {
  const { item, edit, action } = props;
  const { row, badCells } = item;
  const [open, show] = useState(true);
  const { index, points } = row;
  const update = (i: number, j: number, value: string) => {
    const pairs = points.slice();
    const pair: Cell = pairs[i] ? [...pairs[i]] : ["", ""];
    pair[j] = value;
    pairs[i] = pair;
    edit({ points: pairs }, "cell" + i + "-" + j);
  };
  const count = points.filter(([x, y]) => x.trim() && y.trim()).length;
  return (
    <div className="gd-table-wrap">
      <button className="gd-table-title" aria-expanded={open} onClick={() => show(!open)}>
        <Table2 /> {tx("표")} {index}
        <small>{count}{txSuffix("쌍")}</small>
        {open ? <ChevronDown /> : <ChevronRight />}
      </button>
      {open && (
        <>
          <div className="gd-pairs">
            <div className="gd-pair gd-head">
              <span />
              <span>
                x<sub>{index}</sub>
              </span>
              <span>
                y<sub>{index}</sub>
              </span>
              <span />
            </div>
            {points.map((pair, i) => (
              <div key={i} className="gd-pair">
                <span>{i + 1}</span>
                {pair.map((cell, j) => {
                  const invalid = badCells?.includes(i + (j ? "y" : "x"));
                  return (
                    <input
                      key={j}
                      data-cell={i * 2 + j}
                      aria-label={tx("{0}_{1} {2}행", j ? "y" : "x", index, i + 1)}
                      spellCheck={false}
                      value={cell}
                      maxLength={100}
                      aria-invalid={invalid || undefined}
                      onChange={(e) => update(i, j, e.target.value)}
                      onPaste={(e) => {
                        const raw = e.clipboardData.getData("text/plain");
                        if (!/[\t,\r\n]/.test(raw)) return;
                        e.preventDefault();
                        try {
                          const block = cellsOf(raw);
                          if (block.length + i > maxPairs) throw Error(tx("표당 최대 1,000행"));
                          const two = raw
                            .split(/\r?\n/)
                            .some(
                              (s) => s.includes("\t") || s.includes(",") || /\S\s+\S/.test(s),
                            );
                          if (two && j) throw Error(tx("두 열은 x 열에서 붙여넣으세요."));
                          const pairs = points.slice();
                          block.forEach((v, k) => {
                            const entry: Cell = pairs[i + k] ? [...pairs[i + k]] : ["", ""];
                            if (two) pairs[i + k] = v;
                            else {
                              entry[j] = v[0];
                              pairs[i + k] = entry;
                            }
                          });
                          edit({ points: pairs });
                        } catch (error) {
                          report(error);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing) return;
                        const forward = e.key === "Enter" || e.key === "ArrowDown",
                          back = e.key === "ArrowUp";
                        if (!forward && !back) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const pos = i + (forward ? 1 : -1),
                          box = e.currentTarget.closest(".gd-pairs")!;
                        if (pos < 0 || pos >= maxPairs) return;
                        if (pos === points.length) edit({ points: points.concat([["", ""]]) });
                        requestAnimationFrame(() =>
                          box
                            .querySelector<HTMLInputElement>(
                              '[data-cell="' + (2 * pos + j) + '"]',
                            )
                            ?.select(),
                        );
                      }}
                    />
                  );
                })}
                <button
                  title={tx("행 삭제")}
                  aria-label={tx("{0}행 삭제", i + 1)}
                  onClick={() =>
                    edit({
                      points:
                        points.length === 1 ? [["", ""]] : points.filter((_, k) => i !== k),
                    })
                  }
                >
                  <X />
                </button>
              </div>
            ))}
          </div>
          <div className="gd-table-tools">
            <button
              aria-label={tx("행 추가")}
              title={tx("행 추가")}
              disabled={points.length >= maxPairs}
              onClick={(e) => {
                const parent = e.currentTarget.closest(".gd-table-wrap");
                edit({ points: [...points, ["", ""]] });
                requestAnimationFrame(() =>
                  parent
                    ?.querySelector<HTMLInputElement>('[data-cell="' + 2 * points.length + '"]')
                    ?.focus(),
                );
              }}
            >
              <Plus />
            </button>
            <button
              title={tx("점 잇기")}
              aria-label={tx("점 잇기")}
              aria-pressed={row.link}
              onClick={() => edit({ link: !row.link })}
            >
              <Spline />
            </button>
            <button
              title={tx("범위 맞춤")}
              aria-label={tx("범위 맞춤")}
              disabled={count < 1}
              onClick={() => action("fit")}
            >
              <Crosshair />
            </button>
            <button disabled={count < 2} onClick={() => action("regression")}>
              <ChartNoAxesCombined />
              {tx("선형 회귀")}
            </button>
          </div>
          {!!badCells?.length && (
            <small className="gd-error">{tx("좌표 오류")} {badCells.length}{txSuffix("칸")}</small>
          )}
        </>
      )}
    </div>
  );
}
function StylePanel({ props }: { props: Props }) {
  const {
    item: { row },
    edit,
    dark,
    n,
    count,
    action,
  } = props;
  const isNote = row.kind === "note";
  return (
    <div className="gd-style">
      {!isNote && (
        <>
          <div className="gd-palette" role="group" aria-label={tx("그래프 색상")}>
            {themes.map((_, i) => (
              <button
                key={i}
                style={{ background: ink(i, dark) }}
                aria-label={
                  [tx("빨강"), tx("파랑"), tx("녹색"), tx("보라"), tx("주황"), tx("무채색"), tx("분홍"), tx("청록")][i]
                }
                aria-pressed={row.color === i}
                onClick={() => edit({ color: i })}
              >
                {row.color === i && <Check style={{ color: dark ? "#112033" : "white" }} />}
              </button>
            ))}
          </div>
          <Segment
            label={tx("선 모양")}
            list={[
              ["solid", tx("실선")],
              ["dash", tx("파선")],
              ["dot", tx("점선")],
            ]}
            value={row.dash}
            onChange={(v) => edit({ dash: v as Row["dash"] })}
          />
          <label>
            {tx("굵기")}
            <input
              min=".5"
              max="8"
              type="range"
              step=".1"
              value={row.weight}
              onChange={(e) => edit({ weight: +e.target.value }, "weight")}
            />
          </label>
          {props.item.paths[0]?.fill && (
            <label>
              {tx("채우기")}
              <input
                min="0"
                max="1"
                type="range"
                step=".01"
                value={row.alpha}
                onChange={(e) => edit({ alpha: +e.target.value }, "alpha")}
              />
            </label>
          )}
          <input
            type="text"
            aria-label={tx("그래프 이름")}
            placeholder={tx("그래프 이름")}
            value={row.label}
            maxLength={80}
            onChange={(e) => edit({ label: e.target.value }, "label")}
          />
          {row.kind === "expression" && !!unitTable(row.text).length && (
            <button onClick={() => action("values")}>
              <Table2 />
              {tx("함숫값 표")}
            </button>
          )}
        </>
      )}
      <div className="gd-line-tools">
        <button title={tx("위로")} aria-label={tx("위로")} disabled={!n} onClick={() => action("up")}>
          <ChevronUp />
        </button>
        <button
          title={tx("아래로")}
          aria-label={tx("아래로")}
          disabled={n === count - 1}
          onClick={() => action("down")}
        >
          <ChevronDown />
        </button>
        <button title={tx("복제")} aria-label={tx("복제")} onClick={() => action("clone")}>
          <Copy />
        </button>
        {row.kind === "table" && (
          <button aria-label={tx("표 CSV")} title={tx("표 CSV")} onClick={() => action("csv")}>
            CSV
          </button>
        )}
        <button title={tx("삭제")} aria-label={tx("삭제")} onClick={() => action("delete")}>
          <Trash2 />
        </button>
      </div>
    </div>
  );
}
export default function GraphLine(props: Props) {
  const { item, n, dark, active, select, edit, expand, expanded, action } = props;
  const { row, preview, knob, missing, error, value, paths } = item;
  const expr = row.kind === "expression",
    note = row.kind === "note",
    curve = paths[0];
  const formatted = expr && !error && preview;
  const col = ink(row.color, dark);
  return (
    <section
      className="gd-line"
      data-id={row.id}
      data-active={active}
      data-hidden={!row.visible}
      data-error={!!error}
      style={{ "--row-ink": col } as CSSProperties}
      aria-label={tx("항목 {0}", n + 1)}
      onPointerDown={() => select()}
      onFocus={select}
    >
      <div className="gd-line-stripe">
        <button
          draggable
          type="button"
          className="gd-sort"
          title={tx("순서 변경")}
          aria-label={tx("항목 {0} 순서 변경", n + 1)}
          onDragStart={(e) => {
            e.dataTransfer.setData("application/x-calix-row", row.id);
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setDragImage(e.currentTarget.closest(".gd-line")!, 15, 20);
          }}
          onClick={() => expand(expanded === "style" ? "" : "style")}
        >
          <span>{n + 1}</span>
          <GripVertical />
        </button>
        {!note && (
          <button
            className="gd-color"
            aria-label={tx("{0}번 그래프 표시", n + 1)}
            aria-pressed={row.visible}
            title={row.visible ? tx("숨기기") : tx("표시")}
            onClick={() => edit({ visible: !row.visible })}
          >
            {row.visible ? <ChartSpline /> : <EyeOff />}
          </button>
        )}
      </div>
      <div className="gd-body">
        {expr ? (
          <div className="gd-input" data-preview={!!formatted}>
            <input
              data-equation
              className="gd-write"
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              aria-label={tx("수식 {0}", n + 1)}
              aria-invalid={!!error}
              placeholder={n ? "" : "y = x²"}
              value={row.text}
              maxLength={600}
              onKeyDown={props.inputKey}
              onChange={(e) => edit({ text: e.target.value }, "text")}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text/plain");
                if (!/[\n\r]/.test(text.trim())) return;
                e.preventDefault();
                action("paste" + text);
              }}
            />
            {formatted && (
              <span className="gd-typeset" aria-hidden>
                <TeX math={formatted} inline />
              </span>
            )}
          </div>
        ) : note ? (
          <textarea
            data-note
            value={row.text}
            rows={Math.min(12, Math.max(2, row.text.split("\n").length + 1))}
            maxLength={3000}
            placeholder={tx("메모")}
            aria-label={tx("메모 {0}", n + 1)}
            onChange={(e) => edit({ text: e.target.value }, "text")}
          />
        ) : (
          <PointTable props={props} />
        )}
        {value != null && (
          <output className="gd-value" data-record="output">
            {item.fit ? "" : "= "}
            {value}
          </output>
        )}
        {knob && <SliderLine props={props} knob={knob} />}
        {(curve?.kind === "param" || curve?.kind === "polar" || row.start || row.end) && (
          <Limits row={row} edit={edit} polar={curve?.kind === "polar"} />
        )}
        {error &&
          (!missing?.length ? (
            <small className="gd-error">{error}</small>
          ) : (
            <div className="gd-missing">
              <button onClick={() => action("variables")}>
                <Plus /> {missing.join(", ")} {tx("슬라이더")}
              </button>
            </div>
          ))}
      </div>
      <div className="gd-row-buttons">
        <button
          aria-label={tx("{0}번 항목 삭제", n + 1)}
          title={tx("삭제")}
          onClick={() => action("delete")}
        >
          <X />
        </button>
        <button
          aria-label={tx("{0}번 항목 설정", n + 1)}
          title={tx("항목 설정")}
          aria-expanded={expanded === "style"}
          onClick={() => expand(expanded === "style" ? "" : "style")}
        >
          <Ellipsis />
        </button>
      </div>
      {expanded === "style" && <StylePanel props={props} />}
    </section>
  );
}
