import type { CSSProperties } from "react";

// Original repeat tiles, shared between swatches and installed surfaces.
function tile(base:string, px:number, shapes:string):CSSProperties {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'+shapes+'</svg>';
  return {"--base":base, "--pattern":'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")',
    "--size":px+'px '+px+'px'} as CSSProperties;
}
function repeat(n:number, draw:(i:number)=>string) {
  return Array.from({length:n},(_,i)=>draw(i)).join("");
}
function group(x:number,y:number,angle:number,body:string) {
  return '<g transform="translate('+x+' '+y+') rotate('+angle+')">'+body+'</g>';
}
function rosette(x:number,y:number,color:string,count=5) {
  return group(x,y,0,repeat(count,i=>group(0,0,360*i/count,'<ellipse cy="-5" rx="3.7" ry="5" fill="'+color+'"/>'))+'<circle r="3" fill="#ffd488"/>');
}
const star='<path d="M0 -6L1 -1L5 0L1 1L0 6L-1 1L-5 0L-1 -1Z" fill="#ffe6ae"/>';
const vine='<path d="M0 32Q16 5 32 32T64 32M32 0Q59 16 32 32T32 64" stroke="#bbd193" stroke-width="1.5" fill="none"/><path d="M19 20Q8 17 8 10Q21 10 19 20M47 45Q58 42 57 54Q48 53 47 45" fill="#82b495"/>';
const veins='<path d="M0 19L9 16L15 22L35 11L53 13L64 19M15 22L8 30L4 31M0 48L18 54L26 45L45 41L54 49L64 48" fill="none" stroke="#fff" opacity=".28"/>';
const stripe='<path d="M0 1H63V63" stroke="#432239" stroke-opacity=".46" stroke-width="2" fill="none"/><path d="M1 2V62H63" stroke="#ffe1af" stroke-opacity=".54" fill="none"/>';
function boards(a:string,b:string) {
  return tile(a,78,repeat(4,i=>group(i*16,0,0,
    '<rect width="16" height="64" fill="'+(i%3===1?b:a)+'"/><path d="M0 0V64M0 '+(12+i*13)+'h16" stroke="#301525" opacity=".55"/><path d="M1 0V64M4 7Q6 21 4 28M10 0Q7 15 10 39T11 64M13 37V55" fill="none" stroke="#fff1c1" opacity=".23"/>')));
}
function pane(a:string,b:string,c:string) {
  return tile(a,49,'<path d="M0 0H32V32H0ZM32 32H64V64H32Z" fill="'+b+'"/>'+stripe+
    '<path d="M32 0V64M0 32H64" stroke="#412938" stroke-opacity=".38"/><path d="M32 27L37 32L32 37L27 32Z" fill="'+c+'"/>');
}
const snowflake=repeat(6,i=>group(0,0,i*60,'<path d="M0 0V-12M-4 -10L0 -6L4 -10" fill="none" stroke="#dcf7ff" stroke-width="1.5"/>'));
const materials: Record<string,CSSProperties> = {
  floret:tile("#834e70",57,vine+rosette(16,20,"#ed9aaa")+rosette(48,44,"#ffc6c7")),
  ripple:tile("#24546b",54,repeat(5,i=>group([14,44,30,54,7][i],[12,36,22,8,47][i],0,
    '<circle r="'+[8,11,4,3,4][i]+'" fill="#a7e5ed" fill-opacity=".14" stroke="#98eaf7" stroke-opacity=".5"/><path d="M-2 -2L0 -3" stroke="#fff" stroke-width="1.7"/>'))),
  camellia:tile("#3f645a",56,'<path d="M5 29Q26 23 26 36Q9 43 5 29M40 24Q41 6 56 8Q56 19 40 24" fill="#9aaa70"/>'+rosette(32,31,"#e87362",7)+rosette(13,9,"#ffe5be")),
  eclipse:tile("#282444",69,'<circle cx="33" cy="32" r="12" fill="#ffdc9a"/><circle cx="38" cy="28" r="11" fill="#282444"/><path fill="none" stroke="#8975a4" d="M0 32L32 0L64 32L32 64Z"/>'+group(10,9,0,star)+group(55,54,0,star)),
  damask:tile("#782f4a",50,group(32,32,0,repeat(4,i=>group(0,0,90*i,'<path d="M0 -2C-20 -24 0 -32 0 -15C0 -32 20 -24 0 -2Z" fill="none" stroke="#e5aa75" stroke-width="1.6"/>'))+star)),
  swallow:tile("#6a92ac",72,'<path fill="#f6dfca" d="M1 43Q4 36 11 37C17 20 33 27 34 35Q49 33 48 43Z"/><path fill="#2b486e" d="M22 8L34 14L46 7L36 18L35 22L32 17ZM40 24L51 28L58 22L50 33Z"/>'),
  berries:tile("#ffccbd",54,repeat(2,i=>group(16+i*32,16+i*32,i?18:-18,'<path fill="#cd4854" d="M-9 0Q-10 -10 0 -7Q11 -10 9 0Q0 21 -9 0"/><path fill="#568763" d="M0 -12L3 -8H10L3 -3L0 -5L-5 -2L-9 -10L-3 -8Z"/><path stroke="#ffdb8d" stroke-width="2" d="M-4 0V2M3 -1V1M0 5V7"/>'))),
  crystal:tile("#6788ad",60,group(16,16,0,snowflake)+group(48,48,30,snowflake)+group(51,8,0,star)+group(9,52,0,star)),
  letter:tile("#b6896a",58,group(18,18,-12,'<path fill="#fff1cd" d="M-14 -9H14V9H-14Z"/><path stroke="#b77f6b" fill="none" d="M-14 -9L0 2L14 -9"/><circle fill="#c44b55" cy="1" r="3"/>')+group(48,44,15,'<rect x="-9" y="-11" width="18" height="22" stroke-dasharray="2 2" stroke="#fff7de" stroke-width="3" fill="#84a28b"/>'+star)),
  leaf:tile("#536745",54,repeat(4,i=>group([15,43,30,52][i],[9,27,44,54][i],i*65,'<path d="M-10 0Q0 -11 11 0Q0 8 -10 0" fill="#b6c684"/><path d="M-11 0H6" stroke="#728351"/>'))),
  parquet:tile("#b97a50",57, repeat(4,i=>group(0,i*16,0,'<path fill="#d69968" d="M0 0L16 8L32 0V8L16 16L0 8Z"/><path d="M0 0L16 8L32 0L48 8L64 0M0 8L16 16L32 8L48 16L64 8M16 8V16M48 8V16M0 0V8M32 0V8" stroke="#713b34" fill="none"/>'))),
  lagoon:tile("#345970",43,'<path fill="#5dabae" stroke="#c2e2d9" d="M0 0H40L26 28L0 34ZM64 24L43 35L36 64H64Z"/><path fill="#89c9cc" d="M1 36L24 32L31 61H1ZM40 2H63V20L34 27Z"/>'),
  tatami:tile("#b6a471",70,'<path d="M0 0H64V64H0Z" stroke="#384c47" fill="none" stroke-width="5"/>'+repeat(19,i=>'<path stroke="#fff1b0" opacity=".33" d="M4 '+(5+i*3)+'h56"/>')),
  mosaic:tile("#304061",42,stripe+group(32,32,0,repeat(8,i=>group(0,0,45*i,'<path d="M0 0L-5 -11L0 -29L5 -11Z" stroke="#c79159" fill="#465375"/>'))+star)),
  velvet:tile("#802241",52,'<path d="M0 32L32 0L64 32L32 64Z" stroke="#ab5561" stroke-width="2" fill="#76253a"/>'+group(32,32,0,star)),
  deck:tile("#8f573e",54,repeat(4,i=>group(0,16*i,0,'<rect width="64" height="16" fill="none" stroke="#422124"/><path d="M1 2H63M6 6L43 5" stroke="#ffdda2" opacity=".34"/><circle cx="4" cy="8" r="1.6" fill="#e6b477"/>'))),
  mint:pane("#ffebbd","#6aaea0","#844c49"),
  ice:tile("#92bad5",49,veins+stripe+'<path fill="#dddfff" fill-opacity=".22" d="M0 0L64 64V0Z"/>'),
  cork:tile("#a35d43",51,repeat(4,i=>group(i%2*32,Math.floor(i/2)*32,0,'<rect width="31" height="31" rx="3" fill="'+["#db9565","#cb8756","#bb7243","#dcaa71"][i]+'"/><path d="M7 9h3M18 19h5M14 4h2M9 24h2" stroke="#985536" stroke-width="2"/>'))),
  slate:tile("#42485b",63,'<path fill="#6a737d" d="M1 1H63V30H1ZM0 32H31V63H0Z"/><path fill="#535f67" d="M33 32H64V63H33Z"/>'+veins),
  honey:boards("#c1844f","#d3945a"), walnut:boards("#6e4037","#865142"), birch:boards("#d8ad84","#c8916f"),
  jade:pane("#367572","#377e70","#f6c885"), dusk:tile("#454565",48,stripe+veins), petal:tile("#cb8892",46,stripe+rosette(32,32,"#f8cdb7")),
  orbit:tile("#393558",54,group(14,14,0,star)+group(46,46,0,star)+'<circle cx="50" cy="12" r="1" fill="#fff"/>'),
  snow:tile("#6571a2",44,group(32,32,0,snowflake)),
  peony:tile("#a54a67",41,rosette(32,32,"#ffb8c7",6)),
};
export const material = (key:string)=>materials[key];
