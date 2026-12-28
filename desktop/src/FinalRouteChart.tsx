import { Check, LockKeyhole } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { t } from "./i18n";
import { useOriginalStory } from "./companion/host";
import { stagesFor, type FinalRoute } from "./RouteCinematic";

const coordinates = {
  danger: [[14, 68], [37, 46], [60, 58], [83, 26]],
  genesis: [[18, 63], [82, 63]],
} as const;

type Mode = keyof typeof coordinates;
export function FinalRouteChart({ color, art, first, route, stage, onSelect }: {
  color: Mode; art: string; first: number; route: FinalRoute; stage: number;
  onSelect: (stage: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stages = stagesFor(useOriginalStory());
  const nodes = coordinates[color];
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0,0,canvas.width,canvas.height);
    const colours = color==="genesis" ? ["#a6333a","#746360"] : ["#f0a6a2","#87525a"];
    for (let i=1;i<nodes.length;i++) {
      const [fromX,fromY] = nodes[i-1];
      const [toX,toY] = nodes[i];
      const dx = (toX-fromX)*canvas.width/100;
      const x = fromX*canvas.width/100;
      const y = fromY*canvas.height/100;
      const endY = toY*canvas.height/100;
      context.beginPath();
      context.moveTo(x,y);
      if (color === "genesis") {
        context.quadraticCurveTo(x+dx/2, canvas.height*.84, x+dx, endY);
      } else {
        context.bezierCurveTo(x+dx*.43,y,x+dx*.62,endY,x+dx,endY);
      }
      const lit = first+i <= route.done;
      context.strokeStyle = lit ? colours[0] : colours[1];
      context.lineWidth = lit ? 1.8 : 1.4;
      context.shadowBlur = lit ? 12 : 0;
      context.shadowColor = colours[0];
      context.setLineDash(lit ? [] : [3,7]);
      context.stroke();
    }
  },[nodes, color, first, route.done]);

  return <nav className="route-world-chart" aria-label={t("항로 선택")}
    style={{"--route-chart-art":`url("${art}")`} as CSSProperties}>
    <canvas ref={ref} width={928} height={522} aria-hidden/>
    {nodes.map(([x,y], index) => {
      const id=first+index;
      const complete=id<route.done;
      const locked=id>route.done || (!complete && !route.legs[id].ready);
      let mark: ReactNode;
      if(complete) mark=<Check size={15}/>;
      else if(locked) mark=<LockKeyhole size={13}/>;
      else mark=<span className="route-chart-core"/>;
      return <button key={id} type="button" aria-pressed={stage===id} data-complete={complete || undefined} data-void={id===2 || undefined}
        title={t(complete?"완료":locked?"잠김":"진입 가능")}
        style={{"--chart-x":x+"%","--chart-y":y+"%"} as CSSProperties} onClick={()=>onSelect(id)}>
        <span className="route-chart-mark" aria-hidden>{mark}</span><span className="route-chart-name">{t(stages[id][0])}</span>
      </button>;
    })}
  </nav>;
}
