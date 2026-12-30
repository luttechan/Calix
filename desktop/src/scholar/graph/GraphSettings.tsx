import { tx } from "../labels";
import { useState } from "react";
import { X } from "lucide-react";
import { scalar } from "../math/input";
import { fmt } from "../math/numeric";
import { Segment } from "./GraphLine";
import { type GraphPrefs, type WindowBox, usable, homeBounds } from "./sheetData";

function Limits({ box, apply }: { box: WindowBox; apply: (v: WindowBox) => void }) {
  const initial = () => ({
    left: String(box.left),
    right: String(box.right),
    bottom: String(box.bottom),
    top: String(box.top),
  });
  const boxId = [box.left, box.right, box.bottom, box.top].join(":");
  const [source, setSource] = useState(boxId);
  const [values, set] = useState(initial);
  const [focused, select] = useState("");
  const display = (text: string) =>
    text.length > 9 && Number.isFinite(Number(text)) ? fmt(Number(text), 6) : text;
  const [error, warn] = useState("");
  // Replace the draft when the viewport changes without remounting a focused field or button.
  if (source !== boxId) {
    setSource(boxId);
    set(initial());
    warn("");
  }
  const fields = (["left", "right", "bottom", "top"] as const).map((name, i) => (
    <input
      key={name}
      dir="ltr"
      value={focused === name ? values[name] : display(values[name])}
      maxLength={60}
      spellCheck={false}
      title={values[name]}
      onFocus={() => select(name)}
      onBlur={() => select("")}
      onChange={(e) => {
        set({ ...values, [name]: e.target.value });
        warn("");
      }}
      aria-label={[tx("x 최솟값"), tx("x 최댓값"), tx("y 최솟값"), tx("y 최댓값")][i]}
    />
  ));
  return (
    <form
      className="gd-bounds"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const b = {
            left: scalar(values.left, tx("x 최솟값")),
            right: scalar(values.right, tx("x 최댓값")),
            bottom: scalar(values.bottom, tx("y 최솟값")),
            top: scalar(values.top, tx("y 최댓값")),
          };
          if (!usable(b)) throw Error(tx("각 축의 최솟값과 최댓값을 확인하세요."));
          apply(b);
          warn("");
        } catch (e) {
          warn(e instanceof Error ? e.message : tx("범위 오류"));
        }
      }}
    >
      <div className="gd-limits">
        {fields[0]}
        <span>≤ x ≤</span>
        {fields[1]}
      </div>
      <div className="gd-limits">
        {fields[2]}
        <span>≤ y ≤</span>
        {fields[3]}
      </div>
      {error && (
        <div role="alert" className="gd-error">
          {error}
        </div>
      )}
      <button className="gd-apply" type="submit">
        {tx("범위 적용")}
      </button>
    </form>
  );
}
export default function GraphSettings({
  p,
  box,
  close,
  update,
}: {
  p: GraphPrefs;
  box: WindowBox;
  close: () => void;
  update: (v: Partial<GraphPrefs>, key?: string) => void;
}) {
  return (
    <div className="gd-pop gd-prefs" role="region" aria-label={tx("좌표평면 설정")}>
      <div className="gd-between">
        <strong>{tx("좌표평면")}</strong>
        <button aria-label={tx("설정 닫기")} onClick={close}>
          <X />
        </button>
      </div>
      <Segment
        label={tx("눈금")}
        value={p.grid}
        list={[
          ["square", tx("직교")],
          ["polar", tx("극좌표")],
          ["none", tx("없음")],
        ]}
        onChange={(v) => update({ grid: v as GraphPrefs["grid"] })}
      />
      <Segment
        label={tx("각도")}
        value={p.degrees ? "deg" : "rad"}
        list={[
          ["rad", tx("라디안")],
          ["deg", tx("도")],
        ]}
        onChange={(v) => update({ degrees: v === "deg" })}
      />
      <div className="gd-flags">
        {(
          [
            ["xAxis", tx("x축")],
            ["yAxis", tx("y축")],
            ["numbers", tx("눈금값")],
            ["minor", tx("보조 눈금")],
            ["showPOI", tx("주요 점")],
            ["equal", tx("축 비율 1:1")],
          ] as const
        ).map(([k, t]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={p[k]}
              disabled={k === "minor" && p.grid !== "square"}
              onChange={() =>
                update(k === "equal" ? { equal: !p.equal, bounds: box } : { [k]: !p[k] })
              }
            />
            {t}
          </label>
        ))}
      </div>
      <div className="gd-axis">
        <input
          aria-label={tx("x축 이름")}
          value={p.xlabel}
          maxLength={26}
          placeholder={tx("x축 이름")}
          onChange={(e) => update({ xlabel: e.target.value }, "xlabel")}
        />
        <input
          aria-label={tx("y축 이름")}
          value={p.ylabel}
          maxLength={26}
          placeholder={tx("y축 이름")}
          onChange={(e) => update({ ylabel: e.target.value }, "ylabel")}
        />
      </div>
      <Limits
        box={box}
        apply={(bounds) => update({ bounds })}
      />
      <button onClick={() => update({ bounds: homeBounds, equal: true })}>
        {tx("기본 범위로 복원")}
      </button>
    </div>
  );
}

const baseKeys = [
  ["x", "x"],
  ["y", "y"],
  ["a", "a"],
  ["b", "b"],
  ["π", "π"],
  ["θ", "θ"],
  ["x²", "²"],
  ["xⁿ", "^"],
  ["√", "sqrt(□)"],
  ["|x|", "abs(□)"],
  ["(", "("],
  [")", ")"],
  ["7", "7"],
  ["8", "8"],
  ["9", "9"],
  ["÷", "/"],
  ["≤", "≤"],
  ["≥", "≥"],
  ["4", "4"],
  ["5", "5"],
  ["6", "6"],
  ["×", "*"],
  ["<", "<"],
  [">", ">"],
  ["1", "1"],
  ["2", "2"],
  ["3", "3"],
  ["−", "-"],
  [",", ","],
  ["=", "="],
  ["0", "0"],
  [".", "."],
  ["{ }", "{□}"],
  ["+", "+"],
  ["⌫", "back"],
  ["↵", "enter"],
];
const fxKeys = [
  ["sin", "sin(□)"],
  ["cos", "cos(□)"],
  ["tan", "tan(□)"],
  ["π", "π"],
  ["asin", "asin(□)"],
  ["acos", "acos(□)"],
  ["atan", "atan(□)"],
  ["e", "e"],
  ["ln", "ln(□)"],
  ["log", "log(□)"],
  ["log₂", "log2(□)"],
  ["exp", "exp(□)"],
  ["floor", "floor(□)"],
  ["ceil", "ceil(□)"],
  ["round", "round(□)"],
  ["sign", "sign(□)"],
  ["f(x)", "f(x)="],
  ["f′(x)", "f'(□)"],
  ["{ }", "{□}"],
  [":", ":"],
  ["t", "t"],
  ["r", "r"],
  ["θ", "θ"],
  ["↵", "enter"],
];
export function MathPad({ press, close }: { press: (key: string) => void; close: () => void }) {
  const [tab, switchTo] = useState("main");
  return (
    <div
      className="gd-pad"
      onPointerDown={(e) => {
        if (e.pointerType === "mouse") e.preventDefault();
      }}
    >
      <div className="gd-between">
        <Segment
          label={tx("입력 자판")}
          value={tab}
          onChange={switchTo}
          list={[
            ["main", tx("기본")],
            ["fx", tx("함수")],
          ]}
        />
        <button aria-label={tx("자판 닫기")} onClick={close}>
          <X />
        </button>
      </div>
      <div className="gd-keys" data-fx={tab === "fx"}>
        {(tab === "fx" ? fxKeys : baseKeys).map(([label, key]) => (
          <button key={key} onClick={() => press(key)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
