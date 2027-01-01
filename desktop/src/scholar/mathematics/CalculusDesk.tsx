import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeftRight, ArrowUpRight, Calculator, Delete } from "lucide-react";
import {
  Btn,
  Check,
  Copy,
  DataTable,
  Field,
  InfoBox,
  Method,
  Metrics,
  Panel,
  Pick,
  Reset,
  Row,
  Split,
  TeX,
  useCell,
  useFields,
  useLab,
} from "../kit";
import { tx } from "../labels";
import { Plot, palette, type Line } from "../plot";
import { FunctionRows, useExtraFunctions } from "../math/FunctionRows";
import { SyntaxHelp } from "../math/syntax-help";
import { attempt, fmt } from "../math/numeric";
import { defaultBounds, defaultF, defaultFormula, integralInput, inX } from "../math/functionInput";
import { editExpression } from "../math/keyEdit";
import { useScience } from "../math/useScience";
import type { SheetValue } from "../math/scienceJob";

const pad = [
  "x",
  "π",
  "∞",
  "(",
  ")",
  "sin",
  "cos",
  "ln",
  "exp",
  "√",
  "7",
  "8",
  "9",
  "÷",
  "^",
  "4",
  "5",
  "6",
  "×",
  "x²",
  "1",
  "2",
  "3",
  "−",
  "1/x",
  "0",
  ".",
  "⌫",
  "+",
  "AC",
];
const examples = [
  ["f − g", "x^2", "x", "f(x)-g(x)", "0", "1"],
  ["∫ exp(−x)", "exp(-x)", "0", "f(x)", "0", "∞"],
  ["∫ exp(−x²)", "exp(-x^2)", "0", "f(x)", "−∞", "∞"],
  ["∫ sin(x)/x", "sin(x)/x", "0", "f(x)", "0", "∞"],
  ["∫ 1/√x", "1/sqrt(x)", "0", "f(x)", "0", "1"],
];

export function Calculus() {
  const { route } = useLab();
  const [raw, write] = useCell("calcRaw", defaultF);
  const [args, setArgs, change] = useFields("calcParams", { a: "1", b: "2" });
  const [u, set, patch] = useFields("calc", defaultBounds);
  const [options, customize, adjust] = useFields("operator", defaultFormula);
  const [deriv, toggle] = useCell("drawDerivative", true);
  const [show, shade] = useCell("drawArea", true);
  const [parts, compare] = useCell("drawComponents", false);
  const [keys, openKeys] = useCell("calcPad", false);
  const [functions, changeFunctions] = useExtraFunctions();
  const names = ["f","g",...Object.keys(functions)];
  const [leftKey, setLeft] = useCell("opLeft", "f");
  const [rightKey, setRight] = useCell("opRight", "g");
  const aKey = names.includes(leftKey) ? leftKey : "f";
  const bKey = names.includes(rightKey) && rightKey!==aKey ? rightKey : aKey==="g" ? "f" : "g";
  const A = aKey+"(x)", B = bKey+"(x)";
  const formulas = [A, B, A+"-"+B, B+"-"+A, "abs("+A+"-"+B+")"];
  const captions = [aKey, bKey, aKey+" − "+bKey, bKey+" − "+aKey, "|"+aKey+" − "+bKey+"|"];
  const { current: result, previous } = useScience({ kind: "sheet", args: [raw, u, args, {...options,functions}] });
  const visible = result?.ok ? result.value : previous;
  const direct = attempt(() => integralInput(raw, ""));
  const whole = direct.ok ? direct.value : null;
  const input = attempt(() => whole ?? integralInput(options.expr));
  const entry = input.ok ? input.value : null;
  const active = useRef<HTMLInputElement | null>(null);
  const main = useRef<HTMLInputElement>(null);
  const selection = useRef<[HTMLInputElement, number, number] | null>(null);
  const [target, focus] = useState(tx("계산식"));
  useLayoutEffect(() => {
    const cursor = selection.current;
    if (cursor) {
      selection.current = null;
      cursor[0].focus({ preventScroll: true });
      cursor[0].setSelectionRange(cursor[1], cursor[2]);
    }
  });
  function applyBounds(values: Partial<typeof defaultBounds>) {
    if (entry) {
      const converted = attempt(() => inX(entry));
      const expr = converted.ok ? converted.value : entry.integrand;
      if (whole) {
        write(expr);
        adjust({ expr: "f(x)" });
      } else adjust({ expr });
      patch({ l: entry.lower, r: entry.upper, ...values });
    } else patch(values);
  }
  const left = entry?.lower ?? u.l,
    right = entry?.upper ?? u.r;
  function edit(key: string) {
    const el = active.current?.isConnected ? active.current : main.current;
    if (!el) return;
    const answer = editExpression(
      el.value,
      el.selectionStart ?? el.value.length,
      el.selectionEnd ?? el.value.length,
      key,
    );
    selection.current = [el, answer.start, answer.end];
    switch (el.id) {
      case "sci-f":
        write(answer.text);
        break;
      case "sci-g":
        customize("g", answer.text);
        break;
      case "sci-l":
        applyBounds({ l: answer.text });
        break;
      case "sci-r":
        applyBounds({ r: answer.text });
        break;
      default:
        if (Object.hasOwn(functions, el.id.slice(4))) {
          changeFunctions({...functions,[el.id.slice(4)]:answer.text});
        } else customize("expr", answer.text);
    }
  }
  function choose(expr: string) {
    if (whole) {
      const converted = attempt(() => inX(whole));
      if (converted.ok) write(converted.value);
    }
    if (entry) patch({ l: left, r: right });
    adjust({ expr });
  }
  function graph(r: SheetValue) {
    const l = String(r.range[0]),
      h = String(r.range[1]);
    route("graph", "cartesian", {
      "graph.eq": [{ raw: r.source, show: true },
        ...(parts ? r.parts.filter(p=>p.canGraph && p.source!==r.source).map(p=>({raw:p.source, show:true})) : [])],
      "graph.compare": "",
      "graph.areaAgainst": "",
      "graph.cart": {
        a: r.validA ? args.a : "1",
        b: r.validB ? args.b : "2",
        l,
        r: h,
        lo: String(r.y[0]),
        hi: String(r.y[1]),
        at: u.x || "0",
        p: r.input.lower,
        q: r.input.upper,
        mode: "rad",
      },
      "graph.index": "0",
      "graph.inspect": "area",
    });
  }
  const controls = (
    <>
      <Panel
        title={tx("함수 입력")}
        className="science-inputs"
        actions={
          <Reset
            onClick={() => {
              write(defaultF);
              patch(defaultBounds);
              adjust(defaultFormula);
              changeFunctions({});
              setLeft("f");
              setRight("g");
              change({ a: "1", b: "2" });
              toggle(true);
              shade(true);
              compare(false);
            }}
          />
        }
      >
        <div
          className="formula-box"
          onFocusCapture={(e) => {
            if (e.target instanceof HTMLInputElement) {
              active.current = e.target;
              focus(e.target.getAttribute("aria-label") || "");
            }
          }}
        >
          <Field
            id="sci-f"
            label="f(x)"
            value={raw}
            set={write}
            mono
            maxLength={1600}
            onEnter={() => {
              if (whole) applyBounds({});
            }}
          />
          <Field
            id="sci-g"
            label="g(x)"
            value={options.g}
            set={(v) => customize("g", v)}
            mono
            maxLength={600}
          />
          <FunctionRows functions={functions} change={changeFunctions} />
          {names.length > 2 && <div className="formula-options named-pair">
            <Pick label={tx("기준 함수")} items={names.map(k=>[k,k+"(x)"])} value={aKey}
              set={k=>{setLeft(k); if(k===bKey) setRight(aKey);}}/>
            <Pick label={tx("비교 함수")} items={names.filter(k=>k!==aKey).map(k=>[k,k+"(x)"])}
              value={bKey} set={setRight}/>
          </div>}
          <div className={"formula-picks"+(names.length>2?" expanded":"")} dir="ltr">
            {formulas.map((expr, i) => (
              <Btn
                key={expr}
                title={i === 4 ? tx("두 곡선 사이 넓이") : expr}
                aria-pressed={(entry?.integrand ?? options.expr) === expr}
                onClick={() => choose(expr)}
              >
                {captions[i]}
              </Btn>
            ))}
          </div>
          <Field
            id="sci-expr"
            label={tx("계산식")}
            inputRef={main}
            value={options.expr}
            set={(v) => {
              if (whole) applyBounds({});
              customize("expr", v);
            }}
            mono
            placeholder="integral 0 to infinite exp(-x) dx"
            maxLength={1600}
            onEnter={() => {
              if (entry) applyBounds({});
            }}
          />
          <div className="integration-limits">
            <Field id="sci-l" label={tx("하한")} value={left} set={(v) => applyBounds({ l: v })} mono />
            <Btn
              look="flat"
              title={tx("상하한 바꾸기")}
              aria-label={tx("상하한 바꾸기")}
              onClick={() => applyBounds({ l: right, r: left })}
            >
              <ArrowLeftRight size={16} />
            </Btn>
            <Field id="sci-r" label={tx("상한")} value={right} set={(v) => applyBounds({ r: v })} mono />
          </div>
          <div className="formula-picks limits" dir="ltr">
            {[
              ["0", "1"],
              ["0", "π"],
              ["0", "∞"],
              ["−∞", "∞"],
            ].map(([l, r]) => (
              <Btn
                key={r + l}
                onClick={() => applyBounds({ l, r })}
                aria-pressed={l === left && r === right}
              >
                {l} → {r}
              </Btn>
            ))}
          </div>
        </div>
        <Row className="between">
          <Btn
            look={keys ? "tone" : "subtle"}
            aria-expanded={keys}
            onClick={() => openKeys(!keys)}
            icon={<Calculator size={16} />}
          >
            {tx("수식 키패드")}
          </Btn>
          {keys && <small dir="auto">{target}</small>}
        </Row>
        {keys && (
          <div className="formula-pad" dir="ltr">
            {pad.map((k) => (
              <Btn
                key={k}
                look={/^[\d.]$/.test(k) ? undefined : "tone"}
                aria-label={k === "⌫" ? tx("한 글자 지우기") : k}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => edit(k)}
              >
                {k === "⌫" ? <Delete size={15} /> : k}
              </Btn>
            ))}
          </div>
        )}
        <div className="formula-options">
          <Field label={tx("미분점 x₀")} value={u.x} set={(v) => set("x", v)} mono />
          <Field label={tx("적분 허용 오차")} value={u.tol} set={(v) => set("tol", v)} mono />
          <Field label={tx("계수 a")} value={args.a} set={(v) => setArgs("a", v)} mono />
          <Field label={tx("계수 b")} value={args.b} set={(v) => setArgs("b", v)} mono />
        </div>
        <Field
          label={tx("분할점")}
          value={options.points}
          set={(v) => customize("points", v)}
          placeholder="0.25, 0.5"
          mono
          maxLength={500}
        />
      </Panel>
      <Panel title={tx("예제")}>
        <Row className="tight">
          {examples.map(([label, f, g, expr, l, r]) => (
            <Btn
              key={label}
              dir="ltr"
              onClick={() => {
                write(f);
                adjust({ g, expr, points: "" });
                setLeft("f"); setRight("g");
                patch({ ...defaultBounds, l, r });
              }}
            >
              {label}
            </Btn>
          ))}
        </Row>
        <code className="science-example" dir="ltr">
          integral 0 to infinite exp(-x) dx
        </code>
      </Panel>
      <SyntaxHelp />
    </>
  );
  return (
    <Split side={326} controls={controls}>
      {result && !result.ok ? (
        <InfoBox error>{result.error}</InfoBox>
      ) : (
        <div className="stack integral-output" aria-busy={!result}>
          {!result && (
            <span role="status" className="integration-busy">
              {tx("계산 중")}
            </span>
          )}
          {visible && (
            <div className="stack integral-content" inert={!result} aria-hidden={!result}>
              <SheetOutput
                r={visible}
                derivative={deriv}
                toggle={toggle}
                show={show}
                shade={shade}
                parts={parts}
                compare={compare}
                graph={() => graph(visible)}
                calculator={() => {
                  const { integrand, lower, upper, variable } = visible.input;
                  route("calculator", "standard", {
                    "calculator.raw":
                      "int(" + integrand + "," + variable + "," + lower + "," + upper + ")",
                    "calculator.domain": "real",
                    "calculator.angle": "rad",
                    "calculator.functionSnapshot": null,
                  });
                }}
              />
            </div>
          )}
        </div>
      )}
    </Split>
  );
}

type OutputProps = {
  r: SheetValue;
  derivative: boolean;
  toggle: (v: boolean) => void;
  show: boolean;
  shade: (v: boolean) => void;
  parts: boolean;
  compare: (v: boolean) => void;
  graph: () => void;
  calculator: () => void;
};
function SheetOutput({
  r,
  derivative,
  toggle,
  show,
  shade,
  parts,
  compare,
  graph,
  calculator,
}: OutputProps) {
  const single = /^([a-z]\d*)\(x\)$/i.exec(r.input.integrand.replace(/\s+/g,""));
  const name = single?.[1] ?? "F";
  const lineName = name + "(x)";
  const series: Line[] = [{ name: lineName, data: r.data, area: show ? 0 : undefined }];
  if (parts)
    r.parts.forEach((p, i) => { if (p.name !== lineName)
      series.push({ ...p, color: palette[1 + (i % (palette.length - 1))], dash: true });
    });
  if (derivative && r.derivative.length)
    series.push({ name: name + "′(x)", data: r.derivative, color: "#955cda", dash: true });
  const integral = r.value.ok ? r.value.value : null;
  const infinite = !Number.isFinite(r.from) || !Number.isFinite(r.to);
  return (
    <>
      <Panel
        className="integral-readout"
        title={infinite || integral?.singular ? tx("이상적분") : tx("정적분")}
        actions={
          <Row className="tight">
            <Btn look="subtle" onClick={calculator} icon={<Calculator size={15} />}>
              {tx("공학계산기")}
            </Btn>
            <Btn
              look="subtle"
              onClick={graph}
              disabled={!r.canGraph || !r.hasCurve}
              icon={<ArrowUpRight size={15} />}
            >
              {tx("그래프로 보내기")}
            </Btn>
          </Row>
        }
      >
        <div className="integral-main" dir="ltr">
          <div className="integral-expression">
            <TeX math={r.math + (r.primitive.exact ? "=" + r.primitive.exact.tex : "")} />
            {r.primitive.exact && <Copy value={r.primitive.exact.text} label={tx("정확한 값 복사")} />}
          </div>
          {integral && (
            <div className="integral-number" data-record="output">
              <span>≈</span>
              <strong title={String(integral.value)}>{fmt(integral.value, 12)}</strong>
              <Copy value={String(integral.value)} label={tx("결과 복사")} />
            </div>
          )}
        </div>
        {r.primitive.formula && (
          <div className="primitive-row">
            <span>{tx("원시함수")}</span>
            <TeX inline math={r.primitive.formula} />
          </div>
        )}
        {!r.value.ok && <InfoBox error>{r.value.error}</InfoBox>}
        {integral && (
          <div className="integral-meta">
            <span>
              {tx("오차 추정")} <b dir="ltr">{fmt(integral.error, 3)}</b>
            </span>
            <span>
              {tx("함수 평가")} <b>{integral.calls}</b>
            </span>
            <span dir="ltr">Gauss–Kronrod 7/15</span>
          </div>
        )}
      </Panel>
      <Metrics
        rows={[
          ...(r.area === undefined ? [] : [[tx("두 곡선 사이 넓이"), r.area] as [string, number]]),
          [name + "(x₀)", r.at.ok ? r.at.value : tx("미정")],
          [tx("도함숫값"), r.at.ok && r.diff.ok && r.symbolic?.ok ? r.symbolic.value : "—"],
          [tx("수치 미분"), r.diff.ok ? r.diff.value : "—"],
        ]}
      />
      {r.hasCurve ? (
        <>
          <Row className="integral-switches">
            <Check label={tx("도함수 표시")} checked={derivative} set={toggle} />
            <Check label={tx("적분 구간 채우기")} checked={show} set={shade} />
            {!!r.parts.length && <Check label={r.parts.map(p=>p.name).join(", ")} checked={parts} set={compare} />}
            {infinite && (
              <small>
                {tx("그래프 범위")} <b dir="ltr">[{r.range.map((x) => fmt(x)).join(", ")}]</b>
              </small>
            )}
          </Row>
          <Plot
            series={series}
            title={tx("함수와 도함수")}
            x={r.range}
            marks={
              r.at.ok && r.x >= r.range[0] && r.x <= r.range[1]
                ? [{ p: [r.x, r.at.value], text: "x₀" }]
                : []
            }
          />
        </>
      ) : (
        <InfoBox error>{tx("구간에서 정의되는 값이 없습니다.")}</InfoBox>
      )}
      <Panel title={tx("기호 미분")}>
        <TeX math={lineName + "=" + r.formula} />
        {r.first && <TeX math={name + "'(x)=" + r.first} />}
        {r.second && <TeX math={name + "''(x)=" + r.second} />}
        {r.derivativeError && <InfoBox>{r.derivativeError}</InfoBox>}
        {Number.isFinite(r.x) && !r.diff.ok && (
          <InfoBox>
            {tx("미분점에서")} {r.diff.error}
          </InfoBox>
        )}
      </Panel>
      <DataTable
        title={tx("구간별 표본")}
        name="calculus"
        head={["x", lineName, name + "′(x)"]}
        rows={r.table}
      />
      <Method>
        <p>
          {tx(
            "기호 미분 결과는 원래 함수의 미분 가능 구간에서 해석합니다. 중앙 차분과 리처드슨 외삽으로 독립적인 기울기를 구합니다. 뾰족점이나 함수가 발산하는 위치에서는 미분 결과를 사용하지 마세요.",
          )}
        </p>
        <p>
          {tx(
            "무한구간의 양쪽 꼬리는 따로 계산합니다. 오차는 추정치입니다. 구간 안에 특이점이 있으면 분할점을 지정하세요.",
          )}
        </p>
      </Method>
    </>
  );
}
