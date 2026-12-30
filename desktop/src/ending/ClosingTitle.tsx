import { memo, useLayoutEffect, useRef, useState } from "react";
import logo from "../../../asset/icons/companion.svg";
import { motionReduced } from "../motion";
import "./closing.css";

const phrase = "오늘도 너의 궤도에서.";

// One hand-lettered line. Timing is relative to the first pen stroke.
// Pause to lift the pen at spaces and again before the full stop.
const ink: [at: number, duration: number, width: number, d: string][] = [
  // 오
  [0,148,4.25,"M 32 20 C 14 22 6 51 25 50 C 49 50 59 16 35 16 Q 28 16 24 21"],
  [155,66,4.6,"M 32 55 Q 33 60 31 76"],
  [228,97,3.95,"M 1 79 C 8 84 41 74 70 74"],
  // 늘
  [357,91,4.2,"M 89 11 C 90 16 86 32 89 33 C 92 36 116 30 124 30"],
  [465,62,3.7,"M 74 47 Q 80 51 141 42"],
  [543,155,4.25,"M 89 62 C 101 62 124 53 124 58 Q 123 64 119 72 L 90 77 Q 87 94 93 94 C 104 94 119 90 132 90"],
  // 도
  [752,78,3.95,"M 163 24 Q 176 23 201 18"],
  [826,99,4.4,"M 163 24 C 163 35 157 47 163 48 Q 166 50 198 44"],
  [940,62,4.55,"M 181 54 Q 181 57 178 75"],
  [1014,85,3.9,"M 148 79 C 158 82 187 73 215 74"],
  // 너
  [1290,124,4.4,"M 249 26 C 248 37 243 65 249 66 C 256 67 271 58 283 53"],
  [1421,57,4.25,"M 271 44 Q 280 40 297 39"],
  [1493,125,4.6,"M 299 5 C 301 10 296 34 295 59 Q 294 82 295 91"],
  // 의
  [1668,154,4.25,"M 337 23 C 319 25 310 56 331 53 C 351 51 362 16 338 20 Q 333 20 329 25"],
  [1830,78,4.1,"M 311 72 Q 317 75 362 59"],
  [1925,129,4.6,"M 375 6 Q 377 11 373 42 C 371 61 371 76 371 91"],
  // 궤
  [2310,99,4.1,"M 413 25 Q 425 22 439 21 Q 441 26 430 46"],
  [2420,55,3.9,"M 406 58 Q 412 60 446 51"],
  [2487,79,4.4,"M 424 57 Q 423 71 420 85"],
  [2579,52,4,"M 443 43 Q 449 41 460 40"],
  [2640,106,4.2,"M 462 14 C 463 21 456 63 457 80"],
  [2761,120,4.45,"M 481 6 C 483 15 476 64 479 96"],
  // 도
  [2924,65,4.05,"M 503 27 C 508 28 524 21 540 22"],
  [2997,107,4.35,"M 504 26 C 503 36 498 49 504 50 Q 509 52 537 46"],
  [3110,53,4.6,"M 521 56 Q 522 59 519 74"],
  [3173,88,3.9,"M 490 80 C 497 84 531 73 555 76"],
  // 에
  [3325,136,4.15,"M 581 28 C 562 30 558 63 575 60 C 596 56 600 22 582 25 Q 577 26 575 30"],
  [3476,45,3.95,"M 593 45 Q 601 44 610 42"],
  [3533,93,4.2,"M 612 14 Q 612 30 608 56 Q 607 69 607 82"],
  [3647,119,4.55,"M 632 5 C 633 16 626 68 630 96"],
  // 서
  [3816,108,4.35,"M 677 21 C 677 30 661 59 643 69"],
  [3933,85,4.35,"M 668 43 Q 673 53 689 65"],
  [4030,52,4.05,"M 686 44 Q 694 41 709 41"],
  [4102,157,4.6,"M 711 6 C 714 14 706 65 711 95"],
  // 마침표
  [4460,88,6.6,"M 735 77 L 734 79"],
];

const Handwriting = memo(function Handwriting() {
  return <svg className="closing-ink" viewBox="0 0 766 142" role="img" lang="ko" aria-label={phrase}>
    <title>{phrase}</title>
    <g transform="matrix(1,-.021,-.14,1,21,28)" stroke="currentColor" fill="none"
        strokeLinecap="round" strokeLinejoin="round">
      {ink.map(([at,duration,width,d])=>
        <path key={at} d={d} pathLength={1} strokeWidth={width}
          style={{animationDelay:(2580 + at * .86)+"ms",animationDuration:(duration * .86)+"ms"}}/>)}
    </g>
  </svg>;
});

// This beat is outside the 184s music/album clock. Never mark a story complete here.
// Leaving at the end of the music restarts just the signature on return.
export function ClosingTitle({paused,next}:{paused:boolean;next:()=>void}) {
  const [reduced] = useState(motionReduced);
  const remaining = useRef(reduced ? 6200 : 13000);
  const done = useRef(next);
  done.current=next;
  useLayoutEffect(()=>{
    if (paused) return;
    const start=performance.now();
    const timer=window.setTimeout(()=>done.current(), remaining.current);
    return ()=>{
      window.clearTimeout(timer);
      remaining.current=Math.max(0,remaining.current-(performance.now()-start));
    };
  },[paused]);
  return <div className="closing-title" dir="ltr" data-still={reduced||undefined} data-paused={paused||undefined}>
    <div className="closing-stack">
      <div className="closing-brand" lang="en">
        <img src={logo} alt="" width={128} height={128} draggable={false}/>
        <div><span>Calix</span> <span>Companion</span></div>
      </div>
      <Handwriting/>
      <div className="closing-end" lang="en">THE END</div>
    </div>
  </div>;
}
