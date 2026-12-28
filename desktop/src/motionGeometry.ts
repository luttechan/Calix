// All distances are in CSS pixels. Nothing here measures or changes layout.
export type Bounds = Pick<DOMRect,"left" | "top" | "width" | "height">;
export type Arrival = "sheet" | "line" | "tool" | "pane";
const clamp = (v:number,lo:number,hi:number) => Math.min(hi,Math.max(lo,v));

export function staggerAt(i:number, count:number, slim=false) {
  if (count <= 1 || slim) return 0;
  return Math.round(clamp(i,0,count-1)*Math.min(54,195/(count-1)));
}

export function landing(kind: Arrival, direction: -1|1, box:Bounds, slim=false) {
  if (slim) return { x:0, y:5, scale:.993, settle:1, duration:158 };
  const large=box.height > 115 && box.width > 215;
  switch(kind) {
    case "sheet": return {x:0,y:large?31:18,scale:large ? .89 : .918,settle:1.006,duration:430};
    case "line": return {x:direction * -18,y:7,scale:.98,settle:1,duration:302};
    case "tool": return {x:direction * -13,y:9,scale:.978,settle:1,duration:288};
    case "pane": return {x:direction * 12,y:large?28:16,scale:large ? .925 : .91,settle:1.004,duration:392};
  }
}

// Map the control's centre into the new surface. Keep the arc short for
// very distant sources (e.g. a keyboard shortcut on an ultrawide display).
export function sourcePose(box:Bounds, source?: Bounds, compact=false) {
  if (!source || !source.width || !source.height || !box.width || !box.height) {
    return {x:0, y:compact?-6:22, scale:compact ? .946 : .907};
  }
  const x=source.left+source.width/2-box.left-box.width/2;
  const y=source.top+source.height/2-box.top-box.height/2;
  const size=clamp(Math.min(source.width/box.width,source.height/box.height),0,1);
  const scale=compact ? .923 : .747+size*.134;
  const reach=Math.min(1,(compact?22:176)/Math.max(1,Math.hypot(x,y)*(1-scale)));
  return {x:Math.round(x*(1-scale)*reach),y:Math.round(y*(1-scale)*reach),scale};
}
