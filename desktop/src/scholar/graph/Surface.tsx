import { tx } from "../labels";
import { useRef, useMemo, type PointerEvent } from "react";
import { FileChartLine, ImageDown, RotateCcw } from "lucide-react";
import {
  Field,
  Fields,
  Panel,
  Split,
  Metrics,
  IconBtn,
  Pick,
  Check,
  DataTable,
  Result,
  useFields,
  useCell,
  Reset,
  Seg,
} from "../kit";
import { clamp, fmt, integer, number } from "../math/numeric";
import { report, saveVector } from "../io";
import { interval } from "../math/input";
import { surface } from "./curves";
import { SyntaxHelp } from "../math/syntax-help";
const defaults = {
  raw: "sinc(2sqrt(x^2+y^2))",
  a: "-5",
  b: "5",
  c: "-5",
  d: "5",
  n: "49",
};
const presets: [string, string][] = [
  ["sinc(2sqrt(x^2+y^2))", "원형 파동"],
  ["sin(x)cos(y)", "정현파"],
  ["x^2-y^2", "안장면"],
  ["exp(-.5(x^2+y^2))", "이차원 정규형"],
  ["", "직접 입력"],
];
export default function Surface() {
  const [u, set, patch] = useFields("surface", defaults);
  const [mesh, toggle] = useCell("mesh", true);
  // The camera belongs to the project too. Rotating it must not reparse
  // the expression or run an 81 x 81 grid of samples again.
  const result = useMemo(() => (
    <Result
      calc={() =>
        surface(
          u.raw,
          interval(u.a, u.b, "x"),
          interval(u.c, u.d, "y"),
          integer(number(u.n), 9, 81),
        )
      }
    >
      {(s) => <Chart data={s} mesh={mesh} name={u.raw} />}
    </Result>
  ), [u.raw, u.a, u.b, u.c, u.d, u.n, mesh]);
  return (
    <Split
      controls={
        <>
          <Panel
            title={tx("곡면 설정")}
            actions={<Reset onClick={() => patch(defaults)} />}
          >
            <Pick
              label={tx("예제")}
              value={presets.find(([k]) => u.raw === k)?.[0] || ""}
              items={presets.map(([k, v]) => [k, tx(v)] as const)}
              set={(v) => set("raw", v)}
            />
            <Field
              label="z = f(x, y)"
              mono
              value={u.raw}
              set={(v) => set("raw", v)}
            />
            <Fields
              fields={u}
              set={set}
              items={[
                ["a", tx("x 시작")],
                ["b", tx("x 끝")],
                ["c", tx("y 시작")],
                ["d", tx("y 끝")],
              ]}
            />
            <Pick
              label={tx("표본 격자")}
              value={u.n}
              set={(v) => set("n", v)}
              items={["25", "33", "49", "65", "81"].map((s) => [
                s,
                s + " × " + s,
              ])}
            />
            <Check label={tx("격자선")} checked={mesh} set={toggle} />
          </Panel>
          <SyntaxHelp />
        </>
      }
    >
      {result}
    </Split>
  );
}
function Chart({
  data,
  mesh,
  name,
}: {
  data: ReturnType<typeof surface>;
  mesh: boolean;
  name: string;
}) {
  const { xs, ys, values, lo, hi, count } = data;
  const svg = useRef<SVGSVGElement>(null),
    moving = useRef<[number, number, number, number, number] | null>(null);
  const [view, set] = useCell(
    "angle",
    { a: -40, b: 34 },
    (v: any) => v && Number.isFinite(v.a) && Number.isFinite(v.b),
  );
  const [mode, change] = useCell("surfaceMode", "3d");
  const top = mode === "top",
    yaw = ((top ? 0 : view.a) * Math.PI) / 180,
    pitch = ((top ? 90 : view.b) * Math.PI) / 180;
  const sine = Math.sin(yaw),
    cos = Math.cos(yaw),
    s = Math.sin(pitch),
    c = Math.cos(pitch);
  const w = 866,
    h = 520,
    scale = top ? 185 : 169;
  const dx = (i: number) => (2 * i) / (xs.length - 1) - 1,
    dz = (v: number) => (hi === lo ? 0 : ((v - lo) / (hi - lo) - 0.5) * 1.23);
  const proj = (x: number, y: number, z: number) => [
    w / 2 + scale * (x * cos - y * sine),
    h / 2 - scale * ((x * sine + y * cos) * s + z * c),
  ];
  const pal = [
    [47, 45, 125],
    [39, 96, 170],
    [28, 141, 163],
    [72, 183, 147],
    [225, 209, 94],
    [255, 164, 85],
  ];
  const color = (p: number) => {
    const z = clamp(p, 0, 0.999999) * (pal.length - 1),
      i = Math.floor(z);
    return (
      "rgb(" +
      pal[i]
        .map((v, j) => Math.round(v + (z - i) * (pal[i + 1][j] - v)))
        .join(",") +
      ")"
    );
  };
  const grid = useMemo(() => {
    const heights = values.map(row => row.map(dz));
    const cells: { i: number; j: number; fill: string }[] = [];
    for (let j = 0; j < ys.length - 1; j++) {
      for (let i = 0; i < xs.length - 1; i++) {
        const val = (values[j][i] + values[j + 1][i] + values[j + 1][i + 1] + values[j][i + 1]) / 4;
        if (Number.isFinite(val)) cells.push({
          i, j, fill: color(hi === lo ? 0.5 : (val - lo) / (hi - lo)),
        });
      }
    }
    return { heights, cells };
  }, [data]);
  const patches = useMemo(() => {
    const nodes = grid.heights.map((row, j) => row.map((z, i) => {
      const [x, y] = proj(dx(i), dx(j), z);
      return x.toFixed(2) + "," + y.toFixed(2);
    }));
    return grid.cells.map(({ i, j, fill }) => ({
      depth: dx(i) * sine + dx(j) * cos,
      points: [nodes[j][i], nodes[j][i + 1], nodes[j + 1][i + 1], nodes[j + 1][i]].join(" "),
      fill,
    })).sort((a, b) => b.depth - a.depth);
  }, [grid, yaw, pitch]);
  const samples = useMemo(() => (
    <DataTable
      title={tx("곡면 표본")}
      name="surface"
      head={["x", "y", "z"]}
      rows={ys.flatMap((y, j) => xs.map((x, i) => [x, y, values[j][i]]))}
    />
  ), [data]);
  const [bx, by] = [sine < 0 ? 1 : -1, cos < 0 ? 1 : -1];
  const axis = (p: number[], q: number[], text: string, key: string, d = 0) => (
    <g key={key}>
      <line
        x1={p[0]}
        y1={p[1]}
        x2={q[0]}
        y2={q[1]}
        stroke="#8092af"
        strokeWidth="1.5"
      />
      <text
        x={q[0]}
        y={q[1] + d}
        fill="#495b79"
        fontSize="15"
        textAnchor="middle"
      >
        {text}
      </text>
    </g>
  );
  const p = proj(bx, by, -0.66);
  function finishDrag(e: PointerEvent<SVGSVGElement>) {
    if (moving.current?.[4] === e.pointerId) moving.current = null;
  }
  function drag(e: PointerEvent<SVGSVGElement>) {
    if (moving.current && moving.current[4] === e.pointerId) {
      const [x, y, a, b] = moving.current;
      set({
        a: (a + (e.clientX - x) * 0.42) % 360,
        b: clamp(b + (e.clientY - y) * 0.26, 6, 87),
      });
    }
  }
  return (
    <>
      <Panel
        title="z = f(x, y)"
        actions={
          <>
            <Seg
              label={tx("시점")}
              items={[
                ["3d", tx("입체")],
                ["top", tx("위에서")],
              ]}
              value={mode}
              set={change}
            />
            <IconBtn label={tx("시점 초기화")} onClick={() => set({ a: -40, b: 34 })}>
              <RotateCcw />
            </IconBtn>
            <IconBtn
              label={tx("곡면 PNG")}
              onClick={() => saveVector(svg.current!, "surface").catch(report)}
            >
              <ImageDown />
            </IconBtn>
            <IconBtn
              label={tx("곡면 SVG")}
              onClick={() =>
                saveVector(svg.current!, "surface", "svg").catch(report)
              }
            >
              <FileChartLine />
            </IconBtn>
          </>
        }
      >
        <svg
          ref={svg}
          role="img"
          aria-label={tx("곡면 {0}", name)}
          style={{
            display: "block",
            width: "100%",
            maxHeight: 525,
            touchAction: "none",
            cursor: top ? "default" : "grab",
            borderRadius: 9,
            background: "#f9fbfe",
          }}
          viewBox={`0 0 ${w} ${h}`}
          onPointerDown={(e) => {
            if (top || e.button !== 0 || moving.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            moving.current = [e.clientX, e.clientY, view.a, view.b, e.pointerId];
          }}
          onPointerMove={drag}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
        >
          <g fontFamily="Segoe UI, sans-serif" pointerEvents="none">
            {patches.map((p, i) => (
              <polygon
                key={i}
                points={p.points}
                fill={p.fill}
                stroke={mesh ? "#132f57" : p.fill}
                strokeOpacity={mesh ? 0.24 : 1}
                strokeWidth={mesh ? 0.8 : 1}
              />
            ))}
            {axis(
              p,
              proj(-bx * 1.09, by, -0.66),
              "x  " + fmt(bx < 0 ? xs.at(-1)! : xs[0], 4),
              "x",
              16,
            )}
            {axis(
              p,
              proj(bx, -by * 1.09, -0.66),
              "y  " + fmt(by < 0 ? ys.at(-1)! : ys[0], 4),
              "y",
              -9,
            )}
            {!top && axis(p, proj(bx, by, 0.67), "z", "z", -7)}
            {Array.from({ length: 110 }, (_, i) => (
              <rect
                key={i}
                x={w - 78}
                y={374 - i * 2.2}
                width={14}
                height={2.6}
                fill={color(i / 109)}
              />
            ))}
            <g fontSize="14" textAnchor="middle" fill="#415573">
              <text x={w - 71} y={120}>
                {fmt(hi, 5)}
              </text>
              <text x={w - 71} y={398}>
                {fmt(lo, 5)}
              </text>
            </g>
            <text x={28} y={26} fill="#415573" fontSize="15">
              z = {name.slice(0, 90)}
            </text>
          </g>
        </svg>
        <small>{tx("축별 축척 / 선형 보간")}</small>
      </Panel>
      <Metrics
        rows={[
          [tx("격자 최솟값"), lo],
          [tx("격자 최댓값"), hi],
          [tx("유효한 점"), count],
          [tx("제외된 점"), xs.length * ys.length - count],
        ]}
      />
      {samples}
    </>
  );
}
