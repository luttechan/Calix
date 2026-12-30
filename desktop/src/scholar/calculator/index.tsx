import { tx, txSuffix } from "../labels";
import { useState, useRef, useLayoutEffect } from "react";
import { fromCalculator } from "../graph/editGraph";
import { report } from "../io";
import { ArrowLeftRight, Delete, X, ChartSpline } from "lucide-react";
import {
  Panel,
  Field,
  Method,
  TeX,
  Grid,
  Btn,
  IconBtn,
  Row,
  Split,
  Seg,
  Metrics,
  Pick,
  DataTable,
  CSV,
  Copy,
  Result,
  Check,
  Empty,
  InfoBox,
  useLab,
  useCell,
  useFields,
  type Tool,
} from "../kit";

import { fmt, attempt } from "../math/numeric";
import { scalar } from "../math/input";
import { SyntaxHelp } from "../math/syntax-help";
import {
  calculate,
  renderNum,
  literal,
  physicalConstants,
  units,
  convert,
  decibel,
  zero,
  type Num,
  radix,
  bitValue,
} from "./compute";
import Quantity from "./QuantityPanel";
type CalcRecord = {
  raw: string;
  re: number;
  im: number;
  angle: string;
  domain: string;
  prior: Num;
};
const isNum = (v: any) => v && Number.isFinite(v.re) && Number.isFinite(v.im);
const basic = [
  "sin",
  "cos",
  "tan",
  "ln",
  "log",
  "π",
  "e",
  "√",
  "^",
  "!",
  "(",
  ")",
  "%",
  "Ans",
  "⌫",
  "7",
  "8",
  "9",
  "÷",
  "AC",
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
  ",",
  "+",
  "=",
];
const more = [
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "exp",
  "abs",
  "root",
  "ncr",
  "npr",
  "mod",
  "sqrt",
  "atan2",
  "log2",
];
function Standard() {
  const {route,project} = useLab();
  const [raw, set] = useCell("raw", "sqrt(2) × sin(π/4)");
  const [angle, a] = useCell("angle", "rad"),
    [domain, d] = useCell("domain", "real");
  const [mode, m] = useCell("notation", "auto"),
    [precision, p] = useCell("digits", "12");
  const [history, record] = useCell<CalcRecord[]>(
    "history",
    [],
    (v: any) =>
      Array.isArray(v) &&
      v.length <= 120 &&
      v.every(
        (i) =>
          isNum(i) &&
          typeof i.raw === "string" &&
          typeof i.angle === "string" &&
          typeof i.domain === "string" &&
          isNum(i.prior),
      ),
  );
  const [prior, change] = useCell<Num>("answer", zero);
  const [moreOpen, toggle] = useCell("extra", false);
  const [last, confirm] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // Restore the selection with this edit, before a fast second key can arrive.
  const pending = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    const selection = pending.current;
    pending.current = null;
    if (selection && field.current) {
      field.current.focus({ preventScroll: true });
      field.current.setSelectionRange(...selection);
    }
  });
  const complex = domain === "complex",
    degrees = angle === "deg";
  const n = Number(precision) || 12;
  const show = (z: Num) => renderNum(z, mode, Math.min(15, Math.max(2, n)));
  const r = attempt(() => calculate(raw, degrees, complex, prior));
  function submit() {
    if (!r.ok) {
      field.current?.focus();
      return;
    }
    const { re, im } = r.value;
    record((xs) =>
      [{ raw, re, im, prior, domain, angle }, ...xs].slice(0, 120),
    );
    const v = { re, im };
    change(v);
    const result = literal(v);
    pending.current = [0, result.length];
    set(result);
    confirm(raw);
  }
  function key(k: string) {
    if (k === "=") {
      submit();
      return;
    }
    const el = field.current;
    if (!el) return;
    let i = el.selectionStart ?? raw.length;
    const j = el.selectionEnd ?? i;
    const operator = ["×", "÷", "−", "+", "^", "!", "%", "1/x", "x²"].includes(
      k,
    );
    if (last && i === 0 && j === raw.length && k === "⌫") k = "AC";
    const sel = raw.slice(i, j);
    let next = k,
      caret = 0;
    if (k === "AC") {
      set("");
      confirm("");
      el.focus();
      return;
    }
    if (k === "⌫") {
      if (i === j) i = Math.max(0, i - 1);
      next = "";
    } else if (k === "x²") next = sel ? "(" + sel + ")^2" : "^2";
    else if (k === "1/x") {
      next = "1/(" + sel + ")";
      if (!sel) caret = 1;
    } else if (operator && sel) next = "(" + sel + ")" + k;
    else if (
      k === "√" ||
      (/^[a-z]+\d*$/i.test(k) && !["e", "Ans", "i", "j"].includes(k))
    ) {
      const multi = ["ncr", "npr", "polar", "mod", "root", "atan2"].includes(k);
      next = (k === "√" ? "sqrt" : k) + "(" + sel + (multi ? "," : "") + ")";
      caret = sel && !multi ? 0 : multi && !sel ? 2 : 1;
    }
    const at = i + next.length - caret;
    pending.current = [at, at];
    set(raw.slice(0, i) + next + raw.slice(j));
    confirm("");
  }
  const dval = r.ok ? show(r.value) : "";
  return (
    <div className="calc-desk">
      <div className="stack">
        <Panel
          title={tx("계산")}
          actions={
            <>
              <Seg
                label={tx("수 체계")}
                items={[
                  ["real", tx("실수")],
                  ["complex", tx("복소수")],
                ]}
                value={domain}
                set={(v) => {
                  d(v);
                  confirm("");
                }}
              />
              <Seg
                label={tx("각도")}
                items={[
                  ["rad", "RAD"],
                  ["deg", "DEG"],
                ]}
                value={angle}
                set={a}
              />
            </>
          }
        >
          <div className="calculator-display">
            <input
              ref={field}
              className="mono"
              aria-label={tx("계산식")}
              spellCheck={false}
              autoComplete="off"
              value={raw}
              onChange={(e) => {
                set(e.target.value);
                confirm("");
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
                const input = e.currentTarget;
                if (e.key === "Enter" || e.key === "=") {
                  e.preventDefault();
                  if (!e.repeat) submit();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  key("AC");
                } else if (last && input.selectionStart === 0 && input.selectionEnd === raw.length &&
                  ["+", "-", "*", "/", "×", "÷", "−", "^", "!", "%"].includes(e.key)) {
                  e.preventDefault();
                  key(e.key === "*" ? "×" : e.key === "/" ? "÷" : e.key === "-" ? "−" : e.key);
                }
              }}
              placeholder={complex ? "(3+4i) / polar(2,π/3)" : "sin(π/6)"}
            />
            {r.ok ? (
              <>
                <div className="calc-prev">
                  {last ? (
                    <span className="mono">{last}</span>
                  ) : (
                    <TeX math={r.value.tex} inline />
                  )}
                </div>
                <div className="calc-value" data-record="output">
                  <strong>{dval}</strong>
                  <Copy value={dval} />
                </div>
              </>
            ) : raw ? (
              <InfoBox error>{r.error}</InfoBox>
            ) : (
              <div className="calc-value">
                <strong>0</strong>
              </div>
            )}
          </div>
          {complex && r.ok && (
            <Metrics
              rows={[
                [tx("크기"), r.value.magnitude],
                [tx("편각"), r.value.phase ?? tx("미정"), degrees ? "°" : "rad"],
              ]}
            />
          )}
          <div className="keypad">
            {complex &&
              ["i", "conj", "arg", "abs", "polar"].map((k) => (
                <Btn key={k} look="tone" onClick={() => key(k)}>
                  {k}
                </Btn>
              ))}
            {basic.map((k) => (
              <Btn
                key={k}
                look={
                  k === "="
                    ? "primary"
                    : /^[0-9.,]$/.test(k)
                      ? undefined
                      : "tone"
                }
                aria-label={k === "⌫" ? tx("한 글자 지우기") : k}
                onClick={() => key(k)}
              >
                {k === "⌫" ? <Delete /> : k}
              </Btn>
            ))}
          </div>
          <Row className="between">
            <Check label={tx("확장 키")} checked={moreOpen} set={toggle} />
            {!complex && (
              <Btn look="tone" icon={<ChartSpline />} onClick={() => {
                try {
                  const input = raw.trim() && !/\bans\b/i.test(raw)
                    ? (r.ok ? "y=" + raw : raw)
                    : "";
                  route("graph", "board", {
                    "graph.board": fromCalculator(project.data["graph.board"], input, degrees)
                  });
                } catch (error) { report(error); }
              }}>{tx("그래프로 보기")}</Btn>
            )}
          </Row>
          {moreOpen && (
            <div className="keypad extra">
              {more.map((k) => (
                <Btn key={k} onClick={() => key(k)}>
                  {k}
                </Btn>
              ))}
            </div>
          )}
        </Panel>
        <SyntaxHelp />
        {complex && (
          <Method title={tx("복소수와 위상")}>
            <p>
              <code>i</code>{txSuffix("와")} <code>j</code>{txSuffix("는 허수 단위입니다. 극형식은")}{" "}
              <code>{tx("polar(크기, 각도)")}</code>{txSuffix("로 입력합니다.")}{" "}
              <code>re, im, conj, arg</code>{txSuffix("는 실수부, 허수부, 켤레, 편각입니다. 복소 로그와 거듭제곱은 주값을 사용합니다. 부동소수점 오차로 미세한 허수 성분이 남을 수 있습니다.")}
            </p>
          </Method>
        )}
      </div>
      <aside className="stack">
        <Panel title={tx("결과 표시")}>
          <Seg
            label={tx("표기")}
            items={[
              ["auto", tx("일반")],
              ["sci", tx("과학")],
              ["eng", tx("공학 표기")],
            ]}
            value={mode}
            set={m}
          />
          <Pick
            label={tx("유효 숫자")}
            value={precision}
            items={["4", "6", "8", "10", "12", "15"].map((s) => [
              s,
              tx("{0}자리", s),
            ])}
            set={p}
          />
          <div className="ans-line">
            <b>Ans</b>
            <span>{show(prior)}</span>
            <Copy value={literal(prior)} label={tx("이전 값 복사")} />
          </div>
        </Panel>
        <Panel
          title={tx("계산 기록")}
          actions={
            <CSV
              name="calculations"
              rows={[
                [
                  tx("식"),
                  tx("각도"),
                  tx("수 체계"),
                  tx("이전 실수부"),
                  tx("이전 허수부"),
                  tx("실수부"),
                  tx("허수부"),
                ],
                ...history.map((x) => [
                  x.raw,
                  x.angle,
                  x.domain,
                  x.prior.re,
                  x.prior.im,
                  x.re,
                  x.im,
                ]),
              ]}
            />
          }
        >
          {!history.length && <Empty>{tx("계산 내역 없음")}</Empty>}
          <div className="history-list">
            {history.map((item, i) => (
              <div key={i}>
                <button
                  title={tx("계산식 불러오기")}
                  onClick={() => {
                    set(item.raw);
                    change(item.prior);
                    d(item.domain);
                    a(item.angle);
                    confirm("");
                  }}
                >
                  <small>
                    {item.angle.toUpperCase()}　{item.raw}
                  </small>
                  <b>{show(item)}</b>
                </button>
                <Copy label={tx("결과 복사")} value={literal(item)} />
                <IconBtn
                  label={tx("계산 기록 삭제")}
                  title={tx("계산 기록 삭제") + " · " + tx("되돌릴 수 없습니다.")}
                  aria-description={tx("되돌릴 수 없습니다.")}
                  onClick={() => record((xs) => xs.filter((_, j) => j !== i))}
                >
                  <X />
                </IconBtn>
              </div>
            ))}
          </div>
        </Panel>
      </aside>
    </div>
  );
}
function Converter() {
  const [u, set, patch] = useFields("convert", {
    group: "압력과 응력",
    a: "atm",
    b: "Pa",
    value: "1",
  });
  const group = Object.hasOwn(units, u.group) ? u.group : "길이";
  const items = Object.keys(units[group]);
  return (
    <Split
      controls={
        <Panel title={tx("단위 선택")}>
          <Pick
            label={tx("물리량")}
            value={group}
            items={Object.keys(units).map(key => [key, tx(key)] as const)}
            set={(v) => {
              const [a, b] = Object.keys(units[v]);
              patch({ group: v, a, b });
            }}
          />
          <Field
            label={tx("환산할 값")}
            mono
            value={u.value}
            set={(v) => set("value", v)}
          />
          <Pick
            label={tx("입력 단위")}
            value={u.a}
            items={items.map(key => [key, tx(key)] as const)}
            set={(v) => set("a", v)}
          />
          <Btn
            icon={<ArrowLeftRight />}
            onClick={() => patch({ a: u.b, b: u.a })}
          >
            {tx("단위 맞바꾸기")}
          </Btn>
          <Pick
            label={tx("결과 단위")}
            value={u.b}
            items={items.map(key => [key, tx(key)] as const)}
            set={(v) => set("b", v)}
          />
        </Panel>
      }
    >
      <Result
        calc={() => {
          const x = scalar(u.value);
          return {
            v: convert(group, u.a, u.b, x),
            rows: items.map((s) => [tx(s), convert(group, u.a, s, x)]),
          };
        }}
      >
        {({ v, rows }) => (
          <>
            <Panel title={tx(group)} actions={<Copy value={String(v)} />}>
              <div className="unit-value" data-record="conversion">
                <span>
                  {u.value} {tx(u.a)} ={" "}
                </span>
                <b>
                  {fmt(v, 13)} {tx(u.b)}
                </b>
              </div>
            </Panel>
            <DataTable
              title={tx("단위별 환산값")}
              head={[tx("단위"), tx("값")]}
              rows={rows}
              expand
              name="units"
            />
            <small>{tx("SI 환산 기준 NIST SP 811")}</small>
          </>
        )}
      </Result>
    </Split>
  );
}
function Power() {
  const [u, set] = useFields("power", { val: "0", src: "dBm", r: "50" });
  return (
    <Split
      controls={
        <Panel title={tx("저항 부하")}>
          <Field label={tx("입력값")} value={u.val} mono set={(v) => set("val", v)} />
          <Pick
            label={tx("기준")}
            value={u.src}
            items={["dBm", "dBW", "W", "mW", "V", "dBV", "dBu"]}
            set={(v) => set("src", v)}
          />
          <Field
            label={tx("부하 저항")}
            value={u.r}
            mono
            unit="Ω"
            set={(v) => set("r", v)}
          />
        </Panel>
      }
    >
      <Result calc={() => decibel(scalar(u.val), u.src, scalar(u.r))}>
        {(r) => (
          <>
            <Metrics
              rows={[
                [tx("전력"), r.mW, "mW"],
                [tx("전압"), r.V, "V RMS"],
                [tx("레벨"), r.dBm, "dBm"],
              ]}
            />
            <DataTable
              title={tx("전력과 전압")}
              head={[tx("단위"), tx("값")]}
              rows={Object.entries(r)}
              name="levels"
              expand
            />
          </>
        )}
      </Result>
      <Method open title={tx("기준값")}>
        <TeX math="P=V_{\\mathrm{rms}}^2/R" />
        <p>
          {tx("0 dBm은 1 mW, 0 dBW는 1 W입니다. 0 dBV는 실효 전압 1 V, 0 dBu는 √0.6 V입니다. 순저항 부하만 가정합니다.")}
        </p>
      </Method>
    </Split>
  );
}
function Programmer() {
  const [f, set, patch] = useFields("bits", {
    word: "FE",
    base: "16",
    w: "16",
    sign: "unsigned",
  });
  const signed = f.sign === "signed";
  const base = +f.base,
    w = +f.w;
  return (
    <Split
      controls={
        <Panel title={tx("정수")}>
          <Seg
            label={tx("진법")}
            items={[
              ["2", "BIN"],
              ["8", "OCT"],
              ["10", "DEC"],
              ["16", "HEX"],
            ]}
            value={f.base}
            set={(v) => {
              const cv = attempt(() => radix(f.word, base, w, signed));
              if (cv.ok) {
                const r = cv.value;
                patch({
                  base: v,
                  word:
                    v === "2"
                      ? r.bin
                      : v === "8"
                        ? r.oct
                        : v === "16"
                          ? r.hex
                          : signed
                            ? r.signed
                            : r.unsigned,
                });
              } else set("base", v);
            }}
          />
          <Field
            label={tx("정수 입력")}
            value={f.word}
            mono
            set={(v) => set("word", v)}
          />
          <Pick
            label={tx("비트 폭")}
            items={["8", "16", "32", "64", "128"].map((s) => [s, s + " bit"])}
            value={f.w}
            set={(v) => set("w", v)}
          />
          <Seg
            label={tx("부호 방식")}
            items={[
              ["unsigned", tx("부호 없음")],
              ["signed", tx("2의 보수")],
            ]}
            value={f.sign}
            set={(v) => set("sign", v)}
          />
        </Panel>
      }
    >
      <Result calc={() => radix(f.word, base, w, signed)}>
        {(r) => (
          <>
            <Panel title={tx("비트 편집")} sub={tx("왼쪽이 최상위 비트입니다.")}>
              <div className="bit-sets">
                {r.bin.match(/.{8}/g)!.map((s, k) => (
                  <div key={k}>
                    {[...s].map((c, i) => {
                      const pos = w - 1 - (k * 8 + i);
                      return (
                        <button
                          aria-label={tx("{0}번 비트", pos)}
                          key={i}
                          aria-pressed={c === "1"}
                          onClick={() =>
                            set("word", bitValue(f.word, base, w, signed, pos))
                          }
                        >
                          <b>{c}</b>
                          <small>{pos}</small>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title={tx("진법별 값")}>
              <div className="stack" data-record="bits">
                {[
                  ["BIN", r.bin],
                  ["OCT", r.oct],
                  [tx("DEC 부호 없음"), r.unsigned],
                  [tx("DEC 2의 보수"), r.signed],
                  ["HEX", r.hex],
                  ["NOT (HEX)", r.inverse],
                ].map(([s, v]) => (
                  <div className="ans-line" key={s}>
                    <b>{s}</b>
                    <span className="mono">{v}</span>
                    <Copy value={v} />
                  </div>
                ))}
              </div>
            </Panel>
          </>
        )}
      </Result>
    </Split>
  );
}
function Constants() {
  const rows = physicalConstants.map<[string, string, number, string, string]>(([id, title, n, unit, u]) =>
    [id, tx(title), n, unit, tx(u)],
  );
  const { route } = useLab();
  return (
    <Panel
      title={tx("물리 상수")}
      sub={tx("CODATA 2022와 SI 정의값")}
      actions={
        <CSV
          name="constants"
          rows={[
            [tx("기호"), tx("이름"), tx("값"), tx("단위"), tx("표준 불확도 또는 근거")],
            ...rows,
          ]}
        />
      }
    >
      <Grid
        head={[tx("기호"), tx("이름"), tx("값"), tx("단위"), tx("표준 불확도 또는 근거"), ""]}
        rows={rows.map(([id, title, n, unit, u]) => [
          id,
          title,
          fmt(n, 14),
          unit,
          u,
          <Row>
            <Copy value={String(n)} label={tx("{0} 복사", title)} />
            <Btn
              onClick={() =>
                route("calculator", "standard", { "calculator.raw": String(n) })
              }
            >
              {tx("계산에 사용")}
            </Btn>
          </Row>,
        ])}
      />
      <small>{tx("qe = 기본 전하, e = 자연로그의 밑")}</small>
    </Panel>
  );
}
export default {
  tabs: [
    {
      id: "standard",
      get title() { return tx("공학계산기"); },
      get detail() { return tx("실수와 복소수 계산, 극형식과 공학 표기"); },
    },
    {
      id: "convert",
      get title() { return tx("단위 환산"); },
      get detail() { return tx("물리량을 선택해 단위별 값을 비교합니다."); },
    },
    {
      id: "dimension",
      get title() { return tx("차원 해석"); },
      get detail() { return tx("복합 단위 계산, SI 차원 검사, 버킹엄 무차원수와 불확도"); },
      advanced: true,
    },
    {
      id: "power",
      get title() { return tx("데시벨"); },
      get detail() { return tx("전력 레벨과 실효 전압을 저항 조건에 맞춰 환산합니다."); },
    },
    {
      id: "bits",
      get title() { return tx("진법과 비트"); },
      get detail() { return tx("2의 보수와 부호 없는 정수를 128비트까지 비교합니다."); },
    },
    {
      id: "constants",
      get title() { return tx("물리 상수"); },
      get detail() { return tx("상수 값과 표준 불확도를 확인하고 계산식에 넣습니다."); },
    },
  ],
  Panel: ({ tab }) =>
    tab === "standard" ? (
      <Standard />
    ) : tab === "dimension" ? (
      <Quantity />
    ) : tab === "bits" ? (
      <Programmer />
    ) : tab === "power" ? (
      <Power />
    ) : tab === "constants" ? (
      <Constants />
    ) : (
      <Converter />
    ),
} satisfies Tool;
