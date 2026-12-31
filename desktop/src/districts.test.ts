import { describe, it, expect } from "vitest";
import { districtResolver, localDistricts } from "./districts";
import districts from "./weatherDistricts.json";
import boundaries from "./weatherRings.json";
import points from "../../tests/weather-district-points.json";
describe("offline address lookup",()=>{
  it("returns municipal names and keeps neighbouring districts separate",async()=>{
    const resolve=await districtResolver();
    expect(resolve(35.1455,129.1131)).toBe("부산광역시 수영구");
    expect(resolve(37.9036,127.0605)).toBe("경기도 동두천시");
    expect(resolve(35.1631,129.1636)).toBe("부산광역시 해운대구");
    expect(resolve(37.5664,126.978)).toBe("서울특별시 중구");
    expect(resolve(36.4802,127.289)).toBe("세종특별자치시");
    expect(resolve(33.4996,126.5312)).toBe("제주특별자치도 제주시");
    for (const [x,y] of [[0,0],[34,123],[35.659,139.7],[NaN,129.14]]) expect(resolve(x,y)).toBeUndefined();
    expect(points.length).toBe(256);
    for (const [place,x,y] of points) expect(resolve(Number(x), Number(y))).toBe(place);
    expect(boundaries.length).toBe(districts.length);
    expect(new Set(districts.map(r=>r[0])).size).toBe(256);
  });
  it("handles aliases, local neighbourhoods and split city names",()=>{
    for(const term of ["수영구","부산 수영구","부산광역시수영구","광안1동"]) {
      expect(localDistricts(term)[0]?.name).toBe("부산광역시 수영구");
    }
    expect(localDistricts("경기 동두천시")[0]?.name).toBe("경기도 동두천시");
    expect(localDistricts("분당구")[0]?.name).toBe("경기도 성남시 분당구");
    expect(localDistricts("세종시")[0]?.name).toBe("세종특별자치시");
    expect(localDistricts("서울").length).toBeGreaterThanOrEqual(25);
    expect(localDistricts("도쿄")).toEqual([]);
    expect(localDistricts("")).toEqual([]);
    for(const [full] of districts) expect(localDistricts(String(full))[0]?.name).toBe(full);
  });
});
