import { tx } from "../labels";
import {
  Panel,
  Field,
  Fields,
  Split,
  Result,
  Metrics,
  DataTable,
  Method,
  TeX,
  Seg,
  useFields,
  useCell,
  Reset,
} from "../kit";
import {
  fmt,
  attempt,
  bisect,
  number,
  integer,
  sample,
  slope,
  roots,
} from "../math/numeric";
import { interval, scalar } from "../math/input";
import { SyntaxHelp } from "../math/syntax-help";
import { fn1 } from "../math/expressions";
import { Plot } from "../plot";
import { curve } from "../graph/curves";
import { fourier, taylor } from "./methods";
export { Calculus } from "./CalculusDesk";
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
