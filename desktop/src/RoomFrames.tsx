import {useId} from "react";

const range=(n:number)=>Array.from({length:n},(_,i)=>i);
type Palette=[string,string,string,string];
const styles:Record<string,Palette>={
 arcade:["#513044","#a15c63","#efaf8e","#ffe9c3"],
 marine:["#132c4a","#285985","#65c7d2","#c9fcff"],
 tea:["#462527","#823832","#c68554","#f8d78b"],
 orrery:["#211e40","#474062","#c38145","#ffe295"],
 theatre:["#3f132a","#9d244b","#d95158","#f7c679"],
 cloudport:["#422a38","#814138","#d18849","#ffd791"],
 patisserie:["#774054","#de7787","#ffbdab","#fff4cf"],
 snowhall:["#344675","#679fca","#b6def7","#fffce3"],
 atelier:["#4a3246","#895540","#e49c63","#ffe1a2"],
 bamboo:["#243739","#4a6354","#9cae5b","#f5df8c"],
};
export function isNewFrame(kind:string){return Object.hasOwn(styles,kind)}
const star="M0 -8L2 -2L7 0L2 2L0 8L-2 2L-7 0L-2 -2Z";
function Bloom({x,y,color}:{x:number;y:number;color:string}){
  return <g transform={`translate(${x} ${y})`} stroke="#702945" strokeWidth=".75" fill={color}>
    {range(5).map(i=><ellipse key={i} cy="-4" rx="3.5" ry="4.5" transform={`rotate(${72*i})`}/>)}
    <circle r="2.5" fill="#ffcc73"/>
  </g>;
}
function Chain({x,y,tone}:{x:number;y:number;tone:string}){
  return <g transform={`translate(${x} ${y})`}>
    <path d="M0 -80V0" stroke={tone}/>
    <circle r="11" fill={tone} opacity=".12"/><path d={star} fill={tone}/>
  </g>
}

// Architectural bays flank the existing window, leaving the centre and furniture slots usable.
export function RoomFrame({kind,mini=false}:{kind:string;mini?:boolean}){
  const id=useId();
  const [dark,mid,lit,gold]=styles[kind];
  const trim="url(#"+id+")";
  const rain=kind==="marine", ice=kind==="snowhall", silk=kind==="theatre";
  return <svg viewBox={mini?"0 0 400 228":"0 0 400 300"} aria-hidden="true"
    className={mini?"frame-preview":"home-porch"} preserveAspectRatio={mini?"xMidYMid slice":"xMidYMid meet"}>
    <defs>
      <linearGradient id={id}>
        {[dark,mid,lit,mid,dark].map((color,i)=><stop key={i} offset={[0,.13,.28,.6,1][i]} stopColor={color}/>)}
      </linearGradient>
      <radialGradient id={id+"l"}><stop stopColor={gold}/><stop offset="1" stopColor={gold} stopOpacity="0"/></radialGradient>
    </defs>
    {mini&&<g><rect width="400" height="228" fill={mid}/>
      <path d="M150 160V94a50 50 0 0 1 100 0v66Z" fill="#739aba" stroke={dark} strokeWidth="12"/>
      <path d="M200 45V160M151 96H249" stroke={dark} strokeWidth="7"/>
      <path d="M0 198H400V228H0Z" fill={dark}/></g>}
    <path d="M0 0H400V20H0Z" fill={dark}/>
    {[0,1].map(side=><g key={side} transform={side?"translate(400 0) scale(-1 1)":undefined}>
      {kind==="arcade"&&<>
        <path d="M0 133V0H192Q95 12 74 97H55Q40 52 0 52Z" stroke={dark} strokeWidth="4" fill={mid}/>
        <path d="M68 95Q89 9 192 4M60 94Q42 49 0 47" fill="none" stroke={gold} strokeWidth="2"/>
        <path d="M53 86H75V206H53Z" stroke={dark} strokeWidth="2" fill={trim}/>
        {[82,88,192,199].map(y=><rect x="49" y={y} width="30" height="7" rx="2" fill={lit} stroke={dark} strokeWidth="2" key={y}/>)}
        <path d="M145 1Q59 16 53 76T68 128" stroke="#425834" strokeWidth="4" fill="none"/>
        {range(19).map(i=><ellipse key={i} cx="0" cy="0" rx="8" ry="4" fill={i%2?"#557849":"#9eb063"}
          transform={`translate(${50+Math.max(0,12-i)**2*.55+8*Math.cos(i)} ${10+6*i}) rotate(${i%2?28:-39})`}/>)}
        {[[109,14],[87,21],[72,39],[53,53],[48,74],[59,94],[65,125]].map(([x,y],i)=><Bloom x={x} y={y+side*2} color={i%2?"#f08690":"#ffceba"} key={i}/>)}
      </>}
      {rain&&<>
        <path d="M0 0H120Q56 74 64 212L0 224Z" fill={dark} stroke={mid} strokeWidth="4"/>
        <path d="M-2 28H78Q48 88 51 191L-2 199Z" fill={mid} stroke={lit} strokeWidth="3"/>
        {range(8).map(i=><path key={i} d={`M0 ${44+i*17}q22 -10 46 0`} stroke={lit} opacity=".25" fill="none"/>)}
        {range(4).map(i=><g key={i} transform={`translate(${i%2?18:36} ${61+i*31+side*6}) rotate(${i*17-30})`} fill={i===2?"#ffb978":"#9be9e0"}>
          <path d="M-11 0Q-1 -11 9 0Q-1 10 -11 0M6 0L14 -6V6Z"/><circle cx="-5" cy="-1" r="1.3" fill={dark}/>
          <circle cx="-10" cy="-9" r="2.5" stroke={gold} fill="none"/></g>)}
        {range(5).map(i=><path d={`M${i*10} 192q-4 -15 0 -38q8 16 0 38`} key={i} fill={i%2?"#309698":"#5fcbb3"}/>)}
        <path d="M-5 22Q86 16 152 -5M91 19Q47 119 59 205" fill="none" stroke={lit} strokeWidth="7"/>
      </>}
      {kind==="tea"&&<>
        <path fill="#f5cc8b" stroke={dark} strokeWidth="6" d="M-2 15H67V205L-2 229Z"/>
        {range(4).map(i=><path key={i} d={`M${i*16} 16V${224-i*5}`} stroke={mid} strokeWidth="3"/>)}
        {range(8).map(i=><path key={i} d={`M0 ${28+i*23}L66 ${28+i*21}`} stroke={mid} strokeWidth="2"/>)}
        <path d="M0 190Q32 159 32 70M26 134L6 91M31 103L60 80" fill="none" stroke="#6e302d" strokeWidth="3"/>
        {[[12,95],[44,90],[32,72],[24,136],[11,171]].map(([x,y],i)=><Bloom key={i} x={x} y={y} color={i%2?"#c33e43":"#f26b5a"}/>)}
        <path d="M0 0H200V15H77V204H65V15H0Z" fill={mid} stroke={dark} strokeWidth="3"/>
        {range(4).map(i=><path key={i} d={`M${i*50} 12v19q23 9 48 0v-19Z`} fill="#345966" stroke="#192d3b"/>)}
        <circle cx="25" cy="24" r="6" fill="none" stroke="#ffe5a3" strokeWidth="2"/>
      </>}
      {kind==="orrery"&&<>
        <path d="M0 0H202V12Q71 18 27 147H0Z" fill={dark} stroke={lit} strokeWidth="2"/>
        {[0,13,31].map(n=><path key={n} d={`M${28-n} 148Q${68-n} ${12-n} 200 ${9-n}`} stroke={lit} fill="none" strokeWidth={n===13?4:1}/>)}
        <Chain x={88} y={65+side*7} tone={gold}/>
        <Chain x={119} y={43} tone={gold}/>
        <g transform="translate(40 124)"><circle r="32" fill={mid} stroke={dark} strokeWidth="4"/>
          <circle r="14" fill={side?"#cc8055":"#77b3b7"}/>
          {[-35,35,90].map(n=><ellipse key={n} transform={`rotate(${n})`} rx="35" ry="11" stroke={gold} strokeWidth="1.6" fill="none"/>)}
          <path d="M-6 33H6L14 85H-14Z" fill={trim} stroke={lit}/></g>
      </>}
      {silk&&<>
        <path d="M0 0H119Q103 107 40 127Q76 178 69 219Q34 212 0 234Z" fill={trim} stroke={dark} strokeWidth="4"/>
        {[15,43,64,85].map((x,i)=><path key={x} stroke={i%2?dark:lit} opacity=".6" strokeWidth="5" fill="none" d={`M${x} 0Q${x} 85 ${13+i*6} 126Q${x*.6} 169 ${x*.7} 215`}/>)}
        <path d="M0 117Q28 127 50 112L47 129Q25 138 0 129Z" fill={gold} stroke={dark}/>
        <path d="M0 0H202Q126 61 0 48Z" fill={mid} stroke={dark} strokeWidth="3"/>
        <path d="M0 43Q104 55 197 2M39 121L58 151" fill="none" stroke={gold} strokeWidth="3"/>
        <path d="M58 143L51 166H66Z" fill={gold} stroke={mid}/>
      </>}
      {kind==="cloudport"&&<>
        <path d="M0 95Q58 24 197 0H0ZM0 178L66 168V207L0 227Z" fill={mid} stroke={dark} strokeWidth="4"/>
        <circle cx="28" cy="34" r="20" fill="#81adc3" stroke={gold} strokeWidth="4"/>
        <path d="M14 36Q22 27 27 34Q35 24 44 36Z" fill="#fff2ed"/>
        <path d="M7 221V93Q65 22 199 3M61 208V49" fill="none" stroke={lit} strokeWidth="7"/>
        {range(6).map(i=><circle key={i} cx="61" cy={54+i*29} r="2" fill={gold}/>)}
        <g transform="translate(36 150)" stroke={gold} fill="none" strokeWidth="3"><circle r="19"/>{range(4).map(i=><path key={i} d="M0 -25V25" transform={`rotate(${45*i})`}/>)}</g>
        <path d="M76 42Q131 72 197 8" fill="none" stroke={dark} strokeWidth="2"/>
        {[47,49,46,39,28].map((y,i)=><path d={`M${90+i*20} ${y}l12 -3 -3 14Z`} key={i} fill={i%2?"#518198":"#f9ba61"}/>)}
      </>}
      {kind==="patisserie"&&<>
        <path d="M4 4H64V207L4 220Z" fill={dark}/>
        {range(4).map(i=><g key={i} transform={`translate(5 ${i*38+50})`}>
          {range(3).map(j=><g key={j} transform={`translate(${j*18+10} 19)`}>
            <rect x="-7" y="-14" rx="3" width="14" height="19" fill={["#e78698","#9ac5bb","#ffcd80"][(i+j)%3]}/>
            <rect x="-6" y="-18" width="12" height="5" fill={gold}/><path d="M-3 -7H4V-3H-3Z" fill="#fff3e0"/>
          </g>)}
          <rect y="25" width="59" height="6" stroke={mid} fill={gold}/></g>)}
        <rect x="60" width="10" height="204" fill={lit}/>
        {range(8).map(i=><path key={i} d={`M${i*25} 0v30a12.5 11 0 0 0 25 0V0`} stroke={dark} fill={i%2?gold:mid}/>)}
      </>}
      {ice&&<>
        <path d="M0 0H200L136 18L84 41L48 102L29 210H0Z" fill="#76afdb" fillOpacity=".69" stroke={lit} strokeWidth="3"/>
        {range(10).map(i=><path key={i} d={`M${18*i} 0l7 ${(i%3)*12+48-i*4} 11 -${(i%3)*12+48-i*4}Z`} fill={i%2?lit:mid} stroke={gold}/>)}
        {[0,15,29,41].map((x,i)=><g key={i} transform={`translate(${x} 211)`}>
          <path d={`M-12 0L5 ${-133+i*29}L22 -4Z`} fill={lit} stroke={gold}/><path d={`M5 ${-133+i*29}L22 -4H6Z`} fill={mid}/></g>)}
        <Chain x={72} y={91} tone={gold}/>
      </>}
      {kind==="atelier"&&<>
        <path d="M0 0H200V15H61V204H51V15H0Z" fill={trim} stroke={dark} strokeWidth="2"/>
        <path d="M0 20Q87 66 200 18M0 52L58 92" fill="none" stroke={dark} strokeWidth="2"/>
        {[31,38,41,42,40,35,29].map((y,i)=><g key={i} transform={`translate(${20+i*26} ${y}) rotate(${i%2?-9:12})`}>
          <path fill="#fff1d8" d="M-11 0H11V24H-11Z"/><rect x="-9" y="3" width="18" height="15" fill={["#92b5c9","#df9686","#a4ac7a"][i%3]}/>
          <path d="M-8 17L-1 8L7 17Z" fill="#52566e"/><rect y="-4" width="3" height="9" fill={mid}/></g>)}
        {range(5).map(i=><path key={i} transform={`translate(${10+i*9} 210) rotate(${i*4-8})`} d={`M-5 0v-${55+i*7}h10V0Z`} stroke={dark} fill={i%2?gold:lit}/>)}
      </>}
      {kind==="bamboo"&&<>
        <path d="M0 0H200V19H0Z" fill={dark}/><path d="M0 13H201" stroke={lit} strokeWidth="3"/>
        {[10,29,54].map((x,i)=><g transform={`translate(${x} 0) rotate(${i*4-4})`} key={x}>
          <rect width="12" height="220" fill={trim}/>
          {range(5).map(j=><rect key={j} x="-1" width="14" height="4" y={j*40+9*i} fill={lit} stroke={dark}/>)}
        </g>)}
        {range(12).map(i=><path key={i} transform={`translate(${45+i%4*14} ${22+Math.floor(i/4)*49}) rotate(${i*79})`} d="M0 0Q20 -10 37 3Q16 9 0 0" fill={i%2?mid:lit} stroke={dark} strokeWidth=".6"/>)}
        <path d="M115 18V50" stroke={dark}/><ellipse cx="115" cy="62" rx="26" ry="29" fill={"url(#"+id+"l)"}/>
        <rect x="106" y="49" width="18" height="26" rx="7" fill={gold} stroke={mid} strokeWidth="2"/>
        <path d="M109 49H121M109 75H121" stroke={dark} strokeWidth="4"/>
      </>}
    </g>)}
  </svg>
}
