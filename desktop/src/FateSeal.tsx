import type { CSSProperties, Ref } from "react";
import { t } from "./i18n";
import { cutAnchor, seedAnchor, thread, threadStyle, fateViewport } from "./fateArtwork";

// The pivot is the midpoint of the taut thread in I and the seed in II.
// The same pivot anchors the player's action, the split rings and the light.
export function FateSeal({ seed, broken, seal, advance }: {
  seed: boolean; broken: boolean; seal: Ref<HTMLButtonElement>; advance: () => void;
}) {
  const half=(thread.end-thread.knot)/2;
  const style={...threadStyle,...(seed ? seedAnchor : cutAnchor).style} as CSSProperties;
  return <div className="fate-action" style={style} data-seed={seed || undefined} data-broken={broken || undefined}>
    {broken && !seed && <svg className="fate-recoil" viewBox={fateViewport} preserveAspectRatio="none" aria-hidden="true">
      <path transform={`translate(${thread.x} ${thread.knot})`} d={`M0 0 C0 28 0 65 0 ${half}`} />
      <path transform={`translate(${thread.x} ${thread.end})`} d={`M0 0 C0 -28 0 -65 0 ${-half}`} />
    </svg>}
    <div className="fate-pivot">
      <svg viewBox="-100 -100 200 200" className="fate-halo" fill="none" stroke="currentColor" aria-hidden="true">
        {Array.from({length: 12}, (_, i) => <g key={i} transform={`rotate(${30*i})`}>
          <g className="fate-sector" style={{"--delay": (i*7%12)*21 + "ms"} as CSSProperties}>
            <path d="M-20 -81 A84 84 0 0 1 20 -81 M-14 -69 A70 70 0 0 1 14 -69"/>
            <path d="M-17 -75 A77 77 0 0 1 17 -75" strokeDasharray="1 3" strokeWidth="4"/>
            {i%3 === 0 && <path d="M0 -98L5 -83L0 -63L-5 -83Z" fill="currentColor"/>}
          </g>
        </g>)}
      </svg>
      {broken && <>
        <div className="fate-rift" aria-hidden="true" />
        <svg viewBox="-100 -100 200 200" className="fate-burst" aria-hidden="true">
          {Array.from({length: 40}, (_, i) => <g key={i} transform={`rotate(${9*i})`}>
            <path d={`M0 0l1 -5L0 -${10+i%5*2}L-1 -5Z`} fill={i%3 ? "#936331" : "#a4162d"}
              style={{"--delay": (i*11%17)*27 + "ms"} as CSSProperties}/>
          </g>)}
        </svg>
      </>}
      {!broken && <button type="button" className="fate-choice" ref={seal} onClick={advance}>
        <span>{t(seed ? "씨앗을 지킨다" : "운명의 실을 끊는다")}</span>
      </button>}
    </div>
  </div>;
}
