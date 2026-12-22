// Original 40 px tiles. Build one compound SVG path per colour and cache the geometry.
const ink="#39233b", wine="#833e52", rose="#ed7084", blush="#ffb193", cream="#fff2ce", white="#fffdf0";
const wood="#99513e", toast="#d88348", honey="#ffbb5e", gold="#ffe396", leaf="#45876f", mint="#91db94";
const navy="#304066", sea="#377daa", aqua="#62ced9", ice="#c0f5f6", iris="#7756a7", lilac="#c596ee";
function draw(id:string) {
  const pix=Array.from({length:40},()=>Array<string>(40).fill(""));
  const box=(x:number,y:number,w:number,h:number,c:string)=>{
    if(x+w<=0||w<=0||h<=0)return;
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
  // Fill a closed silhouette one scanline at a time. Integer outlines stay
  // crisp at the small sizes used on the fruit and the inventory cards.
  function shape(points:[number,number][],fill:string,stroke=ink){
    for(let y=0;y<40;y++){
      const spans:number[]=[];
      for(let i=0;i<points.length;i++){
        const [x1,y1]=points[i], [x2,y2]=points[(i+1)%points.length];
        if((y1<=y&&y<y2)||(y2<=y&&y<y1))spans.push(Math.round(x1+(y-y1)*(x2-x1)/(y2-y1)));
      }
      spans.sort((a,b)=>a-b);
      for(let i=0;i+1<spans.length;i+=2)box(spans[i],y,spans[i+1]-spans[i]+1,1,fill);
    }
    points.forEach(([x,y],i)=>{const [u,v]=points[(i+1)%points.length];line(x,y,u,v,stroke)});
  }
  function cat(x:number,y:number){
    shape([[x-8,y],[x-8,y-10],[x-2,y-5],[x+2,y-5],[x+8,y-10],[x+8,y]],rose);
    oval(x,y,9,6,ink);oval(x,y,8,5,rose);oval(x,y,6,4,navy);
    for(const d of [-1,1]){
      line(x+d*2,y,x+d*3,y-1,cream);box(x+d*4,y,1,1,cream);
      box(x+d*6-1,y+1,3,1,blush);
    }
    box(x-1,y+1,3,1,rose);box(x,y+2,1,1,rose);
  }
  function music(x:number,y:number,c:string){
    line(x,y,x,y-6,c,2);line(x,y-6,x+3,y-4,c);
    oval(x-1,y,2,1,c);box(x-2,y-1,2,1,cream);
  }
  function crescent(x:number,y:number,r:number,base:string){
    oval(x,y,r,r,honey);oval(x,y-1,r-1,r-1,gold);
    oval(x+3,y-2,r-2,r-2,base);star(x+3,y-2,white);
  }
  function mist(x:number,y:number){
    for(const [a,b,r] of [[-5,0,3],[0,-2,5],[5,0,3]]){
      oval(x+a,y+b,r,r,iris);oval(x+a,y+b-1,r,r,ice);
      oval(x+a,y+b-2,r-1,r-1,white);
    }
    box(x-5,y,12,2,ice);
  }
  function bubble(x:number,y:number){
    oval(x,y,2,2,navy);oval(x,y,1,1,aqua);box(x-1,y-1,1,1,white);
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
    // A record shop in coral pink and midnight blue.
    case "craft-vinyl-wall":
      line(7,12,20,3,iris);line(20,3,31,11,iris);gem(20,4,2,honey,wood,cream);
      panel(3,10,34,21,iris,navy,lilac);box(5,12,30,16,ink);
      oval(21,21,12,12,ink);oval(21,21,11,11,navy);oval(21,21,10,10,ink);
      for(let d=0;d<3;d++){line(13+d,18-d,17,20,lilac);line(25,22,29-d,24+d,iris)}
      cat(20,22);music(6,29,aqua);music(32,18,gold);star(31,29,rose);break;
    case "craft-vinyl-desk":
      panel(7,7,27,17,lilac,iris,blush);panel(10,10,21,10,navy,ink,iris);
      for(const x of [14,24]){oval(x,15,4,3,ink);oval(x,15,3,2,iris);box(x,15,1,1,white)}
      box(7,32,5,3,ink);box(28,32,5,3,ink);
      panel(3,19,34,14,rose,wine,blush);box(6,28,28,1,blush);
      oval(16,22,11,5,ink);oval(16,22,8,4,navy);oval(16,22,6,3,ink);oval(16,22,3,2,rose);
      box(15,21,2,1,white);line(8,20,11,21,lilac);line(20,23,23,24,lilac);
      gem(32,21,3,gold,toast,cream);line(31,21,28,26,ink,2);line(28,26,23,25,ink,2);
      line(31,21,28,26,white);line(28,26,23,25,cream);
      for(const x of [9,13,17])box(x,29,2,2,cream);
      line(28,8,24,13,leaf,2);line(28,8,31,14,leaf);box(26,7,4,2,mint);
      gem(24,14,3,rose,wine,white);gem(31,15,3,rose,wine,white);break;
    case "craft-vinyl-floor":
      oval(20,17,14,14,ink);box(6,17,29,19,ink);
      oval(20,17,12,12,rose);box(8,17,25,17,rose);
      oval(20,17,10,10,gold);box(10,17,21,16,honey);
      oval(20,17,8,8,ink);box(12,17,17,16,ink);
      oval(20,17,3,2,blush);for(const [a,b] of [[15,14],[18,11],[22,11],[25,14]])oval(a,b,1,1,blush);
      panel(9,20,23,6,aqua,sea,ice);
      for(let x=13;x<30;x+=3)box(x,22,1,2,navy);
      for(const x of [9,30]){box(x,17,2,14,ice);gem(x,23,2,gold,toast,white)}
      for(let x=14;x<29;x+=3)box(x,27,1,5,iris);
      panel(5,33,31,5,rose,wine,blush);music(35,11,gold);music(4,18,lilac);break;
    case "craft-vinyl-rug":
      panel(2,9,36,22,navy,ink,rose);box(4,11,32,3,wine);
      for(let x=4;x<35;x+=4)panel(x,15,5,13,cream,blush,white);
      for(const i of [1,2,4,5,6]){box(3+4*i,15,3,8,ink);box(4+4*i,16,1,5,navy)}
      music(8,14,aqua);music(31,13,rose);cat(20,15);box(5,29,30,1,rose);break;
    // The coral theatre. Bubbles mark the lip of the stage.
    case "craft-reef-wall":
      line(8,15,20,5,navy);line(20,5,31,15,navy);gem(20,5,3,aqua,sea,white);
      for(const s of [-1,1]){
        line(20+10*s,27,20+15*s,12,wine,3);line(20+14*s,20,20+17*s,17,rose,2);
        line(20+10*s,26,20+15*s,12,rose,2);line(21+14*s,16,20+10*s,11,blush,2);
      }
      oval(20,23,15,10,ink);oval(20,23,14,9,honey);oval(20,23,12,7,navy);
      for(let i=0;i<16;i++)box(20+Math.round(13*Math.cos(i*Math.PI/8)),23+Math.round(8*Math.sin(i*Math.PI/8)),1,1,white);
      shape([[12,22],[14,19],[18,18],[20,20],[23,18],[27,19],[28,22],[22,27],[18,27]],aqua,ice);
      for(const x of [15,20,25])line(20,26,x,20,sea);
      gem(20,27,3,white,blush,cream);bubble(6,7);bubble(32,8);star(31,29,cream);break;
    case "craft-reef-desk":
      for(let i=-2;i<=2;i++){
        const x=20+6*i,y=10+Math.abs(i)*4;
        oval(x,y,5,6,ink);oval(x,y,4,5,sea);oval(x,y-1,3,4,aqua);box(x-2,y-3,2,2,white);
      }
      shape([[5,19],[11,12],[28,12],[35,19],[30,27],[10,27]],ice,sea);
      for(const x of [8,14,20,26,32])line(x,14,20,24,aqua);
      oval(20,26,16,8,ink);oval(20,25,15,7,aqua);oval(20,24,13,5,iris);oval(20,24,10,4,lilac);
      gem(20,20,8,ice,blush,white);oval(18,17,4,3,white);box(23,21,2,2,white);
      for(const x of [9,13,27,31])box(x,29,2,2,cream);
      gem(20,31,3,gold,toast,cream);star(5,13);star(32,8,white);break;
    case "craft-reef-floor":
      for(const x of [10,17,24,31]){
        line(x,20,x-3,31,navy,3);line(x-3,31,x,35,navy,2);
        line(x+1,20,x-2,31,aqua,1);line(x-2,31,x,34,ice);oval(x,35,2,1,sea);
      }
      oval(20,17,15,13,navy);oval(20,16,14,11,sea);oval(20,15,13,10,aqua);
      oval(17,11,8,4,ice);box(12,9,5,2,white);face(20,13);
      for(const x of [8,14,20,26,32]){oval(x,21,4,4,navy);oval(x,20,3,4,lilac);box(x-1,18,2,2,ice)}
      oval(20,24,15,6,navy);oval(20,24,14,5,rose);oval(20,23,13,4,blush);oval(20,23,10,2,rose);
      bubble(34,7);star(6,11);break;
    case "craft-reef-rug":
      oval(20,20,18,13,navy);oval(20,20,17,12,ice);oval(20,20,16,11,sea);
      oval(20,20,14,10,navy);
      line(20,23,25,28,ice);line(25,28,30,27,ice);line(30,27,31,25,ice);
      shape([[5,16],[13,16],[17,12],[23,12],[27,16],[35,16],[29,21],[24,22],[20,26],[16,22],[11,21]],aqua,ice);
      line(9,18,16,19,sea);line(24,19,31,18,sea);face(20,16);
      star(12,13);star(27,24,white);box(10,23,2,2,lilac);box(28,14,1,1,white);break;
    // The moonlit rice mill. Each piece shares a gilded crescent or a wisp of cloud.
    case "craft-moonmill-wall":
      oval(20,19,16,16,ink);oval(20,19,15,15,honey);oval(20,19,14,14,gold);
      oval(21,19,12,13,iris);oval(21,19,11,12,navy);
      star(11,15,ice);star(29,12);star(30,24,lilac);bunny(20,23);
      mist(11,32);mist(26,33);gem(20,32,3,rose,wine,white);break;
    case "craft-moonmill-desk":
      panel(9,30,22,6,iris,navy,lilac);
      shape([[5,16],[35,16],[31,26],[26,31],[14,31],[9,26]],iris);
      for(const x of [10,27])line(x,18,x+(x<20?3:-3),26,lilac,2);
      oval(20,16,16,6,ink);oval(20,16,15,5,honey);oval(20,16,13,4,navy);
      line(21,14,30,3,ink,5);line(22,14,31,4,toast,3);line(23,13,31,4,cream);
      oval(19,17,9,3,ice);oval(17,16,6,2,white);star(9,9,gold);star(17,6,lilac);star(28,17);
      crescent(20,25,5,iris);box(11,32,18,1,gold);break;
    case "craft-moonmill-floor":
      panel(6,15,24,19,iris,navy,lilac);
      shape([[2,17],[16,4],[20,4],[34,17]],navy);
      shape([[4,16],[17,5],[19,5],[32,16],[25,14],[18,9],[11,14]],lilac,iris);
      line(3,16,17,4,honey,2);line(18,4,32,16,gold,2);gem(18,5,3,gold,toast,white);
      panel(9,19,9,14,navy,ink,wood);panel(10,20,7,6,honey,toast,cream);box(13,20,1,6,wood);
      oval(28,25,10,10,ink);oval(28,25,9,9,toast);oval(28,25,7,7,navy);
      for(const [x,y] of [[9,0],[0,9],[6,6],[-6,6]])line(28-x,25-y,28+x,25+y,honey);
      gem(28,25,4,lilac,iris,white);star(34,8,ice);
      mist(10,35);box(14,36,22,1,ice);box(24,38,9,1,aqua);break;
    case "craft-moonmill-rug":
      oval(20,20,17,14,ink);oval(20,20,16,13,honey);oval(20,20,15,12,iris);
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        oval(20+Math.round(12*Math.cos(a)),20+Math.round(9*Math.sin(a)),2,2,lilac);
      }
      oval(20,20,10,9,navy);crescent(19,20,7,navy);star(25,15,ice);star(28,24,blush);
      for(const x of [7,33])box(x,19,1,3,cream);break;
    // Regional fruit accessories. Diagonal tools are held at lower left.
    case "gear-carrot":
      line(6,31,23,14,ink,5);line(7,31,24,14,toast,3);line(7,31,24,14,gold);
      gem(7,33,5,leaf,navy,mint);oval(7,33,2,2,ink);
      shape([[14,15],[21,8],[36,3],[32,18],[24,25],[17,23],[14,20]],toast);
      shape([[16,15],[22,9],[34,5],[21,20],[16,19]],honey,honey);
      line(18,20,33,6,gold,2);line(28,17,31,18,wood);line(23,11,24,13,wood);
      leafPair(14,23);box(12,24,6,2,leaf);break;
    case "gear-can":
      oval(30,23,8,9,ink);oval(30,23,7,8,mint);oval(30,23,5,6,leaf);oval(30,23,4,5,"");
      shape([[15,24],[5,16],[3,19],[10,31],[16,31]],leaf);
      line(6,19,12,25,mint,2);line(1,19,6,14,ink,4);line(2,19,7,14,honey,2);
      bunny(20,18);panel(10,20,21,15,mint,leaf,ice);panel(9,20,23,5,leaf,navy,mint);
      gem(20,28,4,white,blush,cream);box(19,26,3,4,rose);box(18,27,5,2,rose);
      box(2,24,2,3,aqua);break;
    case "gear-baton":
      line(6,30,21,15,ink,6);line(7,30,21,16,iris,4);line(7,30,21,16,lilac,2);
      line(5,31,10,36,ink,2);line(6,30,11,35,blush,2);
      shape([[16,11],[22,10],[26,3],[30,10],[37,12],[32,18],[33,25],[26,22],[20,25],[20,18]],iris);
      shape([[19,12],[24,11],[26,6],[29,12],[34,13],[30,17],[31,22],[26,19],[22,22],[22,16]],rose,blush);
      star(26,15,cream);line(15,17,22,24,ink,3);line(16,17,23,24,ice,2);
      star(11,12,aqua);star(30,30,gold);break;
    case "gear-pass":
      shape([[2,14],[30,5],[33,12],[32,14],[35,15],[38,24],[9,34],[6,26],[7,24],[5,24]],cream);
      for(let j=0;j<4;j++)line(4,15+j,29,7+j,sea);
      line(10,30,36,21,toast,2);line(25,10,30,25,wine);
      panel(10,15,13,11,sea,navy,ice);box(12,17,9,4,ice);box(16,17,1,4,sea);
      for(const x of [12,19]){box(x,22,2,1,gold);line(x,26,x-1,27,ink)}
      for(let x=28;x<33;x+=2)line(x,14,x+2,20,ink);
      gem(30,9,4,lilac,iris,white);star(30,9,white);break;
    case "gear-frog":
      line(19,33,16,36,ink,3);
      line(14,36,18,36,ink,3);line(13,32,13,36,ink,3);
      line(20,33,17,37,toast);line(14,37,17,37,toast);line(14,33,14,37,honey);
      oval(20,19,17,12,ink);oval(20,19,16,11,leaf);box(3,21,35,11,"");
      oval(20,19,10,11,mint);box(10,21,21,10,"");
      line(19,20,19,32,ink,3);line(20,20,20,33,gold);
      for(const x of [8,14,20,26,32]){oval(x,20,4,3,ink);oval(x,19,4,3,x===20?mint:leaf)}
      for(const x of [12,28]){
        gem(x,9,5,mint,leaf,white);oval(x,9,3,3,white);oval(x,9,2,2,ink);box(x-1,8,1,1,white);box(x-1,14,3,2,rose);
      }
      line(17,14,19,16,navy);line(20,16,23,14,navy);box(4,8,1,4,aqua);box(34,25,2,4,aqua);break;
    case "gear-boots":
      oval(23,9,7,7,navy);oval(23,9,6,6,gold);oval(23,9,4,4,"");
      for(const x of [20,26])box(x,12,2,6,navy);
      panel(13,15,17,20,honey,toast,gold);oval(12,29,9,6,ink);oval(12,29,8,5,honey);
      box(10,30,16,4,honey);panel(4,32,26,5,rose,wine,blush);panel(12,14,19,6,rose,wine,blush);
      line(29,7,34,15,navy,2);gem(34,17,4,aqua,sea,ice);star(22,25,cream);
      box(16,21,2,5,gold);box(7,26,5,2,cream);break;
    case "gear-rod":
      line(5,34,19,12,ink,3);line(19,12,30,4,ink,3);line(5,34,20,12,sea);line(20,12,31,4,ice);
      line(31,5,33,24,navy);line(32,5,34,24,ice);
      line(4,33,10,23,ink,5);line(5,33,11,23,toast,3);line(6,32,12,22,gold);
      gem(14,28,5,aqua,sea,cream);gem(14,28,2,honey,wood,white);
      oval(30,28,7,7,ink);crescent(30,28,6,navy);star(13,10,ice);star(22,19,gold);break;
    case "gear-boat":
      oval(20,32,16,3,sea);box(3,32,11,1,ice);box(22,35,10,1,aqua);
      for(const d of [-1,1]){
        shape([[20,23],[20+12*d,10],[20+13*d,17],[20+9*d,24]],leaf);
        shape([[20,22],[20+7*d,7],[20+9*d,16],[20+5*d,22]],rose);
      }
      shape([[16,20],[16,12],[20,4],[24,12],[24,20]],blush);
      gem(20,19,4,gold,toast,white);
      shape([[2,18],[20,24],[37,18],[30,30],[10,30]],cream);
      shape([[20,24],[37,18],[30,30],[18,30]],blush,wine);line(5,21,18,25,gold);
      star(10,15,white);break;
    case "gear-quill":
      shape([[6,35],[11,19],[15,14],[16,18],[18,9],[25,5],[35,3],[33,13],[29,14],[32,16],[22,23],[20,22],[19,26],[10,30]],navy);
      shape([[10,27],[14,19],[17,20],[20,10],[33,5],[20,21]],aqua,sea);
      for(const [x,y] of [[15,24],[20,18],[24,14],[28,10]])line(x,y,x+5,y-1,lilac);
      line(8,31,31,7,ice);line(4,34,13,25,ink,3);line(4,35,13,26,honey,2);
      gem(13,27,4,iris,navy,white);star(13,27,gold);star(31,23,ice);break;
    case "gear-diary":
      panel(7,4,25,32,rose,wine,blush);panel(9,28,23,7,cream,toast,white);
      panel(7,4,25,27,wine,ink,blush);box(12,6,18,22,rose);box(14,7,14,20,blush);
      box(15,8,12,18,wine);box(17,9,8,16,rose);
      line(21,5,21,32,cream,2);line(21,31,24,36,gold,2);line(21,31,18,36,cream,2);
      ribbon(21,16);box(9,9,2,1,gold);box(9,25,2,1,gold);break;
    case "gear-wheel":
      line(19,17,19,36,ink,3);line(20,19,20,36,honey);
      shape([[20,18],[4,12],[16,3],[23,5]],rose);shape([[20,18],[16,3],[22,6]],blush,wine);
      shape([[20,18],[26,2],[35,14],[33,21]],honey);shape([[20,18],[35,14],[32,20]],gold,toast);
      shape([[20,18],[36,24],[24,33],[17,31]],aqua);shape([[20,18],[24,33],[18,30]],ice,sea);
      shape([[20,18],[14,34],[5,22],[7,15]],iris);shape([[20,18],[5,22],[8,16]],lilac,navy);
      gem(20,18,5,honey,toast,white);star(20,18,cream);break;
    case "gear-compass":
      gem(20,6,5,honey,toast,cream);oval(20,6,2,2,"");
      gem(20,22,15,honey,wood,cream);oval(20,22,12,12,navy);oval(20,22,10,10,iris);
      oval(20,23,8,7,blush);oval(20,23,5,5,cream);box(12,23,17,5,sea);box(16,28,9,2,navy);
      box(15,25,6,1,aqua);box(22,26,5,1,ice);
      for(const d of [-1,1]){box(19,22+11*d,3,1,cream);box(20+11*d,21,1,3,cream)}
      shape([[14,30],[18,20],[22,24]],ice);shape([[18,20],[27,13],[22,24]],rose);
      gem(20,22,2,gold,wood,white);star(9,13);break;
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
