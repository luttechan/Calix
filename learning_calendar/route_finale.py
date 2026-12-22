"""Permanent final voyage. All listed goals are mandatory at entry."""
from .orchard_space import SPACE_DESTINATIONS

BIG_BANG_STAGE = 3
RETURN_SIGNAL_STAGE = 6
ROUTE_VERSION = 3
# Separate from furniture and loot. Each relic is a permanent, unique unlock.
RELICS = (("lock", 120), ("key", 90))
LEGACY_ROUTE_PROGRESS = {
    1: (0, 1, 4, 7, 8),
    2: (0, 1, 2, 4, 5, 6, 7, 8),
}

STAGES = (
    (("study", 90), ("care", 40), ("collection", 60), ("bond", 3)),
    (("study", 135), ("care", 65), ("tasks", 40), ("review", 24), ("collection", 95)),
    (("rest", 12), ("subjects", 5), ("review", 18), ("checklist", 18), ("care", 80), ("finds", 6)),
    (("study", 190), ("care", 95), ("tasks", 60), ("review", 35), ("steady", 42), ("collection", 120), ("terms", 2)),
    (("study", 210), ("review", 40), ("finds", 12), ("collection", 130), ("bond", 4), ("rest", 25)),
    (("study", 240), ("steady", 60), ("care", 110), ("review", 50), ("collection", 155), ("decor", 4), ("checklist", 35)),
    (("balanced", 24), ("subjects", 8), ("review", 60), ("steady", 85), ("checklist", 45), ("bond", 5), ("decor", 4), ("finds", 12), ("collection", 185)),
    (("study", 250), ("care", 120), ("tasks", 85), ("review", 55), ("collection", 165), ("bond", 4)),
)


def migrate_progress(done, version):
    checkpoints = LEGACY_ROUTE_PROGRESS.get(version) if type(version) is int else None
    if checkpoints is None or type(done) is not int or not 0 <= done < len(checkpoints):
        raise ValueError("항로 기록을 확인하세요.")
    return checkpoints[done]


def _notebook_days(store):
    # One page, three real dates at most. Include a short visit even on busy profiles.
    days = store.db.execute("""
        WITH daily AS (
            SELECT day, SUM(seconds) AS seconds FROM focus_sessions
            GROUP BY day HAVING SUM(seconds) > 0
        )
        SELECT * FROM (SELECT * FROM daily ORDER BY seconds, day LIMIT 1)
        UNION SELECT * FROM (SELECT * FROM daily ORDER BY seconds DESC, day DESC LIMIT 1)
        UNION SELECT * FROM (SELECT * FROM daily ORDER BY day LIMIT 1)
        ORDER BY day
    """)
    return [dict(row) for row in days]


def _entry_requirements(values):
    legs = []
    for criteria in STAGES:
        goals = [{"key": key, "value": values[key], "target": target} for key, target in criteria]
        legs.append({"required": len(goals), "goals": goals,
                     "ready": all(g["value"] >= g["target"] for g in goals)})
    return legs


def read_route(store, record, stats, decor_slots):
    row = store.db.execute("""
        WITH days AS (SELECT day, SUM(seconds) AS seconds FROM focus_sessions GROUP BY day),
        reviews AS (SELECT day FROM focus_sessions JOIN focus_activities USING(id)
                    WHERE review=1 GROUP BY day HAVING SUM(seconds)>=600),
        care AS (SELECT day FROM focus_feeding WHERE free_used+paid>0
                 UNION SELECT day FROM focus_petting WHERE count>0)
        SELECT (SELECT COUNT(*) FROM days WHERE seconds>=7200) AS steady,
               (SELECT MIN(day) FROM days WHERE seconds>=600) AS firstDay,
               (SELECT COALESCE(SUM(seconds),0)/60 FROM days) AS totalMinutes,
               (SELECT COUNT(DISTINCT semester) FROM timetable) AS terms,
               (SELECT COUNT(*) FROM focus_rest WHERE seconds>=60) AS rest,
               (SELECT COUNT(*) FROM days JOIN focus_rest r USING(day)
                    WHERE days.seconds>=600 AND r.seconds>=60) AS balanced,
               (SELECT COUNT(*) FROM days JOIN care USING(day) WHERE seconds>=1800) AS lock_days,
               (SELECT COUNT(*) FROM days JOIN reviews USING(day) WHERE seconds>=2700) AS key_days,
               (SELECT COUNT(*) FROM reviews) AS review,
               (SELECT COUNT(*) FROM care) AS care,
               (SELECT COUNT(DISTINCT LOWER(TRIM(title))) FROM focus_activities JOIN focus_sessions USING(id)
                 WHERE seconds>0 AND TRIM(title)<>'') AS subjects,
               (SELECT COUNT(*) FROM checklist_tasks t JOIN checklist_statuses s ON s.id=t.status_id
                 WHERE s.kind='done' AND trashed=0) AS checklist,
               (SELECT COUNT(*) FROM events e LEFT JOIN event_local_state l ON l.event_key=e.key
                 WHERE e.completed=1 OR l.manually_completed=1) AS school
    """).fetchone()
    from .assistant_home import BY_ID
    values = dict(row)
    # A linked checklist task counts once when the school event is also complete.
    duplicates = store.db.execute("""SELECT COUNT(*) FROM checklist_tasks t
        JOIN checklist_statuses s ON s.id=t.status_id JOIN events e ON e.key=t.source_key
        LEFT JOIN event_local_state l ON l.event_key=e.key
        WHERE s.kind='done' AND t.trashed=0 AND (e.completed=1 OR l.manually_completed=1)""").fetchone()[0]
    values.update(study=stats["days"], bond=stats["bond"], tasks=row["school"]+row["checklist"]-duplicates,
                  collection=len(record["owned"]), finds=len({BY_ID[k]["target"] for k in record["owned"]
                  if BY_ID[k]["condition"]=="space"}), decor=max((sum(k in room for k in decor_slots)
                  for room in record["rooms"].values()), default=0))
    legs = _entry_requirements(values)
    relics = []
    owned = []
    for name, threshold in RELICS:
        count = row[name + "_days"]
        # Players who have already passed the receiver keep their passage and pair.
        unlocked = (record["route_done"] > RETURN_SIGNAL_STAGE
                    or name in record.get("route_relics", ()) or count >= threshold)
        if unlocked:
            owned.append(name)
        relics.append({"id": name, "value": count, "target": threshold, "owned": unlocked})
    record["route_relics"] = owned
    legs[RETURN_SIGNAL_STAGE]["ready"] &= len(owned) == len(RELICS)
    # Earlier versions accepted a subset of goals. Keep all earned items and
    # story history, but only advance past each such stage after every check.
    # A verified clear is permanent even if furniture is moved or tasks archived.
    checked = record.get("route_verified", 0)
    while checked < record["route_done"] and legs[checked]["ready"]:
        checked += 1
    record["route_verified"] = checked
    notebook = _notebook_days(store) if record["route_done"] >= RETURN_SIGNAL_STAGE - 1 else []
    return {"notebook": notebook, "relics": relics, "firstDay": row["firstDay"], "totalHours": row["totalMinutes"] // 60, "totalMinutes": row["totalMinutes"],
            "destinations": list(SPACE_DESTINATIONS.values()), "done": checked, "recorded": record["route_done"], "stops": record["return_stops"], "legs": legs}


def complete(record, route, stage, stops):
    if type(stage) is not int or not 0 <= stage < len(STAGES):
        raise ValueError("항로를 확인하세요.")
    if stage < record["route_verified"]:
        return
    if (stage != record["route_verified"] or stage != record["route_done"]
            or not route["legs"][stage]["ready"]):
        raise ValueError("항로 진입 조건을 확인하세요.")
    if stage == RETURN_SIGNAL_STAGE:
        if record.get("route_relics") != [name for name, _ in RELICS]:
            raise ValueError("항로 진입 조건을 확인하세요.")
        if (not isinstance(stops, list) or len(stops)!=3 or
                any(not isinstance(s,str) or s not in SPACE_DESTINATIONS for s in stops) or len(set(stops))!=3):
            raise ValueError("서로 다른 기항지 세 곳을 선택하세요.")
        record["return_stops"] = stops.copy()
    record["route_verified"] = record["route_done"] = stage + 1
    if stage == BIG_BANG_STAGE:
        record["world_end"] = True
