import type { CSSProperties } from "react";
import type { Plan } from "../roomBlueprint";
import { buildingParts } from "../roomBlueprint";
import { RoomFinish } from "../Interiors";
import { basePaper } from "../RoomMaterials";
import { homeRegions, RegionPicture, type HomeRegion } from "../AssistantHomeMap";
import { SpacePicture, spacePictureUrl } from "../AssistantSpaceMap";
import { CottageSprite } from "../RoomConstruction";
import { CastPrint } from "../OrchardAssistant";
import { PixelItem } from "../PixelItem";
import { PixelFruit, type FruitGear } from "../PixelFruit";
import { equippedPet } from "../orchardPets";
import type { Look } from "./credits";
import "../assistant-home.css";

export function RoomPrint({look}: {look: Look}) {
  const room=look.resident, decor=look.room??{};
  const wallpaper=decor.wallpaper||"original";
  const chosen = look.building as Plan | undefined;
  const selected = chosen && (buildingParts.plan as readonly string[]).includes(chosen.plan) ? chosen : null;
  const construction = {selected:look.interior??{},building:{selected}};
  const region = Object.hasOwn(homeRegions,decor.region) ? decor.region as HomeRegion : "orchard";
  const space = decor.space && spacePictureUrl(decor.space) ? decor.space : undefined;
  const offset = (key:string): CSSProperties => {
    const pair = look.layout?.[key];
    return {"--furniture-x": (pair?.[0]||0)+"cqw","--furniture-y": (pair?.[1]||0)*.75+"cqw"} as CSSProperties;
  };
  const pet=equippedPet({tier:look.stage,appearance:look.appearance,grape:!!look.grape});
  const gear:FruitGear={};
  if(look.fruit?.weapon) gear.weapon={art:<PixelItem id={look.fruit.weapon}/>,grip:/saber|sword|rod|baton|quill/.test(look.fruit.weapon)?"diagonal":"center"};
  if(look.fruit?.trinket) gear.trinket={art:<PixelItem id={look.fruit.trinket}/>,grip:look.fruit.trinket==="berry-parasol"?"center":"side"};
  return <div className="home-scene album-room" data-room={room} data-wallpaper={wallpaper}
      data-lighting={decor.lighting||"day"} data-built={Boolean(selected)}
      data-style={look.theme} style={basePaper(room,wallpaper)} aria-hidden>
    {wallpaper!=="original"&&!selected&&!look.interior?.paper&&<div className="home-wallpaper"/>}
    <RoomFinish room={room} data={construction} wallpaper={wallpaper} place={space?"space":region}
      view={space?<SpacePicture item={{id:space}}/>:<RegionPicture region={region}/>}/>
    {decor.desk&&<div className="home-table" style={offset("desk")}>
      <CottageSprite id={"desk-"+(selected?.palette??(room==="gana"?"walnut":"rose"))}/>
    </div>}
    {["rug","wall","desk","floor"].map(k=>decor[k]?
      <div className="home-decor" key={k} style={offset(k)} data-slot={k} data-item={decor[k]}>
        <PixelItem id={decor[k]} flat={k==="rug"}/>
      </div>:null)}
    <div className="home-actor"><CastPrint role={room}/></div>
    <div className="home-fruit"><PixelFruit {...pet} fire={false} gear={gear}/></div>
  </div>;
}
