import { useRef, useState, type PointerEvent } from "react";

function Face({ x = 50, y = 59, cheek = "#f49a88", sleepy = false, pull = 0 }) {
  return <g transform={`translate(${x} ${y})`}>
    {[-1, 1].map(side => {
      const stretch = side * Math.max(0, pull * side);
      return <ellipse key={side} className="mascot-blush"
        cx={side * 19} cy="5" rx="7" ry="3.5" fill={cheek}
        style={{ transform: `translateX(${stretch * .65}px) scaleX(${1 + Math.abs(stretch) / 25})` }} />;
    })}
    {sleepy
      ? <path d="M-14 0q4 4 8 0m12 0q4 4 8 0" fill="none" stroke="#382c38" strokeWidth="2.5" strokeLinecap="round" />
      : <g fill="#382c38"><ellipse cx="-10" cy="-2" rx="2.8" ry="4" /><ellipse cx="10" cy="-2" rx="2.8" ry="4" /></g>}
    <path d="M-4 6q4 4 8 0" fill="none" stroke="#382c38" strokeWidth="2.4" strokeLinecap="round" />
  </g>;
}

function Fruit({ kind, onGrab, pull = 0 }: {
  kind: number;
  pull?: number;
  onGrab?: (event: PointerEvent<SVGEllipseElement>, side: number) => void;
}) {
  switch (kind) {
    case 0:
      return <>
        <g className="mascot-tomato-body" style={{
          transform: `translateX(${pull / 2}px) scaleX(${1 + Math.abs(pull) / 76})`,
        }}>
          <path d="M50 38C31 23 10 38 12 60c2 24 20 33 38 27 18 6 36-3 38-27 2-22-19-37-38-22Z" fill="#ed625e" />
          <path d="M22 52q3-7 9-9" stroke="#ff9f8e" strokeWidth="5" strokeLinecap="round" fill="none" />
        </g>
        <path d="m49 40-17-9 14 1-3-12 11 12 13-5-5 10Z" fill="#62aa79" />
        <path d="M50 33q0-10 8-16" stroke="#367655" strokeWidth="4" strokeLinecap="round" fill="none" />
        <Face y={60} pull={pull} />
        {onGrab && [-1, 1].map(side => <ellipse key={side} data-cheek={side} className="mascot-cheek"
          cx={50 + side * 19} cy="65" rx="11" ry="10" fill="transparent"
          onPointerDown={event => onGrab(event, side)} />)}
      </>;
    case 1:
      return <>
        <path d="M19 47c13 20 34 19 47 6 7-7 11-17 11-24l10 2c4 26-12 52-35 55-17 2-31-10-38-28Z" fill="#f0c451" />
        <path d="M20 58c12 21 36 24 53 4" fill="none" stroke="#d99a3c" strokeWidth="4" strokeLinecap="round" />
        <path d="m77 30 2-10 9 2-1 10M14 52l-4-2 3 9 6 3" fill="#87604c" />
        <Face y={64} cheek="#f49b64" />
      </>;
    case 2:
      return <>
        <path d="M56 26q13-14 27-8-7 14-23 16" fill="#66a77d" />
        <path d="M57 27c22 0 33 20 27 36-4 11-17 10-26 18-16 15-38 5-43-11C7 48 30 24 57 27Z" fill="#f2a54b" />
        <path d="M31 46q7-9 18-10" stroke="#ffd082" strokeWidth="5" strokeLinecap="round" fill="none" />
        <Face x={49} y={61} cheek="#ee8467" />
      </>;
    case 3:
      return <>
        <ellipse cx="50" cy="56" rx="36" ry="33" fill="#a16c54" />
        <ellipse cx="50" cy="53" rx="32" ry="29" fill="#a9cb6d" />
        <ellipse cx="50" cy="48" rx="12" ry="8" fill="#dce6aa" />
        <path d="M34 38l3 3m9-9 1 4m9-4-1 4m9 2-3 3m-31 7 4 1m32 0 4-1" stroke="#66533c" strokeWidth="2.4" strokeLinecap="round" />
        <Face y={61} cheek="#e6b288" />
      </>;
    default:
      return <>
        <path d="M35 40 25 19q14 0 21 12L50 9l8 21q8-8 19-8L66 43Z" fill="#5ea378" />
        <rect x="24" y="37" width="52" height="52" rx="22" fill="#edb94f" />
        <path d="m32 49 6 5 6-5m12 0 6 5 6-5M42 77l8 5 8-5" stroke="#d08a43" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Face y={64} cheek="#ed9367" />
      </>;
  }
}

export function FocusMascot({ tier, name, interactive = false, onStretch }: { tier: number; name: string; interactive?: boolean; onStretch?: () => void }) {
  const drag = useRef<{ pointer: number; start: number; side: number; pulled: boolean } | null>(null);
  const [pull, setPull] = useState(0);
  const [grabbed, setGrabbed] = useState(false);

  function grab(event: PointerEvent<SVGEllipseElement>, side: number) {
    if (event.button !== 0 || drag.current) return;
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    svg.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, start: event.clientX, side, pulled: false };
    setGrabbed(true);
  }

  function release(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (event.pointerId !== active?.pointer) return;
    drag.current = null;
    if (event.type === "pointerup" && active.pulled) onStretch?.();
    setGrabbed(false);
    setPull(0);
  }

  const canPull = interactive && tier === 0;
  return <svg className="tomato focus-mascot" role="img" aria-label={name} viewBox="0 0 100 100"
    data-grabbed={grabbed || undefined}
    onPointerMove={canPull ? event => {
      const active = drag.current;
      if (event.pointerId !== active?.pointer) return;
      const width = event.currentTarget.getBoundingClientRect().width;
      const distance = (event.clientX - active.start) * 100 / width;
      if (distance * active.side >= 8) active.pulled = true;
      setPull(active.side * Math.max(0, Math.min(11, distance * active.side)));
    } : undefined}
    onPointerUp={canPull ? release : undefined}
    onPointerCancel={canPull ? release : undefined}
    onLostPointerCapture={canPull ? release : undefined}>
    {tier < 5 && <Fruit kind={tier} pull={pull} onGrab={canPull ? grab : undefined} />}
    {tier === 5 && <>
      <path d="M34 37q-7-6-1-14m20 11q-7-7 0-15m14 18q-5-5 1-12" stroke="#b88b83" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M14 52h72c-4 24-16 35-36 35S18 76 14 52Z" fill="#d96b63" />
      <ellipse cx="50" cy="51" rx="37" ry="12" fill="#af514b" />
      <path d="m32 53 4-10 9 6 8-7 11 8 6-3" stroke="#f2bc63" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="61" cy="46" r="4" fill="#87b184" />
      <Face y={70} cheek="#f5a08b" />
    </>}
    {tier === 6 && <>
      <path d="M17 88 85 13" stroke="#b17c53" strokeWidth="4" strokeLinecap="round" />
      {[[11, 62], [27, 47], [40, 32], [53, 18], [67, 4]].map(([x, y], kind) =>
        <g key={kind} transform={`translate(${x} ${y}) scale(.29)`}><Fruit kind={kind} /></g>)}
    </>}
    {tier === 7 && <>
      <path d="M52 76q5-20 15-37 6-10 12-2l14 39Z" fill="#6e9e90" />
      <path d="M7 77q4-11 16-31l15-21q9-10 17 1l25 51q2 8-9 8H17Q5 85 7 77Z" fill="#86b68e" />
      <path d="M31 35l7-10q9-10 17 1l7 14q-9 3-15-3-9 6-16-2Z" fill="#eff0d5" />
      <path d="M48 83q13-7 8-12" stroke="#cee0a1" strokeWidth="3" strokeLinecap="round" fill="none" />
      <Face x={42} y={61} cheek="#f0ad9e" sleepy />
    </>}
  </svg>;
}
