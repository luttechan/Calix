import { memo, useId, useEffect } from "react";
import { useRewards } from "./Study";
import { PixelFruit } from "./PixelFruit";
import { produce } from "./orchardPets";
import { stageProgress } from "./stageProgress";
import { t, useLanguage } from "./i18n";
import type { Sky } from "./plannerData";

// Colours span the lake, the two ridgelines and the nearest headland.
const horizons = {
  dawn: ["#47456e", "#9982ad", "#ffc39b", "#ffecb0", "#afa0bd", "#5e647f", "#323855", "#25283f"],
  day: ["#365b95", "#5394c2", "#f5d7b0", "#fff8de", "#7ea6bc", "#3a7992", "#164967", "#17344e"],
  evening: ["#393667", "#9b6294", "#ff9b79", "#ffe9a9", "#b56b89", "#623f6d", "#3e355b", "#252542"],
  midnight: ["#101b42", "#294786", "#a190bd", "#ffe6a8", "#4e5c95", "#2f4077", "#1a2955", "#101a38"],
  marine: ["#0f2448", "#20617c", "#83d6bd", "#fff5db", "#448894", "#246275", "#153453", "#0c253c"],
  lilac: ["#251c52", "#5452a8", "#e0a4df", "#ffe7c7", "#8166ac", "#50498c", "#39326f", "#231e48"],
  rose: ["#321d41", "#904962", "#f99890", "#fff0d8", "#ac6483", "#6e3c68", "#452954", "#271834"],
  gold: ["#262247", "#844a63", "#f7a969", "#fff9cb", "#985e65", "#613653", "#3b2a50", "#231937"],
} as const;
type Light = keyof typeof horizons;
const fruitLight: Light[] = [
  "rose",
  "gold",
  "evening",
  "marine",
  "gold",
  "rose",
  "lilac",
  "marine",
  "midnight",
  "gold",
  "midnight",
  "rose",
  "lilac",
  "marine",
  "midnight",
  "lilac",
  "midnight",
  "gold",
  "lilac",
  "gold",
  "midnight",
  "gold",
  "marine",
  "midnight",
  "rose",
  "gold",
  "lilac",
  "midnight",
  "gold",
  "lilac",
];
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
function lightAt(h: number): Light {
  return h < 5 || h >= 20 ? "midnight" : h < 8 ? "dawn" : h < 17 ? "day" : "evening";
}
function noise(n: number) {
  const x = Math.sin(n * 723.74 + 47.34) * 8768;
  return x - Math.floor(x);
}

function Observatory({ ink, edge, light }: { ink: string; edge: string; light: string }) {
  return (
    <g transform="translate(548 112)">
      <path fill={edge} d="M-48 11Q-44 -28 0 -28Q42 -28 48 11Z" />
      <path fill={ink} d="M-37 11Q-30 -27 1 -27Q40 -26 48 11ZM-2 -27v-5h3v6" />
      <path
        fill="none"
        stroke={edge}
        strokeWidth="1.3"
        d="M-32 11Q-25 -27 0 -27M-9 10Q-7 -27 0 -27M22 11Q19 -27 0 -27M39 11Q34 -23 2 -27"
      />
      <path d="M-50 10Q0 4 50 10v5h-100Z" fill={light} />
      <path fill={ink} d="M-47 13h94v34H-47ZM-100 46H95v24H-100ZM-97 37h41v23h-41ZM55 37h36v28H55Z" />
      <g fill={light}>
        {seq(22).map((i) => (
          <rect x={-43 + 4 * i} y="16" width="2" height="13" opacity={0.25 + noise(i) / 2} key={i} />
        ))}
        {seq(9).map((i) => (
          <rect x={-43 + 10 * i} y="39" width="5" height="20" opacity={i % 4 ? 0.65 : 0.94} key={i} />
        ))}
        {seq(3).map((i) => (
          <path key={i} d={"M" + (-92 + 12 * i) + " 49h4v5h-4z M" + (58 + 12 * i) + " 49h4v5h-4z"} />
        ))}
      </g>
      <path fill={ink} d="M-56 30H56v8h-112ZM-100 35h44v4h-44ZM51 35H94v4H51Z" />
      <path
        d="M-56 30H56M-93 36h37M51 36H94M-47 40v19M-34 40v19M-19 40v19M-6 40v19M8 40v19M21 40v19M33 40v19M46 40v19"
        stroke={edge}
        strokeWidth="2"
      />
      <path d="M-107 60h215v8h-208Z" fill={ink} />
    </g>
  );
}
export const Twilight = memo(function Twilight({
  hour,
  weather = "",
  tier,
  grape = false,
  hideDome = false,
}: {
  hour: number;
  weather?: Sky | "";
  tier?: number;
  grape?: boolean;
  hideDome?: boolean;
}) {
  const id = "lake" + useId().replace(/\W/g, "");
  const light = tier === undefined ? lightAt(hour) : grape ? "lilac" : (fruitLight[tier] ?? "midnight");
  const [night, sky, glow, lamp, far, ridge, near, ink] = horizons[light];
  const rain = weather === "rain" || weather === "storm";
  const mist = rain || weather === "fog" || weather === "cloud" || weather === "snow";
  const dark = light !== "day" && light !== "dawn";
  const fill = (name: string) => "url(#" + id + name + ")";
  return (
    <svg
      className="calix-horizon"
      viewBox="0 0 720 252"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id + "sky"} x1=".3" x2=".4" y2=".72">
          <stop stopColor={night} />
          <stop offset=".62" stopColor={sky} />
          <stop offset="1" stopColor={glow} />
        </linearGradient>
        <linearGradient id={id + "water"} x1="0" x2="0" y2="1">
          <stop stopColor={far} />
          <stop offset=".35" stopColor={ridge} />
          <stop offset="1" stopColor={near} />
        </linearGradient>
        <linearGradient id={id + "shade"}>
          <stop stopColor={ink} />
          <stop offset=".28" stopColor={ink} stopOpacity=".86" />
          <stop offset=".6" stopColor={ink} stopOpacity=".07" />
          <stop offset=".78" stopColor={ink} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id + "moon"}>
          <stop stopColor={lamp} stopOpacity=".46" />
          <stop offset=".38" stopColor={glow} stopOpacity=".19" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <g id={id + "pine"}>
          <path d="M0 -69l-4 13 2 -1 -6 11 3 -1 -7 12 5 -2 -10 14 6 -1 -11 15 5 -2 -7 8 19 -4 -1 7H2v-7l23 4 -9 -9 5 2 -12 -15 7 2 -11 -15 7 3 -8 -12 5 2 -7 -13 3 1Z" />
        </g>
        <path id={id + "spark"} d="M0 -5L1 -1 4 0 1 1 0 5 -1 1 -4 0 -1 -1Z" />
      </defs>
      <path d="M0 0H720V252H0Z" fill={fill("sky")} />
      {dark && !mist && (
        <g fill="#fffaf0" className="clock-stars">
          {seq(84).map((i) => (
            <circle
              key={i}
              cx={170 + noise(i) * 530}
              cy={noise(i + 112) * 141}
              r={0.38 + noise(2 * i + 8) * 0.62}
              opacity={0.34 + noise(i * 4) * 0.66}
            />
          ))}
          {[
            [321, 45],
            [576, 40],
            [643, 83],
            [373, 102],
            [627, 19],
            [291, 82],
          ].map(([x, y], i) => (
            <use
              key={x}
              href={"#" + id + "spark"}
              transform={"translate(" + x + " " + y + ") scale(" + (0.42 + (i % 3) * 0.12) + ")"}
            />
          ))}
        </g>
      )}
      <g opacity={mist ? 0.24 : 1}>
        <circle cx="443" cy="74" r="127" fill={fill("moon")} />
        {light === "midnight" || light === "lilac" ? (
          <path d="M450 55a21 21 0 1 0 13 24q-25 8 -13 -24" fill="#ffeed3" />
        ) : (
          <circle cx="443" cy="74" r="21" fill={lamp} />
        )}
      </g>
      <g fill={mist ? far : glow} opacity={mist ? 0.61 : 0.52}>
        <path
          className="clock-cloud-wisp"
          d="M248 89h53l9 -4 28 1 18 -4h29l8 -4 35 4 32 1 28 4h-59l-35 2h-36l-33 2h-66ZM523 71h48l19 -4h18l28 -4 29 5h32l22 5h-54l-15 2 -38 -2h-71ZM560 58h39l24 -3h20l10 2 -43 1 -17 2Z"
        />
        <path d="M298 109l37 -2 29 -4 26 3 11 -2 16 2h26l21 -2 39 4 -25 1 -51 -1 -19 2ZM580 92l68 -1 33 -4h39v5l-15 2 -48 -2 -25 3h-35Z" />
      </g>
      <path
        d="M70 174L277 111l27 9 24 -3 15 5 14 2 40 15 24 1 26 -10 16 -2 17 -8 19 4 64 14 55 -21 25 -6 25 -12 52 16v73H80Z"
        fill={far}
      />
      <path
        d="M0 164V82l261 46 63 -6 18 7 28 7 15 6 25 1 20 8 22 -4 20 -8 12 1 32 -8 41 6 31 5 48 -17 36 -3 48 -15v91H0Z"
        fill={ridge}
      />
      {seq(37).map((i) => (
        <path
          key={i}
          d={
            "M" + (291 + i * 7) + " 167V" + (151 + noise(i + 15) * 12) + "h" + (3 + noise(i * 2) * 6) + "v20Z"
          }
          fill={near}
        />
      ))}
      <path d="M0 164H720V255H0Z" fill={fill("water")} />
      <path d="M239 163h376" stroke={sky} opacity=".7" />
      <g fill={lamp}>
        {seq(56).map((i) => (
          <rect
            key={i}
            x={270 + noise(i) * 228}
            y={157 + noise(i + 7) * 6}
            width={0.7 + noise(i + 4) * 1.8}
            height="1.1"
            opacity={noise(i * 5) * 0.7 + 0.28}
          />
        ))}
        {seq(31).map((i) => (
          <rect
            key={i}
            x={423 + noise(i) * 31 - Math.floor(i / 6)}
            y={166 + i * 1.65}
            width={2 + noise(i + 54) * 12}
            height="1"
            opacity={0.65 - i * 0.018}
          />
        ))}
      </g>
      <g stroke={glow} strokeWidth=".8" opacity=".33">
        {seq(45).map((i) => (
          <path
            key={i}
            d={"M" + (232 + noise(i) * 460) + " " + (166 + noise(i + 8) * 68) + "h" + (4 + noise(3 * i) * 20)}
          />
        ))}
      </g>
      {!hideDome && tier === undefined && <Observatory ink={ink} edge={far} light={lamp} />}
      <path
        d="M458 174l14 -8 12 1 15 -3h22l21 -2 16 -3 24 2 19 -5 27 -2 8 -17 16 5 17 -13 27 8 24 -24v66l-106 -3 -80 3Z"
        fill={ink}
      />
      <g fill={near}>
        {seq(21).map((i) => (
          <use
            key={i}
            href={"#" + id + "pine"}
            transform={
              "translate(" +
              (603 + i * 6) +
              " " +
              (160 - i * 0.9) +
              ") scale(" +
              (0.19 + noise(i + 5) * 0.44) +
              ")"
            }
          />
        ))}
      </g>
      <path d="M0 152Q115 134 203 178L323 205l80 14 -117 2 -102 -2 -148 6L0 224Z" fill={near} />
      <path
        d="M0 178l134 -9 61 35 75 16 114 19 32 3 63 -4 60 -10 58 -3 47 -11 18 -13 58 -8v60H0Z"
        fill={ink}
      />
      <g fill={ink}>
        {[
          [654, 221, 0.95],
          [638, 222, 0.68],
          [671, 220, 1.5],
          [697, 211, 1.15],
          [715, 223, 2.5],
          [615, 226, 0.42],
          [585, 234, 0.4],
          [299, 240, 0.45],
          [278, 233, 0.62],
          [244, 226, 0.72],
          [202, 216, 0.53],
          [338, 243, 0.31],
        ].map(([x, y, k]) => (
          <use
            key={x}
            href={"#" + id + "pine"}
            transform={"translate(" + x + " " + y + ") scale(" + k + ")"}
          />
        ))}
      </g>
      {tier !== undefined && (
        <>
          <path
            d="M371 245L412 231L443 228L478 218L520 216L536 209L592 209L610 205L642 222L682 242L720 241V252H371Z"
            fill={ink}
          />
          <ellipse cx="543" cy="210" rx="74" ry="5" fill={lamp} opacity=".28" />
          <g fill={lamp}>
            {seq(25).map((i) => (
              <use
                href={"#" + id + "spark"}
                key={i}
                transform={
                  "translate(" +
                  (416 + noise(i + 2) * 228) +
                  " " +
                  (86 + noise(i + 3) * 151) +
                  ") scale(" +
                  (0.24 + noise(i) * 0.47) +
                  ")"
                }
              />
            ))}
          </g>
        </>
      )}
      {mist && <rect width="720" height="252" fill="#586c89" opacity=".25" />}
      {(rain || weather === "snow") && (
        <g
          className="clock-precipitation"
          data-flurry={!rain || undefined}
          opacity=".65"
          fill="none"
          stroke="#dfefff"
        >
          {seq(60).map((i) => (
            <path
              key={i}
              strokeWidth={rain ? 0.8 : 2.6}
              strokeLinecap="round"
              d={"M" + (240 + noise(i) * 560) + " " + (noise(i * 7) * 322 - 65) + (rain ? "l-4 9" : "l.1 .1")}
            />
          ))}
        </g>
      )}
      <rect width="720" height="252" fill={fill("shade")} />
    </svg>
  );
});

export const ClockHarvest = memo(function ClockHarvest({ small = false }: { small?: boolean }) {
  useLanguage();
  const reward = useRewards();
  const waiting = !reward;
  // The Light Pack may not mount the orchard shortcut.
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(
      () => window.dispatchEvent(new Event("calix:focus-rewards-changed")),
      400,
    );
    return () => clearTimeout(timer);
  }, [waiting]);
  const tier = reward?.tier;
  const grape = tier === 0 && !!reward?.grape;
  const name = grape ? "포도" : produce[tier ?? 0];
  const stage = stageProgress(reward);
  return (
    <>
      {tier !== undefined && (
        <>
          <span className="harvest-hero" data-level={tier + 1}>
            <PixelFruit tier={tier} grape={grape} name={t(name)} fire={false} />
          </span>
          {!small && (
            <span className="harvest-rank">
              <b>Lv. {tier + 1}</b> {t(name)}
              <span className="harvest-meter">
                <i style={{ width: stage.ratio * 100 + "%" }} />
              </span>
            </span>
          )}
        </>
      )}
    </>
  );
});
