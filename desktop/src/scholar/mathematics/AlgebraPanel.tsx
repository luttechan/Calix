import { tx } from "../labels";
import { useMemo } from "react";
import {
  Panel,
  Pick,
  Row,
  Field,
  Split,
  FileBtn,
  DataTable,
  Method,
  Metrics,
  Grid,
  InfoBox,
  Seg,
  Copy,
  Reset,
  useFields,
  useCell,
} from "../kit";
import { matrix, scalar } from "../math/input";
import { fmt, attempt } from "../math/numeric";
import { matrixOp, eigen, analyseMatrix, type Rows } from "../math/algebra";
import { Plot } from "../plot";
import { readText, readCSV } from "../io";
export function MatrixTable({
  name,
  m,
  expand = false,
  unit = "matrix",
}: {
  name: string;
  m: Rows;
  expand?: boolean;
  unit?: string;
}) {
  if (!m?.length) return null;
  return (
    <DataTable
      title={name}
      name={unit}
      head={[tx("행 / 열"), ...m[0].map((_, i) => String(i + 1))]}
      rows={m.map((r, i) => [i + 1, ...r])}
      expand={expand}
    />
  );
}
export function matrixString(m: Rows) {
  return m.map((r) => r.join("\t")).join("\n");
}
export const complexLabel = (a: number, b: number) =>
  b === 0
    ? fmt(a, 10)
    : fmt(a, 10) + (b < 0 ? " − " : " + ") + fmt(Math.abs(b), 10) + "i";
const presets = [
  { get name() { return tx("정사각 연립식"); }, a: "4 1 0\n1 4 1\n0 1 3", b: "1\n2\n3" },
  {
    get name() { return tx("최소제곱"); },
    a: "1 0\n1 1\n1 2\n1 3\n1 4",
    b: "2\n2.9\n4.2\n4.8\n6.1",
  },
  { get name() { return tx("비정칙 행렬"); }, a: "1 2 3\n2 4 6\n3 2 1", b: "1\n2\n3" },
  { get name() { return tx("회전 변환"); }, a: "0 -1\n1 0", b: "1\n0" },
  { get name() { return tx("미결정계"); }, a: "1 2 3\n2 5 8", b: "3\n7" },
];
export default function Algebra() {
  const [u, set, patch] = useFields("matrix", {
    a: presets[0].a,
    b: presets[0].b,
    rel: "",
    op: "product",
  });
  const [task, mode] = useCell("matrixTask", "solve");
  const eigenmode = task === "eigen",
    opmode = task === "ops",
    needsB =
      task === "solve" || (opmode && !["transpose", "gram"].includes(u.op));
  const calc = useMemo(
    () =>
      attempt(() => {
        const a = matrix(u.a, 100);
        if (eigenmode) return { kind: "eigen" as const, r: eigen(a) };
        const b = needsB ? matrix(u.b, 100) : null;
        if (opmode)
          return { kind: "op" as const, r: matrixOp(a, b || [], u.op) };
        const rel = u.rel.trim()
          ? scalar(u.rel, tx("상대 문턱"), 0, 0.99)
          : undefined;
        return { kind: "svd" as const, r: analyseMatrix(a, b, rel) };
      }),
    [u, task],
  );
  const [i, select] = useCell("eigenIndex", "0");
  async function imported(k: "a" | "b", f: File) {
    const s = await readText(f, 1);
    const rows = /[,;\t]/.test(s)
      ? readCSV(s).map((r) => r.map((v) => scalar(v)))
      : matrix(s, 100);
    matrix(matrixString(rows));
    set(k, matrixString(rows));
  }
  const field = (k: "a" | "b") => (
    <>
      <Field
        mono
        label={tx("행렬 {0}", k.toUpperCase())}
        value={u[k]}
        set={(v) => set(k, v)}
        area={k === "a" ? 5 : 3}
      />
      <Row className="end">
        <FileBtn
          accept=".txt,.csv,.tsv"
          onFiles={async ([f]) => imported(k, f)}
        >
          {k.toUpperCase()} {tx("가져오기")}
        </FileBtn>
        <Copy value={u[k]} />
      </Row>
    </>
  );
  return (
    <Split
      side={326}
      controls={
        <>
          <Panel
            title={tx("행렬 입력")}
            actions={
              <Reset onClick={() => patch({ ...presets[0], rel: "" })} />
            }
          >
            <Pick
              label={tx("예제")}
              items={[
                ["-1", tx("직접 입력")],
                ...presets.map((v, j) => [String(j), v.name] as const),
              ]}
              value={String(
                presets.findIndex((v) => v.a === u.a && v.b === u.b),
              )}
              set={(v) => {
                if (+v >= 0) patch({ a: presets[+v].a, b: presets[+v].b });
              }}
            />
            {field("a")}
            {needsB && field("b")}
            {opmode ? (
              <Pick
                label={tx("행렬 연산")}
                value={u.op}
                set={(v) => set("op", v)}
                items={[
                  ["product", "A B"],
                  ["sum", "A + B"],
                  ["diff", "A − B"],
                  ["transpose", "Aᵀ"],
                  ["gram", "Aᵀ A"],
                ]}
              />
            ) : (
              !eigenmode && (
                <Field
                  label={tx("상대 문턱 (rcond)")}
                  mono
                  value={u.rel}
                  placeholder={tx("자동")}
                  set={(v) => set("rel", v)}
                />
              )
            )}
            <small>{tx("최대 100 × 100 / 공백 또는 쉼표 구분 / 머리글 제외")}</small>
          </Panel>
          <Method title={tx("계산 방법")}>
            <p>
              {tx("특잇값이 최대 특잇값과 상대 임계값의 곱을 초과할 때만 역수를 취합니다. 자동 임계값은 행 수와 열 수 중 큰 값에 배정밀도 기계 엡실론을 곱한 값입니다.")}
            </p>
            <p>
              {tx("연립식은 특잇값 분해로 잔차를 최소화합니다. 해가 여러 개면 크기가 가장 작은 해를 표시합니다. 조건수가 클수록 입력 오차에 민감합니다.")}
            </p>
          </Method>
        </>
      }
    >
      <Panel className="corpus-top">
        <Seg
          label={tx("선형대수 연산")}
          value={task}
          set={mode}
          items={[
            ["solve", "AX = B"],
            ["svd", tx("특잇값 분해")],
            ["eigen", tx("고유값과 벡터")],
            ["ops", tx("행렬 연산")],
          ]}
        />
      </Panel>
      {!calc.ok ? (
        <InfoBox error>{calc.error}</InfoBox>
      ) : calc.value.kind === "op" ? (
        <>
          <Panel
            title={tx("결과 행렬")}
            actions={<Copy value={matrixString(calc.value.r)} />}
          >
            <Metrics
              rows={[
                [tx("행"), calc.value.r.length],
                [tx("열"), calc.value.r[0].length],
              ]}
            />
          </Panel>
          <MatrixTable name={tx("연산 결과")} m={calc.value.r} expand />
        </>
      ) : calc.value.kind === "eigen" ? (
        (() => {
          const { symmetric, values } = calc.value.r,
            j = values[+i] ? +i : 0,
            v = values[j];
          return (
            <>
              <Metrics
                rows={[
                  [tx("행렬"), symmetric ? tx("대칭") : tx("비대칭")],
                  [tx("고유값 수"), values.length],
                  [tx("최대 잔차"), Math.max(...values.map((x) => x.error))],
                ]}
              />
              <DataTable
                title={tx("고유값과 잔차")}
                description={tx("잔차는 ‖Av − λv‖₂입니다.")}
                name="eigenvalues"
                head={[tx("번호"), tx("실수부"), tx("허수부"), tx("잔차")]}
                rows={values.map((z, k) => [k + 1, z.re, z.im, z.error])}
                expand
              />
              <Panel
                title={tx("정규화한 고유벡터")}
                actions={
                  <Pick
                    compact
                    label={tx("고유값")}
                    items={values.map((x, i) => [
                      String(i),
                      String(i + 1) + "　" + complexLabel(x.re, x.im),
                    ])}
                    value={String(j)}
                    set={select}
                  />
                }
              >
                <Grid
                  head={[tx("성분"), tx("실수부"), tx("허수부")]}
                  rows={v.sr.map((x, i) => [i + 1, x, v.si[i]])}
                />
              </Panel>
              <DataTable
                title={tx("전체 고유벡터")}
                head={[tx("고유값 번호"), tx("성분"), tx("실수부"), tx("허수부")]}
                rows={values.flatMap((v, j) =>
                  v.sr.map((x, i) => [j + 1, i + 1, x, v.si[i]]),
                )}
                name="eigenvectors"
              />
            </>
          );
        })()
      ) : (
        (() => {
          const r = calc.value.r;
          return (
            <>
              <Metrics
                rows={[
                  [tx("크기"), r.rows + " × " + r.cols],
                  [tx("계수 (rank)"), r.rank],
                  [tx("조건수 κ₂"), r.condition],
                  [
                    tx("행렬식"),
                    r.det === null
                      ? tx("해당 없음")
                      : Number.isFinite(r.det)
                        ? r.det
                        : tx("범위 초과"),
                  ],
                ]}
              />
              {r.condition > 1e10 && (
                <InfoBox>
                  {tx("입력의 작은 변화가 해에 크게 영향을 줄 수 있습니다. 특잇값과 문턱을 확인하세요.")}
                </InfoBox>
              )}
              {task === "solve" ? (
                <>
                  <MatrixTable
                    name={tx("해 X")}
                    unit="solution"
                    m={r.solution}
                    expand
                  />
                  <DataTable
                    title={tx("열별 잔차")}
                    name="residual-norm"
                    head={[tx("B의 열"), "‖AX − B‖₂"]}
                    rows={r.error.map((v, j) => [j + 1, v])}
                    expand
                  />
                  <MatrixTable
                    name={tx("잔차 행렬 AX − B")}
                    unit="residuals"
                    m={r.residual}
                  />
                </>
              ) : (
                <>
                  <Plot
                    title={tx("특잇값")}
                    series={[
                      {
                        name: "σ",
                        data: r.s.map((v, i) => [i + 1, v]),
                        bars: true,
                        area: 0,
                      },
                    ]}
                    labelX={tx("번호")}
                    labelY="σ"
                    filename="singular-values"
                    h={260}
                  />
                  <MatrixTable name={tx("왼쪽 특이벡터 U")} m={r.U} unit="u" />
                  <MatrixTable
                    name={tx("오른쪽 특이벡터 전치 Vᵀ")}
                    m={r.Vt}
                    unit="vt"
                  />
                </>
              )}
              <Metrics
                rows={[
                  [tx("특잇값 문턱"), r.tol],
                  [tx("상대 복원 오차"), r.relative],
                ]}
              />
              <DataTable
                name="singular"
                head={[tx("번호"), tx("특잇값"), tx("사용 여부")]}
                rows={r.s.map((v, j) => [
                  j + 1,
                  v,
                  v > r.tol ? tx("사용") : tx("생략"),
                ])}
                title={tx("Σ 대각 성분")}
              />
              <MatrixTable
                name={
                  r.square && r.rank === r.cols ? tx("역행렬 A⁻¹") : tx("유사역행렬 A⁺")
                }
                unit="inverse"
                m={r.inverse}
              />
            </>
          );
        })()
      )}
    </Split>
  );
}
