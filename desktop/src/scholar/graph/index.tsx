import { useMemo, useState } from "react";
import { Plus, Eye, EyeOff, Trash2, ArrowUpRight, Focus } from "lucide-react";
import {
  Panel,
  Row,
  Split,
  Btn,
  Field,
  Fields,
  Seg,
  IconBtn,
  DataTable,
  Reset,
  FileBtn,
  Pick,
  Metrics,
  Result,
  InfoBox,
  Check,
  Method,
  useCell,
  useFields,
  useLab,
  type Tool,
  type Measure,
} from "../kit";
import { Plot, palette, type Bounds, type Line } from "../plot";
import {
  type Pt,
  roots,
  fmt,
  integer,
  number,
  slope,
  integrate,
  attempt,
  finite,
  sample,
} from "../math/numeric";
import { scalar, interval, pairs } from "../math/input";
import { fn1 } from "../math/expressions";
import { SyntaxHelp } from "../math/syntax-help";
import { readText } from "../io";
import { parametric, curve, contour } from "./curves";
import FitPanel from "./FitPanel";
import Surface from "./Surface";

const base = {
  a: "1",
  b: "2",
  l: "-2pi",
  r: "2pi",
  lo: "-1.5",
  hi: "1.5",
  at: "1",
  p: "0",
  q: "pi",
  mode: "rad",
};
type Eq = { raw: string; show: boolean };
const defaults: Eq[] = [
  { raw: "a sin(x)", show: true },
  { raw: "cos(bx) / 2", show: true },
];
function Cartesian() {
  const [eq, write] = useCell<Eq[]>(
    "eq",
    defaults,
    (v: any) =>
      Array.isArray(v) &&
      v.length > 0 &&
      v.length <= 6 &&
      v.every(
        (e) => typeof e?.raw === "string" && typeof e?.show === "boolean",
      ),
  );
  const [u, set, patch] = useFields("cart", base);
  const [view, pan] = useState<Bounds | null>(null);
  const [obs, change] = useCell("observed", "");
  const [mode, choose] = useCell("inspect", "values");
  const [rawIndex, setIndex] = useCell("index", "0");
  const index =
    eq[Number(rawIndex)]?.show && eq[Number(rawIndex)].raw.trim()
      ? Number(rawIndex)
      : Math.max(
          0,
          eq.findIndex((e) => e.show && e.raw.trim()),
        );
  const [overlay, toggle] = useCell("overlay", false);
  const [even, evenly] = useCell("equal", false);
  const { route } = useLab();
  const computed = useMemo(
    () =>
      attempt(() => {
        const a = scalar(u.a, "a"),
          b = scalar(u.b, "b");
        const box = view ?? {
          x: interval(u.l, u.r, "x"),
          y: interval(u.lo, u.hi, "y"),
        };
        const lines = eq.flatMap(({ show, raw }, i) => {
          if (!raw.trim() || !show) return [];
          const f = fn1(raw, { a, b }, u.mode === "deg");
          return [
            {
              i,
              raw,
              f,
              name: "f" + (i + 1) + "  =  " + raw,
              data: curve(
                f,
                even
                  ? [
                      box.x[0] - 2 * (box.y[1] - box.y[0]),
                      box.x[1] + 2 * (box.y[1] - box.y[0]),
                    ]
                  : box.x,
                even ? 2161 : 1161,
              ),
              color: palette[i],
            },
          ];
        });
        const data = overlay ? pairs(obs) : [];
        if (!lines.length && !data.length)
          throw Error("표시할 함수를 입력하거나 관측값을 추가하세요.");
        return { box, lines, data };
      }),
    [u.a, u.b, u.mode, u.l, u.r, u.lo, u.hi, eq, even, obs, overlay, view],
  );
  function update(i: number, p: Partial<Eq>) {
    write((es) => es.map((v, j) => (i === j ? { ...v, ...p } : v)));
  }
  function ranges(k: string, v: string) {
    pan(null);
    set(k as keyof typeof u, v);
  }
  const analysis = useMemo(
    () =>
      attempt(() => {
        if (!computed.ok) throw Error(computed.error);
        const { box, lines, data } = computed.value;
        const series: Line[] = [...lines];
        const marks: { p: Pt; text: string }[] = [],
          info: Measure[] = [],
          xy: number[][] = [];
        const cur = lines.find((x) => x.i === index) ?? lines[0];
        if (data.length)
          series.push({ name: "관측값", data, dots: true, color: "#657188" });
        const head = ["x", ...lines.map((l) => "f" + (l.i + 1) + "(x)")];
        const add = (x: number) => xy.push([x, ...lines.map((l) => l.f(x))]);
        let notice = "";
        try {
          if (!cur) {
            info.push(["관측값", data.length, "쌍"]);
            return { box, series, marks, info, xy, head, notice };
          }
          const { f, i } = cur,
            title = "f" + (i + 1);
          if (mode === "values" || mode === "tangent") {
            const x = scalar(u.at, "x"),
              y = finite(f(x), "이 점에서 함숫값이 정의되지 않습니다.");
            add(x);
            marks.push({ p: [x, y], text: fmt(x, 5) });
            info.push(["x", x], [title + "(x)", y]);
            if (mode === "tangent") {
              const m = slope(f, x);
              info.push(["접선 기울기", m], ["y 절편", y - m * x]);
              series.push({
                name: "접선",
                data: sample((t) => y + m * (t - x), ...box.x, 2),
                dash: true,
                color: "#8c67d3",
              });
            } else {
              const d = attempt(() => slope(f, x));
              if (d.ok) info.push([title + "′(x)", d.value]);
              if (data.length) {
                const diff = data
                  .map(([a, b]) => b - f(a))
                  .filter(Number.isFinite);
                if (diff.length)
                  info.push(
                    [
                      "관측값 RMSE",
                      Math.sqrt(
                        diff.reduce((s, d) => s + d * d, 0) / diff.length,
                      ),
                    ],
                    ["비교한 점", diff.length],
                  );
              }
            }
          } else if (mode === "area") {
            const [p, q] = interval(u.p, u.q, "적분 구간");
            const val = integrate(f, p, q);
            info.push(
              ["정적분", val.value],
              ["추정 오차", val.error],
              ["함수 평가", val.calls, "회"],
            );
            const total = attempt(() =>
              integrate((x) => Math.abs(f(x)), p, q, 1e-7),
            );
            if (total.ok) info.push(["넓이", total.value.value]);
            series.push({
              name: "적분 구간",
              data: sample(f, p, q),
              area: 0,
              color: cur.color,
              quiet: true,
            });
          } else {
            const second =
              mode === "cross" ? lines.find((l) => l.i !== cur.i) : null;
            if (mode === "cross" && !second)
              throw Error("교점을 구할 두 번째 함수를 표시하세요.");
            const out = roots(
              second ? (x) => f(x) - second.f(x) : f,
              ...box.x,
              1501,
            );
            out.forEach((x, i) => {
              if (i < 16) marks.push({ p: [x, f(x)], text: fmt(x, 4) });
              add(x);
            });
            info.push(
              [
                second
                  ? title + "와 f" + (second.i + 1) + " 교점"
                  : title + "의 근",
                out.length,
                "개",
              ],
              ["x 최솟값", box.x[0]],
              ["x 최댓값", box.x[1]],
            );
            notice =
              "현재 x 구간에서 찾은 수치 근입니다. 128개까지 표시하며 중근과 가까운 근은 누락될 수 있습니다.";
          }
        } catch (e) {
          notice = e instanceof Error ? e.message : String(e);
        }
        return { box, series, marks, info, xy, head, notice };
      }),
    [computed, u.at, u.p, u.q, mode, index],
  );
  return (
    <Split
      side={324}
      controls={
        <>
          <Panel
            title="함수"
            actions={
              <>
                <Seg
                  label="각도 단위"
                  items={[
                    ["rad", "RAD"],
                    ["deg", "DEG"],
                  ]}
                  value={u.mode}
                  set={(v) => set("mode", v)}
                />
                <Reset
                  onClick={() => {
                    write(defaults);
                    patch(base);
                    pan(null);
                    choose("values");
                    evenly(false);
                  }}
                />
              </>
            }
          >
            {eq.map(({ raw, show }, i) => (
              <div className="function-entry" key={i}>
                <IconBtn
                  label={"함수 " + (i + 1) + (show ? " 숨기기" : " 표시")}
                  style={{ color: show ? palette[i] : "var(--dim)" }}
                  onClick={() => update(i, { show: !show })}
                >
                  {show ? <Eye /> : <EyeOff />}
                </IconBtn>
                <span style={{ color: palette[i] }}>
                  f<sub>{i + 1}</sub>
                </span>
                <input
                  aria-label={"함수 " + (i + 1)}
                  className="mono"
                  placeholder="f(x)"
                  value={raw}
                  onChange={(e) => update(i, { raw: e.target.value })}
                />
                <IconBtn
                  label={"함수 " + (i + 1) + " 삭제"}
                  disabled={eq.length === 1}
                  onClick={() => write(eq.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </IconBtn>
              </div>
            ))}
            <Row className="between">
              <Btn
                icon={<Plus />}
                look="tone"
                onClick={() => write([...eq, { raw: "", show: true }])}
                disabled={eq.length >= 6}
              >
                함수 추가
              </Btn>
              <Btn
                icon={<ArrowUpRight />}
                disabled={!eq[index]?.raw || !computed.ok || u.mode === "deg"}
                title={
                  u.mode === "deg"
                    ? "미적분에서는 라디안을 사용합니다."
                    : "선택한 식을 미적분에서 열기"
                }
                onClick={() => {
                  if (computed.ok)
                    route("mathematics", "calculus", {
                      "mathematics.calcRaw": eq[index].raw,
                      "mathematics.calcParams": { a: u.a, b: u.b },
                    });
                }}
              >
                미적분
              </Btn>
            </Row>
            {(["a", "b"] as const).map((k) => (
              <label className="parameter" key={k}>
                <b>{k}</b>
                <input
                  aria-label={"계수 " + k + " 슬라이더"}
                  type="range"
                  min="-10"
                  max="10"
                  step=".01"
                  value={Number.isFinite(Number(u[k])) ? +u[k] : 0}
                  onChange={(e) => set(k, e.target.value)}
                />
                <input
                  aria-label={"계수 " + k}
                  className="mono"
                  value={u[k]}
                  onChange={(e) => set(k, e.target.value)}
                />
              </label>
            ))}
          </Panel>
          <Panel
            title="표시 범위"
            actions={
              view ? (
                <IconBtn
                  label="보이는 범위로 저장"
                  onClick={() => {
                    patch({
                      l: String(view.x[0]),
                      r: String(view.x[1]),
                      lo: String(view.y[0]),
                      hi: String(view.y[1]),
                    });
                    pan(null);
                  }}
                >
                  <Focus />
                </IconBtn>
              ) : undefined
            }
          >
            <Fields
              fields={u}
              set={ranges}
              items={[
                ["l", "x 시작"],
                ["r", "x 끝"],
                ["lo", "y 시작"],
                ["hi", "y 끝"],
              ]}
            />
            <Check label="x, y 축척 통일" checked={even} set={evenly} />
            {view && (
              <small>이동한 범위는 위의 범위 저장 버튼으로 고정합니다.</small>
            )}
          </Panel>
          <Panel
            title="관측값"
            actions={<Check label="겹쳐 보기" checked={overlay} set={toggle} />}
          >
            {overlay && (
              <>
                <FileBtn
                  accept=".csv,.txt,.tsv"
                  onFiles={async ([f]) => {
                    const s = await readText(f, 2);
                    pairs(s);
                    change(s);
                  }}
                >
                  두 열 가져오기
                </FileBtn>
                <Field
                  mono
                  label="x, y"
                  area={4}
                  value={obs}
                  placeholder={"x,y\n0,0\n1,0.82"}
                  set={change}
                  help="쉼표 또는 탭으로 구분한 자료 5,000쌍까지"
                />
              </>
            )}
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      {analysis.ok ? (
        <>
          <Plot
            title="직교 좌표"
            h={428}
            series={analysis.value.series}
            bounds={analysis.value.box}
            onBounds={pan}
            marks={analysis.value.marks}
            equal={even}
            onPick={(p) => {
              set("at", String(+p[0].toPrecision(10)));
              if (mode !== "tangent") choose("values");
            }}
          />
          <Panel
            title="분석"
            actions={
              <Pick
                compact
                label="기준 함수"
                items={eq.flatMap((l, i) =>
                  l.show && l.raw.trim()
                    ? [[String(i), "f" + (i + 1) + "(x)"]]
                    : [],
                )}
                value={String(index)}
                set={setIndex}
              />
            }
          >
            <Seg
              label="분석 종류"
              items={[
                ["values", "함숫값"],
                ["tangent", "접선"],
                ["zero", "근"],
                ["cross", "교점"],
                ["area", "넓이"],
              ]}
              value={mode}
              set={choose}
            />
            {mode === "area" ? (
              <Fields
                fields={u}
                set={set}
                items={[
                  ["p", "하한"],
                  ["q", "상한"],
                ]}
              />
            ) : mode === "values" || mode === "tangent" ? (
              <Row>
                <Field
                  label="x 좌표"
                  mono
                  style={{ maxWidth: 158 }}
                  value={u.at}
                  set={(v) => set("at", v)}
                />
                <small>그래프에서 선택 가능</small>
              </Row>
            ) : null}
            {!!analysis.value.info.length && (
              <Metrics rows={analysis.value.info} />
            )}
            {analysis.value.notice && (
              <InfoBox error={!analysis.value.info.length}>
                {analysis.value.notice}
              </InfoBox>
            )}
          </Panel>
          {!!analysis.value.xy.length && (
            <DataTable
              title="함숫값 비교"
              head={analysis.value.head}
              rows={analysis.value.xy}
              name="function-values"
              expand
            />
          )}
        </>
      ) : (
        <InfoBox error>{analysis.error}</InfoBox>
      )}
      <Method title="그래프 읽기">
        <p>
          마우스 휠로 확대하고 드래그로 이동합니다. 두 번 눌러 범위를
          복원합니다. 교점은 기준 함수와 그 외 첫 번째 표시 함수를 비교합니다.
        </p>
        <p>
          극점, 좁은 진동 구간, 불연속점은 그래프에서 누락될 수 있습니다. 근과 넓이는 원식으로 수치 계산합니다.
        </p>
      </Method>
    </Split>
  );
}
function Param({ polar }: { polar: boolean }) {
  const defaults = {
    x: polar ? "2cos(3t)" : "3sin(2t+pi/3)",
    y: "2sin(3t)",
    a: "0",
    b: "2pi",
    n: "1201",
  };
  const [f, set, patch] = useFields(polar ? "polar" : "param", defaults);
  return (
    <Split
      controls={
        <>
          <Panel
            title={polar ? "극좌표식" : "매개변수식"}
            actions={<Reset onClick={() => patch(defaults)} />}
          >
            <Field
              label={polar ? "r(θ)" : "x(t)"}
              mono
              value={f.x}
              set={(v) => set("x", v)}
              help={polar ? "θ 대신 t 입력 가능" : undefined}
            />
            {!polar && (
              <Field label="y(t)" value={f.y} mono set={(v) => set("y", v)} />
            )}
            <Fields
              fields={f}
              set={set}
              items={[
                ["a", "시작"],
                ["b", "끝"],
              ]}
            />
            <Field label="표본 수" value={f.n} set={(v) => set("n", v)} />
            <small>각도 단위는 라디안입니다.</small>
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result
        calc={() =>
          parametric(
            f.x,
            f.y,
            interval(f.a, f.b),
            integer(number(f.n), 8, 8192),
            polar,
          )
        }
      >
        {(r) => {
          const data: Pt[] = r.map((p) => [p.x, p.y]),
            good = data.filter((p) => Number.isFinite(p[0] + p[1]));
          const length =
            good.length === data.length
              ? good
                  .slice(1)
                  .reduce(
                    (z, p, i) =>
                      z + Math.hypot(p[0] - good[i][0], p[1] - good[i][1]),
                    0,
                  )
              : NaN;
          if (!good.length)
            return <InfoBox error>정의된 점이 없습니다.</InfoBox>;
          return (
            <>
              <Plot
                h={448}
                title={polar ? "극좌표 곡선" : "매개 곡선"}
                equal
                series={[
                  {
                    name: polar ? "r = " + f.x : "(" + f.x + ", " + f.y + ")",
                    data,
                  },
                ]}
              />
              <Metrics
                rows={[
                  ["유효 표본", good.length],
                  [
                    "꺾은선 길이",
                    Number.isFinite(length) ? length : "계산 불가",
                  ],
                ]}
              />
              <DataTable
                name="coordinates"
                head={[polar ? "θ (rad)" : "t", "x", "y"]}
                rows={r.map((p) => [p.t, p.x, p.y])}
              />
            </>
          );
        }}
      </Result>
    </Split>
  );
}
function Implicit() {
  const d = {
    expr: "x^2/4+y^2",
    value: "1",
    a: "-3",
    b: "3",
    c: "-2.5",
    d: "2.5",
    n: "129",
  };
  const [f, set, patch] = useFields("implicit", d);
  return (
    <Split
      controls={
        <>
          <Panel
            title="F(x, y) = k"
            actions={<Reset onClick={() => patch(d)} />}
          >
            <Field
              label="F(x, y)"
              mono
              value={f.expr}
              set={(v) => set("expr", v)}
            />
            <Field
              label="등위값 k"
              mono
              value={f.value}
              set={(v) => set("value", v)}
            />
            <Fields
              fields={f}
              set={set}
              items={[
                ["a", "x 시작"],
                ["b", "x 끝"],
                ["c", "y 시작"],
                ["d", "y 끝"],
              ]}
            />
            <Pick
              label="격자 간격 수"
              value={f.n}
              items={[
                ["65", "64"],
                ["129", "128"],
                ["193", "192"],
                ["257", "256"],
              ]}
              set={(v) => set("n", v)}
            />
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result
        calc={() => {
          const x = interval(f.a, f.b, "x"),
            y = interval(f.c, f.d, "y");
          return {
            ...contour(
              f.expr,
              x,
              y,
              integer(number(f.n), 5, 257),
              scalar(f.value),
            ),
            x,
            y,
          };
        }}
      >
        {(r) => (
          <>
            <Plot
              title="등고선"
              h={470}
              x={r.x}
              y={r.y}
              equal
              series={[{ name: f.expr + " = " + f.value, data: r.data }]}
            />
            <DataTable
              title="등고선 선분"
              head={["x₁", "y₁", "x₂", "y₂"]}
              name="contours"
              rows={r.segments}
            />
            <Method>
              <p>
                격자 모서리의 부호가 바뀌는 곳을 찾아 등위선으로 잇습니다. 셀
                내부의 닫힌 곡선과 부호가 바뀌지 않는 접점은 나타나지 않을 수
                있습니다. 격자 수를 바꿔 비교하세요.
              </p>
            </Method>
          </>
        )}
      </Result>
    </Split>
  );
}
export default {
  tabs: [
    {
      id: "cartesian",
      title: "함수 비교",
      detail: "그래프를 클릭해 값을 읽고 근과 교점, 접선, 넓이를 구합니다.",
    },
    {
      id: "parametric",
      title: "매개변수",
      detail: "시간이나 각도를 매개로 평면 궤적을 그립니다.",
    },
    {
      id: "polar",
      title: "극좌표",
      detail: "반지름과 각도로 곡선을 나타냅니다.",
    },
    {
      id: "implicit",
      title: "음함수",
      detail: "두 변수의 식에서 등위 곡선을 추적합니다.",
      advanced: true,
    },
    {
      id: "fit",
      title: "곡선 맞춤",
      detail: "비선형 최소제곱, 측정 오차 가중치, 잔차와 신뢰구간",
      advanced: true,
    },
    {
      id: "surface",
      title: "3차원 곡면",
      detail: "곡면을 회전하며 두 변수가 함숫값에 미치는 영향을 비교합니다.",
      advanced: true,
    },
  ],
  Panel: ({ tab }) =>
    tab === "fit" ? (
      <FitPanel />
    ) : tab === "surface" ? (
      <Surface />
    ) : tab === "implicit" ? (
      <Implicit />
    ) : tab === "cartesian" ? (
      <Cartesian />
    ) : (
      <Param polar={tab === "polar"} />
    ),
} satisfies Tool;
