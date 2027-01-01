"""Offline JSON bridge for cloud_shortcut_e2e.cjs. All profiles are temporary."""
import json
import os
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("External connections are disabled in this check")


def main():
    if sys.platform != "win32":
        raise SystemExit("This check exercises Windows PIN protection")
    sys.addaudithook(offline)
    with TemporaryDirectory(prefix="calix-ui-") as temp:
        root = Path(temp)
        for name in ("APPDATA", "LOCALAPPDATA", "WEBVIEW2_USER_DATA_FOLDER"):
            destination = root / name
            destination.mkdir()
            os.environ[name] = str(destination)
        from test_account_profiles import CloudServer, EngineAPI, add, client, snap, times
        from learning_calendar.preferences import read_settings, write_settings

        server = CloudServer()
        client.request = server.request
        api = None
        try:
            for line in sys.stdin:
                method, p = json.loads(line)
                try:
                    result = None
                    if method == "@device":
                        assert re.fullmatch("[A-Za-z0-9-]+", p["device"])
                        if api:
                            api.close()
                        api = EngineAPI(root / p["device"])
                        api.settings.update(onboarding_complete=True, nickname="Calix QA",
                                            department="영어학과", graduation_month=2, graduation_year=2029,
                                            language=p.get("language","ko"), theme=p.get("theme","dark"))
                        write_settings(api.settings_path, api.settings)
                        api.settings = read_settings(api.settings_path)
                        api.dispatch("cloud.consent", dict(version=snap.NOTICE, allowed=True, transfer=True, age=True))
                        if p.get("plannerDay"):
                            from learning_calendar import planner
                            date = planner._day(p["plannerDay"])
                            planner.today_key = lambda: date
                        if p.get("highForm"):
                            api.store.set_meta("focus_stage", "29")
                            api.focus.set_pet_appearance("19")
                        if p.get("legacyFruit"):
                            # Already promoted by a pre-fix build. No new food
                            # and no wardrobe click should be needed on reopen.
                            from learning_calendar import focus
                            day = focus.datetime.now(focus.KST).date().isoformat()
                            with api.store.db as db:
                                api.store.set_meta("focus_stage", "1", _commit=False)
                                api.store.set_meta("focus_pet_appearance", "0", _commit=False)
                                api.store.set_meta("focus_growth_baseline", "[0,0,3200]", _commit=False)
                                api.store.set_meta(focus.CARRY_KEY, "0", _commit=False)
                                api.store.set_meta("focus_watered_day", day, _commit=False)
                                db.execute("INSERT INTO focus_feeding VALUES (?, 1, 0)", (day,))
                                db.execute("INSERT INTO focus_petting VALUES (?, ?)", (day, focus.PET_DAILY_LIMIT))
                            api.close()
                            api = EngineAPI(root / p["device"])
                        if "feedTarget" in p:
                            # Start one meal before promotion. Everything from
                            # choosing the current form to feeding uses app code.
                            from learning_calendar import focus
                            target = p["feedTarget"]
                            assert 1 <= target < len(focus.FRUIT_TIERS)
                            start = focus.FRUIT_TIERS[target] * 100 - focus.FEED_GROWTH
                            focus.randbelow = lambda _: 1
                            api.store.set_meta("focus_stage", str(target - 1))
                            api.store.set_meta("focus_growth_baseline", json.dumps([0, 0, start]))
                            api.store.set_meta(focus.CARRY_KEY, "0")
                            api.focus.set_pet_appearance(str(target - 1))
                        if p.get("seconds"):
                            add(api, p["seconds"])
                        if p.get("pin"):
                            api.dispatch("security.setup", dict(password="0193", mode="pin4",
                                policy=dict(main=True, grades=True, timetable=True, idle_minutes=5)))
                    elif method == "@previewLevel":
                        result = api.focus.set_tier_override(p["tier"])
                    elif method == "@studySpans":
                        from learning_calendar import focus_timeline
                        from uuid import uuid4
                        with api.store.db as db:
                            for entry in p["entries"]:
                                key = uuid4().hex + p["day"]
                                focus_timeline.validate(entry)
                                db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (key, p["day"], entry["seconds"]))
                                db.execute("INSERT INTO focus_activities VALUES(?,?,?)",
                                           (key, entry["title"], int(entry.get("review", False))))
                                db.executemany("INSERT INTO focus_intervals VALUES(?,?,?)",
                                               ((key, a, b) for a, b in entry.get("spans", [])))
                    elif method == "@lesson":
                        api.store.add_timetable(0, 2, "09:00", "10:00", title=p["name"])
                    elif method == "@titles":
                        result = [item["title"] for item in api.store.timetable()]
                    elif method == "@stats":
                        result = dict(writes=len(server.writes), rows=len(times(api)))
                    elif method == "@theme":
                        result = api.settings["theme"]
                    elif method == "@locked":
                        result = api.security.state()["unlocked"]
                    elif method.startswith(("system.", "anki.", "updates.")) or method in ("sync", "session.prepare"):
                        pass
                    else:
                        if method in ("cloud.check", "cloud.resolve", "cloud.importAccount", "cloud.apply"):
                            assert p.get("recordsOnly") and not p.get("stage")
                        result = api.dispatch(method, p)
                        if method.startswith("cloud."):
                            assert "recoveryKey" not in result and result.get("state") not in ("unlock", "legacyKey")
                    print(json.dumps(["ok", result]), flush=True)
                except Exception as error:
                    print(json.dumps(["error", type(error).__name__]), flush=True)
        finally:
            if api:
                api.close()


if __name__ == "__main__":
    main()
