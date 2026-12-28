import {useTimerFace, displayTime, segmentCode, segmentPath, type TimerFace} from "./timerDigits";
import "./timerDigits.css";

const glyphs: Record<string, number[]> = {
  "0": [30, 33, 33, 33, 33, 33, 33, 33, 30],
  "1": [4, 12, 20, 4, 4, 4, 4, 4, 31],
  "2": [30, 33, 1, 1, 6, 8, 16, 32, 63],
  "3": [30, 33, 1, 1, 14, 1, 1, 33, 30],
  "4": [2, 6, 10, 18, 34, 34, 63, 2, 2],
  "5": [63, 32, 32, 62, 1, 1, 1, 33, 30],
  "6": [14, 16, 32, 46, 49, 33, 33, 33, 30],
  "7": [63, 1, 2, 2, 4, 8, 8, 16, 16],
  "8": [30, 33, 33, 33, 30, 33, 33, 33, 30],
  "9": [30, 33, 33, 33, 31, 1, 1, 2, 28],
  ":": [0, 0, 1, 0, 0, 0, 1, 0, 0],
};
const dots = Object.fromEntries(
  Object.entries(glyphs).map(([key, rows]) => [
    key,
    rows
      .map((row, y) =>
        Array.from({ length: key === ":" ? 1 : 6 }, (_, x) =>
          row & (1 << (key === ":" ? 0 : 5 - x)) ? "M" + x + " " + y + "h.01" : "",
        ).join(""),
      )
      .join(""),
  ]),
);

// Centre lines in a 12 by 19 design. The same drawing reads at very
// different sizes in the split view, in a preview and on a projector.
const rounded = [
 "M6 1Q1.5 1 1.5 6V13Q1.5 18 6 18Q10.5 18 10.5 13V6Q10.5 1 6 1Z",
 "M2.7 5L7 1V18",
 "M1.5 5.5Q1.7 1 6 1C11 1 11.7 6.4 8.7 10L1.5 18H10.6",
 "M1.7 4.4C2.6 .2 10 0 10 5Q10 9 5.9 9.2C12 9.4 12.2 18 6 18Q2 18 1.2 14.4",
 "M8.6 18V1L1 12.6H11",
 "M10 1H2.4L1.8 9.1Q3.3 7.5 6.2 7.5C12.3 7.5 12.5 18 6 18Q2.4 18 1.5 14.6",
 "M9.6 1C4.8 1 1.6 6.3 1.6 12.3Q1.6 18 6 18C12 18 12.1 7.7 6.2 7.7Q2.6 7.7 1.6 11.4",
 "M1.3 1H11L4.5 18",
 "M6 9C.2 9 .2 1 6 1C11.8 1 11.8 9 6 9C-.4 9 -.4 18 6 18C12.4 18 12.4 9 6 9Z",
 "M2.6 18C7.4 18 10.5 12.7 10.5 6.7Q10.5 1 6 1C-.1 1 -.1 11.3 5.8 11.3Q9.4 11.3 10.5 7.5",
];
const colon="M2 6h.01M2 13h.01";
const segmentsOn=Array.from({length:10},(_,n)=>
  segmentPath.filter((_,i)=>segmentCode(String(n)).includes("abcdefg"[i])).join(""));
const all=segmentPath.join("");

function Numerals({text,face}:{text:string;face:TimerFace}){
  if(face==="airport")return <span className="num-board" aria-hidden="true">
    {Array.from(text,(digit,i)=>digit===":"?<i key={i} data-digit=":"/>:
      <b key={i}><i key={digit} data-digit={digit}/></b>)}
  </span>;
  if(face==="classic"||face==="grotesk"||face==="hairline")return <span aria-hidden="true" className="num-letter" data-digit={text}/>;
  const grid=face==="dots"||face==="pixel",lcd=face==="segment";
  let x=grid?1:2;
  const shapes=Array.from(text,(digit,i)=>{
    const left=x,sep=digit===":";
    x+=grid?sep?3:8:sep?6:16;
    if(grid) return <path key={i} d={dots[digit]} transform={"translate("+left+" 1)"}/>;
    const by=Number(digit);
    return <g key={i} transform={"translate("+left+" 1.5)"}>
      {sep?<path d={colon} strokeWidth={face==="wire"?1.25:2.6} strokeLinecap="round" stroke="currentColor"/>:
       lcd?<><path d={all} opacity=".11"/><path d={segmentsOn[by]}/></>:
       <path d={rounded[by]}/>}
    </g>;
  });
  return <svg aria-hidden="true" focusable="false" className="num-trace"
    viewBox={"0 0 "+(x-(grid?2:0))+(grid?" 10":" 22")} preserveAspectRatio="xMidYMid meet">
    {shapes}
  </svg>;
}

export function TimerDigits({text,face}:{text:string;face:TimerFace}){
  if(!displayTime(text))return <>{text}</>;
  return <span className="lens-timer" data-face={face} data-long={text.length>5||undefined}
    style={{"--num-size":(text.length>5?Math.min(1,8/text.length):1)} as React.CSSProperties}>
    <span className="num-value">{text}</span>
    <Numerals text={text} face={face}/>
  </span>;
}

export function GlassTimer({ text }: { text: string }) {
  const face=useTimerFace();
  return <TimerDigits text={text} face={face}/>;
}
