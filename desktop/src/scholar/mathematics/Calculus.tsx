import { tx } from "../labels";
import { ArrowUpRight } from "lucide-react";
import {
  Panel,
  Field,
  Fields,
  Split,
  Btn,
  Result,
  Metrics,
  DataTable,
  Method,
  InfoBox,
  TeX,
  Seg,
  Check,
  useFields,
  useCell,
  Reset,
  useLab,
} from "../kit";
import {
  fmt,
  attempt,
  bisect,
  number,
  integer,
  lin,
  sample,
  slope,
  roots,
} from "../math/numeric";
import { interval, scalar } from "../math/input";
import { SyntaxHelp } from "../math/syntax-help";
import { tex, fn1 } from "../math/expressions";
import { Plot, type Line } from "../plot";
import { curve } from "../graph/curves";
import { calculus, fourier, taylor } from "./methods";
export function Calculus() {
  const { route } = useLab();
  const s = { x: "1", l: "0", r: "2pi", tol: "1e-8" },
    d = "a sin(x)exp(-x/b)";
  const [raw, write] = useCell("calcRaw", d);
  const [args, setArgs, change] = useFields("calcParams", { a: "1", b: "2" });
  const [u, set, patch] = useFields("calc", s);
  const [deriv, toggle] = useCell("drawDerivative", true);
  const [show, shade] = useCell("drawArea", true);
  return (
    <Split
      side={308}
      controls={
        <>
          <Panel
            title={tx("함수 입력")}
            actions={
              <Reset
                onClick={() => {
                  write(d);
                  patch(s);
                  change({ a: "1", b: "2" });
                }}
              />
            }
          >
            <Field label="f(x)" mono value={raw} set={write} />
            <Fields
              fields={args}
              set={setArgs}
              items={[
                ["a", tx("계수 a")],
                ["b", tx("계수 b")],
              ]}
            />
            <Fields
              fields={u}
              set={set}
              items={[
                ["l", tx("하한")],
                ["r", tx("상한")],
                ["x", tx("미분점 x₀")],
                ["tol", tx("적분 허용 오차")],
              ]}
            />
            <Check label={tx("도함수 표시")} checked={deriv} set={toggle} />
            <Check label={tx("적분 구간 채우기")} checked={show} set={shade} />
            <Btn
              icon={<ArrowUpRight />}
              onClick={() =>
                route("graph", "cartesian", {
                  "graph.eq": [{ raw, show: true }],
                  "graph.cart": {
                    a: args.a,
                    b: args.b,
                    l: u.l,
                    r: u.r,
                    lo: "-2",
                    hi: "2",
                    at: u.x,
                    p: u.l,
                    q: u.r,
                    mode: "rad",
                  },
                })
              }
            >
              {tx("그래프로 보내기")}
            </Btn>
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result calc={() => calculus(raw, u, args)}>
        {(r) => {
          const s: Line[] = [
            {
              name: "f(x)",
              data: curve(r.f, [r.l, r.r]),
              area: show ? 0 : undefined,
            },
          ];
          if (deriv && r.analytic.ok)
            s.push({
              name: "f′(x)",
              data: curve(r.analytic.value.f, [r.l, r.r]),
            });
          if (!s[0].data.some((v) => Number.isFinite(v[1])))
            return <InfoBox error>{tx("구간에서 정의되는 값이 없습니다.")}</InfoBox>;
          const sym = r.analytic.ok ? r.analytic.value.symbolic : null;
          return (
            <>
              <Metrics
                rows={[
                  ["f(x₀)", r.at.ok ? r.at.value : tx("미정")],
                  [
                    tx("도함숫값"),
                    r.at.ok && r.diff.ok && sym?.ok ? sym.value : "—",
                  ],
                  [tx("수치 미분"), r.diff.ok ? r.diff.value : "—"],
                  [tx("정적분"), r.value.ok ? r.value.value.value : "—"],
                ]}
              />
              <Plot
                series={s}
                title={tx("함수와 도함수")}
                x={[r.l, r.r]}
                marks={r.at.ok ? [{ p: [r.x, r.at.value], text: "x₀" }] : []}
              />
              <Panel title={tx("기호 미분")}>
                <TeX math={"f(x)=" + tex(r.node)} />
                {r.analytic.ok ? (
                  <>
                    <TeX math={"f'(x)=" + r.analytic.value.d} />
                    {r.analytic.value.dd && (
                      <TeX math={"f''(x)=" + r.analytic.value.dd} />
                    )}
                  </>
                ) : (
                  <InfoBox>{r.analytic.error}</InfoBox>
                )}
                {!r.diff.ok && <InfoBox>{tx("미분점에서")} {r.diff.error}</InfoBox>}
              </Panel>
              {r.value.ok ? (
                <Panel title={tx("적응형 심프슨 적분")}>
                  <TeX
                    math={`\\int_{${fmt(r.l)}}^{${fmt(r.r)}} f(x)\\,dx\\approx ${fmt(r.value.value.value, 13)}`}
                  />
                  <Metrics
                    rows={[
                      [tx("오차 추정"), r.value.value.error],
                      [tx("함수 평가"), r.value.value.calls, tx("회")],
                    ]}
                  />
                </Panel>
              ) : (
                <InfoBox error>{r.value.error}</InfoBox>
              )}
              <DataTable
                title={tx("구간별 표본")}
                name="calculus"
                head={["x", "f(x)", "f′(x)"]}
                rows={lin(r.l, r.r, 501).map((x) => [
                  x,
                  r.f(x),
                  r.analytic.ok ? r.analytic.value.f(x) : undefined,
                ])}
              />
            </>
          );
        }}
      </Result>
      <Method>
        <p>
          {tx("기호 미분 결과는 원래 함수의 미분 가능 구간에서 해석합니다. 중앙 차분과 리처드슨 외삽으로 독립적인 기울기를 구합니다. 뾰족점이나 함수가 발산하는 위치에서는 미분 결과를 사용하지 마세요.")}
        </p>
        <p>
          {tx("유한한 닫힌구간의 실수 함수가 대상입니다. 적분 구간을 각각 13개와 17개로 나눠 계산을 반복합니다. 오차는 분할 전후 차이에 근거한 추정치입니다. 진동이 빠르거나 불연속인 함수는 직접 구간을 나눠 대조하세요.")}
        </p>
      </Method>
    </Split>
  );
}
export function Zeros() {
  const defaults = {
    raw: "x^3 - 2x - 2",
    a: "-3",
    b: "3",
    points: "1201",
    initial: "2",
    tol: "1e-10",
  };
  const [s, set, patch] = useFields("zeros", defaults);
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("방정식")}
            actions={<Reset onClick={() => patch(defaults)} />}
          >
            <Field
              label={tx("f(x) = 0 의 좌변")}
              value={s.raw}
              set={(v) => set("raw", v)}
              mono
            />
            <Fields
              fields={s}
              set={set}
              items={[
                ["a", tx("x 시작")],
                ["b", tx("x 끝")],
                ["initial", tx("뉴턴 초깃값")],
                ["tol", tx("잔차 문턱")],
              ]}
            />
            <Field
              label={tx("구간 탐색 표본")}
              value={s.points}
              set={(v) => set("points", v)}
            />
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result
        calc={() => {
          const [a, b] = interval(s.a, s.b),
            f = fn1(s.raw),
            p = integer(number(s.points), 20, 12000),
            tol = scalar(s.tol, tx("잔차 문턱"), 1e-14, 0.1);
          const candidates = roots(f, a, b, p);
          let x = scalar(s.initial),
            msg = tx("50회 반복");
          const history: number[][] = [];
          for (let i = 0; i <= 50; i++) {
            const v = f(x);
            if (!Number.isFinite(v)) {
              msg = tx("정의역 이탈");
              break;
            }
            const d = attempt(() => slope(f, x));
            history.push([i, x, v, d.ok ? d.value : NaN]);
            if (Math.abs(v) <= tol) {
              msg = tx("잔차 기준 도달");
              break;
            }
            if (!d.ok || Math.abs(d.value) < 1e-15) {
              msg = tx("기울기 계산 불가");
              break;
            }
            if (x === x - v / d.value) {
              msg = tx("계산 정밀도 한계");
              break;
            }
            x -= v / d.value;
          }
          return {
            a,
            b,
            f,
            candidates,
            history,
            msg,
            bracket: attempt(() => bisect(f, a, b)),
          };
        }}
      >
        {(r) => (
          <>
            <Metrics
              rows={[
                [tx("구간 내 근 후보"), r.candidates.length, tx("개")],
                [tx("양 끝 이분법"), r.bracket.ok ? r.bracket.value : tx("부호 확인")],
                [tx("뉴턴법"), r.msg],
              ]}
            />
            <Plot
              title={tx("근의 위치")}
              x={[r.a, r.b]}
              series={[{ name: s.raw, data: curve(r.f, [r.a, r.b]) }]}
              marks={r.candidates
                .slice(0, 14)
                .map((x) => ({ p: [x, 0], text: fmt(x, 5) }))}
            />
            <DataTable
              name="zero"
              title={tx("구간 탐색")}
              head={["x", tx("잔차 f(x)"), tx("기준 충족")]}
              rows={r.candidates.map((x) => [
                x,
                r.f(x),
                Math.abs(r.f(x)) <= scalar(s.tol) ? tx("예") : tx("아니요"),
              ])}
              expand
            />
            <DataTable
              name="newton"
              title={tx("뉴턴법 수렴 과정")}
              head={[tx("반복"), "x", "f(x)", tx("수치 미분")]}
              rows={r.history}
              expand
            />
          </>
        )}
      </Result>
      <Method>
        <p>
          {tx("표본 사이 부호 변화와 절댓값이 작은 지점을 찾아 최대 128개의 후보를 제시합니다. 양 끝 이분법은 구간 전체를 사용합니다. 뉴턴법은 구간 제한 없이 지정한 초깃값에서 출발합니다. 결과의 잔차를 직접 확인하세요.")}
        </p>
      </Method>
    </Split>
  );
}
export function Series() {
  const [mode, pick] = useCell("seriesKind", "fourier"),
    isTaylor = mode === "taylor";
  const base = isTaylor
    ? { raw: "exp(x)", a: "-2", b: "2", n: "6", p: "0", q: "1" }
    : { raw: "x", a: "-pi", b: "pi", n: "12", p: "1024", q: "0" };
  const [s, set, patch] = useFields("series" + mode, base);
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("전개 조건")}
            actions={<Reset onClick={() => patch(base)} />}
          >
            <Seg
              label={tx("급수")}
              items={[
                ["fourier", tx("푸리에 급수")],
                ["taylor", tx("테일러 급수")],
              ]}
              value={mode}
              set={pick}
            />
            <Field label="f(x)" value={s.raw} mono set={(v) => set("raw", v)} />
            <Fields
              fields={s}
              set={set}
              items={[
                ["a", tx("x 시작")],
                ["b", tx("x 끝")],
                ["n", isTaylor ? tx("전개 차수") : tx("고조파 수")],
                ["p", isTaylor ? tx("중심점") : tx("표본 수")],
              ]}
            />
            {isTaylor && (
              <Field label={tx("비교점")} value={s.q} set={(v) => set("q", v)} mono />
            )}
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      <Result
        calc={() => {
          const [a, b] = interval(s.a, s.b),
            n = number(s.n);
          if (isTaylor)
            return {
              kind: "taylor" as const,
              a,
              b,
              ...taylor(s.raw, scalar(s.p), n, scalar(s.q)),
            };
          return {
            kind: "fourier" as const,
            a,
            b,
            ...fourier(s.raw, a, b, number(s.p), n),
          };
        }}
      >
        {(r) => (
          <>
            {r.kind === "taylor" ? (
              <Metrics
                rows={[
                  [tx("비교점 원함수"), r.val],
                  [tx("근사"), r.approx],
                  [tx("절대 오차"), Math.abs(r.approx - r.val)],
                ]}
              />
            ) : (
              <Metrics
                rows={[
                  [tx("기본 각주파수"), r.omega],
                  [tx("직류 성분"), r.coeffs[0].A / 2],
                  [tx("표본 RMSE"), r.error],
                ]}
              />
            )}
            <Plot
              title={tx("원함수와 부분합")}
              series={[
                { name: tx("원함수"), data: curve(r.f, [r.a, r.b]) },
                {
                  name: tx("근사"),
                  data: sample(r.fit, r.a, r.b, 1501),
                  dash: true,
                },
              ]}
            />
            {r.kind === "taylor" ? (
              <DataTable
                name="taylor"
                title={tx("(x − x₀) 거듭제곱의 계수")}
                head={[tx("차수"), tx("계수")]}
                rows={r.coefficients.map((c, i) => [i, c])}
                expand
              />
            ) : (
              <>
                <Panel title={tx("푸리에 계수")}>
                  <TeX math="\\frac{a_0}{2}+\\sum_{k=1}^N a_k\\cos(k\\omega(x-x_{\\min}))+b_k\\sin(k\\omega(x-x_{\\min}))" />
                </Panel>
                <DataTable
                  name="fourier"
                  title={tx("주파수 성분")}
                  head={["k", "aₖ", "bₖ", tx("진폭")]}
                  rows={r.coeffs.map((v) => [v.k, v.A, v.B, v.amplitude])}
                  expand
                />
              </>
            )}
          </>
        )}
      </Result>
      <Method>
        <p>
          {isTaylor
            ? tx("기호 미분으로 중심점 도함수와 팩토리얼을 계산합니다. 10차까지 지원하며 복합 함수는 연산량에 따라 제한됩니다. 수렴 반경은 별도로 확인하세요.")
            : tx("양 끝을 한 주기로 두고 오른쪽 끝을 제외한 균일 표본에서 계수를 근사합니다. 종점에서 불연속이 생기면 깁스 현상이 나타날 수 있습니다.")}
        </p>
      </Method>
    </Split>
  );
}
