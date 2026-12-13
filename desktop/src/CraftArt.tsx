// Original 40 px tiles. Build one compound SVG path per colour and cache the geometry.
const ink="#39233b", wine="#833e52", rose="#ed7084", blush="#ffb193", cream="#fff2ce", white="#fffdf0";
const wood="#99513e", toast="#d88348", honey="#ffbb5e", gold="#ffe396", leaf="#45876f", mint="#91db94";
const navy="#304066", sea="#377daa", aqua="#62ced9", ice="#c0f5f6", iris="#7756a7", lilac="#c596ee";
function draw(id:string) {
  const pix=Array.from({length:40},()=>Array<string>(40).fill(""));
  const box=(x:number,y:number,w:number,h:number,c:string)=>{
    for(let j=Math.max(0,y);j<Math.min(40,y+h);j++)pix[j].fill(c,Math.max(x,0),Math.min(x+w,40));
  };
  function oval(x:number,y:number,w:number,h:number,c:string) {
    for(let i=-h;i<=h;i++){
      const n=Math.round(w*Math.sqrt(1-i*i/((h+.25)*(h+.25))));
      box(x-n,y+i,2*n+1,1,c);
    }
  }
  function line(x:number,y:number,u:number,v:number,c:string,t=1){
    const n=Math.max(1,Math.abs(u-x),Math.abs(v-y));
    for(let i=0;i<=n;i++)box(Math.round(x+(u-x)*i/n),Math.round(y+(v-y)*i/n),t,t,c);
  }
  function panel(x:number,y:number,w:number,h:number,c:string,s:string,l:string) {
    box(x+1,y,w-2,h,ink);box(x,y+1,w,h-2,ink);
    box(x+1,y+1,w-2,h-2,s);box(x+1,y+1,w-3,h-4,c);box(x+2,y+1,w-4,1,l);
  }
  function gem(x:number,y:number,r:number,c:string,s:string,l:string){
    oval(x,y,r,r,ink);oval(x,y,r-1,r-1,s);oval(x,y-1,r-1,r-2,c);
    box(x-Math.floor(r/2),y-Math.floor(r/2),Math.max(1,Math.floor(r/2)),1,l);
  }
  function star(x:number,y:number,c=gold){box(x-2,y,5,1,c);box(x,y-3,1,7,c);box(x-1,y-1,3,3,c);box(x,y,1,1,white)}
  function face(x:number,y:number){for(const s of [-1,1]){box(x+s*3,y,1,2,ink);box(x+s*4-1,y+2,3,1,rose)}box(x-1,y+2,3,1,ink)}
  function bunny(x:number,y:number){
    for(const s of [-1,1]){oval(x+4*s,y-7,2,6,ink);oval(x+4*s,y-7,1,5,cream);box(x+4*s,y-10,1,6,blush)}
    oval(x,y,8,6,ink);oval(x,y,7,5,blush);oval(x,y-1,7,4,cream);face(x,y-1);
  }
  function clock(x:number,y:number,r:number){
    gem(x,y,r,honey,wood,cream);oval(x,y,r-2,r-2,ink);oval(x,y,r-3,r-3,cream);
    for(const d of [-1,1]){box(x+(r-4)*d,y,1,1,toast);box(x,y+(r-4)*d,1,1,toast)}
    line(x,y,x-3,y-3,ink);line(x,y,x+3,y-1,ink);box(x,y,1,1,wine);
  }
  function letter(x:number,y:number){
    panel(x,y,11,8,cream,blush,white);line(x+1,y+1,x+5,y+4,wood);line(x+5,y+4,x+9,y+1,wood);box(x+4,y+3,3,2,rose);
  }
  function fish(x:number,y:number){
    for(const k of [-1,1])line(x+5,y,x+9,y+3*k,wine,2);
    oval(x,y,7,5,ink);oval(x,y,6,4,wine);oval(x-1,y-1,5,3,rose);
    box(x-1,y-4,3,7,cream);box(x+2,y-2,2,4,blush);box(x-4,y-1,2,2,ink);box(x-4,y-1,1,1,white);
  }
  function wheels(y:number){
    for(const x of [10,29]){oval(x,y,7,7,ink);oval(x,y,5,5,honey);oval(x,y,4,4,"");box(x-1,y-1,3,3,wood)}
  }
  function carpet(c:string,d:string,h:string){
    for(const x of [3,35])for(let y=10;y<32;y+=3)box(x,y,3,2,h);
    panel(5,7,30,26,c,d,h);box(8,10,24,20,d);box(9,11,22,18,c);
    for(const x of [7,30])for(const y of [9,28])box(x,y,3,3,h);
  }
  function leafPair(x:number,y:number){
    for(const d of [-1,1]){line(x,y,x+5*d,y-4,leaf,3);line(x,y-1,x+5*d,y-5,mint,2)}
  }
  function ribbon(x:number,y:number){
    for(const d of [-1,1]){line(x,y,x+4*d,y+6,wine,2);oval(x+5*d,y-1,4,3,wine);oval(x+5*d,y-2,3,2,rose);box(x+5*d,y-3,2,1,blush)}
    gem(x,y,3,honey,toast,white)
  }
  function steam(x:number,y:number){for(let j=0;j<8;j++)box(x+Math.round(Math.sin(j*.9)),y-j,2,1,cream)}
  function lamp(x:number,y:number){
    panel(x-5,y+6,11,4,toast,wood,honey);panel(x-3,y-9,7,5,honey,wood,gold);
    oval(x,y,8,8,ink);oval(x,y,7,7,toast);oval(x,y,5,7,honey);oval(x,y-1,3,5,gold);star(x,y,white)
  }
  function rainbow(y:number){
    [wine,rose,honey,gold,mint,aqua,lilac,navy,""].forEach((c,i)=>{
      for(let a=-16+i;a<=16-i;a++){
        const h=Math.round(Math.sqrt((16-i)**2-a*a));
        box(20+a,y-h,1,h+1,c);
      }
    })
  }
  function cloud(x:number,y:number){
    for(const [c,r] of [[navy,5],[ice,4],[white,3]] as const){
      oval(x,y-2,r+1,r+1,c);oval(x-6,y,r,r-1,c);oval(x+6,y,r,r-1,c);box(x-6,y,13,r,c)
    }
  }
  function whale(x:number,y:number){
    line(x+9,y,x+14,y-6,navy,3);oval(x+12,y-7,3,2,sea);oval(x+17,y-9,2,3,aqua);
    oval(x,y,11,7,ink);oval(x,y,10,6,ice);oval(x,y-2,10,4,sea);oval(x-1,y-3,8,2,aqua);
    box(x-6,y-1,2,2,ink);box(x-8,y+1,3,1,rose);line(x,y+1,x+4,y+3,navy,2);star(x+4,y-3)
  }
  switch(id){
    case "craft-bakery-wall":
      line(7,14,20,3,ink,2);line(20,3,32,14,ink,2);gem(20,4,3,honey,wood,cream);
      panel(3,13,34,19,toast,wood,honey);panel(5,15,30,14,wine,ink,rose);bunny(20,20);
      for(const x of [8,31]){box(x,19,2,7,honey);box(x-1,20,4,2,gold)}ribbon(20,31);break;
    case "craft-bakery-desk":
      oval(20,34,17,4,wine);oval(20,33,16,3,cream);
      panel(10,17,21,17,honey,toast,cream);bunny(20,20);box(15,27,10,3,toast);box(17,28,6,1,cream);
      gem(9,31,4,rose,wine,cream);leafPair(8,28);gem(31,32,3,rose,wine,white);break;
    case "craft-bakery-floor":
      panel(24,4,8,18,wood,wine,honey);panel(23,3,10,5,toast,wood,gold);
      oval(19,23,15,14,ink);oval(19,23,14,13,toast);box(4,22,31,13,wood);
      for(let n=0;n<4;n++){const y=14+n*5;box(n?6:10,y,n?27:18,1,wine);for(let x=9+n%2*4;x<30;x+=8)box(x,y+1,1,4,wine)}
      oval(19,25,10,10,cream);oval(19,25,8,8,ink);box(11,25,17,7,ink);oval(19,28,7,3,toast);
      for(const x of [15,19,23])line(x,26,x-2,28,gold,2);panel(3,31,33,7,toast,wine,cream);break;
    case "craft-bakery-rug":
      carpet(honey,wood,gold);for(let x=11;x<30;x+=5)for(let y=12;y<29;y+=4){box(x,y,3,3,toast);box(x,y,3,1,wood)}
      oval(19,20,8,4,wood);oval(14,23,3,4,wood);panel(15,14,10,8,gold,honey,white);gem(28,14,4,rose,wine,white);break;
    case "craft-shower-wall":
      panel(5,6,30,28,aqua,navy,ice);panel(7,8,26,7,sea,navy,aqua);box(8,16,24,14,cream);
      line(11,25,16,20,rose,2);line(16,20,23,24,rose,2);line(23,24,28,18,rose,2);
      for(const [x,y] of [[11,25],[16,20],[23,24],[28,18]])gem(x,y,2,honey,toast,white);
      box(10,10,8,2,white);box(21,10,3,2,gold);box(26,10,3,2,gold);break;
    case "craft-shower-desk":
      line(26,18,34,5,ink,2);gem(34,5,2,honey,toast,gold);
      panel(4,16,32,21,mint,leaf,ice);for(const x of [11,28]){gem(x,15,5,mint,leaf,cream);oval(x,14,2,3,cream);box(x-1,13,2,3,ink)}
      panel(7,21,16,12,navy,ink,sea);for(let x=9;x<22;x+=3)for(let y=24;y<32;y+=3)box(x,y,2,1,aqua);
      gem(29,24,4,honey,toast,white);box(26,30,6,2,wine);box(26,23,2,1,cream);line(29,24,31,22,wood);box(13,18,2,1,rose);box(22,18,2,1,rose);break;
    case "craft-shower-floor":
      for(const x of [8,29])panel(x,9,4,29,sea,navy,ice);
      panel(3,6,34,8,aqua,navy,ice);for(let x=5;x<36;x+=6)box(x,8,3,4,cream);
      for(const y of [21,26,31])panel(4,y,32,5,honey,wood,cream);
      panel(22,16,5,12,navy,ink,aqua);box(21,16,7,2,rose);gem(10,30,4,mint,leaf,white);break;
    case "craft-shower-rug":
      oval(19,20,17,12,navy);oval(19,19,16,10,sea);oval(15,24,11,7,aqua);oval(22,16,13,6,aqua);
      for(const x of [12,26]){oval(x,21,6,3,ice);oval(x,21,5,2,aqua);line(x,16,x,19,white,2)}
      star(20,13,white);star(29,26);break;
    case "craft-festival-wall":
      line(19,2,19,36,wood);ribbon(19,7);fish(18,17);box(18,23,3,3,gold);
      panel(16,26,7,12,wine,ink,rose);star(19,31);break;
    case "craft-festival-desk":
      line(23,21,32,6,wood,2);oval(20,23,13,11,navy);oval(20,21,12,10,ice);oval(20,19,11,8,white);
      oval(19,15,8,5,rose);for(const x of [12,16,24])box(x,16,3,x===16?8:5,rose);
      gem(18,10,4,rose,wine,white);leafPair(17,8);
      panel(14,34,12,4,sea,navy,aqua);panel(6,24,28,7,sea,navy,aqua);box(10,26,19,1,white);break;
    case "craft-festival-floor":
      for(const x of [6,30])box(x,10,4,27,wood);
      panel(3,5,34,10,rose,wine,blush);
      for(let x=5;x<36;x+=6){box(x,7,3,7,cream);oval(x+1,14,2,2,cream)}
      for(const x of [12,20,28]){box(x,21,1,7,gold);gem(x,21,4,rose,wine,white)}
      panel(4,27,32,11,wine,ink,rose);box(7,30,26,4,toast);star(20,32);break;
    case "craft-festival-rug":
      oval(20,20,17,14,wine);oval(20,20,15,13,gold);oval(20,20,14,12,navy);
      oval(19,19,12,8,sea);oval(19,19,11,7,navy);oval(16,17,5,6,cream);oval(16,15,4,3,rose);box(13,15,2,1,ink);
      line(15,19,24,24,cream,4);line(17,19,21,21,rose,3);
      line(25,24,30,20,rose,2);line(25,25,30,27,blush,2);
      star(26,14);box(11,26,2,2,ice);break;
    case "craft-post-wall":
      panel(3,6,34,28,toast,wood,gold);
      for(const x of [6,21])for(const y of [10,21]){box(x,y,13,9,ink);letter(x+1,y-1);panel(x,y+5,13,5,wood,wine,honey);box(x+4,y+6,5,2,gold)}break;
    case "craft-post-desk":
      oval(27,24,10,12,ink);oval(27,24,9,11,toast);oval(29,22,6,7,honey);oval(30,21,4,5,wood);
      oval(30,21,2,2,toast);oval(17,27,10,10,wood);oval(17,28,6,8,cream);
      for(const x of [11,22]){oval(x,11,3,5,wood);oval(x,11,1,3,blush)}
      gem(16,18,9,honey,toast,cream);face(16,17);panel(3,27,12,11,navy,ink,sea);panel(4,25,10,5,gold,wood,cream);
      line(9,25,4,14,leaf,2);line(3,11,5,19,mint,2);line(8,12,5,19,mint);line(4,13,7,21,leaf);
      box(6,31,6,4,cream);box(8,32,3,2,wine);box(25,26,2,1,cream);break;
    case "craft-post-floor":
      wheels(30);line(10,30,16,21,rose,2);line(16,21,21,30,rose,2);line(21,30,10,30,rose,2);
      line(16,21,26,20,rose,2);line(21,30,26,20,wine,2);line(29,30,24,14,wood,2);line(16,22,13,17,wood,2);
      panel(10,15,8,4,wood,ink,honey);box(21,13,5,2,ink);letter(26,9);panel(26,15,11,7,honey,wood,cream);
      box(29,17,5,1,rose);box(6,13,2,8,wood);line(6,15,2,11,toast,2);line(6,15,10,11,honey,2);
      line(6,15,6,8,rose,2);line(4,15,9,15,wine);break;
    case "craft-post-rug":
      carpet(cream,toast,wine);
      for(let x=10;x<30;x+=5){line(x,8,x+2,10,sea,2);line(x,29,x+2,31,rose,2)}
      line(8,12,20,22,wood);line(20,22,31,12,wood);line(9,28,15,20,toast);line(24,20,30,28,toast);
      gem(20,22,5,rose,wine,blush);box(18,21,5,2,cream);break;
    case "craft-weather-wall":
      rainbow(23);gem(20,24,10,honey,wood,gold);oval(20,24,8,8,navy);oval(20,24,6,6,sea);
      for(const [x,y] of [[14,24],[16,20],[20,18],[24,20],[26,24]])box(x,y,1,2,ice);
      line(20,24,25,18,rose,2);gem(20,24,2,gold,toast,white);star(6,27);star(34,23);break;
    case "craft-weather-desk":
      gem(20,6,4,honey,wood,gold);oval(20,20,14,15,navy);oval(20,20,13,14,aqua);
      oval(20,20,12,13,sea);box(8,18,25,13,sea);cloud(20,20);
      for(const x of [14,19,24])line(x,26,x-1,28,ice);
      panel(6,31,29,7,honey,wood,gold);box(12,33,16,2,navy);star(26,12);line(10,16,13,11,white,2);box(17,33,6,2,toast);
      box(28,17,1,2,white);box(28,20,1,4,ice);line(14,23,21,23,aqua);break;
    case "craft-weather-floor":
      for(const x of [11,24])line(x,19,x+2,31,wood);
      panel(12,28,17,9,honey,wood,gold);box(16,30,9,3,sea);box(20,30,1,3,gold);
      whale(16,15);star(6,6);star(30,20);star(17,4,white);break;
    case "craft-weather-rug":
      oval(20,21,18,12,navy);oval(20,21,17,11,lilac);oval(20,21,15,10,ice);oval(20,21,13,8,aqua);
      oval(20,20,14,10,navy);oval(19,19,13,9,sea);
      oval(16,19,7,5,ice);line(18,20,26,16,ice,3);
      line(25,16,29,14,ice,2);line(25,16,23,13,ice,2);line(16,21,19,25,aqua,2);
      box(12,18,1,1,navy);box(12,20,2,1,rose);line(21,23,27,26,lilac);
      star(27,26,white);star(8,13);star(20,10,gold);break;
    case "craft-express-wall":
      panel(5,4,5,29,navy,ink,honey);panel(7,6,27,5,honey,wood,cream);line(10,20,18,11,honey,2);
      gem(25,10,3,honey,wood,cream);clock(24,22,12);star(7,32);
      for(const d of [-1,1]){box(24+d*6,16,1,1,wine);box(24+d*6,28,1,1,wine)}
      box(21,26,7,1,toast);box(7,10,1,13,gold);box(10,8,21,1,toast);star(32,13);break;
    case "craft-express-desk":
      box(2,35,36,3,wood);panel(5,11,14,19,iris,navy,lilac);panel(3,8,18,6,navy,ink,gold);
      box(8,16,8,7,honey);box(11,16,2,7,wood);panel(25,13,7,11,honey,wood,cream);panel(23,12,11,5,iris,navy,lilac);
      panel(16,21,18,11,navy,ink,lilac);panel(4,27,32,5,wine,ink,honey);
      for(const x of [10,21,30])gem(x,32,x===10?5:4,honey,wood,cream);
      star(31,24);line(9,33,29,31,cream);box(20,23,1,4,honey);box(23,23,1,4,honey);box(7,24,9,2,wine);
      oval(25,8,3,2,lilac);oval(21,5,3,2,ice);break;
    case "craft-express-floor":
      panel(7,7,26,31,iris,ink,lilac);panel(5,4,30,8,navy,ink,honey);box(10,7,19,2,gold);
      panel(10,14,20,11,navy,ink,sea);line(12,21,18,17,lilac);line(18,17,26,20,lilac);
      star(18,18);box(24,19,3,2,white);box(11,28,18,3,ink);panel(13,29,12,7,gold,toast,white);
      box(16,31,2,3,wine);box(20,31,4,1,wood);
      for(let x=11;x<28;x+=4)box(x,25,2,2,x%3?aqua:gold);
      box(29,12,1,14,lilac);box(28,32,2,3,honey);
      gem(20,5,4,honey,wood,gold);star(20,5,white);break;
    case "craft-express-rug":
      oval(20,20,18,14,ink);oval(20,20,17,13,honey);oval(20,20,16,12,iris);oval(20,20,14,10,lilac);
      oval(20,20,13,9,navy);oval(19,20,7,7,gold);oval(22,18,6,6,navy);
      line(7,26,31,14,lilac);star(26,18);star(10,23,white);star(30,24,ice);
      for(const [x,y] of [[11,16],[15,12],[21,11],[23,25],[14,26],[28,21],[20,29]])box(x,y,1,1,white);break;
    // Original discoveries share the same ink weight, tabletop baseline and palette.
    case "ribbon-lamp":
      box(18,17,4,18,wood);panel(10,34,20,4,toast,wine,gold);lamp(20,19);ribbon(20,8);break;
    case "cocoa-stove":
      panel(22,3,7,20,wood,ink,honey);panel(6,12,27,23,wood,ink,toast);panel(4,10,31,6,wine,ink,honey);
      for(const x of [8,27])box(x,33,4,5,ink);panel(10,17,19,15,ink,wine,toast);
      for(const x of [14,19,23])oval(x,26,3,3,rose);oval(19,24,3,6,honey);oval(18,27,2,3,gold);steam(14,9);break;
    case "seedling":
      box(18,10,3,17,leaf);leafPair(18,12);leafPair(18,20);gem(24,15,4,rose,wine,cream);
      panel(11,23,18,15,toast,wood,honey);panel(8,20,24,7,rose,wine,cream);face(20,29);break;
    case "tiny-aquarium":
      panel(2,10,36,27,aqua,navy,white);box(4,15,32,17,sea);fish(17,22);
      for(const x of [6,29,33])line(x,30,x+1,24,mint,2);
      for(const x of [8,10,28])box(x,x===10?18:15,2,2,ice);
      panel(1,8,38,6,navy,ink,ice);panel(2,32,36,6,toast,wood,honey);break;
    case "paper-clock":
      box(19,22,2,12,wood);gem(20,33,4,honey,wood,white);clock(20,17,12);leafPair(19,6);break;
    case "record-player":
      panel(4,27,31,11,wood,wine,honey);oval(18,27,13,4,ink);oval(18,27,5,2,rose);
      line(29,27,29,18,wood,3);line(29,18,17,11,honey,4);
      oval(16,13,11,10,wood);oval(16,13,10,9,honey);oval(15,13,8,7,toast);oval(17,14,5,4,wine);oval(18,14,3,2,ink);
      star(31,6);box(16,32,7,2,honey);break;
    case "cocoa-shelf":
      panel(3,5,34,30,wood,wine,honey);
      for(const y of [9,21]){
        box(6,y,28,10,ink);
        [rose,sea,honey,leaf,lilac,blush].forEach((c,i)=>{const dy=(y+i*2)%3;box(7+4*i,y+dy,3,10-dy,c);box(7+4*i,y+6,3,1,cream)})
      }break;
    case "peach-rug":
      carpet(wine,rose,cream);oval(17,21,7,7,blush);oval(23,21,7,7,rose);
      oval(22,21,6,6,blush);leafPair(19,14);face(20,20);break;
    default:return;
  }
  const paths=new Map<string,string>();
  pix.forEach((row,y)=>{
    for(let x=0;x<40;){
      const c=row[x];let n=x+1;
      while(n<40&&row[n]===c)n++;
      if(c)paths.set(c,(paths.get(c)??"")+"M"+x+" "+y+"h"+(n-x)+"v1H"+x+"Z");
      x=n;
    }
  });
  return Array.from(paths);
}
const tiles=new Map<string, ReturnType<typeof draw>>();
export function tile(id:string){
  if(!tiles.has(id))tiles.set(id,draw(id));
  return tiles.get(id);
}
export function CraftArt({id,flat=false}:{id:string;flat?:boolean}){
  const layers=tile(id);
  if(!layers)return null;
  return <span className="home-item-sprite craft-sprite" aria-hidden="true">
    <svg viewBox={flat?"0 5 40 30":"0 0 40 40"} preserveAspectRatio={flat?"none":"xMidYMid meet"} width="100%" height="100%" shapeRendering="crispEdges">
      {layers.map(([fill,d])=><path key={fill} fill={fill} d={d}/>)}
    </svg>
  </span>
}
