import { memo, useId } from "react";
import { useRewards } from "./Study";
import { Twilight } from "./ClockLandscape";
import type { Sky } from "./plannerData";
import { filtersCSS, type ClockStyle, type Scene } from "./clockStyle";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const noise = (n: number) => {
  const k = Math.sin(1 + n * 17.7) * 28156.87;
  return k - Math.floor(k);
};
const pick = (list: string[], i: number) => list[Math.floor(noise(i) * list.length)];
const horizons: { [key: string]: string[] } = {
  metro: ["#121838", "#433e83", "#b683b8", "#fec3b9"],
  peaks: ["#2f5390", "#6284b0", "#f0bed1", "#ffe7bf"],
  woods: ["#173740", "#317263", "#9eb966", "#fff0ae"],
  coast: ["#426ba0", "#6facca", "#ffe6cc", "#fcf0e6"],
  orbit: ["#0b1029", "#191f4c", "#323f7b", "#e9b9e9"],
  glacier: ["#061c31", "#14486a", "#387993", "#95dace"],
  fields: ["#735173", "#ce757b", "#ffa867", "#fff7b6"],
  rain: ["#0d213a", "#224463", "#416282", "#a98ea4"],
};
function SkyDots({ count = 100 }: { count?: number }) {
  return (
    <g fill="#fffcef" className="clock-stars">
      {range(count).map((i) => (
        <circle
          key={i}
          cx={noise(i) * 720}
          cy={noise(301 + i) * 232}
          r={noise(115 + i) * 0.96 + 0.14}
          opacity={noise(806 - i) * 0.8 + 0.16}
        />
      ))}
      {[115, 285, 343, 632, 425, 530, 694].map((x, i) => (
        <path
          key={i}
          opacity={0.35 + noise(x) * 0.57}
          transform={
            "translate(" + x + " " + (24 + noise(i * 19) * 99) + ") scale(" + (0.46 + noise(x) * 0.58) + ")"
          }
          d="M0-5Q0 0 5 0Q0 0 0 5Q0 0-5 0Q0 0 0-5Z"
        />
      ))}
    </g>
  );
}
function City({ id, rain = false }: { id: string; rain?: boolean }) {
  return (
    <>
      {!rain && (
        <>
          <SkyDots />
          <circle cx="524" cy="92" r="30" fill="#ffefce" />
          <path
            fill="#edb3cb"
            d="M420 101h48l11-5 31 5h26l14 5h-70ZM610 66l30-5 47-2 33-8v19h-98Z"
            opacity=".77"
          />
        </>
      )}
      <defs>
        <pattern id={id + "blocks"} width="25" height="25" patternUnits="userSpaceOnUse">
          <path
            fill="#ecc09d"
            d="M0 1h4v2H0ZM6 1h3v2H6ZM12 6h4v2h-4ZM19 6h3v2h-3ZM6 16h3v2H6ZM18 21h4v2h-4Z"
          />
          <path
            fill="#a4c9e9"
            d="M18 1h3v2h-3ZM0 6h3v2H0ZM7 11h10v2H7ZM19 11h2v2h-2ZM12 16h9v2h-9ZM0 21h6v2H0Z"
          />
        </pattern>
        <g id={id + "district"}>
          {range(55).map((i) => {
            const x = i * 14 - 24,
              w = 10 + noise(i + 7) * 17,
              y = 126 + Math.round(noise(i + 16) * 69);
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height="127"
                  fill={pick(["#192447", "#353766", "#243668", "#27345c"], 630 + i)}
                />
                <rect
                  x={x + 2}
                  y={y + 4}
                  width={w - 4}
                  height="95"
                  fill={"url(#" + id + "blocks)"}
                  opacity={0.45 + noise(i + 75) * 0.5}
                />
                {i % 7 === 2 && (
                  <>
                    <path d={"M" + (x + w / 2) + " " + y + "v-16"} stroke="#303259" />
                    <circle cx={x + w / 2} cy={y - 16} r="1.2" fill="#ff8272" />
                  </>
                )}
              </g>
            );
          })}
        </g>
      </defs>
      <g style={{ filter: rain ? "blur(4px)" : undefined }}>
        <path
          d="M0 178l78-37 63 31 198-39 41 26 42-17 29 11 40-7 54 13 44-4 60-43 37 16 34-18v142H0Z"
          fill="#6b5c8e"
          opacity=".74"
        />
        <use href={"#" + id + "district"} opacity=".57" transform="translate(49 28) scale(.84)" />
        <use href={"#" + id + "district"} transform="translate(2 28)" />
        <path
          fill="#1b2343"
          d="M422 217l15-101h5l14 101h-8l-5-40h-7l-7 40ZM432 113h14l2 5h-18ZM427 140h24l4 9h-31ZM439 116V69h1v47Z"
        />
        <path
          stroke="#ffa67d"
          strokeWidth="2"
          d="M432 115h14M428 143h23M427 146h26M440 112V73"
          strokeDasharray="11 1"
        />
        <path d="M610 231v-116l11-12h27l7 8v130" fill="#152643" />
        <path d="M614 119h34v103h-34Z" fill={"url(#" + id + "blocks)"} />
        <path d="M615 115h38M621 106h27" stroke="#ffb898" strokeWidth="2" />
        <path fill="#161d3d" d="M0 212q183 15 333 1l118 23h94l175-27v43H0Z" />
        <path
          d="M299 216Q529 259 754 190"
          fill="none"
          stroke="#e9ae91"
          strokeWidth="2"
          strokeDasharray="5 2 1 4"
        />
      </g>
      {rain && (
        <>
          <rect width="720" height="252" fill="#163d59" opacity=".27" />
          <path
            stroke="#e3f7fc"
            strokeOpacity=".18"
            strokeWidth="2"
            d="M453 0l-8 42 -2 46 -7 70 -7 94M609 18l-10 107 3 18 -8 67M697 0l-3 47 -5 24 -11 122"
          />
          {range(120).map((i) => (
            <g
              key={i}
              transform={
                "translate(" +
                Math.floor(noise(i) * 720) +
                " " +
                Math.floor(noise(i + 23) * 252) +
                ") scale(" +
                (0.23 + noise(85 - i) * 0.92) +
                ")"
              }
            >
              <path fill="#112f49" opacity=".66" d="M0-7Q6 3 0 4Q-6 4 0-7Z" />
              <path stroke="#d6fbff" strokeLinecap="round" d="M-1 2q1 2 3-.5M1-2v.4" opacity=".78" />
            </g>
          ))}
          <path stroke="#102641" strokeWidth="12" d="M336 0v252M692 0v252M0 244H720" />
        </>
      )}
    </>
  );
}

function Mountains({ ice, id }: { ice: boolean; id: string }) {
  return (
    <>
      {ice ? (
        <>
          <SkyDots />
          <defs>
            <linearGradient id={id + "boreal"} x1="0" y1="0" x2=".18" y2="1">
              <stop stopColor="#429ad8" stopOpacity="0" />
              <stop offset=".58" stopColor="#27e5b0" stopOpacity=".28" />
              <stop offset=".94" stopColor="#81ffd1" stopOpacity=".74" />
              <stop offset="1" stopColor="#a0ebf2" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M218 0H720V73C607 78 481 178 471 66C462 5 408 130 238 98Z"
            fill={"url(#" + id + "boreal)"}
            style={{ filter: "blur(5px)" }}
          />
          <path
            d="M308-110H720V36Q603 20 557 93Q521 146 439 30Z"
            fill={"url(#" + id + "boreal)"}
            style={{ filter: "blur(4px)" }}
            opacity=".8"
          />
          {range(70).map((i) => (
            <path
              key={i}
              d={"M" + (308 + 6 * i) + " " + (24 + noise(i) * 42) + "l-16 -68"}
              stroke="#b9ffda"
              opacity={noise(32 + i) * 0.061}
              strokeWidth="3"
            />
          ))}
        </>
      ) : (
        <circle cx="616" cy="83" r="32" fill="#fff0c7" />
      )}
      <path
        d="M0 134l52-13 71 14 112-44 37 39 79-16 94 45 155-74 18 2 64 53 38-14v126H0Z"
        fill={ice ? "#4780a0" : "#c29cbd"}
      />
      <g transform={ice ? "translate(0 75) scale(1 .76)" : undefined}>
        <path
          fill={ice ? "#386786" : "#846d96"}
          d="M140 236L374 125l41 16 49-42 12 1 50-53 65 70 18-7 93 121Z"
        />
        <path
          fill={ice ? "#b3e6ee" : "#fff6e9"}
          d="M369 164l48-25 47-40 12 1 50-53-13 34 4 8-18 12-8 18-41 32 10-23-23 23 2-16-62 44 21-22Z"
        />
        <path
          fill={ice ? "#84b8cc" : "#c4c2dc"}
          d="M526 47L591 117 573 109l-10 3-12-24-2 6-13-24 2 31-17-4-9 15-20 7 8-18 17-12-4-8Z"
        />
        <path
          d="M322 231L457 154l48-27 12-27-6 41-42 61ZM566 146l43-36 58 77-57-58 1 17-6-4-22 12 7-12Z"
          fill={ice ? "#245274" : "#615888"}
        />
      </g>
      <path
        fill={ice ? "#163b57" : "#384575"}
        d="M0 173q223-51 409 18l69 5 86-23 16 1 42-23 19-2 79-32v135H0Z"
      />
      <path fill={ice ? "#101d37" : "#1f3052"} d="M0 158l116 16 149 51 175 23 172-34 108-76v114H0Z" />
      <g fill={ice ? "#0d2036" : "#1f3052"}>
        {range(63).map((i) => (
          <path
            d="M0-67l-11 28 5-3-11 22 5-2-12 20 22-3v9h4v-9l21 4-13-22 7 4-12-23 5 3Z"
            key={i}
            transform={
              "translate(" +
              (388 + 5.5 * i) +
              " " +
              Math.min(252, 246 - (i - 13) * (i - 13) * 0.05) +
              ") scale(" +
              (0.1 + noise(i) * i * 0.019) +
              ")"
            }
          />
        ))}
      </g>
    </>
  );
}

function Meadow({ forest }: { forest: boolean }) {
  return (
    <>
      <circle fill="#fff8c8" cx={forest ? 508 : 569} cy="123" r="42" />
      <path d="M0 170Q184 89 318 154T720 127v125H0Z" fill={forest ? "#467a55" : "#b96458"} />
      <path d="M0 180Q327 223 720 151v101H0Z" fill={forest ? "#366755" : "#96525b"} />
      {forest ? (
        <g>
          <path
            d="M493 167Q617 188 496 210Q413 224 613 252H313Q303 225 449 207Q581 186 493 167Z"
            fill="#8db879"
          />
          {[
            [325, 12],
            [392, 8],
            [648, 14],
            [604, 7],
            [681, 35],
            [160, 34],
            [300, 16],
          ].map(([x, w], i) => (
            <path
              key={i}
              transform={"translate(" + x + " " + ((i % 3) * 16 - 24) + ")"}
              fill={w < 10 ? "#305c51" : "#173c3d"}
              d={
                "M" +
                -w +
                " -25l" +
                2 * w +
                " 0 -4 84 18-13 -16 27 4 110 13 23 -42 -4 10 -26 2 -85 -21 -23 20 10Z"
              }
            />
          ))}
          {range(75).map((i) => (
            <ellipse
              key={i}
              cx={noise(i + 7) * 750}
              cy={70 + noise(i + 3) * 62 - 100 * Math.exp(-(((noise(i + 7) * 750 - 507) / 128) ** 2))}
              rx={26 + noise(i) * 52}
              ry={29 + noise(i) * 61}
              fill={pick(["#123d40", "#235649", "#276253", "#194044"], 9 + i)}
            />
          ))}
          <path d="M409 0h64l-68 186H279ZM496 4h17l-52 178h-45Z" fill="#fffdc0" opacity=".15" />
          <g fill="#fff6bb" className="clock-stars">
            {range(56).map((i) => (
              <circle key={i} cx={noise(i) * 615 + 30} cy={noise(i + 100) * 159 + 84} r={noise(i + 41) * 2} />
            ))}
          </g>
        </g>
      ) : (
        <>
          <path d="M528 164h34l-4 4h-29ZM531 157h26v18h-26Z" fill="#52304e" />
          <path d="M521 157l22-15 23 15Z" fill="#60324c" />
          <path stroke="#ffdfad" strokeWidth="4" d="M539 160v6M547 160v6" />
          <path d="M0 172Q193 226 455 186T720 175v77H0Z" fill="#713747" />
          {range(206).map((i) => (
            <path
              key={i}
              d="M0 0q7-21 18-32Q9-17 0 0ZM14-25l-2-6 4 2 1-9 4 2 4-10 1 10-5 5-1 6Z"
              transform={
                "translate(" +
                noise(i) * 720 +
                " " +
                (187 + noise(i + 47) * 93) +
                ") scale(" +
                (0.4 + noise(i + 23) * 0.86) +
                ")"
              }
              fill={pick(["#f7bf64", "#e99055", "#ffdd8a", "#a54b4a", "#de6747"], i + 861)}
            />
          ))}
        </>
      )}
      <path d="M0 157Q199 208 291 227Q480 276 720 213v39H0Z" fill={forest ? "#12313a" : "#58283e"} />
    </>
  );
}
function Coast() {
  return (
    <>
      <path
        d="M246 80h37q7-18 28-13q28-38 48 0h18l5 6h27l7 7h-45l-17 7h-52ZM533 61H558Q577 36 601 54L610 51Q626 18 649 50Q666 23 692 57H720V71H549Z"
        fill="#fbebe7"
        opacity=".74"
      />
      <path fill="#78a3b5" d="M207 167l80-35 47 6 64 18 18 8 62-11 20 6 63-2 54 9 78-20 27 4v46H251Z" />
      <path fill="#3a9eb3" d="M0 166H720V252H0Z" />
      {range(77).map((i) => (
        <path
          key={i}
          stroke="#ddf4e9"
          opacity={0.25 + noise(i + 740) * 0.63}
          strokeWidth="1.2"
          d={"M" + noise(i) * 720 + " " + (166 + noise(i + 36) * 92) + "h" + (4 + noise(i + 549) * 35)}
        />
      ))}
      <path d="M337 249Q564 225 720 180v72H306Z" fill="#ffddad" stroke="#f2f5de" strokeWidth="6" />
      <g transform="translate(529 115)">
        <path d="M3 0L33 49H4Z" fill="#fbf3ea" />
        <path d="M0 17v32h-21Z" fill="#d95742" />
        <path d="M-26 52h64l-11 8h-43Z" fill="#363652" />
        <path d="M-22 66h42M-12 69h33M-1 73h6" stroke="#fff3e7" strokeWidth="1.5" />
      </g>
      <path
        d="M439 92q10 0 16 6 3-9 13-10M475 75q7 0 11 5 4-8 13-7"
        stroke="#34516c"
        strokeWidth="2"
        fill="none"
      />
    </>
  );
}
function Earth({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={id + "planet"} cx=".4" cy=".33" r=".53">
          <stop stopColor="#14376a" />
          <stop offset=".87" stopColor="#0b3564" />
          <stop offset=".985" stopColor="#5bbedc" />
          <stop offset="1" stopColor="#d4e8ff" />
        </radialGradient>
        <clipPath id={id + "rim"}>
          <circle cx="466" cy="337" r="231" />
        </clipPath>
      </defs>
      <SkyDots count={225} />
      <g transform="rotate(-21 523 210)">
        <ellipse cx="518" cy="205" rx="266" ry="35" fill="none" stroke="#f4e7bd" opacity=".55" />
        <circle cx="641" cy="174" r="5" fill="#fffaea" />
        <circle cx="466" cy="337" r="237" fill="#81ceff" style={{ filter: "blur(6px)" }} />
        <circle cx="466" cy="337" r="231" fill={"url(#" + id + "planet)"} />
        <g clipPath={"url(#" + id + "rim)"}>
          <path
            fill="#387689"
            d="M294 199q57-103 129-87l29 12 20-6 39 4-20 21 8 10-21 3-50 29-20-14-8 20-18 7-34 1-21 67-36-19ZM558 138l52 19 47 71-47-29-11 7-17-34-22-8-11-3Z"
          />
          <path
            d="M372 146q65-50 170-10Q414 109 372 146ZM237 256Q318 153 441 158Q358 151 237 256ZM471 199Q542 152 641 225Q515 156 471 199Z"
            fill="#bbebfc"
            opacity=".66"
          />
          {range(97).map((i) => (
            <circle
              key={i}
              cx={303 + noise(i) * 260}
              cy={111 + noise(i) * 75}
              r={noise(i + 106) * 1.4}
              fill="#ffdea6"
              opacity=".9"
            />
          ))}
        </g>
      </g>
    </>
  );
}

const daylight = { morning: 6, noon: 13, sunset: 18, midnight: 22 } as const;
const Vista = memo(function Vista({
  scene,
  hour,
  weather,
  tier,
  grape,
}: {
  scene: Scene;
  hour: number;
  weather?: Sky | "";
  tier?: number;
  grape?: boolean;
}) {
  const id = "vista" + useId().replace(/\W/g, "");
  if (scene === "auto" || Object.hasOwn(daylight, scene))
    return (
      <Twilight
        hour={scene === "auto" ? hour : daylight[scene as keyof typeof daylight]}
        weather={scene === "auto" ? weather : ""}
        tier={scene === "auto" ? tier : undefined}
        grape={grape}
        hideDome={tier !== undefined}
      />
    );
  const palette = horizons[scene];
  if (!palette) return null;
  return (
    <svg className="calix-horizon" aria-hidden viewBox="0 0 720 252" preserveAspectRatio="xMaxYMid slice">
      <defs>
        <linearGradient id={id + "sky"} x1=".52" x2=".6" y2=".69">
          {palette.map((color, i) => (
            <stop key={i} offset={i / 3} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <path d="M0 0H720V252H0Z" fill={"url(#" + id + "sky)"} />
      {scene === "metro" || scene === "rain" ? (
        <City id={id} rain={scene === "rain"} />
      ) : scene === "peaks" || scene === "glacier" ? (
        <Mountains ice={scene === "glacier"} id={id} />
      ) : scene === "woods" || scene === "fields" ? (
        <Meadow forest={scene === "woods"} />
      ) : scene === "orbit" ? (
        <Earth id={id} />
      ) : (
        <Coast />
      )}
    </svg>
  );
});
export type BackdropProps = {
  style: ClockStyle;
  photo?: string;
  weather?: Sky | "";
  hour: number;
  tier?: number;
  grape?: boolean;
  sample?: boolean;
};
export const Backdrop = memo(function Backdrop({
  style,
  photo,
  weather,
  hour,
  tier,
  grape,
  sample = false,
}: BackdropProps) {
  const { scene, start, end, align, flip, ink } = style;
  const mirrored = (scene !== "photo" && align === "right") !== flip;
  const background =
    scene === "gradient"
      ? "linear-gradient(126deg," + start + "," + end + ")"
      : scene === "linen"
        ? "radial-gradient(ellipse at 79% 32%,#fff9e2,transparent 56%),linear-gradient(138deg,#cecbbd,#fff9f3)"
        : scene === "ink"
          ? "linear-gradient(135deg,#18212b,#1a1e26)"
          : "#253354";
  const picture = scene === "photo" && photo;
  const direction = align === "left" ? "90deg" : "270deg";
  const shade = ink === "white" ? "6 14 36" : "255 248 233";
  const veil = style.shade / 100;
  const d = style.blur * 2;
  return (
    <>
      <span
        className="clock-scenery"
        style={{
          background,
          filter: filtersCSS(style),
          transform: (d ? "scale(" + (1 + style.blur / 100) + ") " : "") + (mirrored ? "scaleX(-1)" : ""),
        }}
      >
        {picture ? (
          <img alt="" draggable={false} src={photo} />
        ) : (
          <Vista scene={scene} hour={hour} tier={tier} grape={grape} weather={weather} />
        )}
      </span>
      {!sample && (
        <span
          className="clock-veil"
          style={{
            background:
              "linear-gradient(" +
              direction +
              ",rgb(" +
              shade +
              " / " +
              veil +
              ") 0%,rgb(" +
              shade +
              " / " +
              veil * 0.72 +
              ") 36%,transparent 80%)",
          }}
        />
      )}
    </>
  );
});

export function OrchardBackdrop(props: BackdropProps) {
  const reward = useRewards();
  return <Backdrop {...props} tier={reward?.tier ?? 0} grape={reward?.tier === 0 && !!reward?.grape} />;
}
