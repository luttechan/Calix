// node tests/cloud_shortcut_e2e.cjs <python> --weather
// Only stub the external forecast and the position. All engine and UI code is real.
const assert = require("node:assert/strict");

module.exports = async function checkWeather({init,shot,current}) {
  const day="2026-12-17";
  const now=Date.parse(day+"T21:30:00+09:00")/1000;
  const start=Date.parse(day+"T00:00:00+09:00")/1000;
  let hits=[],offline=false;
  for(const theme of ["aurora","aurora-dawn"]){
    hits=[];
    await init("weather-"+theme,1440,900,{theme,plannerDay:day});
    const p=current();
    if(theme==="aurora-dawn"){
      await p.evaluate(()=>localStorage.setItem("calix-aurora-glass-v1",
        JSON.stringify({enabled:true,look:"dawn",palette:"rose",art:"mist"})));
      await p.reload();
      await p.locator('html[data-glass-light="true"][data-theme="aurora-dawn"]').waitFor({state:"attached"});
    }
    p.setDefaultTimeout(9000);
    const area=p.locator(".weather-ribbon");
    const panel=p.locator("dialog.climate-dialog[open]");
    const close=async()=>{
      await p.keyboard.press("Escape");
      await panel.waitFor({state:"detached"});
    };
    const press=async(label)=>panel.getByRole("button",{name:label,exact:true}).first().click();
    await p.route("https://api.open-meteo.com/**",async r=>{
      const url=new URL(r.request().url());
      const at=url.searchParams.get("latitude"),lon=url.searchParams.get("longitude");
      assert.match(at,/^\d+\.\d$/);assert.match(lon,/^\d+\.\d$/);
      assert.equal(url.pathname,"/v1/forecast");
      hits.push([at,lon]);
      if(offline)return r.abort();
      const series=[1,2,3,4,5,6];
      return r.fulfill({json:{
        timezone:"Asia/Seoul",utc_offset_seconds:32400,
        current:{time:now,is_day:theme==="aurora"?0:1,weather_code:2,temperature_2m:14.2,apparent_temperature:13.6,
          relative_humidity_2m:45,wind_speed_10m:3.2},
        daily:{time:[start],weather_code:[2],temperature_2m_min:[6.1],temperature_2m_max:[16.5],precipitation_probability_max:[10]},
        hourly:{time:series.map(i=>now+i*3600-1800),temperature_2m:series.map(i=>15-i),
          weather_code:[0,1,2,3,3,61],precipitation_probability:series,is_day:[0,0,0,0,0,0]}
      }});
    });
    const waitHome=async()=>{
      await area.waitFor();
      await p.waitForTimeout(540);
      const coach=p.locator(".menu-coach .coach-close").first();
      if(await coach.isVisible())await coach.click();
    };
    const view=async name=>{
      await p.evaluate(()=>document.querySelector("main").scrollTo({top:0,behavior:"instant"}));
      await p.waitForTimeout(220);
      await shot(theme+"-"+name);
      await shot(theme+"-strip-"+name,area);
    };
    const select=async (query,label)=>{
      await panel.locator('input[type="search"]').fill(query);
      await press(label);
      await panel.locator(".climate-observation").waitFor();
      await close();
      await area.getByText(label,{exact:true}).waitFor();
      assert.match(await area.textContent(),/14\.2°/);
      assert.match(await area.textContent(),/16\.5°/);
    };
    await waitHome();
    assert.equal(hits.length,0);
    await view("empty");
    await area.locator("button").click();
    await select("수영구","부산광역시 수영구");
    assert.equal(hits.length,1);
    await view("city");
    await p.reload();
    await waitHome();
    await area.getByText("부산광역시 수영구",{exact:true}).waitFor();
    await area.locator(".weather-current").waitFor();
    assert.equal(hits.length,2);
    for(const [width,height] of [[1080,760],[820,640]]){
      await p.setViewportSize({width,height});
      await view("city-"+width);
      assert(await area.locator(".weather-place").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await area.locator("button").click();
    await press("지역 변경");
    await select("경기 동두천","경기도 동두천시");
    assert.equal(hits.length,3);
    await area.locator("button").click();
    await press("지역 변경");
    await p.context().grantPermissions(["geolocation"]);
    await p.context().setGeolocation({latitude:35.1455,longitude:129.1131});
    await panel.locator('input[type="checkbox"]').check();
    await press("내 위치로 조회");
    await panel.getByText("부산광역시 수영구",{exact:true}).waitFor();
    await close();
    assert.deepEqual(hits.at(-1),["35.1","129.1"]);
    await p.context().setGeolocation({latitude:37.9036,longitude:127.0605});
    await p.reload();await waitHome();
    await area.getByText("경기도 동두천시",{exact:true}).waitFor();
    assert.equal(hits.length,5);
    await view("device");
    offline=true;
    await p.reload();await waitHome();
    await area.getByText(/날씨 정보를 가져오지 못했습니다/).waitFor();
    offline=false;
    await p.evaluate(()=>window.dispatchEvent(new Event("online")));
    await area.locator(".weather-current").waitFor();
    assert.equal(hits.length,7);
    await area.locator("button").click();
    await press("위치 동의 철회 및 조회 결과 삭제");
    await panel.locator('input[type="search"]').waitFor();
    await close();
    await p.reload();await waitHome();
    assert.equal(hits.length,7);
    assert.equal(await area.locator(".weather-current").count(),0);
    console.log("PASS: "+theme+" offline district search, direct home, city change, device permission, restart, retry and revoke");
  }
};
