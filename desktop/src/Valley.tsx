import { memo, useId, type CSSProperties } from "react";
import { Moon, Pause, Play, Sun, Sunset } from "lucide-react";
import { t } from "./i18n";
import { useCalix } from "./App";
import {
  glassLooks,
  saveGlass,
  useGlassSettings,
  type GlassScene,
  type GlassSettings,
} from "./glassTheme";
import type { Sky } from "./plannerData";
import { OrchardVista } from "./OrchardVista";

type ArtProps = {
  name: GlassScene;
  weather?: Sky | "";
  small?: boolean;
  staticLayer?: boolean;
};
const scatter = (index: number) => {
  const n = Math.sin(index * 614.7 + 21.13) * 12182.51;
  return n - Math.floor(n);
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const phase = (i: number): CSSProperties => ({ animationDelay: -scatter(i) * 9 + "s" });

function Palette({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id + "sky"} x1="0" y1="0" x2="0.14" y2="1">
        <stop stopColor="var(--sky-high)" />
        <stop offset=".43" stopColor="var(--sky-mid)" />
        <stop offset=".72" stopColor="var(--horizon)" />
        <stop offset="1" stopColor="var(--far)" />
      </linearGradient>
      <linearGradient id={id + "ground"} x2="0" y2="1">
        <stop stopColor="var(--hill)" />
        <stop offset="1" stopColor="var(--front)" />
      </linearGradient>
      <linearGradient id={id + "water"} x2=".08" y2="1">
        <stop stopColor="var(--lake-edge)" />
        <stop offset="1" stopColor="var(--lake-deep)" />
      </linearGradient>
      <linearGradient id={id + "rays"} x2="0.15" y2="1">
        <stop stopColor="var(--sun)" stopOpacity=".62" />
        <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={id + "aurora"} x2=".25" y2="1">
        <stop stopColor="#ace7fe" stopOpacity="0" />
        <stop offset=".76" stopColor="#94d7fa" stopOpacity=".22" />
        <stop offset="1" stopColor="#64e9e2" stopOpacity=".46" />
      </linearGradient>
      <radialGradient id={id + "halo"}>
        <stop stopColor="var(--sun)" />
        <stop offset=".18" stopColor="var(--radiance)" stopOpacity=".74" />
        <stop offset=".52" stopColor="var(--radiance)" stopOpacity=".25" />
        <stop offset="1" stopColor="var(--radiance)" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id + "lantern"}>
        <stop stopColor="#fffada" />
        <stop offset=".16" stopColor="#ffd564" stopOpacity=".92" />
        <stop offset="1" stopColor="#e98337" stopOpacity="0" />
      </radialGradient>
      <path
        id={id + "spark"}
        d="M0-6Q.4-.4 5 0Q.4.4 0 6Q-.4.4-5 0Q-.4-.4 0-6"
        fill="currentColor"
      />
      <g id={id + "pine"}>
        <path
          d="M0-58L-8-37L-5-39L-13-25L-8-27L-17-14L-12-16L-21-5L-2-4L-2 0H2V-5L19-7L11-15L16-14L8-27L12-26L5-40L8-38Z"
          fill="currentColor"
        />
        <path
          d="M0-58L-8-37L-5-39L-13-25L-8-27L-17-14L-12-16L-21-5L-1-5L-6-9L-1-10L-4-19L0-18L-2-28L1-27Z"
          fill="var(--pine-lit)"
          opacity=".45"
        />
        <path
          className="valley-snowcap"
          fill="var(--snowcap)"
          d="M0-59L-8-37L-3-40L0-45L6-41ZM-3-33L-12-25L-6-27L-2-30L6-25ZM-9-21L-17-14L-11-17L-5-16L1-19Z"
        />
      </g>
      <g id={id + "cottage"}>
        <path fill="var(--roof)" d="M-22-18H14V0H-22z" />
        <path fill="var(--house)" d="M4-17L16-30L29-16V0H4Z" />
        <path fill="#392e54" d="M-15-31H-11V-21H-15Z" />
        <path fill="var(--house)" d="M-14-31H-11V-24H-14Z" />
        <path fill="var(--roof)" d="M-27-16L-15-32H16L4-16Z" />
        <path fill="var(--roof-lit)" d="M-28-16L-15-33H17L4-17Z" />
        <path fill="none" stroke="var(--roof)" strokeWidth="2.7" d="M2-15L16-32L31-15" />
        <path
          className="valley-snowcap"
          fill="var(--snowcap)"
          d="M-28-16L-15-34H17L30-17L16-30L6-17L-3-18L-4-20L-17-18Z"
        />
        <path fill="var(--house-dark)" d="M14 0V-11H20V0Z" />
        {[-18, -11, -4, 8, 23].map((x) => (
          <g key={x} transform={"translate(" + x + " -8)"}>
            <rect x="-1.8" y="-3" width="3.6" height="5.3" fill="#ffe6a0" />
            <circle r="7" fill={"url(#" + id + "lantern)"} opacity=".43" />
          </g>
        ))}
        <circle cx="16" cy="-19" r="2.4" fill="#fff4bd" />
      </g>
      <g id={id + "cloud"} fill="var(--cloud)">
        <path d="M-62 0Q-58-8-45-7Q-45-13-31-13C-29-28-4-35 11-17Q26-21 36-11Q52-12 56-5L83 0Z" />
        <path d="M-93 4H30L-67 6ZM62 7H95L65 9Z" />
      </g>
    </defs>
  );
}

function SkyLayer({
  id,
  small,
  nightScene,
}: {
  id: string;
  small: boolean;
  nightScene: boolean;
}) {
  return (
    <>
      <rect width="1000" height="280" fill={"url(#" + id + "sky)"} />
      <g className="valley-stars" fill="var(--star)" color="var(--star)">
        {!small &&
          range(122).map((i) => (
            <circle
              key={i}
              cx={scatter(i) * 1000}
              cy={scatter(800 + i) * 148}
              r={0.18 + 0.8 * scatter(i * 22)}
              opacity={0.28 + 0.72 * scatter(i + 90)}
            />
          ))}
        {range(small ? 7 : 19).map((i) => (
          <use
            className="sky-pulse"
            key={i}
            href={"#" + id + "spark"}
            style={phase(i)}
            transform={
              "translate(" +
              1000 * scatter(24 + i) +
              " " +
              128 * scatter(87 + i) +
              ") scale(" +
              (0.22 + scatter(i) * 0.57) +
              ")"
            }
          />
        ))}
      </g>
      <g className="valley-aurora" fill={"url(#" + id + "aurora)"}>
        <path d="M-50 28Q111 14 233 88C312 137 520-115 682-64S949-63 1090-105V12Q862-88 716 5C528 123 618-22 375 79S224 39-50 100Z" />
        <path
          d="M50-36L1030-30V80Q856 132 781 54C685-46 430 163 316 85S124 47 50 49Z"
          opacity=".48"
        />
      </g>
      <g className="valley-glide">
        <use href={"#" + id + "cloud"} transform="translate(237 68) scale(.72)" opacity=".44" />
        <use href={"#" + id + "cloud"} transform="translate(470 51) scale(.46)" opacity=".65" />
        <use
          href={"#" + id + "cloud"}
          transform="translate(672 89) scale(1.36)"
          opacity=".47"
        />
        <use href={"#" + id + "cloud"} transform="translate(897 37) scale(.79)" opacity=".33" />
        <use
          href={"#" + id + "cloud"}
          transform="translate(59 102) scale(1.26)"
          opacity=".35"
        />
      </g>
      <g
        className="valley-orb"
        transform={nightScene ? "translate(429 69)" : "translate(393 112)"}
      >
        <circle r="123" opacity=".85" fill={"url(#" + id + "halo)"} />
        <circle r="19" fill="var(--sun)" />
        <g className="valley-moon" fill="var(--moon-shadow)">
          <circle cx="-7" cy="-3" r="4.5" />
          <circle cx="5" cy="8" r="3" />
          <circle cx="-6" cy="6" r="2" />
        </g>
        {!small && (
          <g className="valley-sunrays" fill={"url(#" + id + "rays)"}>
            {range(23).map((i) => (
              <path
                key={i}
                transform={"rotate(" + (i * 360) / 23 + ")"}
                d={"M-1 20L1 20L9 " + (53 + 70 * scatter(i)) + "H-8Z"}
              />
            ))}
          </g>
        )}
      </g>
      <g
        className="valley-birds"
        stroke="var(--front)"
        fill="none"
        strokeWidth="1.3"
        strokeLinecap="round"
      >
        {[
          [319, 97, 1],
          [310, 87, 0.67],
          [333, 93, 0.55],
        ].map(([x, y, s]) => (
          <path
            key={x}
            transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
            d="M-7-4Q-3-4 0 0Q3-5 8-4"
          />
        ))}
      </g>
    </>
  );
}
function ValleyWater({ id }: { id: string }) {
  return (
    <>
      <path d="M0 188Q202 185 455 187T1000 187V280H0Z" fill={"url(#" + id + "water)"} />
      <path
        d="M0 188Q202 185 455 187T1000 187"
        fill="none"
        stroke="var(--horizon)"
        opacity=".56"
      />
      <g className="valley-shine" fill="var(--sun)">
        {range(19).map((i) => (
          <rect
            key={i}
            x={390 - (6 + i * 1.4) * scatter(i) + scatter(i * 3) * 12}
            y={188 + i * 2.78}
            width={1 + scatter(5 * i) * (27 - i * 0.55)}
            height={0.6 + i * 0.025}
            opacity={0.24 + scatter(i) * 0.58}
            rx="1"
          />
        ))}
      </g>
      <g fill="var(--lake-edge)" opacity=".55">
        {range(31).map((i) => (
          <rect
            key={i}
            x={1000 * scatter(i)}
            y={190 + scatter(i + 9) * 46}
            width={4 + 17 * scatter(i + 24)}
            height=".78"
          />
        ))}
      </g>
    </>
  );
}

function Ridgeline({ id, small, name }: { id: string; small: boolean; name: GlassScene }) {
  const winter = name === "village",
    lake = name === "lake";
  return (
    <>
      <g fill="var(--far)">
        <path d="M0 119L39 140L137 97L179 138L213 127L268 153L319 117L349 147L377 137L406 155L466 109L492 123L563 47L597 76L615 70L698 132L794 74L818 95L856 87L960 146L1000 136V197H0Z" />
        <path
          fill="var(--rock-lit)"
          d="M137 97L101 126L149 120L160 135ZM319 117L285 149L339 143ZM563 47L514 107L556 89L538 115L572 103ZM615 70L610 99L661 125ZM794 74L718 140L793 101L817 112Z"
        />
        <path
          fill="var(--snowcap)"
          opacity=".82"
          d="M505 109L563 47L597 76L615 70L655 100L615 80L618 90L594 83L558 60L548 78L543 73L534 88L532 84ZM754 100L794 74L818 95L796 84L789 89L787 83ZM303 133L319 117L333 132L317 124Z"
        />
        <path
          fill="var(--horizon)"
          opacity=".4"
          d="M0 162Q133 118 203 156T493 140Q598 85 732 158L905 119L1000 168V192H0Z"
        />
      </g>
      <path
        fill="var(--middle)"
        d="M-2 133Q51 118 149 161T355 171Q396 165 441 174L548 128L572 132L612 119Q671 130 699 149L811 116L899 153L980 150L1009 136V192H-4Z"
      />
      <path
        fill="var(--far)"
        opacity=".88"
        d="M0 157Q126 148 159 174T361 182L493 168L510 200L0 210Z"
      />
      <path
        fill="var(--pine)"
        opacity=".65"
        d="M0 170Q120 120 258 175Q309 191 385 186L477 178L571 141L668 173L809 146L928 159L1000 141V204H0Z"
      />
      <g color="var(--pine)" opacity=".76">
        {range(small ? 0 : 69).map((i) => {
          const x = 1000 * scatter(i),
            y =
              x < 356
                ? 182 - 29 * Math.sin(x / 112)
                : Math.min(189, 146 + Math.abs(x - 575) * 0.206);
          return (
            <use
              href={"#" + id + "pine"}
              transform={
                "translate(" + x + " " + y + ") scale(" + (0.08 + 0.23 * scatter(12 + i)) + ")"
              }
              key={i}
            />
          );
        })}
      </g>
      <ValleyWater id={id} />
      {/* A single train and its reflection cross the arched viaduct. */}
      <g transform="translate(458 156)">
        <path
          d="M0 35V6H336V34H321Q321 11 306 11T291 34H284Q284 11 269 11T254 34H247Q247 11 232 11T217 34H210Q210 11 195 11T180 34H173Q173 11 158 11T143 34H136Q136 11 121 11T106 34H99Q99 11 84 11T69 34H62Q62 11 47 11T32 34H25Q25 11 11 11T-2 34Z"
          fill="var(--middle)"
        />
        <path d="M0 5H335" stroke="var(--snowcap)" strokeWidth="1.3" />
        <g className="valley-train">
          {[0, 1, 2].map((i) => (
            <g key={i} transform={"translate(" + (11 + i * 22) + " -1)"}>
              <rect width="21" height="6" rx="1.2" fill="var(--express)" />
              <path d="M2 2H19" stroke="#ffecbd" strokeWidth="1.85" strokeDasharray="3 1" />
            </g>
          ))}
        </g>
      </g>
      <path
        fill={"url(#" + id + "ground)"}
        d="M433 199Q498 143 587 174Q671 153 723 187Q934 112 1000 165V211Z"
      />
      <path d="M445 195Q515 151 550 197L463 202Z" fill="var(--pine-lit)" opacity=".4" />
      {winter && (
        <path
          d="M432 199Q495 141 587 175Q671 153 723 187Q934 112 1000 165V179Q849 153 753 200L690 183L541 188L500 182Z"
          fill="var(--snowcap)"
        />
      )}
      <g color="var(--pine)">
        {[
          [456, 185, 0.55],
          [465, 185, 0.32],
          [481, 180, 0.49],
          [558, 176, 0.48],
          [569, 183, 0.86],
          [586, 179, 0.65],
          [616, 174, 0.42],
          [642, 185, 0.65],
          [723, 189, 0.49],
          [812, 173, 0.88],
          [919, 171, 0.96],
          [954, 178, 0.69],
        ].map(([x, y, s]) => (
          <use
            key={x}
            href={"#" + id + "pine"}
            transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
          />
        ))}
        <use href={"#" + id + "cottage"} transform="translate(499 181) scale(.68)" />
        <use href={"#" + id + "cottage"} transform="translate(538 182) scale(.84)" />
        {winter && (
          <>
            <use href={"#" + id + "cottage"} transform="translate(606 182) scale(.61)" />
            <use href={"#" + id + "cottage"} transform="translate(578 182) scale(.47)" />
          </>
        )}
      </g>
      <g className="valley-smoke" fill="var(--cloud)" opacity=".65">
        <path d="M527 154C529 147 514 152 515 145S499 140 505 132L505 128Q495 139 511 143Q507 150 522 151L525 154Z" />
      </g>
      <g transform="translate(367 203)">
        <g className="valley-sail">
          <path fill="#fff3d7" d="M0-1V-18L-10-1Z" />
          <path fill="#d98869" d="M2-1V-14L9-1Z" />
          <path fill="var(--pine)" d="M-13 0H11L6 3H-10Z" />
          <path opacity=".56" stroke="var(--sun)" d="M-6 5H6M-8 9H1M1 13H6" />
        </g>
      </g>
      <path
        fill={"url(#" + id + "ground)"}
        d="M-10 158C115 169 163 184 266 218S483 217 562 215Q738 214 843 199Q974 159 1010 185V307H-10Z"
      />
      <path
        fill="var(--hill-lit)"
        opacity=".77"
        d="M0 161Q103 171 224 209T512 218Q632 204 730 215Q481 218 274 246Z"
      />
      <path
        fill="var(--front)"
        d="M0 218Q231 266 451 238T725 236L1005 173V282H0Z"
        opacity=".78"
      />
      <g color="var(--front)">
        {[
          [8, 204, 2.36],
          [30, 204, 1.57],
          [72, 202, 0.84],
          [163, 202, 0.49],
          [217, 212, 0.41],
          [271, 224, 0.23],
          [578, 228, 1.59],
          [595, 222, 2.28],
          [615, 236, 1.37],
          [653, 239, 0.88],
          [887, 222, 1.2],
          [940, 217, 1.72],
          [997, 210, 2.92],
        ].map(([x, y, s]) => (
          <use
            key={x}
            href={"#" + id + "pine"}
            transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
          />
        ))}
      </g>
      {winter && (
        <>
          <path
            d="M0 193Q226 234 319 231T577 214Q751 245 940 188L1000 166V280H0Z"
            fill="var(--snowcap)"
            opacity=".93"
          />
          <path
            d="M0 216Q251 257 382 239Q617 206 712 246L1000 209V284H0Z"
            fill="var(--winter-floor)"
          />
          <path
            fill="none"
            stroke="var(--pine)"
            strokeWidth=".9"
            d="M0 18Q163 117 324 0M799 1Q953 88 1021 9"
          />
          {range(11).map((i) => {
            const f = (i + 1) / 12,
              x = 324 * f,
              y = (1 - f) ** 2 * 18 + 234 * f * (1 - f),
              h = 14 + 5 * Math.sin(i * 3);
            return (
              <g key={i} transform={"translate(" + x + " " + y + ")"}>
                <path d={"M0 0v" + h} stroke="var(--pine)" strokeWidth=".65" />
                <circle r="11" cy={h} fill={"url(#" + id + "lantern)"} opacity=".73" />
                <circle r="2" cy={h} fill="#fdffd6" />
              </g>
            );
          })}
        </>
      )}
      {lake && (
        <g transform="translate(501 224)">
          <path d="M-44-1L-15-37L16 1Z" fill="#d3746a" />
          <path d="M-26 1L-15-37L14 1Z" fill="#ffc675" />
          <path d="M-17 1L-13-23L7 1Z" fill="#673444" />
          <path d="M-21-42L20 4M-11-43L-49 3" stroke="#714052" strokeWidth="2.5" />
          <g className="valley-fire">
            <circle fill={"url(#" + id + "lantern)"} cx="28" cy="6" r="25" />
            <path fill="#ffb655" d="M26 9C19 7 24-9 27-4Q33 1 31-13Q40 2 31 8Z" />
            <path fill="#fffbd5" d="M28 8Q25 3 29-3Q33 5 30 8Z" />
          </g>
          <path d="M21 10L35 7M35 11L22 7" stroke="#582a2b" strokeWidth="2.5" />
        </g>
      )}
      {!small &&
        range(49).map((i) => (
          <circle
            key={i}
            cx={scatter(i * 3 + 24) * 1000}
            cy={223 + scatter(312 + i) * 57}
            fill={["#ffcc9b", "#fbecab", "#eca2ac", "#c9b3ff"][i % 4]}
            opacity=".6"
            r={0.6 + scatter(i + 10) * 1.18}
          />
        ))}
      {!lake && !winter && (
        <g transform="translate(492 73) scale(.83)">
          <g className="valley-balloon">
            <path stroke="#65404b" fill="none" d="M-8 17L-3 30M8 17L3 30M0 21V30" />
            <path fill="#884454" d="M-5 27H5L4 34H-4Z" />
            <path stroke="#ffce91" d="M-5 29H5" />
            <path d="M-5 21Q-22 6-21-7A21 21 0 0 1 21-7Q22 6 5 21Z" fill="#fff1cd" />
            <path d="M-5 21Q-22 6-21-7A21 21 0 0 1-1-28C-15-19-18-3-3 21Z" fill="#b64e55" />
            <path d="M-1 21Q-11-17 0-28Q11-17 1 21Z" fill="#ec7260" />
            <path d="M4 21Q23-11 1-28Q26-25 20 1Q19 9 5 21Z" fill="#f88b69" />
            <path d="M-20 0Q0-7 21 0L19 4Q0-2-19 4Z" fill="#218f89" />
            <path d="M-4 20H5" stroke="#ae5341" strokeWidth="2" />
          </g>
        </g>
      )}
    </>
  );
}

function Reef({ id, small }: { id: string; small: boolean }) {
  return (
    <>
      <rect width="1000" height="280" fill={"url(#" + id + "water)"} />
      <path fill="var(--aqua)" d="M0 0H1000V280H0Z" />
      <g className="tide-beams" fill={"url(#" + id + "rays)"}>
        <path d="M382 0H407L308 280H143ZM430 0H497L435 280H301ZM519 0H527L512 280H483ZM594 0H643L714 280H622Z" />
      </g>
      {range(25).map((i) => (
        <path
          key={i}
          transform={"translate(" + 40 * i + " " + (2 + scatter(i) * 21) + ")"}
          fill="var(--sun)"
          opacity=".4"
          d="M-28 0Q-12-2 1 0L36 1L10 2Z"
        />
      ))}
      <path
        fill="var(--lake-deep)"
        opacity=".48"
        d="M0 82L165 149L288 185L421 219L563 148L634 150L1000 70V280H0Z"
      />
      <path
        fill="var(--sea-floor)"
        d="M0 116Q113 134 233 211Q392 259 549 188T1000 160V286H0Z"
      />
      <g strokeWidth="6" strokeLinecap="round" fill="none">
        {[
          [26, 184, 1.32],
          [111, 228, 0.9],
          [159, 216, 0.72],
          [465, 235, 0.61],
          [520, 207, 0.9],
          [581, 190, 0.6],
          [791, 215, 1.3],
          [940, 195, 1.1],
        ].map(([x, y, s], i) => (
          <g transform={"translate(" + x + " " + y + ") scale(" + s + ")"} key={x}>
            <path
              stroke="#f87586"
              d="M0 12Q-7-28 0-48T-3-80M-2-10Q-22-15-24-39T-29-55M-1-21Q22-31 18-56M-21-28Q-38-33-39-43M-2-54Q-13-58-14-71M16-39Q33-40 32-49"
            />
            <path
              stroke="#ffb599"
              strokeWidth="3"
              opacity=".84"
              d="M-2 0Q-9-25-2-48M-6-60Q-15-60-15-70M-23-22Q-28-47-30-55"
            />
            <g transform={"translate(" + (40 + scatter(i) * 11) + " 5)"}>
              <path
                fill="var(--sea-leaf)"
                d="M0 0Q-30-31-19-61Q-2-44 0 0Q1-88 25-107Q32-77 0 0Q25-54 37-37Q36-18 0 0Z"
              />
            </g>
          </g>
        ))}
      </g>
      <path
        fill="var(--lake-deep)"
        d="M0 179L80 190L158 236Q328 215 419 245Q589 167 733 235L1000 158V280H0Z"
      />
      <g transform="translate(519 94)">
        <g className="valley-balloon">
          <path
            fill="#efdee9"
            opacity=".34"
            d="M-32 5Q-32-32-4-33Q30-32 31 9L24 4L14 10L2 7L-10 12L-24 6Z"
          />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              transform={"translate(" + (i * 9 - 21) + " 3)"}
              stroke="#f5e3f2"
              opacity=".75"
              strokeWidth={1 + (i % 2)}
              fill="none"
              d={"M0 0C-4 14 10 23 0 29S-1 34 2 " + (51 + (i % 2) * 11)}
            />
          ))}
          <path
            fill="none"
            stroke="#ffcad0"
            strokeWidth="2"
            d="M-32 5Q-32-32-4-33Q30-32 31 9L24 4L14 10L2 7L-10 12L-24 6Z"
          />
          <path
            d="M-23-7Q-22-18-10-22"
            stroke="#fff"
            strokeLinecap="round"
            strokeWidth="3"
            fill="none"
            opacity=".8"
          />
        </g>
      </g>
      <g fill="var(--sea-shadow)">
        {range(small ? 3 : 12).map((i) => (
          <path
            key={i}
            d="M-9-5L-4-2Q3-7 12 0Q3 7-5 2L-9 6Z"
            transform={
              "translate(" +
              (291 + scatter(i) * 132) +
              " " +
              (66 + scatter(i + 24) * 58) +
              ") scale(" +
              (0.31 + 0.57 * scatter(i * 4)) +
              ")"
            }
          />
        ))}
      </g>
      {range(small ? 4 : 27).map((i) => (
        <circle
          key={i}
          cx={scatter(i + 2) * 995}
          cy={scatter(i + 5) * 156 + 69}
          className="reef-air"
          style={phase(i)}
          fill="#ffffff18"
          stroke="#ffffff7a"
          r={1 + 3 * scatter(8 * i)}
        />
      ))}
    </>
  );
}

function Pond({ id, small }: { id: string; small: boolean }) {
  return (
    <>
      <rect width="1000" height="280" fill={"url(#" + id + "water)"} />
      <ellipse
        cx="350"
        cy="150"
        fill={"url(#" + id + "halo)"}
        opacity=".38"
        rx="265"
        ry="190"
      />
      <g stroke="var(--sun)" opacity=".29" fill="none">
        {[0, 1, 2, 3, 4].map((i) => (
          <ellipse key={i} cx="369" cy="117" rx={35 + i * i * 8} ry={18 + i * i * 4.5} />
        ))}
        <ellipse cx="798" cy="126" rx="151" ry="73" />
        <ellipse cx="809" cy="126" rx="108" ry="47" />
      </g>
      {[
        [0, 41, 1.5],
        [54, 133, 0.7],
        [101, -18, 0.96],
        [252, 5, 0.7],
        [353, 230, 1.3],
        [433, 286, 0.74],
        [541, 51, 1.38],
        [497, 107, 0.67],
        [622, 85, 0.69],
        [807, 263, 1.2],
        [919, 250, 0.76],
        [978, 66, 1.2],
      ].map(([x, y, s], i) => (
        <g
          key={x}
          transform={
            "translate(" +
            x +
            " " +
            y +
            ") rotate(" +
            (((i * 63) % 140) - 70) +
            ") scale(" +
            s +
            " .77)"
          }
        >
          <path
            fill="#0f484e"
            opacity=".38"
            d="M-54 0A54 45 0 1 0-52-9L-8-5Z"
            transform="translate(4 6)"
          />
          <path
            fill={["var(--lily-a)", "var(--lily-b)", "var(--lily-c)"][i % 3]}
            stroke="#dbf7ac55"
            d="M-54 0A54 45 0 1 0-52-9L-8-5Z"
          />
          {range(8).map((j) => (
            <path
              key={j}
              stroke="#e3e8a14a"
              transform={"rotate(" + (j * 43 + 29) + ")"}
              d="M0 0L32 9"
            />
          ))}
          {i % 3 === 0 && (
            <g transform="translate(4 -6)">
              {range(12).map((j) => (
                <path
                  key={j}
                  d="M0 0Q-16-16 0-32Q13-16 0 0"
                  fill={j < 6 ? "#f4a9c5" : "#ffdeeb"}
                  transform={
                    "rotate(" +
                    (j * 60 + (j >= 6 ? 30 : 0)) +
                    ") scale(" +
                    (j >= 6 ? 0.7 : 1) +
                    ")"
                  }
                />
              ))}
              <circle r="6" fill="#ffd07b" />
            </g>
          )}
        </g>
      ))}
      {[
        [367, 143, -27, 1.17],
        [453, 109, 148, 0.85],
        [575, 210, 33, 0.58],
      ].map(([x, y, r, s], i) => (
        <g
          key={x}
          transform={"translate(" + x + " " + y + ") rotate(" + r + ") scale(" + s + ")"}
        >
          <g className="pond-float" style={phase(i)}>
            <path fill="#1b394f55" d="M-70-25Q-30 6-4-3Q42-6 46 7Q36 36-34 10Z" />
            <path
              fill="#fff4d6"
              d="M-56-14C-43-8-38-2-25 0C-7 1 2-19 28-13Q47-6 42 4C37 17 11 20-20 9Q-36 1-56-14Z"
            />
            <path
              fill="#fbe6d8"
              d="M-48-9Q-78-10-86-31Q-65-23-60-17L-74-37Q-59-33-48-9M18-9Q-5-31-13-15L3-5ZM6 11Q-10 17-16 27Q5 29 18 10Z"
            />
            <path
              fill={i === 1 ? "#f7ad45" : "#ef684b"}
              d="M29-12Q37-3 30 10L16 11L12 4L16-4L11-12Q22-17 29-12M-22 1L-9-3L-5 5L-10 11L-22 6Z"
            />
            <circle r="1.6" cx="36" cy="-5" fill="#382343" />
            <circle r="1.6" cx="36" cy="8" fill="#382343" />
          </g>
        </g>
      ))}
      {!small &&
        range(49).map((i) => (
          <circle
            key={i}
            cx={scatter(i + 16) * 1000}
            cy={scatter(i + 12) * 280}
            r={scatter(i) * 1.7}
            fill="#fff6cc"
            opacity=".56"
          />
        ))}
    </>
  );
}
function Weather({
  weather,
  snowy,
  small,
}: {
  weather: Sky | "";
  snowy: boolean;
  small: boolean;
}) {
  const rain = weather === "rain" || weather === "storm",
    snow = weather === "snow" || snowy;
  if (small || (!rain && !snow)) return null;
  return (
    <g opacity=".6" className={rain ? "atmosphere mist-drop" : "atmosphere snow-drop"}>
      {range(61).map((i) => (
        <path
          key={i}
          stroke="#f6faff"
          strokeLinecap="round"
          style={phase(i)}
          strokeWidth={rain ? 0.9 : 1 + scatter(i) * 2.4}
          d={
            "M" +
            scatter(i + 1) * 1035 +
            " " +
            (scatter(i + 3) * 350 - 75) +
            (rain ? "l-4 10" : "v.1")
          }
        />
      ))}
    </g>
  );
}
export const Valley = memo(function Valley({
  name,
  weather = "",
  small = false,
  staticLayer = false,
}: ArtProps) {
  const id = "calix-" + useId().replace(/[^a-zA-Z0-9]/g, "") + "-";
  if (name === "orchard") return <OrchardVista thumbnail={small} />;
  const wet = name === "reef" || name === "pond";
  return (
    <svg
      className={"orchard-valley" + (staticLayer ? " valley-static" : "")}
      data-scene={name}
      viewBox="0 0 1000 280"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio={small ? "xMidYMid slice" : "none"}
    >
      <Palette id={id} />
      {name === "reef" ? (
        <Reef id={id} small={small} />
      ) : name === "pond" ? (
        <Pond id={id} small={small} />
      ) : (
        <>
          <SkyLayer id={id} small={small} nightScene={name === "lake" || name === "village"} />
          <Ridgeline id={id} name={name} small={small} />
        </>
      )}
      {!wet && <Weather weather={weather} snowy={name === "village"} small={small} />}
    </svg>
  );
});

export function ValleyBackdrop({ visible }: { visible: boolean }) {
  const { enabled, scene, art } = useGlassSettings();
  return enabled && visible && scene !== "orchard" && art !== "photo" && art !== "plain" ? (
    <div className="valley-distance" aria-hidden>
      <Valley name={scene} staticLayer small />
    </div>
  ) : null;
}
export function SkyControl() {
  const prefs = useGlassSettings();
  const { notify } = useCalix();
  function set(change: Partial<GlassSettings>) {
    if (!saveGlass({ ...prefs, ...change }))
      notify(t("이 PC에 테마를 저장하지 못했습니다."), true);
  }
  if (!prefs.enabled) return null;
  return (
    <div className="valley-hours" role="group" aria-label={t("시간대")}>
      {(
        [
          ["air", "낮", Sun],
          ["dusk", "노을", Sunset],
          ["polar", "밤", Moon],
        ] as const
      ).map(([look, label, Icon]) => {
        const active =
          look === "air"
            ? ["dawn", "air"].includes(prefs.look)
            : look === "dusk"
              ? ["wine", "dusk"].includes(prefs.look)
              : prefs.look === "polar";
        return (
          <button
            key={look}
            type="button"
            aria-pressed={active}
            title={t(label)}
            aria-label={t(label)}
            onClick={() =>
              set({ look, palette: glassLooks.find((v) => v.id === look)!.palette })
            }
          >
            <Icon size={15} />
          </button>
        );
      })}
      <button
        className="sky-pause"
        type="button"
        title={t(prefs.still ? "풍경 재생" : "풍경 정지")}
        aria-label={t(prefs.still ? "풍경 재생" : "풍경 정지")}
        onClick={() => set({ still: !prefs.still })}
      >
        {prefs.still ? <Play size={14} /> : <Pause size={14} />}
      </button>
    </div>
  );
}
