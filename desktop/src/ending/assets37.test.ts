import { expect, it } from "vitest";
import {imageUrl} from "./Artwork";
const entries = import.meta.glob<string>("../assets/orchard-companion-album-*.png", {eager:true,query:"?url",import:"default"});
it("connects every packaged still to an artwork key",()=>{
  expect(Object.keys(entries)).toHaveLength(57);
  expect(Object.entries(entries).filter(([name,url])=>!url || imageUrl(name.split("album-")[1].split(".")[0])!==url).map(([k])=>k)).toEqual([]);
});
