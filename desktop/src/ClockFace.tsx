import { memo, useId, type ReactNode } from "react";
import { standardClocks, type ClockId, type ClockReading } from "./clockThemes";

type FaceProps = { clock: ClockId; reading: ClockReading; preview?: boolean };
type Face = ClockReading & { uid: string; preview?: boolean };
const range = (length: number) => Array.from({ length }, (_, i) => i);
const digits = (time: ClockReading) => time.hours + time.minutes + time.seconds;
function Gradient({
  id,
  colors,
  horizontal = false,
}: {
  id: string;
  colors: string[];
  horizontal?: boolean;
}) {
  return (
    <linearGradient id={id} x1="0" x2={horizontal ? "1" : "0"} y1="0" y2={horizontal ? "0" : "1"}>
      {colors.map((color, i) => (
        <stop key={i} offset={i / (colors.length - 1)} stopColor={color} />
      ))}
    </linearGradient>
  );
}
function Glow({ id, blur = 3 }: { id: string; blur?: number }) {
  return (
    <filter id={id} x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation={blur} />
    </filter>
  );
}

// One continuous wire per cathode. Unlit wires remain visible through the glass.
const wires = [
  "M 0 -27 C -17 -27 -17 27 0 27 S 17 -27 0 -27 Z",
  "M -9 -16 L 1 -26 V 26 M -6 26 H 8",
  "M -12 -14 C -12 -32 12 -31 12 -15 C 12 -2 -12 11 -12 26 H 12",
  "M -12 -25 H 12 L -4 -3 C 20 -9 16 29 -1 27 Q -10 27 -13 18",
  "M 7 26 V -26 L -14 10 H 13",
  "M 11 -26 H -10 L -12 -2 C 14 -17 20 25 1 27 Q -10 28 -13 18",
  "M 10 -25 Q -11 -17 -12 9 C -13 33 12 32 12 10 C 12 -9 -9 -8 -12 7",
  "M -13 -25 H 13 L -7 26",
  "M 0 -1 C -14 -6 -14 -27 0 -27 C 14 -27 14 -6 0 -1 C -17 6 -16 27 0 27 C 16 27 17 6 0 -1",
  "M -10 25 Q 11 17 12 -9 C 13 -33 -12 -32 -12 -10 C -12 9 9 8 12 -7",
];
const DialMarks = memo(function DialMarks({ clock, ink }: { clock: ClockId; ink: string }) {
  const index = clock === "index", arabic = clock === "numerals", fine = clock === "fine";
  const radius = 54;
  const angle = (n: number) => "rotate(" + n + ")";
  return <>
    {range(60).map((i) =>
      i % 5 && index ? null : (
        <path
          key={i}
          transform={angle(i * 6)}
          d={"M0 -" + radius + "v" + (i % 5 ? 2 : arabic ? 3 : index ? 10 : i % 15 ? 5 : 9)}
          stroke={ink}
          strokeWidth={i % 5 ? 0.7 : arabic ? 1 : index ? 4 : fine ? 1.3 : 2.4}
          opacity={i % 5 ? 0.44 : 1}
        />
      ),
    )}
    {range(12).map((i) =>
      arabic || (clock === "dial" && i % 3 === 0) ? (
        <text
          key={i}
          x={Math.sin((i * Math.PI) / 6) * (arabic ? 42 : 37)}
          y={-Math.cos((i * Math.PI) / 6) * (arabic ? 42 : 37) + 4}
          fontSize={arabic ? 13 : 12}
          fontWeight="635"
          textAnchor="middle"
          fill={ink}
        >
          {i || 12}
        </text>
      ) : null,
    )}
  </>;
});

function BasicDial({ time, clock }: { time: Face; clock: ClockId }) {
  const dual = clock === "duo",
    fine = clock === "fine",
    arabic = clock === "numerals",
    index = clock === "index";
  const ink = index ? "#edf7f5" : "#172633";
  const angle = (n: number) => "rotate(" + n + ")";
  return (
    <g>
      {dual && (
        <g fill="#f6f7ff" textAnchor="middle">
          <text x="248" y="80" fontSize="64" fontWeight={620} letterSpacing="-2">
            {time.hours}:{time.minutes}
          </text>
          <path d="M171 95h155" stroke="#d4ebe8" opacity=".33" />
          <path d={"M171 95h" + (155 * time.s) / 60} stroke="#baf3de" strokeWidth="3" />
        </g>
      )}
      <g transform={dual ? "translate(74 68) scale(.92)" : "translate(180 68)"}>
        <circle r="64" fill="#192d3b" opacity=".15" />
        <circle
          r="62"
          fill={index ? "#1a2232" : arabic ? "#fffbf2" : "#f7f9fa"}
          stroke="#fffaec"
          strokeWidth={index ? "1.4" : ".5"}
        />
        <DialMarks clock={clock} ink={ink} />
        <g stroke={ink} strokeLinecap="round">
          <path
            d="M0 5V-27"
            strokeWidth={fine ? 1.5 : index ? 6 : 4.2}
            transform={angle((time.h % 12) * 30 + time.m * 0.5 + time.s / 120)}
          />
          <path
            d="M0 7V-43"
            strokeWidth={fine ? 1.2 : index ? 3.2 : 2.7}
            transform={angle(time.m * 6 + time.s / 10)}
          />
        </g>
        <g transform={angle(time.s * 6)} stroke={index ? "#ffc99e" : fine ? "#977352" : "#ee5a3f"}>
          <path d="M0 11V-49" strokeWidth="1.2" />
          <circle r="2.4" fill={ink} />
        </g>
      </g>
    </g>
  );
}
function BasicDigits({ time, clock }: { time: Face; clock: ClockId }) {
  const short = clock === "minimal",
    twelve = clock === "twelve",
    book = clock === "serif",
    mono = clock === "mono";
  const size = short ? 116 : twelve ? 94 : book ? 85 : mono ? 68 : 99;
  const hh = twelve ? String(time.h % 12 || 12).padStart(2, "0") : time.hours;
  return (
    <g fill="#fbfcff" textAnchor="middle">
      {twelve && (
        <text x="42" y="79" fontSize="30" fontWeight={680}>
          {time.h < 12 ? "AM" : "PM"}
        </text>
      )}
      <text
        x={twelve ? 208 : short || mono || book ? 180 : 143}
        y={book ? 93 : mono ? 90 : short ? 107 : 100}
        fontSize={size}
        letterSpacing={book ? 0 : mono ? 1 : short ? -5 : -3}
        fontFamily={book ? "Georgia, Cambria, serif" : mono ? "Consolas, monospace" : undefined}
        fontWeight={short ? 310 : twelve ? 570 : book ? 470 : mono ? 450 : 655}
      >
        {hh}:{time.minutes}
        {mono || book ? ":" + time.seconds : ""}
      </text>
      {clock === "plain" && (
        <text x="313" y="99" fontSize="50" fontWeight={520} opacity=".94" letterSpacing="-1">
          {time.seconds}
        </text>
      )}
    </g>
  );
}

function Nixie(time: Face) {
  const id = time.uid;
  return (
    <>
      <defs>
        <Gradient id={id + "wall"} colors={["#24212b", "#201a1c", "#0b0d12", "#3c2d24"]} />
        <Gradient
          id={id + "tube"}
          horizontal
          colors={["#63463a", "#291f21", "#15151a", "#3c2724", "#16141a", "#493031"]}
        />
        <Gradient id={id + "brass"} colors={["#a17853", "#50362b", "#161419", "#5d452e", "#110f13"]} />
        <radialGradient id={id + "light"}>
          <stop stopColor="#ff9028" stopOpacity=".64" />
          <stop offset="1" stopColor="#d34e20" stopOpacity="0" />
        </radialGradient>
        <pattern id={id + "mesh"} width="4" height="7" patternUnits="userSpaceOnUse">
          <path d="M0 0H2L4 3.5 2 7H0M0 0L-2 3.5 0 7" fill="none" stroke="#fac898" strokeWidth=".5" />
        </pattern>
        <Glow id={id + "blur"} />
        <g id={id + "bulb"}>
          <ellipse cy="59" rx="28" ry="5" fill="#080709" opacity=".84" />
          <path
            d="M-21 39V-30Q-21 -46 -8 -48Q-2 -49 0 -54Q2 -49 8 -48Q21 -46 21 -30V39Z"
            stroke="#896250"
            strokeWidth=".8"
            fill={"url(#" + id + "tube)"}
          />
          <ellipse cy="3" rx="27" ry="52" fill={"url(#" + id + "light)"} />
          <g stroke="#b78059" strokeWidth=".65" opacity=".44" fill="none">
            <path d="M-15 34V-29H15V34M-16 31H16M-14 -33H14" />
            {wires.map((d, i) => (
              <path key={i} d={d} opacity=".45" />
            ))}
          </g>
          <path
            d="M-18 13V-29Q-18 -43 -7 -45"
            fill="none"
            stroke="#fffffb"
            strokeLinecap="round"
            strokeWidth="2.8"
            opacity=".2"
          />
          <path d="M18 -21V19M-19 30V24M-15 -29V-17" fill="none" stroke="#ffdac4" opacity=".48" />
          <path
            d="M-21 38V-31Q-21 -47 -2 -48H2Q21 -47 21 -31V38Z"
            opacity=".18"
            fill={"url(#" + id + "mesh)"}
          />
          <rect x="-22" width="44" y="38" height="16" rx="4" fill={"url(#" + id + "brass)"} />
          <path d="M-20 39H20M-18 47H18" stroke="#ffad62" opacity=".7" strokeWidth=".7" />
          {[-11, -5, 5, 11].map((x) => (
            <path key={x} d={"M" + x + " 33v5"} stroke="#ed9c55" />
          ))}
        </g>
      </defs>
      <rect className="nixie-plate" width="360" height="136" fill={"url(#" + id + "wall)"} />
      <path className="nixie-plate" d="M0 118H360" stroke="#67402e" />
      <g fill="#ff994e" stroke="#783e23" strokeWidth="2">
        {[120, 240].flatMap((x) => [-11, 11].map((y) => <circle key={x + y} cx={x} cy={y + 65} r="3.2" />))}
      </g>
      {Array.from(digits(time), (n, i) => (
        <g key={i} transform={"translate(" + (35 + 50 * i + 20 * Math.floor(i / 2)) + " 63)"}>
          <use href={"#" + id + "bulb"} />
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            <path d={wires[+n]} stroke="#ff4c0a" strokeWidth="8" filter={"url(#" + id + "blur)"} />
            <path d={wires[+n]} stroke="#ff7f18" strokeWidth="3.9" />
            <path d={wires[+n]} stroke="#fff2ad" strokeWidth="1.7" />
          </g>
        </g>
      ))}
    </>
  );
}

const segments = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"];
function SegmentFace({ time, lcd }: { time: Face; lcd: boolean }) {
  const x = lcd ? "#253b36" : "#ff5148";
  return (
    <>
      <defs>
        <Gradient
          id={time.uid + "screen"}
          colors={lcd ? ["#667261", "#beccb5", "#aebfa6"] : ["#130e13", "#240f18", "#170d13"]}
        />
        <Glow id={time.uid + "glow"} blur={2.4} />
      </defs>
      <rect width="360" height="136" fill={lcd ? "#313839" : "#0f1015"} />
      <rect
        x="8"
        y="9"
        width="344"
        height="118"
        rx="8"
        stroke={lcd ? "#536059" : "#34262b"}
        strokeWidth="4"
        fill={"url(#" + time.uid + "screen)"}
      />
      {lcd && (
        <g fontSize="10" fill={x} fontWeight="750">
          <text x="26" y="32">
            24H
          </text>
          {["MO", "TU", "WE", "TH", "FR", "SA", "SU"].map((label, i) => (
            <text x={97 + i * 29} key={i} y="32" opacity={(time.weekday + 6) % 7 === i ? 1 : 0.32}>
              {label}
            </text>
          ))}
          <path d="M311 24h17v8h-17zM328 26h2v4h-2z" stroke={x} fill="none" />
          <path d="M313 28h12" stroke={x} strokeWidth={4} />
        </g>
      )}
      <g transform={lcd ? "translate(0 44)" : "translate(0 36)"} fill={x}>
        <defs>
          <path id={time.uid + "seg"} d="M1.5 0L5 -3H27L30.5 0L27 3H5Z" />
        </defs>
        {Array.from(digits(time), (n, i) => {
          const active = segments[+n];
          const group = (
            <g>
              {[
                "",
                "translate(32 0) rotate(90)",
                "translate(32 32) rotate(90)",
                "translate(0 64)",
                "translate(0 32) rotate(90)",
                "rotate(90)",
                "translate(0 32)",
              ].map((transform, j) => (
                <use
                  key={j}
                  href={"#" + time.uid + "seg"}
                  transform={transform}
                  opacity={active.includes("abcdefg"[j]) ? 1 : lcd ? 0.095 : 0.075}
                />
              ))}
            </g>
          );
          return (
            <g key={i} transform={"translate(" + (30 + i * 46 + 21 * Math.floor(i / 2)) + " 0) skewX(-3)"}>
              {!lcd && (
                <g filter={"url(#" + time.uid + "glow)"} opacity=".62">
                  {group}
                </g>
              )}
              {group}
            </g>
          );
        })}
        {[0.5, 1.5].map((n) => (
          <g key={n} transform={"translate(" + (66 + n * 113) + " 0)"}>
            <rect x="-3" y="15" width="6" height="7" />
            <rect x="-3" y="42" width="6" height="7" />
          </g>
        ))}
      </g>
    </>
  );
}

const matrix = [
  "0e11131519110e",
  "040c040404040e",
  "0e11010204081f",
  "1e01010e01011e",
  "02060a121f0202",
  "1f101e0101110e",
  "0610101e11110e",
  "1f010204080808",
  "0e11110e11110e",
  "0e11110f01010c",
];
const DotGlyph = memo(function DotGlyph({ n, i }: { n: string; i: number }) {
  return (
    <g transform={"translate(" + [0, 48, 96, 112, 160, 208, 224, 272][i] + " 0)"}>
      {n === ":" ? (
        <>
          <circle cx="8" cy="20" r="3" />
          <circle cx="8" cy="36" r="3" />
        </>
      ) : (
        range(7).map((y) =>
          range(5).map((x) =>
            parseInt(matrix[+n].slice(2 * y, 2 * y + 2), 16) & (16 >> x) ? (
              <circle key={y * 5 + x} cx={8 * x + 8} cy={8 * y + 4} r="3" />
            ) : null,
          ),
        )
      )}
    </g>
  );
});

function Matrix(time: Face) {
  const id = time.uid;
  return (
    <>
      <defs>
        <pattern id={id + "dot"} x="0" y="0" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2.7" fill="#273330" />
        </pattern>
        <Glow id={id + "b"} blur={2} />
      </defs>
      <rect width="360" height="136" fill="#121b20" />
      <rect x="6" y="8" width="348" height="120" rx="6" stroke="#3f4846" fill="#0c1415" />
      <rect x="12" y="15" width="336" height="104" fill={"url(#" + id + "dot)"} />
      <g transform="translate(20 40)">
        <g id={id + "lit"} fill="#b4f26a">
          {Array.from(time.time, (n, i) => <DotGlyph key={i} n={n} i={i} />)}
        </g>
        <use href={"#" + id + "lit"} filter={"url(#" + id + "b)"} opacity=".45" />
      </g>
    </>
  );
}
function Flip(time: Face) {
  const id = time.uid;
  return (
    <>
      <defs>
        <Gradient id={id + "top"} colors={["#3d4247", "#24262c"]} />
        <Gradient id={id + "bottom"} colors={["#373a3e", "#2c2e34"]} />
      </defs>
      <rect width="360" height="136" fill="#15191f" />
      {[time.hours, time.minutes, time.seconds].map((pair, i) => (
        <g key={i} transform={"translate(" + (12 + 114 * i) + " 15)"}>
          <rect width="108" height="107" y="3" rx="8" fill="#0a0b0d" />
          <rect width="108" height="56" rx="7" fill={"url(#" + id + "top)"} />
          <rect width="108" height="54" y="52" rx="7" fill={"url(#" + id + "bottom)"} />
          <text
            x="54"
            y="79"
            key={pair}
            className={time.preview ? "" : "clock-leaf"}
            fill={i === 2 ? "#ffc575" : "#f3efde"}
            fontSize="76"
            letterSpacing="-3"
            fontWeight="740"
            textAnchor="middle"
          >
            {pair}
          </text>
          <path d="M0 53H108" stroke="#090a0d" strokeWidth="2" />
          {[2, 101].map((x) => (
            <rect x={x} key={x} width="5" height="16" y="45" rx="2" stroke="#111" fill="#596068" />
          ))}
        </g>
      ))}
    </>
  );
}

const AnalogMarks = memo(function AnalogMarks({ classic, orbit, main }: {
  classic: boolean; orbit: boolean; main: string;
}) {
  return <>
    {range(60).map((i) => (
      <path
        key={i}
        transform={"rotate(" + i * 6 + ")"}
        d={"M0 -55v" + (i % 5 === 0 ? (classic ? 5 : 10) : 3)}
        stroke={main}
        strokeWidth={i % 5 === 0 ? (classic ? 1.4 : 3.5) : 0.95}
        opacity={orbit ? 0.76 : 1}
      />
    ))}
    {classic &&
      range(12).map((i) => (
        <text
          key={i}
          x={Math.sin((i * Math.PI) / 6) * 42}
          y={-Math.cos((i * Math.PI) / 6) * 42 + 4}
          fontSize="12.6"
          fill={main}
          fontWeight={600}
          fontFamily="Georgia, serif"
          textAnchor="middle"
        >
          {i || 12}
        </text>
      ))}
    {orbit ? (
      <path d="M0 -33L3 -25H-3Z" fill={main} />
    ) : (
      <text
        y={classic ? 20 : 29}
        fill={main}
        fontSize="6"
        fontWeight="750"
        letterSpacing="1"
        textAnchor="middle"
      >
        CALIX
      </text>
    )}
  </>;
});

function Hands({ time, classic = false, orbit = false }: { time: Face; classic?: boolean; orbit?: boolean }) {
  const main = classic ? "#493d34" : orbit ? "#fffaf0" : "#20292e";
  const accent = orbit ? "#95dfef" : "#d74136";
  return (
    <g transform="translate(180 68)">
      <AnalogMarks classic={classic} orbit={orbit} main={main} />
      <g stroke={main}>
        <path
          d="M0 7V-32"
          strokeWidth={classic ? 3 : 5}
          transform={"rotate(" + ((time.h % 12) * 30 + time.m / 2 + time.s / 120) + ")"}
        />
        <path
          d="M0 9V-47"
          strokeWidth={classic ? 1.7 : 3.3}
          transform={"rotate(" + (time.m * 6 + time.s * 0.1) + ")"}
        />
      </g>
      <g fill={accent} transform={"rotate(" + time.s * 6 + ")"}>
        <path d="M0 13V-51" stroke={accent} strokeWidth="1.4" />
        <circle r="3.4" />
        {!classic && <circle cy="-39" r="4.3" />}
      </g>
    </g>
  );
}
const Starfield = memo(function Starfield({ count = 36 }: { count?: number }) {
  return (
    <g fill="#ffffff">
      {range(count).map((i) => (
        <circle
          key={i}
          cx={(i * 131 + 7) % 353}
          cy={(i * i * 13 + i * 31 + 9) % 134}
          r={i % 7 === 0 ? 1.5 : 0.8}
          opacity={0.35 + (i % 5) / 7}
        />
      ))}
      <path d="m52 31 1.4 5.6 5.6 1.4-5.6 1.4-1.4 5.6-1.4-5.6-5.6-1.4 5.6-1.4Z M313 92l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" />
    </g>
  );
});
function Analog({ time, clock }: { time: Face; clock: ClockId }) {
  const orbit = clock === "orbit",
    classic = clock === "classic";
  const id = time.uid;
  return (
    <>
      <defs>
        <Gradient
          id={id + "frame"}
          colors={
            orbit
              ? ["#142348", "#345992"]
              : classic
                ? ["#926f47", "#f8deae", "#815f39"]
                : ["#e2e9e8", "#f4f7f5", "#b2bcbe"]
          }
        />
        <Gradient
          id={id + "dial"}
          colors={orbit ? ["#1f3167", "#253057"] : classic ? ["#f1e1c5", "#fff7e9"] : ["#fff", "#f1f5f1"]}
        />
      </defs>
      <rect width="360" height="136" fill={orbit ? "#111935" : classic ? "#453731" : "#263538"} />
      {orbit ? (
        <>
          <Starfield />
          <g fill="none" stroke="#8ebef2" transform="rotate(-14,180,68)">
            <ellipse cx="180" cy="68" rx="144" ry="25" opacity=".44" />
            <ellipse cx="180" cy="68" rx="160" ry="44" opacity=".26" />
            <circle cx="296" cy="82" r="7" fill="#f0b9c7" stroke="#fbd3c8" />
            <circle cx="67" cy="35" r="4" fill="#a7e7df" />
          </g>
        </>
      ) : classic ? (
        <g stroke="#e8c797" opacity=".16" fill="none">
          {range(12).map((i) => (
            <ellipse key={i} cx="180" cy="68" rx={72 + 9 * i} ry={31 + 3 * i} />
          ))}
        </g>
      ) : (
        <g fill="#eef6ee">
          <path opacity=".17" d="M0 68H360" stroke="currentColor" />
          <text x="54" y="61" fontSize="15" textAnchor="middle" letterSpacing="2" fontWeight="670">
            SEL
          </text>
          <text x="54" y="84" fontSize="10" textAnchor="middle" opacity=".8">
            UTC +9
          </text>
          <text x="305" y="62" fontSize="23" textAnchor="middle" fontWeight="690">
            {time.hours}:{time.minutes}
          </text>
          <text x="305" y="84" fontSize="10" textAnchor="middle" letterSpacing="1">
            KST
          </text>
        </g>
      )}
      <circle cx="180" cy="69" r="64" fill="#111419" opacity=".5" />
      <circle cx="180" cy="68" r="63" fill={"url(#" + id + "frame)"} />
      <circle
        cx="180"
        cy="68"
        r="59"
        fill={"url(#" + id + "dial)"}
        stroke={orbit ? "#9bb7ef" : classic ? "#5b4233" : "#788781"}
      />
      <Hands time={time} classic={classic} orbit={orbit} />
    </>
  );
}

function TypeFace({ time, clock }: { time: Face; clock: ClockId }) {
  if (clock === "rings")
    return (
      <>
        <rect width="360" height="136" fill="#121c2a" />
        {[time.h / 24, time.m / 60, time.s / 60].map((progress, i) => {
          const color = ["#ff9ba0", "#f2cd7c", "#82e6da"][i],
            x = 67 + 113 * i;
          return (
            <g key={i}>
              <circle cx={x} cy="68" r="47" stroke={color} opacity=".16" fill="none" strokeWidth="7" />
              <circle
                cx={x}
                cy="68"
                r="47"
                fill="none"
                stroke={color}
                pathLength="1"
                strokeLinecap="round"
                strokeWidth="7"
                strokeDasharray={progress + " 1"}
                transform={"rotate(-90," + x + ",68)"}
              />
              <text x={x} y="77" fontWeight="720" fontSize="39" textAnchor="middle" fill="#eef5ef">
                {[time.hours, time.minutes, time.seconds][i]}
              </text>
              <text x={x} y="94" fill={color} fontSize="10" fontWeight="700" textAnchor="middle">
                {"HMS"[i]}
              </text>
            </g>
          );
        })}
      </>
    );
  return (
    <>
      <rect width="360" height="136" fill="#e8e6df" />
      <path d="M16 108H344" stroke="#b2ad9e" />
      <g fill="#292e33" fontWeight="640" letterSpacing="-3">
        <text x="174" y="95" textAnchor="middle" fontSize="99">
          {time.hours}:{time.minutes}
        </text>
        <text x="324" y="49" textAnchor="middle" fill="#b14c2a" fontSize="28" letterSpacing="-1">
          {time.seconds}
        </text>
      </g>
      <rect x="16" y="106" width={(328 * time.s) / 60} height="4" fill="#c45232" />
    </>
  );
}

function SpecialFace({ time, clock }: { time: Face; clock: ClockId }) {
  const id = time.uid;
  const sky = clock === "sunset",
    tape = clock === "tape";
  return (
    <>
      <defs>
        <Gradient
          id={id + "sky"}
          colors={sky ? ["#483b71", "#b75a82", "#fd966e", "#ffe297"] : ["#164c76", "#56a7bb", "#daf4e4"]}
        />
      </defs>
      <rect width="360" height="136" fill={"url(#" + id + "sky)"} />
      {sky ? (
        <>
          <circle fill="#ffe6a7" r="28" cx="281" cy="91" />
          <path d="M0 86Q48 100 93 86T200 100L270 89L330 98L360 84V136H0Z" fill="#9c506c" />
          <path
            d="M0 91L20 95V89H36V98H51V102L160 106L252 100L282 114L315 104V95H339V87H348V103H360V136H0Z"
            fill="#5a4266"
          />
          <path
            d="M0 113H360V136H0ZM9 0H14V113H9ZM328 0H333V113H328ZM300 75H320V88H300ZM309 88H311V114H309Z"
            fill="#262439"
          />
          <path
            d="M0 19Q139 41 360 17M0 24Q84 42 360 7M12 37H332M0 117H360"
            fill="none"
            stroke="#262439"
            strokeWidth="1"
          />
          <path d="M0 127H360" fill="none" stroke="#fca677" strokeDasharray="5 3" strokeWidth="2" />
          <g className={time.preview ? "" : "clock-train"}>
            <rect x="26" y="91" height="22" width="139" rx="4" fill="#342e4a" />
            <path d="M31 98H160" stroke="#ffce88" strokeWidth="6" strokeDasharray="12 3 6 3 12 8" />
          </g>
        </>
      ) : tape ? (
        <>
          <rect width="360" height="136" fill="#302c31" />
          <rect x="10" y="9" width="340" height="103" rx="8" fill="#efe0bb" />
          {["#cc6357", "#f1944b", "#ebb44c", "#468584"].map((color, i) => (
            <rect key={i} x="10" width="340" y={42 + i * 14} height="14" fill={color} />
          ))}
          <path d="M87 135L99 111H261L273 135" stroke="#928584" strokeWidth="1.5" fill="#423c41" />
          <rect x="28" y="31" width="304" height="73" rx="36.5" fill="#28252c" />
          {[66, 294].map((x) => (
            <g key={x} transform={"translate(" + x + " 67.5)"}>
              <circle r="29" fill="#494249" />
              <circle r="21" fill="#f2d9b1" />
              <circle r="15" fill="#252329" />
              <path
                className={time.preview ? "" : "clock-spool"}
                d="M0 -18V-11M15.6 -9l-6 3.5M15.6 9l-6 -3.5M0 18V11M-15.6 9l6 -3.5M-15.6 -9l6 3.5"
                strokeWidth="4"
                stroke="#f2d9b1"
              />
            </g>
          ))}
          {[124, 145, 215, 236].map((x) => (
            <circle key={x} cx={x} cy="124" r={x === 145 || x === 215 ? 4 : 6} fill="#1d1d21" />
          ))}
        </>
      ) : (
        <>
          <circle r="8" cx="298" cy="25" fill="#ffffed" />
          <path d="M0 89L25 77 44 81 59 75 73 86 110 90 240 87 291 89 336 74 360 77V136H0Z" fill="#266f91" />
          <path d="M0 90Q35 79 84 92T172 94T260 92T360 89V136H0Z" fill="#3ea7bc" />
          <path d="M0 104Q56 99 109 108T238 106T360 103V136H0Z" fill="#126889" />
          <path d="M0 118Q76 115 144 123T292 117L360 110V136H0Z" fill="#174864" />
          <path
            className={time.preview ? "" : "clock-ripple"}
            d="M-30 111H410M-30 97H410M-30 129H410"
            fill="none"
            stroke="#b3eee9"
            strokeDasharray="18 19 7 22 3 47"
            strokeWidth="1.5"
          />
          <g transform={"translate(" + (28 + time.s * 5) + " 93)"}>
            <path d="M-13 -1H13L8 5H-7Z" fill="#c9544c" />
            <path d="M-1 -25V-4H-11ZM1 -17L10 -4H1Z" fill="#fff4d5" />
          </g>
        </>
      )}
      <text
        x="180"
        y={tape ? 83 : sky ? 79 : 74}
        fontSize={tape ? 42 : 65}
        fill={tape ? "#ffdeaa" : "#fffbf0"}
        fontWeight="720"
        textAnchor="middle"
        letterSpacing={tape ? "-1" : "-2"}
        style={{ paintOrder: "stroke" }}
        stroke={tape ? "none" : "#21354f"}
        strokeOpacity=".25"
        strokeWidth={3}
      >
        {time.hours}:{time.minutes}
        <tspan dx={4} fontSize={tape ? 26 : 25} letterSpacing="0">
          {time.seconds}
        </tspan>
      </text>
    </>
  );
}

export const ClockFace = memo(function ClockFace({ clock, reading, preview }: FaceProps) {
  const uid = "clock" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const time = { ...reading, uid, preview };
  let face: ReactNode;
  switch (clock) {
    case "nixie":
      face = <Nixie {...time} />;
      break;
    case "terminal":
    case "classic":
    case "orbit":
      face = <Analog clock={clock} time={time} />;
      break;
    case "led":
    case "lcd":
      face = <SegmentFace lcd={clock === "lcd"} time={time} />;
      break;
    case "flip":
      face = <Flip {...time} />;
      break;
    case "matrix":
      face = <Matrix {...time} />;
      break;
    case "studio":
    case "rings":
      face = <TypeFace clock={clock} time={time} />;
      break;
    case "plain":
    case "minimal":
    case "twelve":
    case "serif":
    case "mono":
      face = <BasicDigits clock={clock} time={time} />;
      break;
    case "dial":
    case "numerals":
    case "fine":
    case "index":
    case "duo":
      face = <BasicDial clock={clock} time={time} />;
      break;
    default:
      face = <SpecialFace clock={clock} time={time} />;
  }
  return (
    <svg
      className="clock-face"
      data-face={clock}
      data-basic={Object.hasOwn(standardClocks, clock) || undefined}
      viewBox="0 0 360 136"
      aria-hidden="true"
      focusable="false"
    >
      {face}
    </svg>
  );
});
