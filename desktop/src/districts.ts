import districts from "./weatherDistricts.json";
import type { Place } from "./forecast";

// Derived SGIS/admdongkor administrative districts. See THIRD_PARTY_NOTICES.md.
// A neighbourhood search always resolves to an unambiguous province + district.
function key(term:string) {
  return term.normalize("NFC").replace(/[\s·.,_-]/g,"").toLowerCase();
}
const index = districts.map(([full,aliases,lat,lon]) => ({
  city: {name: String(full),lat:Number(lat),lon:Number(lon)},
  name:key(String(full)), aliases:String(aliases).split(" ").map(key),
}));
export function localDistricts(query: string): Place[] {
  const term=key(query);
  if (term.length < 2 || term.length > 60 || !/^[가-힣0-9]+$/.test(term)) return [];
  const ranked = index.map(({city,name,aliases})=>{
    const rank = name === term || name.endsWith(term) ? 0 : name.includes(term) ? 1 :
      aliases.includes(term) ? 2 : aliases.some(a=>a.includes(term)) ? 3 : -1;
    return {city,rank};
  }).filter(row=>row.rank>=0);
  return ranked.sort((a,b)=>a.rank-b.rank || a.city.name.localeCompare(b.city.name,"ko"))
    .map(row=>row.city);
}

function contains(encoded:string,x:number,y:number) {
  const b = atob(encoded);
  let pos=0, inside=false;
  function scalar(){
    let n=0, c:number, shift=0;
    do {
      c=b.charCodeAt(pos++);
      n|=(c&127)<<shift;
      shift+=7;
    } while(c&128);
    return n;
  }
  function delta() { const n=scalar(); return (n >>> 1) ^ -(n & 1); }
  while(pos < b.length) {
    const west=scalar(), south=scalar(), east=scalar(), north=scalar(), size=scalar(), end=pos+size;
    if (x<west || x>east || y<south || y>north) {pos=end;continue;}
    let px=delta(), py=delta();
    const startX=px, startY=py;
    for (;;) {
      const close=pos===end;
      const nx=close?startX:px+delta(), ny=close?startY:py+delta();
      if ((py>y)!==(ny>y) && x < px+(y-py)*(nx-px)/(ny-py)) inside=!inside;
      if(close)break;
      px=nx;py=ny;
    }
  }
  return inside;
}

// Avoid loading any boundary data on startup or when searching by name.
export async function districtResolver() {
  const {default:rings} = await import("./weatherRings.json");
  return (lat:number,lon:number):string|undefined=>{
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const x=lon*100000, y=lat*100000;
    for(let i=0;i<rings.length;i++) {
      const [west,south,east,north,b]=rings[i];
      if(x>=Number(west) && y>=Number(south) && x<=Number(east) && y<=Number(north) &&
        contains(String(b),x,y)) return index[i]?.city.name;
    }
  };
}
