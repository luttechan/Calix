"""Validated local archives. Credentials, cookies and decrypted secret text are excluded."""

from __future__ import annotations
import json
import re
from . import secure_db as sqlite3
from . import focus_timeline
import zipfile
import io
from pathlib import Path
from datetime import date
from .models import validate_manual_period
from .schedule_colors import normalize_color, minutes

LIMIT = 64 * 1024 * 1024


def _rows(db, query):
    return [dict(row) for row in db.execute(query)]


def _orchard_snapshot(store, recovery):
    from . import anki_rewards, assistant_bond, assistant_home as home, home_memories, home_fusion, home_stars, genesis
    try:
        house = home.read_home(store, strict=True)
        return dict(
            **genesis.portable(store),
            **({home_stars.KEY: home_stars.read(store, house["owned"])} if store.get_meta(home_stars.KEY) else {}),
            assistant_bonds=assistant_bond.read_bonds(store, strict=True),
            orchard_memory_drawer=home_memories.validate(json.loads(store.get_meta(home_memories.KEY, "{}"))),
            orchard_fusion=home_fusion.read(store, house["owned"]),
            assistant_homes=house,
            assistant_home_names=home.read_home_names(store, strict=True),
            assistant_home_chest_seconds=home.read_chest_seconds(store),
            assistant_home_chest_points=home.chest_points(store),
            anki_chest_days=anki_rewards.read(store),
        )
    except (TypeError, ValueError, RecursionError) as exc:
        if not recovery:
            raise ValueError("과수원 기록에 오류가 있습니다. 기존 백업은 유지됩니다.") from exc
        # An invalid local save must not prevent restoring a valid backup.
        # Preserve these related fields in the protected recovery archive.
        # They are never automatically imported into another profile.
        keys = (home.KEY, home.NAMES_KEY, home.CHEST_TIME_KEY, home.CHEST_SLOTS_KEY,
                home.CHEST_POINTS_KEY, assistant_bond.KEY, home_memories.KEY, home_fusion.KEY, anki_rewards.KEY,
                home_stars.KEY, home_stars.PENDING_KEY, genesis.KEY, genesis.DEPARTURE)
        return {"quarantined_orchard": {key: store.get_meta(key, None) for key in keys}}


def _timer_config(value):
    if (not isinstance(value, dict) or value.get("mode") not in ("free", "pomodoro")
            or any(type(value.get(k)) is not int or not 1 <= value[k] <= 180 for k in ("work", "short", "long"))):
        raise ValueError("타이머 설정을 확인하세요.")
    preset = "pomodoro" if value["mode"] == "pomodoro" else "task" if value.get("preset") == "task" else "personal"
    return {k: value[k] for k in ("mode", "work", "short", "long")} | {"preset": preset}


def _valid_pet_pin(records, pin):
    from .focus import pet_pin

    return (pin == records.get("focus_pet_appearance")
            and (pin != "grape" or records.get("focus_grape"))
            and pin == pet_pin(pin, int(records.get("focus_stage") or 0)))


def _personal_records(store, *, recovery=False, media=True):
    from .grades import course_rosters, initialize
    from .focus import COUNT_SLEEP_KEY, read_activity_names, read_comments, read_subjects, read_rest_alert
    initialize(store)
    schedule = dict(
        owner=store.get_meta("canvas_user_id"),
        courses=_rows(store.db, "SELECT id,name,alias FROM courses"),
        types=_rows(store.db, "SELECT id,name,color FROM event_types"),
        timetable=store.timetable(all_terms=True),
        timetable_config=store.timetable_config(),
        customizations=store.local_customizations(),
        event_local_state=_rows(
            store.db,
            """SELECT l.event_key,l.manually_completed,l.hidden FROM event_local_state l
               LEFT JOIN events e ON e.key=l.event_key
               WHERE NOT e.manual OR e.active OR (e.key IS NULL AND l.event_key NOT LIKE 'manual:%')""",
        ),
        events=_rows(
            store.db,
            "SELECT key,course_id,title,start_at,due_at,completed,note,starred,type_id,series_id FROM events WHERE manual=1 AND active=1",
        ),
    )
    # Legacy time slots may retain a course id after the roster disappears.
    # Keep the original association when a slot still has its own display name.
    known = {0, *(course["id"] for course in schedule["courses"])}
    for row in schedule["timetable"]:
        cid = row["course_id"]
        if cid not in known and row["title"].strip():
            schedule["courses"].append(dict(id=cid, name=row["title"].strip(), alias=""))
            known.add(cid)
    from .checklist_store import backup_state
    from .planner import export_records
    from . import enrollment
    from . import practice
    from .clock_style import export_scene

    payload = dict(
        format="Calix personal backup",
        version=7,
        enrollment=enrollment.export_records(store),
        grades=_rows(store.db, "SELECT * FROM grade_items"),
        grade_scales=_rows(store.db, "SELECT * FROM grade_scales"),
        grade_canvas_rosters=course_rosters(store),
        focus_sessions=focus_timeline.export_sessions(store.db),
        focus_activities=_rows(store.db, "SELECT a.id,a.title,a.review FROM focus_activities a JOIN focus_sessions f ON a.id=f.id"),
        focus_rest=_rows(store.db, "SELECT day,seconds FROM focus_rest"),
        focus_feeding=_rows(store.db, "SELECT day,free_used,paid FROM focus_feeding"),
        focus_petting=_rows(store.db, "SELECT day,count FROM focus_petting"),
        focus_oath_baseline_seconds=store.get_meta("focus_oath_baseline_seconds"),
        focus_stage=store.get_meta("focus_stage"),
        focus_tier_credit=store.get_meta("focus_tier_credit"),
        focus_pet_appearance=store.get_meta("focus_pet_appearance"),
        focus_goal=json.loads(store.get_meta("focus_goal", "null")),
        focus_growth_baseline=store.get_meta("focus_growth_baseline"),
        focus_care_growth=store.get_meta("focus_care_growth"),
        focus_room_growth_bonus=store.get_meta("focus_room_growth_bonus"),
        focus_practice_anchor=store.get_meta("focus_practice_anchor"),
        focus_cheek_stress=store.get_meta("focus_cheek_stress"),
        focus_watered_day=store.get_meta("focus_watered_day"),
        focus_grape=int(store.get_meta("focus_grape") == "1"),
        focus_comments=read_comments(store),
        focus_rest_alert=read_rest_alert(store),
        focus_count_sleep=store.get_meta(COUNT_SLEEP_KEY) == "1",
        **_orchard_snapshot(store, recovery),
        focus_subjects=read_subjects(store),
        focus_tasks=read_activity_names(store, "focus_tasks"),
        schedule=schedule,
        checklist=backup_state(store),
        planner=export_records(store),
        practice=practice.export_records(store),
        clock_scene=export_scene(store) if media else None,
        exam_scene=export_scene(store, exam=True) if media else None,
        journals=[],
        vault=None,
        holiday_overrides=[],
        holiday_preferences=dict(catholic=False, klone_birthday=False),
    )
    pin = store.get_meta("focus_pet_pin")
    if pin and _valid_pet_pin(payload, pin):
        payload["focus_pet_pin"] = pin
    elif not recovery:
        # Do not forward a stale pre-upgrade skin to another device.
        from .focus import pet_preference
        payload["focus_pet_appearance"] = pet_preference(
            payload["focus_pet_appearance"], "", int(payload["focus_stage"] or 0), payload["focus_grape"]
        )
    config = store.get_meta("focus_config")
    if config:
        try:
            payload["focus_config"] = _timer_config(json.loads(config))
        except (TypeError, ValueError, RecursionError):
            pass  # The focus clock also ignores an invalid optional preset.
    return payload


def write_backup(path, store, folder, *, recovery=False):
    folder = Path(folder)
    from . import semester_archive

    payload = _personal_records(store, recovery=recovery)
    from . import household, work_pay
    if store.get_meta(household.KEY):
        payload["household"] = household.export_local(store)
    if store.get_meta(work_pay.KEY):
        payload["work_pay"] = work_pay.export_local(store)
    payload["semester_history"] = semester_archive.export_local(store)
    from . import research
    payload["research"] = research.export_local(store)
    holiday_path = folder / "holidays.db"
    if holiday_path.is_file():
        db = sqlite3.connect(holiday_path)
        db.row_factory = sqlite3.Row
        try:
            payload["holiday_overrides"] = _rows(
                db, "SELECT day,name,enabled FROM overrides"
            )
            if db.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='settings'"
            ).fetchone():
                for key in ("catholic", "klone_birthday"):
                    row = db.execute(
                        "SELECT value FROM settings WHERE key=?", (key,)
                    ).fetchone()
                    payload["holiday_preferences"][key] = bool(
                        row and row["value"] == "1"
                    )
        finally:
            db.close()
    _append_diaries(payload, folder)
    _write_archive(payload, store, folder, path)


def _append_diaries(payload, folder):
    normal = folder / "journals.db"
    if normal.is_file():
        db = sqlite3.connect(normal)
        db.row_factory = sqlite3.Row
        try:
            has_html = "html" in {
                r["name"] for r in db.execute("PRAGMA table_info(entries)")
            }
            payload["journals"] = _rows(
                db,
                "SELECT id,date,title,body"
                + (",html" if has_html else "")
                + " FROM entries",
            )
        finally:
            db.close()
    private = folder / "private-diary.db"
    if private.is_file():
        db = sqlite3.connect(private)
        try:
            # A rolled-back first ATTACH can leave an empty database, not a vault.
            if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' LIMIT 1").fetchone():
                return
            header = db.execute("SELECT header FROM vault WHERE id=1").fetchone()
            if header:
                payload["vault"] = dict(
                    header=header[0].hex(),
                    entries=[
                        dict(id=r[0], nonce=r[1].hex(), cipher=r[2].hex())
                        for r in db.execute("SELECT id,nonce,cipher FROM entries")
                    ],
                )
        finally:
            db.close()


def _write_archive(payload, store, folder, path):
    from . import study_photos
    photos = study_photos.manifest(store.db)
    if photos:
        payload.update(version=8, study_photos=photos)
        from . import photo_transit
        markers = photo_transit.local_markers(store.db, photos)
        if markers:
            payload["local_photo_markers"] = markers
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(raw) > LIMIT:
        raise ValueError("백업 용량 한도는 64MB입니다.")
    path = Path(path)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("calix.json", raw)
        study_photos.write_entries(store.db, archive, photos)
    from . import secure_db
    key = secure_db.key_for(folder / "learning.db")
    data = buffer.getvalue()
    if key:
        header = json.loads((folder / "app-lock.json").read_bytes())["header"].encode()
        data = b"Calix password backup v1\0" + len(header).to_bytes(4, "big") + header + secure_db.seal(data, key)
    secure_db.atomic_write(path, data)


def _school_event_key(key):
    from .parsers import item_identifier
    match = re.fullmatch(r"(assignment|movie):([0-9]{1,19}):(.+)",key)
    if not match:
        return False
    kind, _, identifier = match.groups()
    if kind == "movie" and re.fullmatch(r"canvas-(file|page|externalurl|externaltool):[0-9]{1,19}", identifier):
        return True
    try:
        return item_identifier(identifier) == identifier
    except ValueError:
        return False


def _string(value, limit, empty=True):
    if (
        not isinstance(value, str)
        or len(value) > limit
        or (not empty and not value.strip())
    ):
        raise ValueError("백업의 텍스트 형식을 확인하세요.")
    return value


def _integer(value, minimum=0, maximum=2**53):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError("백업의 숫자 형식을 확인하세요.")
    return value


def _list(value, maximum=20000):
    if (
        not isinstance(value, list)
        or len(value) > maximum
        or any(not isinstance(r, dict) for r in value)
    ):
        raise ValueError("백업의 항목 형식을 확인하세요.")
    return value


def _id(value):
    if not isinstance(value, str) or re.fullmatch("[0-9a-f]{32}", value) is None:
        raise ValueError("백업의 일기 번호를 확인하세요.")
    return value


def read_backup(path, owner="", password=None, *, diary_destination_key=None):
    return _read_bytes(Path(path).read_bytes(), owner, password, diary_destination_key=diary_destination_key)


def _read_bytes(raw, owner="", password=None, *, diary_destination_key=None, cloud_key=None):
    from .diary_crypto import app_bound_header, open_app_diary_key, wipe, wrap_diary_for_app

    source_key = bytearray(cloud_key) if cloud_key is not None else None
    try:
        prefix = b"Calix password backup v1\0"
        if raw.startswith(prefix):
            from .app_security import unlock_app_material
            from . import secure_db
            offset = len(prefix)
            length = int.from_bytes(raw[offset:offset+4], "big")
            if not 0 < length <= 2048:
                raise ValueError("백업 형식을 확인하세요.")
            source_key = unlock_app_material(bytes.fromhex(raw[offset+4:offset+4+length].decode()), password)
            raw = secure_db.open_file(raw[offset+4+length:], bytes(source_key))
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            files = archive.infolist()
            if (
                not files
                or files[0].filename != "calix.json"
                or files[0].file_size > LIMIT
            ):
                raise ValueError("Calix 백업 파일이 아닙니다.")
            value = json.loads(archive.read(files[0]))
            if value.get("version") == 8:
                from . import study_photos
                value["study_photos"] = study_photos.read_entries(archive, files[1:], value.get("study_photos"))
            elif len(files) != 1 or "study_photos" in value:
                raise ValueError("Calix 백업 파일이 아닙니다.")
        if "local_photo_markers" in value:
            from . import photo_transit
            photo_transit.validate_markers(value.get("study_photos", []), value["local_photo_markers"])
        if value.get("format") != "Calix personal backup" or value.get(
            "version"
        ) not in (1, 2, 3, 4, 5, 6, 7, 8):
            raise ValueError("지원하지 않는 백업입니다.")
        if "exam_scene" in value:
            from .clock_style import validate_scene
            validate_scene(value["exam_scene"], exam=True)
        if "clock_scene" in value:
            from .clock_style import validate_scene
            validate_scene(value["clock_scene"])
        if "practice" in value:
            from . import practice
            value["practice"] = practice.validate_records(value["practice"])
        if "planner" in value:
            from .planner import validate_records
            value["planner"] = validate_records(value["planner"])
        if "household" in value:
            from . import household
            household.validate(value["household"])
        if "work_pay" in value:
            from .work_pay import validate
            validate(value["work_pay"])
        if "enrollment" in value:
            from . import enrollment
            enrollment.validate(value["enrollment"])
        if "research" in value:
            from . import research
            value["research"] = research.validate(value["research"])
        focus_ids = set()
        if value.get("focus_goal") is not None:
            from .focus import validate_goal_record
            value["focus_goal"] = validate_goal_record(value["focus_goal"])
        if "focus_comments" in value:
            from .focus import validate_comments
            value["focus_comments"] = validate_comments(value["focus_comments"])
        if "focus_config" in value:
            value["focus_config"] = _timer_config(value["focus_config"])
        if "focus_count_sleep" in value and type(value["focus_count_sleep"]) is not bool:
            raise ValueError("절전 중 집중 시간 설정을 확인하세요.")
        if "focus_rest_alert" in value:
            from .focus import validate_rest_alert
            validate_rest_alert(value["focus_rest_alert"])
        if "genesis_reader_v1" in value or "genesis_departed" in value:
            from . import genesis
            if genesis.KEY in value:
                genesis.validate(value[genesis.KEY])
            if genesis.DEPARTURE in value and not genesis._date(value[genesis.DEPARTURE]):
                raise ValueError("출항일을 확인하세요.")
        if "assistant_bonds" in value:
            from .assistant_bond import validate_bonds
            value["assistant_bonds"] = validate_bonds(value["assistant_bonds"])
        if "orchard_memory_drawer" in value:
            from .home_memories import validate as validate_drawer
            value["orchard_memory_drawer"] = validate_drawer(value["orchard_memory_drawer"])
        if "anki_chest_days" in value:
            from .anki_rewards import validate as validate_anki_chest_days
            if "assistant_homes" not in value:
                raise ValueError("Anki 상자 지급 기록을 확인하세요.")
            validate_anki_chest_days(value["anki_chest_days"])
        if "assistant_homes" in value or "assistant_home_names" in value:
            from .assistant_home import split_home_names, validate_home, validate_home_names
            if "assistant_homes" in value:
                names = split_home_names(value["assistant_homes"])
                if "assistant_home_names" not in value and (names["names"] or names["tickets"] != 0):
                    value["assistant_home_names"] = names
                value["assistant_homes"] = validate_home(value["assistant_homes"])
            if "assistant_home_names" in value:
                value["assistant_home_names"] = validate_home_names(value["assistant_home_names"])
        if "orchard_fusion" in value:
            from .home_fusion import validate as validate_fusion
            if "assistant_homes" not in value:
                raise ValueError("소꿉집 기록을 확인하세요.")
            validate_fusion(value["orchard_fusion"], value["assistant_homes"]["owned"])
        if "orchard_stars" in value:
            from .home_stars import validate as validate_stars
            if "assistant_homes" not in value:
                raise ValueError("강화 기록에 소꿉집 정보가 없습니다.")
            validate_stars(value["orchard_stars"], value["assistant_homes"]["owned"])
        for key, limit in (("assistant_home_chest_slots", (2**63 - 1) // 300),
                           ("assistant_home_chest_seconds", 2**63 - 1),
                           ("assistant_home_chest_points", 2**63 - 1)):
            count = value.get(key)
            if count is not None and (type(count) is not int or not 0 <= count <= limit):
                raise ValueError("달빛 상자 지급 기록을 확인하세요.")
        for key, label in (("focus_subjects", "과목"), ("focus_tasks", "과제")):
            if key not in value:
                continue
            names = value[key]
            if not isinstance(names, list) or len(names) > 50 or any(
                    not isinstance(name, str) or not name.strip() or len(name) > 80 or not name.isprintable()
                    for name in names):
                raise ValueError(f"{label} 이름을 확인하세요.")
        for row in _list(value.get("focus_sessions", []), 100000):
            identifier = _string(row.get("id"), 64, False)
            if (
                re.fullmatch(r"[a-f0-9]{32}(?:\d{4}-\d{2}-\d{2})?", identifier) is None
                or identifier in focus_ids
            ):
                raise ValueError("집중 기록을 확인하세요.")
            focus_ids.add(identifier)
            day = _string(row.get("day"), 10, False)
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError("집중 기록의 날짜를 확인하세요.")
            _integer(row.get("seconds"), 0, 86400)
            focus_timeline.validate(row)
        if "semester_history" in value:
            from . import semester_archive

            semester_archive.validate_local(value["semester_history"], focus_ids)
        rest_days = set()
        for row in _list(value.get("focus_rest", []), 100000):
            day = _string(row.get("day"), 10, False)
            if date.fromisoformat(day).isoformat() != day or day in rest_days:
                raise ValueError("휴식 기록의 날짜를 확인하세요.")
            rest_days.add(day)
            _integer(row.get("seconds"), 1, 86400)
        activity_ids = set()
        for row in _list(value.get("focus_activities", []), 100000):
            identifier = _string(row.get("id"), 64, False)
            if identifier not in focus_ids or identifier in activity_ids:
                raise ValueError("학습 기록을 확인하세요.")
            activity_ids.add(identifier)
            _string(row.get("title"), 160)
            _integer(row.get("review"), 0, 1)
        feeding_days = set()
        for row in _list(value.get("focus_feeding", []), 100000):
            day = _string(row.get("day"), 10, False)
            if date.fromisoformat(day).isoformat() != day or day in feeding_days:
                raise ValueError("먹이 기록을 확인하세요.")
            feeding_days.add(day)
            _integer(row.get("free_used"), 0, 1)
            _integer(row.get("paid"), 0, 2**31 - 1)  # Daily totals may include multiple large batch feeds.
        if "focus_grape" in value:
            _integer(value["focus_grape"], 0, 1)
        petting_days = set()
        for row in _list(value.get("focus_petting", []), 100000):
            day = _string(row.get("day"), 10, False)
            if date.fromisoformat(day).isoformat() != day or day in petting_days:
                raise ValueError("육성 기록을 확인하세요.")
            petting_days.add(day)
            _integer(row.get("count"), 1, 3)
        if "focus_oath_baseline_seconds" in value:
            baseline = value["focus_oath_baseline_seconds"]
            if not isinstance(baseline, str) or (baseline and re.fullmatch(r"[0-9]{1,18}", baseline) is None):
                raise ValueError("서약 기록을 확인하세요.")
        from .focus import growth_baseline, FRUIT_TIERS, OLD_TIERS, CARRY_KEY
        carry = value.get(CARRY_KEY, "")
        maximum = 100 * max(new - old for new, old in zip(FRUIT_TIERS, OLD_TIERS, strict=True))
        if not isinstance(carry, str) or (carry and (not re.fullmatch("[0-9]{1,6}", carry) or int(carry) > maximum)):
            raise ValueError("성장 단계 이관 기록을 확인하세요.")
        if value.get("focus_stage", "") not in ("", *(str(i) for i in range(len(FRUIT_TIERS)))):
            raise ValueError("성장 단계를 확인하세요.")
        if value.get("focus_pet_appearance", "") not in ("", "grape", *(str(i) for i in range(len(FRUIT_TIERS)))):
            raise ValueError("펫의 외형 정보를 확인하세요.")
        if "focus_pet_pin" in value:
            pin = value["focus_pet_pin"]
            if not pin or not _valid_pet_pin(value, pin):
                raise ValueError("펫의 외형 정보를 확인하세요.")

        baseline = value.get("focus_growth_baseline", "")
        if not isinstance(baseline, str) or (baseline and (len(baseline) > 80 or growth_baseline(baseline) is None)):
            raise ValueError("성장 기록을 확인하세요.")
        from .focus_progression import PRACTICE_KEY, ROOM_BONUS_KEY, parse_practice_anchor
        for key in ("focus_care_growth", ROOM_BONUS_KEY):
            care_growth = value.get(key, "")
            if not isinstance(care_growth, str) or (care_growth and re.fullmatch("[0-9]{1,18}", care_growth) is None):
                raise ValueError("육성 기록을 확인하세요.")
        anchor = value.get(PRACTICE_KEY, "")
        if anchor != "" and (not isinstance(anchor, str) or len(anchor) > 80 or parse_practice_anchor(anchor) is None):
            raise ValueError("학습 성장 기록을 확인하세요.")
        stress = value.get("focus_cheek_stress", "")
        if not isinstance(stress, str) or (stress and (
            not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}:[0-6]", stress)
            or date.fromisoformat(stress[:10]).isoformat() != stress[:10]
        )):
            raise ValueError("스트레스 기록을 확인하세요.")
        watered = value.get("focus_watered_day", "")
        if not isinstance(watered, str) or (watered and date.fromisoformat(watered).isoformat() != watered):
            raise ValueError("물 주기 기록을 확인하세요.")
        if value["version"] >= 4 or "checklist" in value:
            from .checklist_store import validate_state

            validate_state(value["checklist"])
        schedule = value["schedule"]
        source_owner = _string(schedule["owner"], 100)
        if owner and source_owner and owner != source_owner:
            raise ValueError("다른 학교 계정의 일정 백업입니다.")
        courses = {}
        for row in _list(schedule["courses"], 5000):
            cid = _integer(row["id"], 1)
            if cid in courses:
                raise ValueError("과목 번호가 중복됩니다.")
            courses[cid] = dict(
                id=cid,
                name=_string(row["name"], 500, False),
                alias=_string(row["alias"], 80),
            )
        types = {}
        names = set()
        for row in _list(schedule["types"], 500):
            tid = _integer(row["id"], 1)
            name = _string(row["name"], 24, False).strip()
            color = normalize_color(row["color"])
            if (
                tid in types
                or name.casefold() in names
                or name in ("과제", "영상")
                or not color
            ):
                raise ValueError("일정 유형을 확인하세요.")
            types[tid] = dict(id=tid, name=name, color=color)
            names.add(name.casefold())
        if not types:
            raise ValueError("일정 유형이 없습니다.")
        if value["version"] >= 2 and "customizations" not in schedule:
            raise ValueError("개인 편집 자료가 없습니다.")
        if value["version"] >= 3 and "holiday_overrides" not in value:
            raise ValueError("공휴일 설정 자료가 없습니다.")
        if "holiday_preferences" in value and (
            not isinstance(value["holiday_preferences"], dict)
            or type(value["holiday_preferences"].get("catholic")) is not bool
        ):
            raise ValueError("축일 표시 설정을 확인하세요.")
        if (
            "klone_birthday" in value.get("holiday_preferences", {})
            and type(value["holiday_preferences"]["klone_birthday"]) is not bool
        ):
            raise ValueError("특수 일정 설정을 확인하세요.")
        from .holidays import validate_override

        holiday_keys = set()
        for row in _list(value.get("holiday_overrides", []), 10000):
            validate_override(row["day"], row["name"], row["enabled"])
            if row["day"] in holiday_keys:
                raise ValueError("공휴일 날짜가 중복됩니다.")
            holiday_keys.add(row["day"])
        edited = set()
        for row in _list(schedule.get("customizations", [])):
            key = _string(row["event_key"], 160, False)
            if (
                not _school_event_key(key)
                or key in edited
            ):
                raise ValueError("학교 일정 번호를 확인하세요.")
            edited.add(key)
            if row["title"] is not None:
                _string(row["title"], 200, False)
            if row["type_id"] is not None and row["type_id"] not in types:
                raise ValueError("일정 유형을 확인하세요.")
            _string(row["note"], 20000)
        keys = set()
        for row in _list(schedule["events"]):
            key = _string(row["key"], 80, False)
            if not key.startswith("manual:") or key in keys:
                raise ValueError("일정 번호를 확인하세요.")
            keys.add(key)
            _string(row["title"], 200, False)
            _string(row["note"], 20000)
            _string(row["series_id"], 64)
            if row["type_id"] not in types or row["course_id"] not in {0, *courses}:
                raise ValueError("일정의 과목이나 유형을 확인하세요.")
            for flag in ("completed", "starred"):
                _integer(row[flag], 0, 1)
            validate_manual_period(row.get("start_at"), row["due_at"])
        local_state_keys = set()
        for row in _list(schedule.get("event_local_state", [])):
            key = _string(row["event_key"], 160, False)
            if key in local_state_keys or (key.startswith("manual:") and key not in keys):
                raise ValueError("일정 번호를 확인하세요.")
            local_state_keys.add(key)
            _integer(row["manually_completed"], 0, 0 if key.startswith("manual:") else 1)
            _integer(row["hidden"], 0, 1)
        term_names = None
        if value["version"] >= 5 or "timetable_config" in schedule:
            from .timetable_terms import validate as validate_terms

            term_names = {
                t["name"] for t in validate_terms(schedule["timetable_config"])["terms"]
            }
        occupied = []
        for row in _list(schedule["timetable"], 1000):
            semester = row.get("semester", "")
            if term_names is not None and semester not in term_names:
                raise ValueError("수업의 학기를 확인하세요.")
            online = row.get("is_online", 0)
            _integer(online, 0, 1)
            title = row.get("title", "")
            _string(title, 120)
            if (
                row["course_id"] not in {0, *courses}
                or row["course_id"] == 0
                and not title.strip()
            ):
                raise ValueError("수업명을 확인하세요.")
            day = _integer(row["day"], 0, 6)
            if not online:
                start = minutes(row["start_time"])
                end = minutes(row["end_time"])
                if start >= end:
                    raise ValueError("수업 시간을 확인하세요.")
                if any(
                    t == semester and d == day and start < b and end > a
                    for t, d, a, b in occupied
                ):
                    raise ValueError("수업 시간이 겹칩니다.")
                occupied.append((semester, day, start, end))
            normalize_color(row["color"])
            _string(row["professor"], 120)
            _string(row["room"], 100)
        diaries = _list(value["journals"])
        diary_ids = set()
        for row in diaries:
            key = _id(row["id"])
            date.fromisoformat(row["date"])
            _string(row["title"], 200)
            _string(row["body"], 200000)
            _string(row.get("html", ""), 1000000)
            if key in diary_ids:
                raise ValueError("일기 번호가 중복됩니다.")
            diary_ids.add(key)
        vault = value["vault"]
        if vault is not None:
            header = bytes.fromhex(vault["header"])
            if len(header) > 1024:
                raise ValueError("암호화 저장소 형식을 확인하세요.")
            config = json.loads(header)
            if app_bound_header(header):
                if source_key is None:
                    raise ValueError("비밀 일기는 암호화 백업에서 복원하세요.")
                diary_key = open_app_diary_key(source_key, header)
                try:
                    if diary_destination_key is not None:
                        vault["header"] = wrap_diary_for_app(diary_destination_key, diary_key).hex()
                finally:
                    wipe(diary_key)
            elif config["version"] != 1 or config["kdf"] != "argon2id-64m-3-4":
                raise ValueError("지원하지 않는 암호화 방식입니다.")
            else:
                for key, size in (("salt", 16), ("nonce", 12), ("key", 48)):
                    if len(bytes.fromhex(config[key])) != size:
                        raise ValueError("암호화 키 형식을 확인하세요.")
            secret_ids = set()
            for row in _list(vault["entries"]):
                key = _id(row["id"])
                nonce = bytes.fromhex(row["nonce"])
                cipher = bytes.fromhex(row["cipher"])
                if (
                    key in secret_ids
                    or len(nonce) != 12
                    or not 16 < len(cipher) <= 3000000
                ):
                    raise ValueError("암호화 일기 형식을 확인하세요.")
                secret_ids.add(key)
        from .grades import SCALES
        import math
        rosters = value.get("grade_canvas_rosters", {})
        if not isinstance(rosters, dict) or len(rosters) > 100:
            raise ValueError("학기별 Canvas 과목을 확인하세요.")
        for term, ids in rosters.items():
            _string(term, 40, False)
            if term_names is not None and term not in term_names:
                raise ValueError("Canvas 과목의 학기를 확인하세요.")
            if not isinstance(ids, list) or len(ids) > 5000:
                raise ValueError("복원할 Canvas 과목 목록을 확인하세요.")
            for course_id in ids:
                if type(course_id) is not int or course_id not in courses:
                    raise ValueError("복원할 Canvas 과목을 확인하세요.")
        seen = set()
        for row in _list(value.get("grades", []), 10000):
            term = _string(row["semester"], 120, False)
            key = _string(row["id"], 100, False)
            if not re.fullmatch(r"(?:course|session):[0-9]+|manual:[a-f0-9]{32}", key):
                raise ValueError("학점 과목 번호를 확인하세요.")
            if (term, key) in seen:
                raise ValueError("학점 과목이 중복되었습니다.")
            seen.add((term, key))
            _string(row["title"], 200, False)
            credits = row["credits"]
            if type(credits) not in (int, float) or not math.isfinite(credits) or not 0 <= credits <= 30 or credits * 2 != int(credits * 2):
                raise ValueError("학점을 확인하세요.")
            if row["grade"] not in ("", "P", "NP", *SCALES["4.3"]):
                raise ValueError("성적을 확인하세요.")
            if row["category"] not in ("일반", "교양", "전공") or type(row["excluded"]) is not int or row["excluded"] not in (0, 1):
                raise ValueError("학점 분류를 확인하세요.")
        terms = set()
        for row in _list(value.get("grade_scales", []), 1000):
            term = _string(row["semester"], 120, False)
            if term in terms or row["scale"] not in SCALES:
                raise ValueError("학기 평점 기준을 확인하세요.")
            terms.add(term)
        return value
    except (
        KeyError,
        TypeError,
        AttributeError,
        UnicodeError,
        zipfile.BadZipFile,
        RecursionError,
    ):
        raise ValueError("백업 파일이 손상되었거나 형식이 다릅니다.") from None
    finally:
        wipe(source_key)


def restore_backup(value, store, folder, *, cloud=False):
    """Call only with read_backup's validated result and after a recovery backup."""
    if "study_photos" in value:
        from . import study_photos
        if not cloud or value["study_photos"]:
            study_photos.validate(value["study_photos"])
    # Reject dangling book and habit references before attaching optional databases.
    if "practice" in value:
        from . import practice
        practice.validate_records(value["practice"])
    if "planner" in value:
        from .planner import validate_records
        validate_records(value["planner"])
    if not cloud and "household" in value:
        from . import household
        household.validate(value["household"])
    if not cloud and "work_pay" in value:
        from . import work_pay
        work_pay.validate(value["work_pay"])
    schedule = value["schedule"]
    folder = Path(folder)
    preserved = (
        store.local_customizations() if "customizations" not in schedule else None
    )
    old_types = (
        {row["id"]: row for row in store.event_types()} if preserved is not None else {}
    )
    # All SQL is fixed and parameterized. No imported database/schema is executed.
    from .grades import ROSTERS, initialize
    initialize(store)
    db = store.db
    sqlite3.attach(db, folder / "journals.db", "diary_restore")
    try:
        sqlite3.attach(db, folder / "private-diary.db", "vault_restore")
        try:
            sqlite3.attach(db, folder / "holidays.db", "holiday_restore")
            try:
                # SQLite's rollback journal coordinates these databases as one
                # transaction. No user-provided SQL/schema enters this connection.
                with db:
                    from . import semester_archive

                    current = store.timetable_config()
                    incoming = schedule.get("timetable_config", current)
                    if cloud and current["confirmed"] and current["main"] != incoming["main"]:
                        db.execute("BEGIN IMMEDIATE")
                        semester_archive.close_semester(store, current["main"], incoming["main"])
                    if "grades" in value:
                        db.execute("DELETE FROM grade_items")
                        db.executemany("INSERT INTO grade_items VALUES(?,?,?,?,?,?,?)",
                            [tuple(row[key] for key in ("semester", "id", "title", "credits", "grade", "category", "excluded")) for row in value["grades"]])
                        db.execute("DELETE FROM grade_scales")
                        db.executemany("INSERT INTO grade_scales VALUES(?,?)",
                            [(row["semester"], row["scale"]) for row in value.get("grade_scales", [])])
                    if "enrollment" in value:
                        from . import enrollment
                        enrollment.restore(store, value["enrollment"])
                    if "grade_canvas_rosters" in value:
                        store.set_meta(ROSTERS, json.dumps(value["grade_canvas_rosters"], ensure_ascii=False), _commit=False)
                    if "practice" in value:
                        practice.restore_records(store, value["practice"])
                    if not cloud and "household" in value:
                        household.restore(store, value["household"])
                    if not cloud and "work_pay" in value:
                        work_pay.restore(store, value["work_pay"])
                    if "planner" in value:
                        from .planner import restore_records
                        restore_records(store, value["planner"], study_only=cloud and not value.get("include_health"))
                    if "study_photos" in value:
                        study_photos.restore(db, value["study_photos"])
                        if not cloud and value.get("local_photo_markers"):
                            from . import photo_transit
                            photo_transit.restore_markers(store, value["study_photos"], value["local_photo_markers"])
                    if "clock_scene" in value:
                        if "transfer" in value:
                            from .cloud_records import restore_scene
                        else:
                            from .clock_style import restore_scene
                        restore_scene(store, value["clock_scene"])
                    if "exam_scene" in value:
                        if "transfer" in value:
                            from .cloud_records import restore_scene
                        else:
                            from .clock_style import restore_scene
                        restore_scene(store, value["exam_scene"], exam=True)
                    if "checklist" in value:
                        from .checklist_store import restore_state

                        restore_state(db, value["checklist"])
                    if "holiday_preferences" in value:
                        db.execute(
                            "CREATE TABLE IF NOT EXISTS holiday_restore.settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)"
                        )
                        for key in ("catholic", "klone_birthday"):
                            if key in value["holiday_preferences"]:
                                db.execute(
                                    "INSERT INTO holiday_restore.settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                                    (
                                        key,
                                        (
                                            "1"
                                            if value["holiday_preferences"][key]
                                            else "0"
                                        ),
                                    ),
                                )
                    if "holiday_overrides" in value:
                        db.execute(
                            "CREATE TABLE IF NOT EXISTS holiday_restore.overrides(day TEXT PRIMARY KEY,name TEXT NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN (0,1)))"
                        )
                        db.execute("DELETE FROM holiday_restore.overrides")
                        db.executemany(
                            "INSERT INTO holiday_restore.overrides(day,name,enabled) VALUES(?,?,?)",
                            [
                                tuple(row[key] for key in ("day", "name", "enabled"))
                                for row in value["holiday_overrides"]
                            ],
                        )
                    db.execute(
                        "CREATE TABLE IF NOT EXISTS diary_restore.entries(id TEXT PRIMARY KEY,date TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,html TEXT NOT NULL DEFAULT '')"
                    )
                    if "html" not in {
                        r["name"]
                        for r in db.execute("PRAGMA diary_restore.table_info(entries)")
                    }:
                        db.execute(
                            "ALTER TABLE diary_restore.entries ADD COLUMN html TEXT NOT NULL DEFAULT ''"
                        )
                    db.execute(
                        "CREATE TABLE IF NOT EXISTS vault_restore.vault(id INTEGER PRIMARY KEY CHECK(id=1),header BLOB NOT NULL)"
                    )
                    db.execute(
                        "CREATE TABLE IF NOT EXISTS vault_restore.entries(id TEXT PRIMARY KEY,nonce BLOB NOT NULL,cipher BLOB NOT NULL)"
                    )
                    if schedule["owner"] and not store.get_meta("canvas_user_id"):
                        db.execute(
                            "INSERT OR REPLACE INTO meta VALUES(?,?)",
                            ("canvas_user_id", schedule["owner"]),
                        )
                    if "event_local_state" in schedule:
                        db.execute("DELETE FROM event_local_state")
                        db.executemany(
                            "INSERT INTO event_local_state(event_key,manually_completed,hidden) VALUES(?,?,?)",
                            ((r["event_key"], r["manually_completed"], r["hidden"]) for r in schedule["event_local_state"]),
                        )
                    else:
                        db.execute("DELETE FROM event_local_state WHERE event_key IN (SELECT key FROM events WHERE manual=1)")
                    db.execute("DELETE FROM events WHERE manual=1")
                    if "focus_sessions" in value:
                        db.execute("DELETE FROM focus_activities")
                        db.execute("DELETE FROM focus_sessions")
                        db.executemany(
                            "INSERT INTO focus_sessions(id,day,seconds) VALUES(?,?,?)",
                            [
                                (r["id"], r["day"], r["seconds"])
                                for r in value["focus_sessions"]
                            ],
                        )
                        db.executemany(
                            "INSERT INTO focus_intervals VALUES(?,?,?)",
                            ((r["id"], start, stop) for r in value["focus_sessions"]
                             for start, stop in r.get("spans", ())),
                        )
                        db.executemany("INSERT INTO focus_activities VALUES(?,?,?)",
                                       [(r["id"], r["title"], r["review"]) for r in value.get("focus_activities", [])])
                    semester_archive.restore_local(store, value.get("semester_history"))
                    if cloud and "transfer" in value:
                        from . import cloud_records
                        cloud_records.restore_db(store, value["transfer"])
                        from . import cloud_deletions
                        cloud_deletions.restore(store, value["transfer"], value.get("include_health", False))
                    if "research" in value and (not cloud or "transfer" in value):
                        from . import research
                        research.restore_local(store, value["research"])
                    if "focus_rest" in value:
                        db.execute("DELETE FROM focus_rest")
                        db.executemany("INSERT INTO focus_rest VALUES(?,?)",
                                       [(r["day"], r["seconds"]) for r in value["focus_rest"]])
                    if "focus_feeding" in value:
                        db.execute("DELETE FROM focus_feeding")
                        db.executemany("INSERT INTO focus_feeding VALUES(?,?,?)",
                                       [(r["day"], r["free_used"], r["paid"]) for r in value["focus_feeding"]])
                    if "focus_grape" in value:
                        db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", ("focus_grape", str(value["focus_grape"])))
                    if "focus_petting" in value:
                        db.execute("DELETE FROM focus_petting")
                        db.executemany("INSERT INTO focus_petting VALUES(?,?)",
                                       [(r["day"], r["count"]) for r in value["focus_petting"]])
                    if "focus_sessions" in value:
                        keys = ("focus_stage", "focus_tier_credit", "focus_pet_appearance", "focus_pet_pin", "focus_oath_baseline_seconds", "focus_growth_baseline",
                                "focus_care_growth", "focus_room_growth_bonus", "focus_practice_anchor",
                                "focus_watered_day", "focus_cheek_stress")
                        db.executemany("INSERT OR REPLACE INTO meta VALUES(?,?)", [(key, value.get(key, "")) for key in keys])
                    if "focus_goal" in value:
                        db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)",
                                   ("focus_goal", json.dumps(value["focus_goal"])))
                    for key in ("focus_subjects", "focus_tasks"):
                        if key in value:
                            db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)",
                                       (key, json.dumps(value[key], ensure_ascii=False)))
                    if "focus_comments" in value:
                        db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", ("focus_comments", json.dumps(value["focus_comments"], ensure_ascii=False)))
                    if "focus_config" in value:
                        store.set_meta("focus_config", json.dumps(value["focus_config"]), _commit=False)
                    if "focus_rest_alert" in value:
                        store.set_meta("focus_rest_alert", str(value["focus_rest_alert"]), _commit=False)
                    if "focus_count_sleep" in value:
                        store.set_meta("focus_count_sleep", "1" if value["focus_count_sleep"] else "0", _commit=False)
                    if "assistant_bonds" in value:
                        db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)",
                                   ("assistant_bonds", json.dumps(value["assistant_bonds"])))
                    if "assistant_homes" in value and "orchard_fusion" not in value:
                        db.execute("DELETE FROM meta WHERE key=?", ("orchard_fusion",))
                    if "assistant_homes" in value:
                        store.set_meta("anki_chest_days", json.dumps(value.get("anki_chest_days", {})), _commit=False)
                        db.execute("DELETE FROM meta WHERE key IN ('orchard_stars', 'orchard_session_drop')")
                    if "genesis_departed" in value:
                        store.set_meta("genesis_departed", value["genesis_departed"], _commit=False)
                    for key in ("genesis_reader_v1", "assistant_homes", "assistant_home_names", "orchard_memory_drawer", "orchard_fusion", "orchard_stars"):
                        if key in value:
                            db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", (key, json.dumps(value[key])))
                    for key in ("assistant_home_chest_slots", "assistant_home_chest_seconds", "assistant_home_chest_points"):
                        if key in value or "assistant_homes" in value:
                            if value.get(key) is None:
                                db.execute("DELETE FROM meta WHERE key=?", (key,))
                            else:
                                db.execute("INSERT OR REPLACE INTO meta VALUES(?,?)", (key, str(value[key])))
                    db.execute("DELETE FROM event_types")
                    db.execute("DELETE FROM timetable")
                    for row in schedule["courses"]:
                        db.execute(
                            "INSERT INTO courses(id,name,alias) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET alias=excluded.alias",
                            (row["id"], row["name"], row["alias"]),
                        )
                    for row in schedule["types"]:
                        db.execute(
                            "INSERT INTO event_types(id,name,color) VALUES(?,?,?)",
                            (row["id"], row["name"], row["color"]),
                        )
                    customizations = schedule.get("customizations", preserved or [])
                    if preserved is not None:
                        mapping = {}
                        for tid in {
                            r["type_id"] for r in preserved if r["type_id"] is not None
                        }:
                            original = old_types[tid]
                            match = db.execute(
                                "SELECT id FROM event_types WHERE name=? COLLATE NOCASE",
                                (original["name"],),
                            ).fetchone()
                            mapping[tid] = (
                                match["id"]
                                if match
                                else db.execute(
                                    "INSERT INTO event_types(name,color) VALUES(?,?)",
                                    (original["name"], original["color"]),
                                ).lastrowid
                            )
                        customizations = [
                            dict(row, type_id=mapping.get(row["type_id"]))
                            for row in preserved
                        ]
                    db.execute("DELETE FROM event_customizations")
                    db.execute("UPDATE events SET note='' WHERE manual=0")
                    db.executemany(
                        "INSERT INTO event_customizations(event_key,title,type_id,note) VALUES(?,?,?,?)",
                        [
                            tuple(
                                row[key]
                                for key in ("event_key", "title", "type_id", "note")
                            )
                            for row in customizations
                        ],
                    )
                    for row in schedule["events"]:
                        db.execute(
                            "INSERT INTO events(key,course_id,kind,title,start_at,due_at,completed,note,starred,active,updated_at,manual,type_id,series_id) VALUES(?,?,'manual',?,?,?,?,?,?,1,'',1,?,?)",
                            tuple(
                                row.get(key) if key == "start_at" else row[key]
                                for key in (
                                    "key",
                                    "course_id",
                                    "title",
                                    "start_at",
                                    "due_at",
                                    "completed",
                                    "note",
                                    "starred",
                                    "type_id",
                                    "series_id",
                                )
                            ),
                        )
                    term_config = (
                        schedule.get("timetable_config") or store.timetable_config()
                    )
                    db.execute(
                        "INSERT OR REPLACE INTO meta VALUES(?,?)",
                        (
                            "timetable_config",
                            json.dumps(term_config, ensure_ascii=False),
                        ),
                    )
                    for row in schedule["timetable"]:
                        db.execute(
                            "INSERT INTO timetable(course_id,day,start_time,end_time,professor,room,color,title,is_online,semester) VALUES(?,?,?,?,?,?,?,?,?,?)",
                            tuple(
                                row[key]
                                for key in (
                                    "course_id",
                                    "day",
                                    "start_time",
                                    "end_time",
                                    "professor",
                                    "room",
                                    "color",
                                )
                            )
                            + (
                                row.get("title", ""),
                                row.get("is_online", 0),
                                (
                                    row.get("semester")
                                    if "timetable_config" in schedule
                                    else None
                                )
                                or term_config["main"],
                            ),
                        )
                    if cloud and "portable" in value:
                        from .cloud_portable import restore
                        restore(store, value["portable"], schedule)
                        if "focus_config" not in value:
                            db.execute("DELETE FROM meta WHERE key='focus_config'")
                    if cloud and "journals" not in value:
                        return
                    db.execute("DELETE FROM diary_restore.entries")
                    db.executemany(
                        "INSERT INTO diary_restore.entries(id,date,title,body,html) VALUES(?,?,?,?,?)",
                        [
                            (
                                r["id"],
                                r["date"],
                                r["title"],
                                r["body"],
                                r.get("html", ""),
                            )
                            for r in value["journals"]
                        ],
                    )
                    db.execute("DELETE FROM vault_restore.entries")
                    db.execute("DELETE FROM vault_restore.vault")
                    if value["vault"]:
                        db.execute(
                            "INSERT INTO vault_restore.vault VALUES(1,?)",
                            (bytes.fromhex(value["vault"]["header"]),),
                        )
                        db.executemany(
                            "INSERT INTO vault_restore.entries VALUES(?,?,?)",
                            [
                                (
                                    r["id"],
                                    bytes.fromhex(r["nonce"]),
                                    bytes.fromhex(r["cipher"]),
                                )
                                for r in value["vault"]["entries"]
                            ],
                        )
            finally:
                db.execute("DETACH DATABASE holiday_restore")
        finally:
            db.execute("DETACH DATABASE vault_restore")
    finally:
        db.execute("DETACH DATABASE diary_restore")
