import {CakeSlice,CloudRain,Fish,Mail,CloudSun,TrainFront,Disc3,Shell,MoonStar,type LucideIcon} from "lucide-react";

export const sets:Record<string,[string,LucideIcon]>={
  bakery:["토끼 빵집",CakeSlice],shower:["소나기 정류장",CloudRain],
  festival:["금붕어 야시장",Fish],post:["가을 우편국",Mail],
  vinyl:["고양이 음반점",Disc3],reef:["산호 극장",Shell],moonmill:["달토끼 방앗간",MoonStar],
  weather:["구름 관측소",CloudSun],express:["은하 야간열차",TrainFront],
};
export function consumed(ids:string[],id:string){return ids.filter(k=>k===id).length}

// Keep the first pattern and prefer plentiful copies when topping up the tray.
export function fillPatterns(pool:{id:string}[],stock:Record<string,number>,selected:string[]){
  const result=selected.slice();
  while(result.length<3){
    let pick="",best=0;
    for(const {id} of pool){
      const left=stock[id]-consumed(result,id);
      if(left>best){pick=id;best=left}
    }
    if(!pick)break;
    result.push(pick);
  }
  return result;
}
