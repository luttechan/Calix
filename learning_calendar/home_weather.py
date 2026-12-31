"""Device preferences scoped to an unlocked profile, outside the cloud payload."""
from __future__ import annotations

import json
import unicodedata

from . import planner

KEY = "home_weather_local_v1"


def normalize(option):
    if option is None:
        return None
    if isinstance(option, dict) and option == {"mode": "device"}:
        # Recheck OS permission before every automatic device lookup.
        return {"mode": "device"}
    if isinstance(option, dict) and set(option) == {"mode", "name", "lat", "lon"} and option["mode"] == "city":
        name, lat, lon = option["name"], option["lat"], option["lon"]
        if (isinstance(name, str) and 0 < len(name) <= 200 and name.strip() == name
                and all(unicodedata.category(c) not in ("Cc", "Cf", "Cs") for c in name)
                and all(type(n) in (int, float) and -limit <= n <= limit and round(n, 1) == n
                        for n, limit in [(lat, 90), (lon, 180)])):
            return {"mode": "city", "name": name, "lat": lat, "lon": lon}
    raise ValueError("날씨 지역을 확인하세요.")


def dispatch(store, method, params):
    if params.get("context") != planner.context(store):
        raise ValueError(planner.STALE)
    if method == "weather.read":
        try:
            return normalize(json.loads(store.get_meta(KEY, "null")))
        except (ValueError, TypeError, RecursionError):
            return None
    if method == "weather.save" and "setting" in params:
        setting = normalize(params["setting"])
        store.set_meta(KEY, json.dumps(setting, ensure_ascii=False))
        return True
    raise ValueError("날씨 설정을 확인하세요.")
