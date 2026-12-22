import { ArrowRight } from "lucide-react";
import {
  Panel,
  Row,
  Split,
  Field,
  Pick,
  Btn,
  TeX,
  DataTable,
  Copy,
  Reset,
  Result,
  Method,
  Metrics,
  useFields,
  useLab,
} from "../kit";
import { fmt, engineering } from "../math/numeric";
import { make } from "../model";
import {
  base,
  parseQuantities,
  formatDim,
  evaluateQuantity,
  piGroups,
} from "./dimensions";
const examples = [
  {
    label: "운동에너지",
    input: "m = 350 ± 1.2 g\nv = 36 ± 0.1 km/h",
    formula: "m*v^2/2",
    unit: "J",
  },
  {
    label: "진자의 주기",
    input: "l = 75.4 ± 0.2 cm",
    formula: "2*pi*sqrt(l/g0)",
    unit: "s",
  },
  {
    label: "광자 에너지",
    input: "wavelength = 532 nm",
    formula: "hp*c0/wavelength",
    unit: "eV",
  },
  {
    label: "레이놀즈 수",
    input: "rho = 998 kg/m^3\nv = 1.3 m/s\ndiameter = 35 mm\nmu = 1.002 mPa s",
    formula: "rho*v*diameter/mu",
    unit: "1",
  },
  {
    label: "RC 시정수",
    input: "r = 22 ± 0.5 kΩ\ncap = 47 ± 1 uF",
    formula: "r*cap",
    unit: "ms",
  },
  {
    label: "보의 최대 처짐",
    input: "p = 150 N\nl = 0.8 m\nyoung = 210 GPa\ninertia = 5.4 cm^4",
    formula: "p*l^3/(48*young*inertia)",
    unit: "mm",
  },
];
export default function Quantity() {
  const [f, set, change] = useFields("quantity", examples[0]);
  const { create, project } = useLab();
  return (
    <Split
      controls={
        <>
          <Panel
            title="물리량 계산"
            actions={<Reset onClick={() => change(examples[0])} />}
          >
            <Pick
              label="예제"
              value={String(
                examples.findIndex(
                  (t) => JSON.stringify(t) === JSON.stringify(f),
                ),
              )}
              items={[
                ["-1", "직접 입력"],
                ...examples.map((p, i) => [String(i), p.label] as const),
              ]}
              set={(s) => {
                if (+s >= 0) change(examples[+s]);
              }}
            />
            <Field
              mono
              area={7}
              label="변수와 단위"
              value={f.input}
              set={(s) => set("input", s)}
              help="한 줄에 변수 하나씩 입력. 표준불확도는 값 뒤에 ±로 표기"
            />
            <Field
              mono
              label="계산식"
              value={f.formula}
              set={(s) => set("formula", s)}
            />
            <Field
              mono
              label="결과 단위"
              value={f.unit}
              placeholder="비우면 SI 기본 단위"
              set={(s) => set("unit", s)}
            />
          </Panel>
          <Method title="단위 입력" open>
            <p>
              단위는 대소문자를 구분합니다. 곱은 공백 또는 *로, 나눗셈은 /로
              표시하세요. 분모가 복합 단위이면 괄호로 묶습니다.
            </p>
            <p className="mono">
              kg m/s^2　 J/(mol K)　 mV
              <br />
              MPa　 μF　 cm³　 km/h
            </p>
            <p>
              각도는 rad 또는 deg, 온도는 K, 무차원량은 1을 사용합니다. sin과
              cos는 라디안을 받습니다.
            </p>
          </Method>
        </>
      }
    >
      <Result calc={() => ({ items: parseQuantities(f.input) })}>
        {({ items }) => {
          const calc = () => evaluateQuantity(f.formula, items, f.unit);
          return (
            <>
              <Result calc={calc}>
                {(r) => (
                  <>
                    <Panel
                      title="계산 결과"
                      actions={
                        <Copy
                          label="결과와 단위 복사"
                          value={String(r.value) + " " + r.target}
                        />
                      }
                    >
                      <TeX math={r.formula} />
                      <div className="quantity-answer" data-record="dimension">
                        <strong title={String(r.value)}>
                          {fmt(r.value, 12)}
                        </strong>{" "}
                        <span>{r.target}</span>
                      </div>
                      <small data-record="si">
                        SI 기본 단위　{engineering(r.si, 12)} {r.unit}
                      </small>
                      {items.length > 0 &&
                        items.length <= 12 &&
                        items.some((t) => t.u > 0) &&
                        items.every((t) =>
                          /^[a-z]{1,14}\d{0,2}$/.test(t.name),
                        ) && (
                          <>
                            <Row className="end">
                              <Btn
                                look="tone"
                                icon={<ArrowRight />}
                                onClick={() => {
                                  const q = make(
                                    project.title.slice(0, 58) + " / 불확도",
                                    "physics",
                                  );
                                  q.tabs.physics = "measure";
                                  q.data = {
                                    "physics.measure": {
                                      form: f.formula,
                                      input: items
                                        .map((t) =>
                                          [t.name, t.number, t.u].join(" "),
                                        )
                                        .join("\n"),
                                      corr: "",
                                      k: "2",
                                      runs: "5000",
                                      seed: "42",
                                      unit: r.unit,
                                    },
                                  };
                                  q.memo = [
                                    "자료 출처   " + project.title,
                                    f.formula,
                                    f.input,
                                  ].join("\n");
                                  create(q);
                                }}
                              >
                                새 프로젝트에서 불확도 분석
                              </Btn>
                            </Row>
                            <small>
                              모든 값을 SI 기본 단위로 변환합니다. ±가 없는
                              변수의 표준불확도는 0으로 둡니다.
                            </small>
                          </>
                        )}
                    </Panel>
                  </>
                )}
              </Result>
              <DataTable
                title="기본 단위 환산값"
                name="si-data"
                head={[
                  "변수",
                  "입력",
                  "입력 단위",
                  "SI 값",
                  "SI 표준불확도",
                  "SI 단위",
                ]}
                rows={items.map((t) => [
                  t.name,
                  t.input,
                  t.symbol,
                  t.number,
                  t.u,
                  formatDim(t.d),
                ])}
                expand
              />
              {items.length > 0 && (
                <>
                  <DataTable
                    title="SI 차원행렬"
                    name="dimensions"
                    head={["기본 단위", ...items.map((i) => i.name)]}
                    rows={base.map((b, j) => [b, ...items.map((v) => v.d[j])])}
                  />
                  <Result calc={() => piGroups(items)}>
                    {(q) => (
                      <>
                        <Metrics
                          rows={[
                            ["변수 수", items.length],
                            ["차원행렬 랭크", q.rank],
                            ["독립 무차원수", q.sets.length],
                          ]}
                        />
                        {q.sets.length > 0 && (
                          <DataTable
                            name="pi-groups"
                            title="버킹엄 Π 정리"
                            head={[
                              "조합",
                              "표현",
                              "값",
                              ...items.map((v) => v.name),
                            ]}
                            rows={q.sets.map((t, j) => [
                              "Π" + (j + 1),
                              t.formula,
                              t.value,
                              ...t.alpha,
                            ])}
                            description="변수별 지수와 무차원 조합"
                            expand
                          />
                        )}
                      </>
                    )}
                  </Result>
                </>
              )}
              <Method title="차원 해석의 범위">
                <p>
                  차원행렬에는 입력 변수만 포함합니다. 영공간의 기저는 변수 순서에 따라 달라질 수 있습니다. 실숫값이 없는 조합은 공란으로 표시합니다.
                </p>
                <p>
                  식에는 c0, g0, hp, kb, qe, na를 단위와 함께 반영합니다. 차원이
                  같아도 토크와 에너지처럼 의미가 다른 물리량은 구분해야 합니다.
                </p>
              </Method>
            </>
          );
        }}
      </Result>
    </Split>
  );
}
