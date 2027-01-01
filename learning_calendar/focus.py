"""One bounded, monotonic focus clock; no worker, polling thread or audio process."""

import json
import re
import time
import unicodedata
import uuid
from contextlib import nullcontext
from datetime import date, datetime, timedelta, time as day_time
from functools import lru_cache
from secrets import randbelow
from typing import NamedTuple
from .models import KST
from . import focus_timeline
from .orchard_space import earned_space_title
from .route_finale import BIG_BANG_STAGE, RETURN_SIGNAL_STAGE, STAGES as FINAL_ROUTE_STAGES
from .assistant_home import read_home, growth_from_store
from .home_stars import StudyDrop
from .focus_progression import (
    PRACTICE_KEY, ROOM_BONUS_KEY, hyper_trials, longest_hyper_weeks, parse_practice_anchor,
    practice_progress, save_practice_anchor, weekly_focus,
)

DEFAULT_COMMENTS = dict(heading="집중 타이머", focus_end="집중 종료", break_end="휴식 종료", widget="기본 메시지를 바꿔주세요")
DEFAULT_REST_ALERT_MINUTES = 10
MAX_REST_ALERT_MINUTES = 180
COUNT_SLEEP_KEY = "focus_count_sleep"
MAX_AWAKE_GAP = 120
ANKI_REVIEW_GRACE = 5
# The same activity column is used by records, statistics and cloud sync.
# Source IDs are session-scoped, never copied into portable history.
FOCUS_SOURCES = {
    "checklist": "체크리스트", "calendar": "달력", "timetable": "시간표",
    "planner": "플래너", "library": "서재", "research": "연구실",
    "assignment": "과제", "home": "홈",
}
PET_DAILY_LIMIT = 3
FEED_GROWTH = 200
WATER_GROWTH = 400
PET_GROWTH = 200
CHEEK_STRESS_LIMIT = 6
CHEEK_GROWTH_PENALTY = 25
OLD_TIERS = (
    0, 24, 70, 150, 276, 450, 620, 730,
    1_500, 2_400, 3_500, 4_850, 6_500, 8_500,
    11_500, 15_000, 18_600, 22_500, 26_700, 31_500,
    32_000, 33_300, 34_900, 36_700, 38_600,
    40_600, 42_650, 44_750, 47_050, 49_500,
)
# Compare the old and new curves exactly once for a pre-upgrade save. Carry
# affects level bars and feeding only. No points, study hours or travel
# entitlements are fabricated, and previously reached levels never fall.
FRUIT_TIERS = (
    0, 24, 70, 150, 276, 450, 620, 730,
    1_500, 2_450, 3_600, 5_000, 6_700, 8_800,
    11_600, 15_000, 18_900, 23_200, 27_900, 32_800,
    34_200, 35_700, 37_300, 39_000, 40_800,
    42_700, 44_700, 46_900, 49_300, 51_900,
)
CARRY_KEY = "focus_tier_credit"
CALIX_STAGE = 19
OATH_TIERS = (320, 700, 1_200)
MICROSECOND = timedelta(microseconds=1)
MICROSECONDS_PER_SECOND = 1_000_000


PET_STAGES = {str(stage): stage for stage in range(len(FRUIT_TIERS))}
PET_STAGES["grape"] = 0


def pet_pin(choice, stage):
    """Equipping the current form should never pin it across a promotion."""
    return choice if PET_STAGES.get(choice, stage) < stage else ""


def pet_preference(choice, pin, stage, grape):
    """Only an explicit wardrobe selection can override the earned fruit."""
    if choice == "grape" and not grape:
        return ""
    # Older clients also saved the then-current fruit. After promotion this
    # is indistinguishable from a manual selection without a matching pin.
    if PET_STAGES.get(choice) == stage or (choice == pin and pet_pin(choice, stage)):
        return choice
    return ""


def save_pet_preference(store, choice, stage):
    store.set_meta("focus_pet_appearance", choice, _commit=False)
    store.set_meta("focus_pet_pin", pet_pin(choice, stage), _commit=False)


def split_clock_interval(start, end):
    while start < end:
        midnight = datetime.combine(start.date() + timedelta(days=1), day_time(), tzinfo=KST)
        stop = min(midnight, end)
        yield start.date().isoformat(), (stop - start) // MICROSECOND
        start = stop


def _care_bonus(base, percent):
    # A half percent of 2 growth is exactly 1 hundredth. Don't persist "1.0".
    return base * round(percent * 2) // 200


def tier_credit(store, gross, recorded, *, commit=True):
    raw = store.get_meta(CARRY_KEY)
    if raw.isascii() and raw.isdecimal() and len(raw) <= 6:
        return int(raw)
    carry = 0
    if recorded and gross >= OLD_TIERS[8] * 100:
        i = max(i for i, threshold in enumerate(OLD_TIERS) if gross >= threshold * 100)
        progressed = gross - OLD_TIERS[i] * 100
        if i + 1 < len(OLD_TIERS):
            before = OLD_TIERS[i + 1] - OLD_TIERS[i]
            after = FRUIT_TIERS[i + 1] - FRUIT_TIERS[i]
            progressed = (progressed * after + before - 1) // before
        carry = max(0, FRUIT_TIERS[i] * 100 + progressed - gross)
    store.set_meta(CARRY_KEY, str(carry), _commit=commit)
    return carry


def cumulative_focus_growth(units):
    # The marginal bonus rises smoothly to 75% over the first 1,000 hours.
    ramp = min(units, 6000)
    return units * 100 + ramp * ramp * 75 // 12000 + (units - ramp) * 75

def growth_baseline(raw):
    try:
        value = json.loads(raw)
        if isinstance(value, list) and len(value) == 3 and all(type(n) is int and 0 <= n < 2**63 for n in value):
            return value
    except (TypeError, ValueError):
        pass
    return None


def validate_comments(value):
    if not isinstance(value, dict) or set(value) - set(DEFAULT_COMMENTS) or not {"heading", "focus_end", "break_end"}.issubset(value):
        raise ValueError("집중 문구를 확인하세요.")
    limits = {"heading": 80, "focus_end": 120, "break_end": 120, "widget": 56}
    result = {}
    for name, limit in limits.items():
        text = value.get(name, DEFAULT_COMMENTS[name])
        if not isinstance(text, str) or len(text) > limit or any(ord(c) < 32 or 0xD800 <= ord(c) <= 0xDFFF for c in text):
            raise ValueError("집중 문구를 확인하세요.")
        result[name] = text.strip()
    return result


def read_comments(store):
    try:
        return validate_comments(json.loads(store.get_meta("focus_comments", "null")))
    except (ValueError, TypeError):
        return DEFAULT_COMMENTS.copy()


def validate_rest_alert(value):
    if type(value) is not int or not 0 <= value <= MAX_REST_ALERT_MINUTES:
        raise ValueError("휴식 알림 시간을 확인하세요.")
    return value


def read_rest_alert(store):
    try:
        return validate_rest_alert(int(store.get_meta("focus_rest_alert", str(DEFAULT_REST_ALERT_MINUTES))))
    except (ValueError, TypeError):
        return DEFAULT_REST_ALERT_MINUTES


def read_activity_names(store, key):
    try:
        values = json.loads(store.get_meta(key, "[]"))
    except (ValueError, TypeError):
        return []
    return [name for name in values[:50] if isinstance(name, str)] if isinstance(values, list) else []


def read_subjects(store):
    return read_activity_names(store, "focus_subjects")


GOAL_UNITS = {"seconds": 1, "minutes": 60, "hours": 3600}
FREE_GOAL_CHANGES = 3
GOAL_CHANGE_COST = 2


def validate_goal(goal):
    if not isinstance(goal, dict) or type(goal.get("amount")) not in (int, float):
        raise ValueError("목표 시간을 확인하세요.")
    amount, unit = goal["amount"], goal.get("unit")
    if not isinstance(unit, str) or unit not in GOAL_UNITS or not 1 <= amount * GOAL_UNITS[unit] <= 86400:
        raise ValueError("목표 시간을 확인하세요.")
    return {"amount": amount, "unit": unit}


def validate_goal_record(record):
    if not isinstance(record, dict):
        raise ValueError("목표 변경 기록을 확인하세요.")
    day, changes, spent = record.get("day"), record.get("changes"), record.get("spent")
    if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
        raise ValueError("목표 변경 기록을 확인하세요.")
    if type(changes) is not int or type(spent) is not int or not 0 <= changes <= 10**9 or not 0 <= spent <= 10**12:
        raise ValueError("목표 변경 기록을 확인하세요.")
    return {"goal": validate_goal(record.get("goal")), "day": day, "changes": changes, "spent": spent}


class _AnkiCheckpoint(NamedTuple):
    """In-memory only. Never award an unconfirmed interval on exit or restart."""
    deck: str
    seen: float
    mark: float
    sleep_mark: float
    key: str
    day: str
    elapsed: float
    credited: dict[str, int]
    remainder: int


# Match the same forms as the calendar and archive, including dates copied
# from a Korean date label. Keep punctuation in literal course/deck names.
_SEARCH_DATE = re.compile(r"(?<!\S)(?:(\d{4})\s*[./年년-]\s*)?(\d{1,2})\s*[./月월-]\s*(\d{1,2})[.日일]?(?!\S)")


def _history_match(query):
    query = unicodedata.normalize("NFKC", query).casefold()

    def as_date(m):
        year, month, day = m.groups()
        return (year + "-" if year else "") + month.zfill(2) + "-" + day.zfill(2)

    literal = query.split()
    terms = _SEARCH_DATE.sub(as_date, query).split()
    use_initials = any(re.fullmatch(r"[ᄀ-ᄒ]{2,}", term) for term in terms)

    @lru_cache(maxsize=256)
    def title_parts(title):
        text = "".join(unicodedata.normalize("NFKC", title or "집중").casefold().split())
        if not use_initials:
            return (text,)
        initials = "".join(chr(0x1100 + (ord(c) - 0xAC00) // 588) if "가" <= c <= "힣" else c for c in text)
        return text, initials

    def matches(day, title):
        fields = title_parts(title)
        if literal != terms and all(word in fields[0] for word in literal):
            return True
        compact = day.replace("-", "")
        for term in terms:
            if any(term in field for field in fields):
                continue
            # A standalone slash in "Anki / deck" must not match every date.
            if not any(c.isdigit() for c in term):
                return False
            token = term.replace("/", "-").replace(".", "-")
            if token not in day and token not in compact:
                return False
        return True

    return matches


class FocusClock:
    def __init__(self, store, *, session_locked=lambda: False, sleep_clock=lambda: 0.0):
        self.store = store
        from .assistant_home import ensure_home

        ensure_home(store())
        self.drops = StudyDrop(store())
        self.session_locked = session_locked
        self.sleep_clock = sleep_clock
        self.count_sleep = store().get_meta(COUNT_SLEEP_KEY) == "1"
        self.running = False
        self.mode = "pomodoro"
        self.preset = "pomodoro"
        self.phase = "focus"
        self.round = 0
        self.work, self.short, self.long = 25 * 60, 5 * 60, 15 * 60
        self.elapsed = 0.0
        self.napping = False
        self.nap_elapsed = 0.0
        self.resume_focus_after_nap = False
        self.mark = time.monotonic()
        self.sleep_mark = self.sleep_clock()
        self.clock_revision = 0
        self.key = ""
        self.day = ""
        self.credited = {}
        self.rest_microseconds = 0
        self.focus_remainder = 0
        self.rest_alert_minutes = read_rest_alert(store())
        self.reset_rest_alert()
        self.activity = ""
        # Keep separate, in-memory labels. Activity may also contain a private task or note.
        self.study_subject = self.study_kind = ""
        self.course_id = 0
        self.review = False
        self.source = self.source_id = ""
        self._before_link = None
        self.anki_deck = None
        self._before_anki = None
        self._dismissed_anki = None
        self._anki_seen = 0.0
        self._anki_uncertain = False
        self._anki_checkpoint = None
        try:
            config = json.loads(store().get_meta("focus_config", "{}"))
            if config.get("mode") in ("free", "pomodoro") and all(
                type(config.get(k)) is int and 1 <= config[k] <= 180
                for k in ("work", "short", "long")
            ):
                self.mode = config["mode"]
                if self.mode == "free":
                    self.preset = "task" if config.get("preset") == "task" else "personal"
                self.work, self.short, self.long = (
                    config[k] * 60 for k in ("work", "short", "long")
                )
        except (ValueError, TypeError, AttributeError):
            pass

    @property
    def active(self):
        return self.running or self.napping

    def has_unfinished_session(self):
        """A paused session (even at 0 seconds) is live. A finished round is not."""
        self.tick()
        return self.active or bool(self.key and not self.state()["finished"])

    def clear_completed_activity(self):
        """Called only after a successful term switch or course transfer."""
        self.study_subject = self.study_kind = ""
        if self.anki_deck is not None:
            # A transfer of the previous manual subject must not stop the reviewer.
            mode, preset, _, _ = self._before_anki
            self._before_anki = mode, preset, "", False
            self.course_id = 0
            return
        if self.key or self.round or self._anki_checkpoint:
            self.command({"action": "reset"})
        self.activity, self.course_id, self.review = "", 0, False

    @property
    def accepts_anki(self):
        # A paused manual session, an unfinished Pomodoro or a rest belongs to the user.
        return self.anki_deck is not None or not (
            self.active or self.key or self.elapsed or self.round or self.phase != "focus"
        )

    def miss_anki_review(self):
        # Keep a short network hiccup invisible. Only the next active card can
        # confirm the missing time. tick() releases the controls after 5 s.
        if self.running and self.anki_deck is not None:
            self._anki_uncertain = True

    def end_anki(self):
        active = self.anki_deck is not None
        if active:
            self.tick()
            if self.anki_deck is not None:
                self._restore_before_anki()
        if self._anki_checkpoint:
            self.drops.finish(self.store())
        self._anki_checkpoint = None
        return active

    def _restore_before_anki(self, *, finish=True):
        if finish:
            self.drops.finish(self.store())
        self.running = False
        self.mode, self.preset, self.activity, self.review = self._before_anki
        self._before_anki = self.anki_deck = None
        self._anki_uncertain = False
        self.elapsed = 0.0
        self.key = self.day = ""
        self.credited = {}
        self.focus_remainder = 0
        self.reset_rest_alert()

    def _expire_anki(self, now, sleep_now):
        # A sluggish event loop can delay both Qt timers. Preserve the exact
        # session boundary even when the focus timer wakes before the reviewer.
        if not self.session_locked() and sleep_now - self.sleep_mark < 0.1 and now - self._anki_seen <= MAX_AWAKE_GAP:
            self._anki_checkpoint = _AnkiCheckpoint(
                self.anki_deck, self._anki_seen, self.mark, self.sleep_mark, self.key,
                self.day, self.elapsed, self.credited, self.focus_remainder,
            )
        self._restore_before_anki(finish=self._anki_checkpoint is None)

    def observe_anki(self, deck):
        """Run only on the engine thread. Return whether the UI needs a new snapshot."""
        if not deck or self.session_locked():
            self._dismissed_anki = None
            return self.end_anki()
        if deck == self._dismissed_anki or not self.accepts_anki:
            return False
        self._dismissed_anki = None
        now = time.monotonic()
        if deck == self.anki_deck:
            if not self.running:  # An explicit pause must survive even a long outage.
                self._anki_seen = now
                return False
            if now - self._anki_seen <= MAX_AWAKE_GAP and self.sleep_clock() - self.sleep_mark < 0.1:
                self._anki_seen = now
                self._anki_uncertain = False
                return False

        saved = self._anki_checkpoint
        paused = self.anki_deck is not None and not self.running
        carry = 0
        if self.anki_deck is not None:
            self.tick()
            if (self.running or paused) and not self._anki_uncertain:
                # Anki may change subdecks on every card. Only round the total.
                carry = self.focus_remainder
            if self.anki_deck is not None:
                self._restore_before_anki(finish=self._anki_uncertain)
        self._anki_checkpoint = None
        self._before_anki = self.mode, self.preset, self.activity, self.review
        self.anki_deck, self._anki_seen = deck, now
        self.mode, self.preset = "free", "personal"
        self.activity, self.review = ("Anki / " + deck)[:160], True
        if (saved and saved.deck == deck and now - saved.seen <= MAX_AWAKE_GAP
                and now - saved.mark <= MAX_AWAKE_GAP and self.sleep_clock() - saved.sleep_mark < 0.1):
            self.key, self.day, self.elapsed = saved.key, saved.day, saved.elapsed
            self.credited, self.focus_remainder = saved.credited, saved.remainder
            self.mark, self.sleep_mark = saved.mark, saved.sleep_mark
            self.running = True
            self.tick()
            return True
        if saved:
            self.drops.finish(self.store())
        self.focus_remainder = carry
        if paused:
            # A card change is not a resume command. Preserve the same sitting
            # and only start crediting the new subdeck after an explicit resume.
            self._new_session_key()
            return True
        try:
            self.command({"action": "start"})
        except Exception:
            self.end_anki()
            raise
        return True

    def reset_rest_alert(self):
        self.rest_alert_due = None
        self.rest_alert_us = 0
        self.rest_alert_fired = False

    def take_rest_alert(self):
        minutes, self.rest_alert_due = self.rest_alert_due, None
        if minutes is not None and not self.session_locked():
            return minutes

    def tick(self):
        now = time.monotonic()
        sleep_now = self.sleep_clock()
        delta = max(0, now - self.mark)
        suspended = min(delta, max(0, sleep_now - self.sleep_mark))
        slept = suspended >= 0.1
        if self._anki_checkpoint and (
            slept or self.session_locked() or now - self._anki_checkpoint.seen > MAX_AWAKE_GAP
        ):
            self.drops.finish(self.store())
            self._anki_checkpoint = None
        if self.running and self.anki_deck is not None:
            if self.session_locked() or slept:
                self._restore_before_anki()
            elif now - self._anki_seen > ANKI_REVIEW_GRACE:
                self._expire_anki(now, sleep_now)
            elif self._anki_uncertain:
                return False  # Leave mark untouched until the reviewer confirms the gap.
        self.mark, self.sleep_mark = now, sleep_now
        if self.napping:
            if self.session_locked() or slept or delta > MAX_AWAKE_GAP:
                self.napping = False
                self.resume_focus_after_nap = False
                self.reset_rest_alert()
            else:
                previous = self.nap_elapsed
                self.nap_elapsed += delta
                end = datetime.now(KST)
                self.record_rest(end - self._elapsed_delta(previous, self.nap_elapsed), end)
            return False
        if self.running:
            locked = self.session_locked()
            count_suspension = slept and self.count_sleep and self.phase == "focus" and self.anki_deck is None
            awake_gap = delta - suspended
            if not count_suspension and (locked or slept or delta > MAX_AWAKE_GAP):
                self.running = False
                self.reset_rest_alert()
                return False
            start = datetime.now(KST) - timedelta(seconds=delta)
            if count_suspension:
                self.clock_revision += 1
                if locked or awake_gap > MAX_AWAKE_GAP:
                    self.running = False
                    self.reset_rest_alert()
                    delta = suspended
            limit = (
                self.work
                if self.phase == "focus"
                else self.long if self.round % 4 == 0 else self.short
            )
            previous = self.elapsed
            self.elapsed = (
                self.elapsed + delta
                if self.mode == "free"
                else min(limit, self.elapsed + delta)
            )
            if self.mode != "free" and self.elapsed >= limit:
                self.running = False
            # If the timer expired between polls, credit the beginning of the tick.
            end = start + self._elapsed_delta(previous, self.elapsed)
            if self.phase == "break":
                self.record_rest(start, end)
            elif self.phase == "focus" and self.key and start < end:
                store = self.store()
                with store.db:
                    for day, microseconds in split_clock_interval(start, end):
                        before = self.credited.get(day, 0)
                        # Carry sub-second time across midnight. Credit a whole
                        # second to the day on which it completes.
                        whole, self.focus_remainder = divmod(self.focus_remainder + microseconds, MICROSECONDS_PER_SECOND)
                        if not whole:
                            continue
                        seconds = before + whole
                        self.credited[day] = seconds
                        store.db.execute(
                            "INSERT INTO focus_sessions VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET seconds=excluded.seconds",
                            (self.key + day, day, seconds),
                        )
                        store.db.execute(
                            "INSERT OR IGNORE INTO focus_activities VALUES(?,?,?)",
                            (self.key + day, self.record_title(), int(self.review)),
                        )
                        focus_timeline.record(store.db, self.key + day, day, end, whole, self.focus_remainder)
                        if not before:
                            from .semester_archive import tag_session

                            tag_session(store.db, self.key + day, 0 if self.anki_deck is not None else self.course_id)
                            from .graduation_album import study

                            study(store, day, "anki" if self.anki_deck is not None else self.mode, end, self.key)
                        elif start.hour < 23 <= end.hour:
                            from .graduation_album import capture

                            capture(store, day, "night")
                        self.drops.track(store, whole)
            if self.mode == "pomodoro" and self.phase == "focus" and self.elapsed >= limit:
                self.drops.finish(self.store())
            return count_suspension
        return False

    @staticmethod
    def _elapsed_delta(before, after):
        # Round cumulative timestamps once, so fractions lost at one poll
        # are recovered on the next, including the last tick of a Pomodoro.
        return timedelta(seconds=after) - timedelta(seconds=before)

    def record_rest(self, start, end):
        self.rest_alert_us += (end - start) // MICROSECOND
        minutes = self.rest_alert_minutes
        if minutes and not self.rest_alert_fired and self.rest_alert_us >= minutes * 60 * MICROSECONDS_PER_SECOND:
            self.rest_alert_fired = True
            self.rest_alert_due = minutes
        for day, microseconds in split_clock_interval(start, end):
            whole, self.rest_microseconds = divmod(self.rest_microseconds + microseconds, MICROSECONDS_PER_SECOND)
            if whole:
                store = self.store()
                with store.db:
                    store.db.execute("""
                        INSERT INTO focus_rest VALUES (?, ?)
                        ON CONFLICT(day) DO UPDATE SET seconds=focus_rest.seconds + excluded.seconds
                    """, (day, whole))

    def record_title(self):
        if not self.source:
            return self.activity
        return (FOCUS_SOURCES[self.source] + " / " + self.activity)[:160]

    def state(self):
        self.tick()
        limit = (
            self.work
            if self.phase == "focus"
            else self.long if self.round % 4 == 0 else self.short
        )
        return dict(
            running=self.running,
            napping=self.napping,
            nap_elapsed_ms=int(self.nap_elapsed * 1000),
            rest_alert_minutes=self.rest_alert_minutes,
            count_sleep=self.count_sleep,
            clock_revision=self.clock_revision,
            session_id=self.key,
            mode=self.mode,
            preset=self.preset,
            phase=self.phase,
            round=self.round,
            elapsed=int(self.elapsed),
            elapsed_ms=int(self.elapsed * 1000),
            duration=limit,
            work=self.work // 60,
            short=self.short // 60,
            long=self.long // 60,
            finished=self.mode != "free" and self.elapsed >= limit,
            comments=read_comments(self.store()),
            activity=self.activity,
            study_subject=self.study_subject if self.anki_deck is None and self.phase == "focus" else "",
            study_kind="anki" if self.anki_deck is not None else self.study_kind if self.phase == "focus" else "",
            anki=self.anki_deck is not None,
            source=self.source,
            source_id=self.source_id,
        )

    def goal_record(self):
        try:
            return validate_goal_record(json.loads(self.store().get_meta("focus_goal", "null")))
        except (TypeError, ValueError):
            return None

    def goal_state(self, initial=None):
        record = self.goal_record()
        if record is None and initial is not None:
            record = {"goal": validate_goal(initial), "day": datetime.now(KST).date().isoformat(), "changes": 0, "spent": 0}
            self.store().set_meta("focus_goal", json.dumps(record))
        day = datetime.now(KST).date().isoformat()
        changes = record["changes"] if record and record["day"] == day else 0
        return {"goal": record["goal"] if record else None, "day": day,
                "free": max(0, FREE_GOAL_CHANGES - changes), "fee": GOAL_CHANGE_COST}

    def save_goal(self, goal, allow_charge):
        goal = validate_goal(goal)
        store = self.store()
        record = self.goal_record()
        state = self.goal_state()
        if record and record["goal"] == goal:
            return state
        changed_time = not record or (
            int(record["goal"]["amount"] * GOAL_UNITS[record["goal"]["unit"]] + .5)
            != int(goal["amount"] * GOAL_UNITS[goal["unit"]] + .5)
        )
        changes = record["changes"] if record and record["day"] == state["day"] else 0
        spent = record["spent"] if record else 0
        if record and changed_time:
            if changes >= FREE_GOAL_CHANGES:
                if allow_charge is not True:
                    raise ValueError("목표를 바꾸려면 2P가 필요합니다.")
                if self.rewards()["paidBalance"] < GOAL_CHANGE_COST:
                    raise ValueError("집중 포인트가 부족합니다.")
                spent += GOAL_CHANGE_COST
            changes += 1
        store.set_meta("focus_goal", json.dumps({"goal": goal, "day": state["day"], "changes": changes, "spent": spent}))
        return self.goal_state()

    def _new_session_key(self):
        self.key = uuid.uuid4().hex
        self.day = datetime.now(KST).date().isoformat()

    def _restore_link(self):
        if self._before_link is None:
            return
        (self.mode, self.preset, self.activity, self.course_id, self.review,
         self.work, self.short, self.long) = self._before_link
        self.source = self.source_id = ""
        self._before_link = None

    def command(self, p):
        action = p.get("action")
        if action == "feed":
            return self.feed(p.get("count", 1))
        if action == "pet":
            return self.pet()
        if action == "water":
            return self.water()
        if action == "stretch_cheek":
            return self.stretch_cheek()
        if action not in ("start", "pause", "reset", "next", "configure", "begin", "comments", "nap_start", "nap_end"):
            raise ValueError("집중 모드 명령을 확인하세요.")
        self.tick()
        if self._anki_checkpoint and action != "comments":
            if action in ("pause", "reset", "next"):
                self._dismissed_anki = self._anki_checkpoint.deck
            self.drops.finish(self.store())
            self._anki_checkpoint = None
        if self.anki_deck is not None and action in ("reset", "next", "nap_start"):
            if action != "nap_start":
                self._dismissed_anki = self.anki_deck
            self.end_anki()
        if action == "nap_start":
            if self.session_locked():
                raise ValueError("Windows 잠금을 해제한 뒤 타이머를 시작하세요.")
            if not self.napping:
                if not self.running or self.phase != "break":
                    self.reset_rest_alert()
                self.resume_focus_after_nap = self.running
                self.running = False
                self.napping = True
                self.mark = time.monotonic()
        elif action == "nap_end":
            if self.napping:
                self.napping = False
                self.running = self.resume_focus_after_nap
                self.resume_focus_after_nap = False
                if not self.running or self.phase != "break":
                    self.reset_rest_alert()
                self.mark = time.monotonic()
        elif self.napping and action != "comments":
            raise ValueError("낮잠을 끝낸 뒤 타이머를 조작하세요.")
        elif action == "comments":
            comments = validate_comments(p.get("comments"))
            minutes = validate_rest_alert(p.get("rest_alert_minutes", self.rest_alert_minutes))
            count_sleep = p.get("count_sleep", self.count_sleep)
            if type(count_sleep) is not bool:
                raise ValueError("절전 중 집중 시간 설정을 확인하세요.")
            store = self.store()
            with store.db:
                store.set_meta("focus_comments", json.dumps(comments, ensure_ascii=False), _commit=False)
                store.set_meta("focus_rest_alert", str(minutes), _commit=False)
                store.set_meta(COUNT_SLEEP_KEY, "1" if count_sleep else "0", _commit=False)
            self.count_sleep = count_sleep
            if minutes != self.rest_alert_minutes:
                self.rest_alert_minutes = minutes
                if self.rest_alert_due is not None:
                    self.rest_alert_fired = False
                    self.rest_alert_due = None
        elif action in ("configure", "begin"):
            if self.running or self.elapsed or self.key or (action == "begin" and self.round):
                raise ValueError("현재 세션을 마친 뒤 변경하세요.")
            if action == "begin" and self.session_locked():
                raise ValueError("Windows 잠금을 푼 뒤 학습을 재개하세요.")
            if p.get("mode") not in ("pomodoro", "free"):
                raise ValueError("집중 모드를 확인하세요.")
            for k in ("work", "short", "long"):
                if type(p.get(k)) is not int or not 1 <= p[k] <= 180:
                    raise ValueError("집중 시간을 확인하세요.")
            activity = p.get("activity", "")
            review = p.get("review", False)
            if not isinstance(activity, str) or len(activity) > 160 or (activity and not activity.isprintable()) or type(review) is not bool:
                raise ValueError("학습 항목을 확인하세요.")
            subject = p.get("study_subject", "")
            kind = p.get("study_kind", "")
            if (not isinstance(subject, str) or len(subject) > 160 or not subject.isprintable()
                    or kind not in ("", "review", "exam", "reading", "research", "lecture", "assignment")):
                raise ValueError("과목과 학습 종류를 확인하세요.")
            course_id = p.get("course_id", 0)
            if type(course_id) is not int or course_id < 0:
                raise ValueError("과목을 확인하세요.")
            if course_id:
                from .grades import roster_with_legacy

                store = self.store()
                main = store.timetable_config()["main"]
                if course_id not in roster_with_legacy(store, main).get(main, ()):
                    raise ValueError("현재 학기의 과목을 선택하세요.")
            source, source_id = p.get("source", ""), p.get("source_id", "")
            if (not isinstance(source, str) or not isinstance(source_id, str)
                    or len(source_id) > 512 or not source_id.isprintable()
                    or (source_id and not source)
                    or (source and (source not in FOCUS_SOURCES or action != "begin"
                                    or p["mode"] != "free" or not activity.strip()))):
                raise ValueError("학습 항목을 확인하세요.")
            if source:
                self._before_link = (self.mode, self.preset, self.activity, self.course_id, self.review,
                                     self.work, self.short, self.long)
            self.source, self.source_id = source, source_id
            self.course_id = course_id
            self.activity, self.review = activity.strip(), review
            self.study_subject, self.study_kind = subject.strip(), kind
            self.mode = p["mode"]
            self.preset = "pomodoro" if self.mode == "pomodoro" else "task" if p.get("preset") == "task" else "personal"
            self.work, self.short, self.long = (
                p[k] * 60 for k in ("work", "short", "long")
            )
            if not source:
                self.store().set_meta(
                    "focus_config",
                    json.dumps({**{k: p[k] for k in ("mode", "work", "short", "long")}, "preset": self.preset}),
                )
            if action == "begin":
                try:
                    return self.command({"action": "start"})
                except Exception:
                    if not self.key:
                        self._restore_link()
                    raise
        elif action in ("reset", "next"):
            self.running = False
            self.drops.finish(self.store())
            self.reset_rest_alert()
            if action == "next" and self.mode == "pomodoro":
                if self.phase == "focus":
                    self.round += 1
                    self.phase = "break"
                else:
                    self.phase = "focus"
            else:
                self.phase = "focus"
                self.round = 0
                self.study_subject = self.study_kind = ""
            self.elapsed = self.nap_elapsed = 0
            self.key = ""
            self.credited = {}
            self.focus_remainder = 0
            self._restore_link()
        elif action == "pause":
            self.running = False
            self.reset_rest_alert()
        else:
            if self.session_locked():
                raise ValueError("Windows 잠금을 푼 뒤 학습을 재개하세요.")
            if self.state()["finished"]:
                raise ValueError("다음 세션을 선택하세요.")
            if not self.key:
                self._new_session_key()
            store = self.store()
            if self.phase == "focus" and self.drops.key is None:
                self.drops.begin(store, self.key, self.rewards())
            self.running = True
            self.mark = time.monotonic()
        return self.state()

    def totals(self):
        self.tick()
        return [
            dict(row)
            for row in self.store().db.execute(
                "SELECT day,SUM(seconds) seconds FROM focus_sessions GROUP BY day ORDER BY day DESC LIMIT 366"
            )
        ]

    def history(self, start=None, end=None):
        self.tick()
        if start is not None or end is not None:
            if not isinstance(start, str) or not isinstance(end, str):
                raise ValueError("학습 기록의 시작일과 종료일을 확인하세요.")
            start_day, end_day = date.fromisoformat(start), date.fromisoformat(end)
            if not 0 <= (end_day - start_day).days <= 6:
                raise ValueError("학습 기록은 주 단위로 조회합니다.")
            start, end = start_day.isoformat(), end_day.isoformat()
        rows = self.store().db.execute("""
            SELECT f.day, COALESCE(a.title,'') AS title, SUM(f.seconds) AS seconds
            FROM focus_sessions f LEFT JOIN focus_activities a ON a.id=f.id
            WHERE f.seconds > 0 AND (? IS NULL OR f.day BETWEEN ? AND ?)
            GROUP BY f.day, COALESCE(a.title,'')
            ORDER BY f.day DESC, seconds DESC, title LIMIT 2000
        """, (start, start, end))
        return [dict(row) for row in rows]

    def orchard_log(self):
        self.tick()
        today = datetime.now(KST).date()
        start = today - timedelta(days=13)
        start_key, end_key = start.isoformat(), today.isoformat()
        store = self.store()
        rows = store.db.execute("""
            SELECT day, SUM(seconds) AS seconds, SUM(meals) AS meals, SUM(pets) AS pets
            FROM (
                SELECT day, seconds, 0 AS meals, 0 AS pets FROM focus_sessions WHERE day BETWEEN ? AND ?
                UNION ALL
                SELECT day, 0, free_used + paid, 0 FROM focus_feeding WHERE day BETWEEN ? AND ?
                UNION ALL
                SELECT day, 0, 0, count FROM focus_petting WHERE day BETWEEN ? AND ?
            )
            GROUP BY day
        """, (start_key, end_key) * 3)
        saved = {row["day"]: dict(row) for row in rows}
        days = []
        for offset in range(14):
            day = (start + timedelta(days=offset)).isoformat()
            days.append(saved.get(day, {"day": day, "seconds": 0, "meals": 0, "pets": 0}))
        return {"days": days, "watered_today": store.get_meta("focus_watered_day") == end_key}

    def orchard_badges(self):
        self.tick()
        store = self.store()
        row = store.focus_summary("""
            WITH focus_days AS (
                SELECT day, SUM(seconds) AS seconds
                FROM focus_sessions WHERE seconds > 0 GROUP BY day
            ), study_days AS (
                SELECT day, julianday(day) - ROW_NUMBER() OVER (ORDER BY day) AS streak
                FROM focus_days WHERE seconds >= 600
            ), endurance_days AS (
                SELECT day, julianday(day) - ROW_NUMBER() OVER (ORDER BY day) AS streak
                FROM focus_days WHERE seconds >= 14400
            ), care_days AS (
                SELECT day FROM focus_feeding WHERE free_used + paid > 0
                UNION
                SELECT day FROM focus_petting WHERE count > 0
            ), review_days AS (
                SELECT s.day FROM focus_sessions s JOIN focus_activities a ON a.id = s.id
                WHERE a.review = 1 GROUP BY s.day HAVING SUM(s.seconds) >= 600
            )
            SELECT
                (SELECT COALESCE(SUM(free_used + paid), 0) FROM focus_feeding) AS meals,
                (SELECT COALESCE(MAX(free_used + paid), 0) FROM focus_feeding) AS biggest_meal_day,
                (SELECT COALESCE(SUM(count), 0) FROM focus_petting) AS pets,
                (SELECT COUNT(*) FROM focus_petting WHERE count > 0) AS pet_days,
                (SELECT COUNT(*) FROM study_days) AS study_days,
                (SELECT COUNT(*) FROM review_days) AS review_days,
                (SELECT COUNT(DISTINCT TRIM(a.title) COLLATE NOCASE)
                 FROM focus_activities a JOIN focus_sessions s ON s.id = a.id
                 WHERE TRIM(a.title) <> '' AND s.seconds > 0) AS activities,
                (SELECT COALESCE(SUM(seconds), 0) FROM focus_days) AS focused_seconds,
                (SELECT COALESCE(MAX(seconds), 0) FROM focus_days) AS best_day_seconds,
                (SELECT COUNT(*) FROM endurance_days) AS hyper_days,
                (SELECT COUNT(*) FROM focus_days WHERE seconds >= 21600) AS deep_days,
                (SELECT COUNT(*) FROM focus_days WHERE seconds >= 7200) AS steady_days,
                (SELECT COALESCE(MAX(days), 0) FROM
                    (SELECT COUNT(*) AS days FROM endurance_days GROUP BY streak)) AS longest_endurance_streak,
                (SELECT COUNT(*) FROM focus_rest WHERE seconds >= 60) AS rest_days,
                (SELECT COUNT(*) FROM study_days JOIN care_days USING(day)) AS shared_days,
                (SELECT COALESCE(MAX(days), 0) FROM
                    (SELECT COUNT(*) AS days FROM study_days GROUP BY streak)) AS longest_streak
        """)[0]
        stage = store.get_meta("focus_stage")
        level = int(stage) + 1 if stage in {str(i) for i in range(len(FRUIT_TIERS))} else 1
        days = self.focus_days()
        return {**dict(row), "level": level, "longest_hyper_weeks": longest_hyper_weeks(weekly_focus(days))}

    def focus_days(self):
        return self.store().focus_summary("""
            SELECT day, SUM(seconds) AS seconds FROM focus_sessions
            GROUP BY day HAVING SUM(seconds) > 0 ORDER BY day
        """)

    def achievements(self):
        self.tick()
        rows = self.focus_days()
        seconds_by_day = [row["seconds"] for row in rows]
        weeks = weekly_focus(rows)
        days = sum(seconds >= 14400 for seconds in seconds_by_day)
        total = sum(seconds_by_day)
        test_days = self.test_days_override("hyper")
        result = {
            "total_seconds": total, "active_days": len(rows),
            "scenery_days": sum(seconds >= 600 for seconds in seconds_by_day),
            "hyper_days": days, "best_day_seconds": max(seconds_by_day, default=0),
            "hyper_trials": hyper_trials(weeks, days if test_days is None else test_days),
        }
        route_done = read_home(self.store())["route_done"]
        if route_done == len(FINAL_ROUTE_STAGES):
            result["route_omnium"] = True
        elif route_done > BIG_BANG_STAGE:
            result["orchard_after_bang"] = (
                "new-world" if route_done >= RETURN_SIGNAL_STAGE
                else "first-light" if route_done > BIG_BANG_STAGE + 1
                else "archive"
            )
        reached_at = self.store().get_meta("focus_oath_baseline_seconds")
        reached_calix = reached_at.isascii() and reached_at.isdecimal() and len(reached_at) <= 18
        preview_hours = self.test_oath_hours()
        if reached_calix or preview_hours is not None:
            oath_seconds = total
            hyper_days = days
            if preview_hours is not None:
                oath_seconds = max(oath_seconds, preview_hours * 3600)
                hyper_days = max(hyper_days, self.test_days_override("hyper") or 0)
            trials = [{**requirement, "weeklyHours": requirement["hours"], "hours": hours,
                       "qualifiedHyper": requirement["unlocked"],
                       "unlocked": oath_seconds >= hours * 3600 and requirement["unlocked"]}
                      for hours, requirement in zip(OATH_TIERS, hyper_trials(weeks, hyper_days))]
            result["oath"] = {
                "seconds": oath_seconds, "hyper_days": hyper_days, "preview": preview_hours is not None,
                "rank": sum(trial["unlocked"] for trial in trials), "trials": trials,
            }
        for kind in ("scenery", "hyper"):
            days = self.test_days_override(kind)
            if days is not None:
                result[f"{kind}_days"] = days
        return result

    def history_page(self, page, query="", *, include_week=False):
        if type(page) is not int or page < 1:
            raise ValueError("올바른 학습 기록 페이지를 선택하세요.")
        if not isinstance(query, str) or len(query) > 160:
            raise ValueError("검색어를 확인하세요.")
        self.tick()
        db = self.store().db
        grouped = """
            SELECT f.day, COALESCE(a.title, '') AS title, SUM(f.seconds) AS seconds
            FROM focus_sessions f LEFT JOIN focus_activities a ON a.id = f.id
            WHERE f.seconds > 0
            GROUP BY f.day, COALESCE(a.title, '')
        """
        ordered = grouped + " ORDER BY day DESC, seconds DESC, title"
        size = 20
        if query.strip():
            # SQLite lower() is ASCII-only. Match after aggregation in one pass,
            # keeping only the requested and last pages, even for long histories.
            matches = _history_match(query)
            count = seconds = 0
            rows = last = []
            for row in db.execute(ordered):
                if not matches(row["day"], row["title"]):
                    continue
                if count % size == 0:
                    last = []
                    if count // size + 1 == page:
                        rows = last
                last.append(row)
                count += 1
                seconds += row["seconds"]
            rows = rows or last
        else:
            count, seconds = db.execute(
                f"SELECT COUNT(*), COALESCE(SUM(seconds), 0) FROM ({grouped})"
            ).fetchone()
            offset = min(page - 1, max(0, (count - 1) // size)) * size
            rows = db.execute(ordered + " LIMIT ? OFFSET ?", (size, offset))
        pages = max(1, (count + size - 1) // size)
        result = {"page": min(page, pages), "pages": pages, "rows": [dict(row) for row in rows],
                  "count": count, "totalSeconds": seconds}
        if include_week:
            # Use the same clock tick as the list, independent of the search and page.
            today = datetime.now(KST).date()
            monday = today - timedelta(days=today.weekday())
            week_seconds = db.execute(
                "SELECT COALESCE(SUM(seconds), 0) FROM focus_sessions WHERE seconds > 0 AND day BETWEEN ? AND ?",
                (monday.isoformat(), (monday + timedelta(days=6)).isoformat()),
            ).fetchone()[0]
            result["currentWeek"] = {"start": monday.isoformat(), "seconds": week_seconds}
        return result

    def test_days_override(self, kind):
        raw = self.store().get_meta(f"focus_test_{kind}_days")
        return int(raw) if raw.isascii() and raw.isdecimal() and len(raw) <= 3 else None

    def test_oath_hours(self):
        raw = self.store().get_meta("focus_test_oath_hours")
        if raw.isascii() and raw.isdecimal() and len(raw) <= 4:
            return min(int(raw), OATH_TIERS[-1])
        return None

    def set_test_oath_hours(self, hours):
        limit = OATH_TIERS[-1]
        if hours is not None and (type(hours) is not int or not 0 <= hours <= limit):
            raise ValueError(f"Enter a whole number between 0 and {limit:,}.")
        self.store().set_meta("focus_test_oath_hours", "" if hours is None else str(hours))

    def set_test_days(self, kind, days):
        limits = {"scenery": 365, "hyper": 300}
        if not isinstance(kind, str) or kind not in limits:
            raise ValueError("Unknown unlock category.")
        if days is not None and (type(days) is not int or not 0 <= days <= limits[kind]):
            raise ValueError(f"Enter a whole number between 0 and {limits[kind]}.")
        self.store().set_meta(f"focus_test_{kind}_days", "" if days is None else str(days))

    def subjects(self):
        return read_subjects(self.store())

    def add_subject(self, name):
        return self._add_activity_name(name, "focus_subjects", "과목")

    def tasks(self):
        return read_activity_names(self.store(), "focus_tasks")

    def add_task(self, name):
        return self._add_activity_name(name, "focus_tasks", "과제")

    def _add_activity_name(self, name, key, label):
        if not isinstance(name, str) or not name.strip() or len(name) > 80 or not name.isprintable():
            raise ValueError(f"{label} 이름을 확인하세요.")
        name = name.strip()
        store = self.store()
        names = read_activity_names(store, key)
        existing = next((value for value in names if value.casefold() == name.casefold()), None)
        if existing:
            return names, existing
        if len(names) >= 50:
            topic = "과목은" if key == "focus_subjects" else "과제는"
            raise ValueError(f"직접 추가한 {topic} 최대 50개입니다.")
        names.append(name)
        store.set_meta(key, json.dumps(names, ensure_ascii=False))
        return names, name

    def tier_override(self):
        configured = self.store().get_meta("focus_admin_tier")
        return int(configured) if configured in {str(i) for i in range(len(FRUIT_TIERS))} else None

    def set_tier_override(self, level):
        if level is not None and (type(level) is not int or not 0 <= level < len(FRUIT_TIERS)):
            raise ValueError("Invalid growth level.")
        anchor = ""
        if level is not None:
            reward = self.rewards()
            anchor = str(round((reward["growth"] + reward["growth_penalty"]) * 100))
        store = self.store()
        with store.db:
            store.set_meta("focus_admin_pet", "", _commit=False)
            store.set_meta("focus_admin_tier", "" if level is None else str(level), _commit=False)
            store.set_meta("focus_admin_tier_anchor", anchor, _commit=False)
            store.set_meta("focus_master_growth", "", _commit=False)
        return self.rewards()

    def growth_preview(self):
        try:
            values = json.loads(self.store().get_meta("focus_master_growth", "null"))
            if (
                isinstance(values, list) and len(values) == 3
                and all(type(value) is int for value in values[:2])
                and all(0 <= value <= 2**53 for value in values[:2])
                and (values[2] is None or type(values[2]) is int and 0 <= values[2] < len(FRUIT_TIERS))
            ):
                return values
        except (TypeError, ValueError):
            pass
        return None

    def set_growth_preview(self, action, value):
        store = self.store()
        if value is None:
            with store.db:
                store.set_meta("focus_admin_pet", "", _commit=False)
                store.set_meta("focus_master_growth", "", _commit=False)
            return
        limit = 100 if action == "growth-rate" else 1_000_000
        if type(value) not in (int, float) or not 0 <= value <= limit:
            raise ValueError(f"0부터 {limit:,} 사이의 수치를 입력하세요.")
        state = self.rewards()
        anchor = round(state["growth"] * 100)
        tier = None
        if action == "growth-rate":
            if state["next"] is None:
                raise ValueError("최종 단계에는 다음 성장률이 없습니다.")
            tier = state["tier"]
            target = state["current"] * 100 + round((state["next"] - state["current"]) * value)
        else:
            target = round(value * 100)
        with store.db:
            store.set_meta("focus_admin_pet", "", _commit=False)
            store.set_meta("focus_master_growth", json.dumps([anchor, target, tier]), _commit=False)

    def adjust_test_points(self, operation, amount):
        if operation not in ("add", "remove", "set"):
            raise ValueError("Select a point operation.")
        if type(amount) is not int or not (0 if operation == "set" else 1) <= amount <= 1_000_000:
            raise ValueError("Enter a valid whole point amount.")

        rewards = self.rewards()
        store = self.store()
        paid = store.db.execute("SELECT COALESCE(SUM(paid), 0) FROM focus_feeding").fetchone()[0]
        balance = rewards["paidBalance"]
        if operation == "remove" and amount > balance:
            raise ValueError("The amount exceeds the spendable balance.")
        if operation == "add":
            balance += amount
        elif operation == "remove":
            balance -= amount
        else:
            balance = amount
        if balance > 1_000_000:
            raise ValueError("Spendable points cannot exceed 1,000,000.")
        goal = self.goal_record()
        spent = goal["spent"] if goal else 0
        store.set_meta("focus_test_point_adjustment", str(balance - rewards["points"] + paid + spent))
        return self.rewards()


    def _level_controls(self):
        override = self.tier_override()
        anchor = self.store().get_meta("focus_admin_tier_anchor")
        preview = self.growth_preview()
        # An unanchored legacy override can change the display, not unlock forms.
        testing = preview is not None or (override is not None and bool(anchor))
        return override, anchor, preview, testing

    def rewards(self, *, today=None):
        self.tick()
        store = self.store()
        focus_days = self.focus_days()
        points = growth_hundredths = streak = total_seconds = 0
        previous = None
        for row in focus_days:
            total_seconds += row["seconds"]
            if row["seconds"] < 600:
                continue
            day = date.fromisoformat(row["day"])
            streak = streak + 1 if previous and day - previous == timedelta(days=1) else 1
            previous = day
            units = row["seconds"] // 600
            points += units
            sustained_bonus = 25 if units >= 3 else 0
            streak_bonus = min(50, (streak - 1) * 5)
            growth_hundredths += units * (100 + sustained_bonus + streak_bonus)
        review_days = store.focus_summary("""
            SELECT COUNT(*) FROM (
              SELECT f.day FROM focus_sessions f JOIN focus_activities a ON a.id=f.id
              WHERE a.review=1 GROUP BY f.day HAVING SUM(f.seconds) >= 600
            )
        """)[0][0]
        today = today or datetime.now(KST).date()
        if previous is None or not 0 <= (today - previous).days <= 1:
            streak = 0
        day = today.isoformat()
        used = store.db.execute("SELECT free_used FROM focus_feeding WHERE day=?", (day,)).fetchone()
        fed, paid = store.db.execute("SELECT COALESCE(SUM(free_used + paid),0), COALESCE(SUM(paid),0) FROM focus_feeding").fetchone()
        pets = store.db.execute("SELECT count FROM focus_petting WHERE day=?", (day,)).fetchone()
        free = 0 if used else 1
        units = total_seconds // 600
        # Seed the migration markers together. A caller's transaction must
        # remain open (including when a calculation or a later write fails).
        with nullcontext() if store.db.in_transaction else store.db:
            baseline = growth_baseline(store.get_meta("focus_growth_baseline"))
            if baseline is None:
                baseline = [units, points, growth_hundredths]
                store.set_meta("focus_growth_baseline", json.dumps(baseline), _commit=False)
            initial_units, initial_points, initial_growth = baseline
            from .assistant_home import chest_points
            points = initial_points + max(0, units - initial_units) + chest_points(store)
            growth_hundredths = initial_growth + max(0, cumulative_focus_growth(units) - cumulative_focus_growth(initial_units))
            growth_hundredths += fed * FEED_GROWTH + self.care_growth()
            # Capture the existing level once. Only a committed meal can advance it.
            recorded = store.get_meta("focus_stage")
            if recorded in {str(i) for i in range(len(FRUIT_TIERS))}:
                earned_tier = int(recorded)
            else:
                earned_tier = max(i for i, threshold in enumerate(FRUIT_TIERS[:CALIX_STAGE + 1]) if growth_hundredths >= threshold * 100)
                store.set_meta("focus_stage", str(earned_tier), _commit=False)
            anchor = parse_practice_anchor(store.get_meta(PRACTICE_KEY))
            if anchor is None:
                initial_seconds = next((row["seconds"] for row in focus_days if row["day"] == day), 0)
                anchor = (today, initial_seconds)
                save_practice_anchor(store, *anchor, commit=False)
            practice = practice_progress(focus_days, anchor, today)
            home_bonus = self.saved_growth(ROOM_BONUS_KEY)
            growth_hundredths += practice["earned"] * 100 + home_bonus
            carry = tier_credit(store, growth_hundredths, recorded, commit=False)
            home = read_home(store)
            room = growth_from_store(store, home)
            room_percent = room["percent"]
            if earned_tier >= CALIX_STAGE and not store.get_meta("focus_oath_baseline_seconds"):
                focus_seconds = store.db.execute("SELECT COALESCE(SUM(seconds), 0) FROM focus_sessions").fetchone()[0]
                store.set_meta("focus_oath_baseline_seconds", str(focus_seconds), _commit=False)
        override, anchor, preview, testing = self._level_controls()
        tier = earned_tier
        if override is not None:
            tier = override if anchor else max(override, earned_tier)
        stress = self.cheek_stress(day) if earned_tier == 0 and store.get_meta("focus_grape") != "1" else 0
        penalty = min(growth_hundredths, CHEEK_GROWTH_PENALTY) if stress >= CHEEK_STRESS_LIMIT else 0
        adjustment = store.get_meta("focus_test_point_adjustment")
        digits = adjustment.removeprefix("-")
        offset = int(adjustment) if digits.isascii() and digits.isdecimal() and len(digits) <= 18 else 0
        goal = self.goal_record()
        paid_balance = max(0, points - paid + offset - (goal["spent"] if goal else 0))
        display = growth_hundredths - penalty + (carry if override is None else 0)
        if override is not None and anchor.isascii() and anchor.isdecimal() and int(anchor) < FRUIT_TIERS[tier] * 100:
            display = FRUIT_TIERS[tier] * 100 + max(0, display - int(anchor))
        if preview is not None:
            anchor, score, preview_tier = preview
            display = max(0, score + growth_hundredths - penalty - anchor)
            tier = preview_tier if preview_tier is not None else max(
                index for index, threshold in enumerate(FRUIT_TIERS) if display >= threshold * 100
            )
        growth = (growth_hundredths - penalty) / 100
        grape = store.get_meta("focus_grape") == "1"
        # The active preview is the ceiling in both directions. Leave the
        # profile's real unlocks and pinned form intact when hiding a higher one.
        appearance_tier = tier if testing else earned_tier
        appearance = pet_preference(
            store.get_meta("focus_pet_appearance"), store.get_meta("focus_pet_pin"), earned_tier, grape
        ) or None
        if testing:
            trial = store.get_meta("focus_admin_pet")
            if trial:
                appearance = None if trial == "auto" else trial
            if appearance is not None and appearance not in self.pet_appearances(appearance_tier, grape):
                appearance = None
        return dict(appearanceTier=appearance_tier, stageGrowth=display / 100, points=points, growth=growth, balance=free + paid_balance,
                    growthMax=FRUIT_TIERS[-1], tierCredit=carry / 100,
                    practice=practice, roomGrowthPercent=room_percent, roomStarPercent=room["starBonus"],
                    roomGrowthEarned=home_bonus / 100,
                    foodGrowth=(FEED_GROWTH + _care_bonus(FEED_GROWTH, room_percent)) / 100,
                    spaceTitle=({"name": "귀환자", "chapter": 6} if home["route_done"] == len(FINAL_ROUTE_STAGES) else
                                {"name": "첫 빛을 본 자", "chapter": 5} if home["world_end"]
                                else earned_space_title(earned_tier + 1, growth)),
                    paidBalance=paid_balance,
                    stress=stress, stress_limit=CHEEK_STRESS_LIMIT, growth_penalty=penalty / 100,
                    watered_today=store.get_meta("focus_watered_day") == day,
                    free=free, pets_limit=PET_DAILY_LIMIT, pets_left=PET_DAILY_LIMIT - (pets[0] if pets else 0), streak=streak, tier=tier, earnedTier=earned_tier, fed=fed, grape=grape, appearance=appearance,
                    fire=review_days >= 3, reviewDays=review_days,
                    current=FRUIT_TIERS[tier],
                    next=FRUIT_TIERS[tier + 1] if tier + 1 < len(FRUIT_TIERS) else None)

    @staticmethod
    def pet_appearances(earned_tier, grape):
        forms = {str(tier) for tier in range(earned_tier + 1)}
        if grape:
            forms.add("grape")
        return forms

    def set_pet_appearance(self, appearance):
        reward = self.rewards()
        if appearance is not None and (not isinstance(appearance, str) or appearance not in
                                       self.pet_appearances(reward["appearanceTier"], reward["grape"])):
            raise ValueError("해금한 펫을 선택하세요.")
        store = self.store()
        _, _, _, testing = self._level_controls()
        with store.db:
            # "auto" overrides a real pin for the preview only. An empty value
            # means the developer hasn't chosen an appearance for this preview.
            store.set_meta("focus_admin_pet", (appearance or "auto") if testing else "", _commit=False)
            if not testing:
                save_pet_preference(store, appearance or "", reward["earnedTier"])
        return {**reward, "appearance": appearance}

    def cheek_stress(self, day):
        saved_day, _, count = self.store().get_meta("focus_cheek_stress").partition(":")
        return int(count) if saved_day == day and count.isascii() and count.isdigit() and len(count) == 1 else 0

    def care_growth(self):
        return self.saved_growth("focus_care_growth")

    def saved_growth(self, key):
        raw = self.store().get_meta(key)
        return int(raw) if raw.isascii() and raw.isdecimal() and len(raw) <= 18 else 0

    def add_room_growth(self, bonus):
        if bonus:
            self.store().set_meta(ROOM_BONUS_KEY, str(self.saved_growth(ROOM_BONUS_KEY) + bonus), _commit=False)

    def stretch_cheek(self):
        day = datetime.now(KST).date().isoformat()
        reward = self.rewards()
        if reward["tier"] == 0 and not reward["grape"] and reward["stress"] < CHEEK_STRESS_LIMIT:
            self.store().set_meta("focus_cheek_stress", f"{day}:{reward['stress'] + 1}")
            return self.rewards()
        return reward

    def water(self):
        reward = self.rewards()
        if reward["watered_today"]:
            return reward
        store = self.store()
        day = datetime.now(KST).date().isoformat()
        with store.db:
            if store.get_meta("focus_watered_day") != day:
                store.set_meta("focus_watered_day", day, _commit=False)
                store.set_meta("focus_cheek_stress", f"{day}:{max(0, reward['stress'] - 2)}", _commit=False)
                store.set_meta("focus_care_growth", str(self.care_growth() + WATER_GROWTH), _commit=False)
                self.add_room_growth(_care_bonus(WATER_GROWTH, reward["roomGrowthPercent"]))
        return self.rewards()

    def pet(self):
        if not self.store().get_meta("focus_stage"):
            self.rewards()
        day = datetime.now(KST).date().isoformat()
        store = self.store()
        with store.db:
            result = store.db.execute("""
                INSERT INTO focus_petting VALUES(?,1) ON CONFLICT(day) DO UPDATE SET
                count=focus_petting.count + 1 WHERE focus_petting.count < ?
            """, (day, PET_DAILY_LIMIT))
            if not result.rowcount:
                raise ValueError("오늘 쓰다듬기 횟수 소진")
            store.set_meta("focus_care_growth", str(self.care_growth() + PET_GROWTH), _commit=False)
            self.add_room_growth(_care_bonus(PET_GROWTH, growth_from_store(store)["percent"]))
        return self.rewards()

    def feed(self, count=1):
        if type(count) is not int or count < 1:
            raise ValueError("먹이 수량을 확인하세요.")
        today = datetime.now(KST).date()
        state = self.rewards(today=today)
        if state["balance"] < 1:
            raise ValueError("먹이를 주려면 1P가 필요합니다.")
        if count > state["balance"]:
            raise ValueError("먹이를 줄 포인트가 부족합니다.")
        free = min(count, state["free"])
        grape = state["grape"]
        raw_growth = round((state["growth"] + state["growth_penalty"]) * 100)
        room_bonus = _care_bonus(FEED_GROWTH, state["roomGrowthPercent"])
        growth_per_food = FEED_GROWTH + room_bonus
        if not grape and state["earnedTier"] == 0:
            until_next_tier = max(0, (FRUIT_TIERS[1] * 100 - raw_growth + growth_per_food - 1) // growth_per_food)
            grape = any(randbelow(100) == 0 for _ in range(min(count, until_next_tier)))
        store = self.store()
        with store.db:
            store.db.execute("""
                INSERT INTO focus_feeding VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET
                free_used=free_used + excluded.free_used, paid=paid + excluded.paid
            """, (today.isoformat(), free, count - free))
            self.add_room_growth(count * room_bonus)
            score = raw_growth + round(state["tierCredit"] * 100) + count * growth_per_food
            unlocked = max(i for i, threshold in enumerate(FRUIT_TIERS) if score >= threshold * 100)
            if state["earnedTier"] < CALIX_STAGE:
                unlocked = min(CALIX_STAGE, unlocked)
            unlocked = max(state["earnedTier"], unlocked)
            store.set_meta("focus_stage", str(unlocked), _commit=False)
            # Equipping the current fruit is not a request to pin it forever.
            # An older form deliberately selected after unlocking it stays equipped.
            if unlocked > state["earnedTier"]:
                choice = store.get_meta("focus_pet_appearance")
                if not choice or choice != store.get_meta("focus_pet_pin"):
                    save_pet_preference(store, "", unlocked)
                store.set_meta("focus_admin_pet", "", _commit=False)
            override = self.tier_override()
            if override is not None and unlocked > override:
                store.set_meta("focus_admin_tier", "", _commit=False)
                store.set_meta("focus_admin_tier_anchor", "", _commit=False)
            if grape:
                store.set_meta("focus_grape", "1", _commit=False)
            if unlocked > state["earnedTier"]:
                from .graduation_album import capture

                capture(store, today.isoformat(), "harvest")
        return self.rewards()

    def close(self):
        self.tick()
        self.drops.finish(self.store())
        self.running = self.napping = False
        self.resume_focus_after_nap = False
