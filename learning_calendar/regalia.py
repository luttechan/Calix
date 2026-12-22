"""Project existing orchard records into cosmetic unlocks. No separate grant ledger."""
from . import assistant_home as home, assistant_bond, home_fusion, home_interiors, home_memories
from .orchard_space import SPACE_DESTINATIONS, can_travel
from .route_finale import STAGES, RELICS, RETURN_SIGNAL_STAGE


def progress(clock):
    store = clock.store()
    reward = clock.rewards()
    counts = clock.orchard_badges()
    level = reward["earnedTier"] + 1
    record = home.read_home(store)
    done = record["route_done"]
    owned = [home.BY_ID[key] for key in record["owned"]]
    try:
        interior = home_fusion.read(store, record["owned"]).get("interior", {}).get("owned", [])
    except (TypeError, ValueError):
        interior = []
    drawer = home_memories.read(store)
    # Before relic ownership was saved, passing the receiver already required the pair.
    relics = [key for key, _ in RELICS] if done > RETURN_SIGNAL_STAGE else record.get("route_relics", [])
    afterword = max(((page.get("spring") or {}).get("done", 0) for page in drawer.values()), default=0)
    companions = assistant_bond.read_bonds(store)["companions"]
    points = max((actor["points"] for actor in companions.values()), default=0)
    stats = clock.achievements()
    school = store.db.execute("""
        SELECT e.kind, count(*) FROM events e
        LEFT JOIN event_local_state l ON e.key=l.event_key
        WHERE e.completed=1 OR l.manually_completed=1 GROUP BY e.kind
    """)
    completed = dict(school)
    checklist = store.db.execute("""
        SELECT COUNT(*) FROM checklist_tasks t JOIN checklist_statuses s ON t.status_id=s.id
        WHERE s.kind='done' AND t.trashed=0
    """).fetchone()[0]
    return {
        **counts, "watered": bool(store.get_meta("focus_watered_day")), "level": level, "grape": reward["grape"],
        "hyper": sum(trial["unlocked"] for trial in stats["hyper_trials"]),
        "oath": stats.get("oath", {}).get("rank", 0),
        "regions": [key for key, threshold in home.REGIONS.items() if level >= threshold],
        "destinations": [
            {"id": item["id"], "title": item["epithet"], "name": item["name"],
             "chapter": item["chapter"], "latin": item["title"]}
            for item in SPACE_DESTINATIONS.values()
            if done or can_travel(item, level, reward["growth"])
        ],
        "route": done, "routeLength": len(STAGES), "departure": bool(done) or any(
            room.get("space_departed") for room in record["rooms"].values()),
        "relics": relics, "afterword": afterword if done == len(STAGES) else 0,
        "memories": sorted({key for page in drawer.values() for key in page["earned"]}),
        "bond": sum(points >= step for step in assistant_bond.RANKS) if points else 0,
        "collection": len(owned), "collectionSize": len(home.BY_ID),
        "originalCollection": (len(home.ORIGINAL_COLLECTION)
                               if home.ORIGINAL_COLLECTION.issubset(record["owned"]) else 0),
        "finds": len({item["target"] for item in owned if item["condition"] == "space"}),
        "craft": sum(item["condition"] == "craft" for item in owned),
        "furniture": sum(item["slot"] in home.DECOR_SLOTS for item in owned),
        "equipment": sum(item["slot"] in home.FRUIT_SLOTS for item in owned),
        "interiors": {part: sum(key in interior for key in parts)
                      for part, parts in home_interiors.PARTS.items()},
        "assignments": completed.get("assignment", 0), "videos": completed.get("movie", 0),
        "terms": store.db.execute("SELECT COUNT(DISTINCT semester) FROM timetable").fetchone()[0],
        "checklist": checklist,
    }
