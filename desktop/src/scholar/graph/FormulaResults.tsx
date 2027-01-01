import { useMemo, useState } from "react";
import { ArrowRight, Calculator, Copy as CopyIcon } from "lucide-react";
import { Btn, Copy, CSV, InfoBox, Pager, Pick, Row, TeX, useLab } from "../kit";
import { tx } from "../labels";
import { copy } from "../io";
import { parse, tex } from "../math/expressions";
import { fmt, type Extent } from "../math/numeric";
import { type RealForm } from "../math/realForm";
import { coordinate, equation, type AnalysisCurve, type pointAnalysis } from "./analysis";
import { segmentForms } from "./chord";
import { signStudy, variation } from "./polynomialStudy";
import type { integratePair } from "./integratePair";
import { maxPoints, type Equation, type Solution, type PairPoint } from "./exactMeetings";
import { pieceEquation } from "./polyArea";

export function FormulaLine({ label, value }: { label: string; value: Equation }) {
  return (
    <div className="study-line">
      {label && <span className="study-label">{label}</span>}
      <div className="study-math" tabIndex={0} dir="ltr">
        <TeX math={value.math} inline />
      </div>
      <div className="study-tools">
        <Copy value={value.text} label={label + " " + tx("식 복사")} />
        <Btn
          look="flat"
          aria-label={label + " " + tx("LaTeX 복사")}
          title={tx("LaTeX 복사")}
          onClick={() => void copy(value.math)}
        >
          TeX
        </Btn>
      </div>
    </div>
  );
}
function approximation(x: RealForm) {
  return x.exact && String(x.value) !== x.text;
}
function valueRow(key: string, x: RealForm): Equation {
  return {
    math: key + (x.exact ? "=" : "\\approx ") + x.math,
    text: key + (x.exact ? " = " : " ≈ ") + x.text,
  };
}
export function InputEquation({ current, other }: { current: AnalysisCurve; other?: AnalysisCurve }) {
  return <FormulaLine label={other ? tx("교점 방정식") : tx("방정식")} value={equation(current, other)} />;
}
function UseCoordinate({ point, deg }: { point: PairPoint; deg: boolean }) {
  const { route } = useLab();
  return (
    <Row className="tight">
      <Btn icon={<CopyIcon />} onClick={() => void copy(point.x.text)}>
        {tx("x 좌표 복사")}
      </Btn>
      <Btn icon={<CopyIcon />} onClick={() => void copy(point.y.text)}>
        {tx("y 좌표 복사")}
      </Btn>
      {(["x", "y"] as const).map((v) => (
        <Btn
          key={v}
          icon={<Calculator />}
          title={tx("계산기에서 열기")}
          onClick={() =>
            route("calculator", "standard", {
              "calculator.raw": point[v].text,
              "calculator.domain": "real",
              "calculator.angle": deg ? "deg" : "rad",
              "calculator.functionSnapshot": null,
            })
          }
        >
          {v}
        </Btn>
      ))}
    </Row>
  );
}
export const perPage = 6;
function TableValue({ value }: { value: RealForm }) {
  return (
    <span className="study-value" dir="ltr">
      <TeX inline math={value.exact ? value.math : "\\approx " + value.math} />
      {approximation(value) && <small>≈ {fmt(value.value, 9)}</small>}
    </span>
  );
}
function Between({
  points,
  index,
  deg,
  choose,
}: {
  points: PairPoint[];
  index: number;
  deg: boolean;
  choose: (a: PairPoint, b: PairPoint) => void;
}) {
  const [second, setSecond] = useState(-1);
  const end =
    second >= 0 && second < points.length && second !== index
      ? second
      : index + 1 < points.length
        ? index + 1
        : index - 1;
  const [u, v] = index < end ? [index, end] : [end, index];
  const a = points[u],
    b = points[v];
  if (!a || !b || a.x.value === b.x.value) return null;
  const span = segmentForms(a, b, u, v, deg);
  return (
    <div className="study-interval">
      <Row className="tight">
        <span>{tx("두 점 사이")}</span>
        <b dir="ltr">P{index + 1}</b>
        <ArrowRight size={13} />
        <Pick
          compact
          label={tx("끝점")}
          items={points.flatMap((_, i) => (index === i ? [] : [[String(i), "P" + (i + 1)]]))}
          value={String(end)}
          set={(v) => setSecond(Number(v))}
        />
        <Btn look="tone" onClick={() => choose(a, b)}>
          {tx("넓이 구하기")}
        </Btn>
      </Row>
      <details>
        <summary>{tx("거리와 평균변화율")}</summary>
        <FormulaLine label={tx("거리")} value={span.distance} />
        <FormulaLine label={tx("평균변화율")} value={span.rate} />
        <FormulaLine label={tx("중점")} value={coordinate(span.midpoint, "M")} />
        {span.chord && <FormulaLine label={tx("두 점을 지나는 직선")} value={span.chord} />}
      </details>
    </div>
  );
}

export function MeetingList({
  result,
  current,
  other,
  bounds,
  limits,
  deg,
  index,
  setIndex,
  at,
  range,
}: {
  result: Solution;
  current: AnalysisCurve;
  other?: AnalysisCurve;
  bounds: Extent;
  limits?: [string, string];
  deg: boolean;
  index: number;
  setIndex: (n: number) => void;
  at: (p: PairPoint, mode: string) => void;
  range: (a: PairPoint, b: PairPoint) => void;
}) {
  const { points, steps } = result;
  const selected = points[index];
  const page = Math.floor(index / perPage);
  const prefix = other ? tx("교점") : tx("근");
  const label = (i: number) => "P_{" + (i + 1) + "}";
  const coords = points.map((p, i) => coordinate(p, label(i)));
  const problem = equation(current, other);
  const domain: [string, string] = limits ?? [String(bounds[0]), String(bounds[1])];
  const [left, right] = domain;
  const study = useMemo(
    () => signStudy(current, other, result, bounds, [left, right]),
    [current, other, result, bounds, left, right],
  );
  const order = study?.orders[index] ?? 0;
  const signs: Equation[] = [];
  if (study?.positive) signs.push(study.positive);
  if (study?.negative) signs.push(study.negative);
  if (study?.pair) signs.push(valueRow("x_1+x_2", study.pair.sum), valueRow("x_1 x_2", study.pair.product));
  const interval = {
    math: tex(parse(domain[0], [])) + "\\le x\\le " + tex(parse(domain[1], [])),
    text: domain[0] + " <= x <= " + domain[1],
  };
  const summary = [
    problem,
    {
      math: interval.math + "\\quad\\mathrm{" + (deg ? "DEG" : "RAD") + "}",
      text: interval.text + " (" + (deg ? "DEG" : "RAD") + ")",
    },
    ...steps,
    ...coords,
    ...signs,
  ];
  const count = result.overflow ? tx("{0}개 이상", maxPoints) : tx("{0}개", points.length);
  return (
    <div className="study-results">
      <div className="study-summary">
        <strong>{result.all ? tx("같은 식") : prefix + " " + count}</strong>
        <span className="study-domain" dir="ltr">
          <TeX inline math={interval.math} />
          {deg ? "DEG" : "RAD"}
        </span>
      </div>
      <InputEquation current={current} other={other} />
      {!!(steps.length + signs.length) && !result.all && (
        <details className="study-steps">
          <summary>{tx("풀이 과정")}</summary>
          {steps.map((s, i) => (
            <FormulaLine key={i} label={String(i + 1)} value={s} />
          ))}
          {signs.map((s, i) => (
            <FormulaLine key={"s" + i} label={String(steps.length + i + 1)} value={s} />
          ))}
        </details>
      )}
      {result.all ? (
        <InfoBox>
          {other ? tx("두 그래프가 구간 전체에서 겹칩니다.") : tx("구간의 모든 x가 해입니다.")}
        </InfoBox>
      ) : result.overlap ? (
        <InfoBox>{tx("일부 구간에서 식이 일치해 고립된 점만 표시합니다.")}</InfoBox>
      ) : !points.length ? (
        <InfoBox>
          {result.approximate
            ? tx("이 구간에서 수치해를 찾지 못했습니다.")
            : tx("이 구간에 실근이 없습니다.")}
        </InfoBox>
      ) : null}
      {!!points.length && selected && (
        <>
          <div className="study-points">
            <div className="study-head" dir="ltr">
              <span>{tx("점")}</span>
              <span>x</span>
              <span>y</span>
              <span />
            </div>
            {points.slice(page * perPage, (page + 1) * perPage).map((p, j) => {
              const i = j + page * perPage;
              return (
                <div className="study-row" dir="ltr" key={i} data-active={i === index}>
                  <button
                    type="button"
                    className="point-pick"
                    aria-pressed={i === index}
                    aria-label={coords[i].text}
                    onClick={() => setIndex(i)}
                  >
                    <span className="study-id">P{i + 1}</span>
                    <TableValue value={p.x} />
                    <TableValue value={p.y} />
                  </button>
                  <Copy
                    label={"P" + (i + 1) + " " + tx("좌표 복사")}
                    value={"(" + p.x.text + ", " + p.y.text + ")"}
                  />
                </div>
              );
            })}
          </div>
          <Pager count={Math.ceil(points.length / perPage)} page={page} set={(i) => setIndex(i * perPage)} />
          <div className="study-use">
            <Row className="tight">
              <strong dir="ltr">P{index + 1}</strong>
              {order > 1 && (
                <span>
                  {tx("{0}중근", order)} ({order % 2 ? tx("접하면서 교차") : tx("접함")})
                </span>
              )}
              <Btn onClick={() => at(selected, "values")}>{tx("함숫값")}</Btn>
              <Btn onClick={() => at(selected, "tangent")}>{tx("접선")}</Btn>
              <UseCoordinate point={selected} deg={deg} />
            </Row>
            {points.length > 1 && <Between points={points} index={index} deg={deg} choose={range} />}
          </div>
        </>
      )}
      <Row className="tight">
        <Btn icon={<CopyIcon />} onClick={() => void copy(summary.map((s) => s.text).join("\n"))}>
          {tx("풀이 복사")}
        </Btn>
        <Btn
          onClick={() =>
            void copy("\\begin{gathered}" + summary.map((s) => s.math).join("\\\\") + "\\end{gathered}")
          }
        >
          {tx("LaTeX 복사")}
        </Btn>
        {!!points.length && (
          <CSV
            name={other ? "intersections" : "roots"}
            rows={[
              ["x", "y", "x (input)", "y (input)", "x (exact)", "y (exact)"],
              ...points.map(({ x, y }) => [
                x.value,
                y.value,
                x.text,
                y.text,
                Number(x.exact),
                Number(y.exact),
              ]),
            ]}
          />
        )}
      </Row>
      {result.approximate && (
        <small className="study-caveat">
          {tx("≈는 근삿값입니다. 서로 가깝거나 접하는 해는 누락될 수 있습니다.")}
        </small>
      )}
      {result.overflow && (
        <small className="study-caveat">
          {tx("처음 {0}개를 표시합니다. x 범위를 좁혀 주세요.", maxPoints)}
        </small>
      )}
    </div>
  );
}
function CurveStudy({
  curve,
  bounds,
  limits,
}: {
  curve: AnalysisCurve;
  bounds: Extent;
  limits?: [string, string];
}) {
  const [a, b] = limits ?? [String(bounds[0]), String(bounds[1])];
  const study = useMemo(() => variation(curve, bounds, [a, b]), [curve, bounds, a, b]);
  if (!study) return null;
  return (
    <details className="study-steps">
      <summary>{tx("증감과 극값")}</summary>
      {study.axis && <FormulaLine label={tx("대칭축")} value={valueRow("x", study.axis)} />}
      {study.increasing && <FormulaLine label={tx("증가")} value={study.increasing} />}
      {study.decreasing && <FormulaLine label={tx("감소")} value={study.decreasing} />}
      {study.points.map(({ turn, point }, i) => (
        <FormulaLine
          key={i}
          label={turn === "max" ? tx("극대점") : turn === "min" ? tx("극소점") : tx("수평 접선")}
          value={coordinate(point, "P_{" + (i + 1) + "}")}
        />
      ))}
      {study.minima.map(({ point }, i) => (
        <FormulaLine
          key={"min" + i}
          label={tx("구간 최솟점")}
          value={coordinate(point, "A_{" + (i + 1) + "}")}
        />
      ))}
      {study.maxima.map(({ point }, i) => (
        <FormulaLine
          key={"max" + i}
          label={tx("구간 최댓점")}
          value={coordinate(point, "B_{" + (i + 1) + "}")}
        />
      ))}
    </details>
  );
}
export function ValueLines({
  result,
  curve,
  tangent,
  deg,
  bounds,
  limits,
}: {
  result: ReturnType<typeof pointAnalysis>;
  curve: AnalysisCurve;
  tangent: boolean;
  deg: boolean;
  bounds: Extent;
  limits?: [string, string];
}) {
  const { point, m, error, derivative } = result;
  const name = "f_{" + (curve.i + 1) + "}";
  return (
    <div className="study-results">
      <FormulaLine label={tx("좌표")} value={coordinate(point)} />
      {derivative && (
        <FormulaLine
          label={tx("도함수")}
          value={{
            math: name + "'(x)=" + derivative.math,
            text: "f" + (curve.i + 1) + "'(x) = " + derivative.text,
          }}
        />
      )}
      {m && <FormulaLine label={tx("기울기")} value={valueRow("m", m)} />}
      {tangent && result.tangent && <FormulaLine label={tx("접선")} value={result.tangent} />}
      {tangent && result.normal && <FormulaLine label={tx("법선")} value={result.normal} />}
      {error && <InfoBox error>{error}</InfoBox>}
      <UseCoordinate point={point} deg={deg} />
      <CurveStudy curve={curve} bounds={bounds} limits={limits} />
    </div>
  );
}
export function IntegralLines({
  result,
  between,
}: {
  result: ReturnType<typeof integratePair>;
  between: boolean;
}) {
  return (
    <div className="study-results">
      <FormulaLine
        label={result.integral.infinite || result.integral.singular ? tx("이상적분") : tx("정적분")}
        value={result.signed}
      />
      {result.size ? (
        <FormulaLine label={between ? tx("두 곡선 사이 넓이") : tx("넓이")} value={result.size} />
      ) : (
        <InfoBox>{tx("넓이의 수렴을 확인할 수 없습니다.")}</InfoBox>
      )}
      {result.worked && result.worked.pieces.length > 0 && (
        <details className="study-steps">
          <summary>{tx("풀이 과정")}</summary>
          <FormulaLine
            label={tx("원시함수")}
            value={{
              text: "F(x) = " + result.worked.primitive.text,
              math: "F(x)=" + result.worked.primitive.math,
            }}
          />
          {result.worked.pieces.map((piece, i) => (
            <FormulaLine key={i} label={"S" + (i + 1)} value={pieceEquation(piece)} />
          ))}
          {result.worked.size && result.worked.pieces.length > 1 && (
            <FormulaLine
              label={tx("넓이")}
              value={{
                text:
                  result.worked.pieces.map((p) => "(" + p.size.text + ")").join(" + ") +
                  " = " +
                  result.worked.size.text,
                math:
                  result.worked.pieces.map((_, i) => "S_{" + (i + 1) + "}").join("+") +
                  "=" +
                  result.worked.size.math,
              }}
            />
          )}
        </details>
      )}
    </div>
  );
}
