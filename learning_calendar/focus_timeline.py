"""Clock positions for the planner. Credited time always comes from focus_sessions."""

DAY = 24 * 60 * 60


def record(db, ident, day, end, seconds, remainder_us=0):
    """Record newly credited whole seconds in the same transaction as the ledger."""
    if end.date().isoformat() != day:
        boundary_us = DAY * 1_000_000
    else:
        # The clock carries fractions between polls, pauses and even across
        # midnight. Subtract that carry before rounding the wall-clock position.
        wall = end.hour * 3600 + end.minute * 60 + end.second
        boundary_us = wall * 1_000_000 + end.microsecond - remainder_us
    stop = max(seconds, min(DAY, (boundary_us + 500_000) // 1_000_000))
    start = stop - seconds
    last = db.execute(
        "SELECT start_second,end_second FROM focus_intervals WHERE session_id=? "
        "ORDER BY start_second DESC LIMIT 1", (ident,),
    ).fetchone()
    if last:
        # Round a continuous run once, not every tick. Sub-millisecond clock
        # jitter on either side of a half-second must not create gaps. The
        # first second of a new day can also include a fraction of yesterday.
        expected = last[1] + seconds
        offset_us = boundary_us - expected * 1_000_000
        if expected <= DAY and (-510_000 <= offset_us <= 510_000
                                or (last[0] == 0 and -1_000_000 < offset_us < 0)):
            start, stop = last[1], expected
        # Coalesce contiguous polls. A clock correction must not duplicate
        # positions or turn an unobserved gap into time spent studying.
        if start <= last[1]:
            if stop > last[1]:
                db.execute("UPDATE focus_intervals SET end_second=? WHERE session_id=? AND start_second=?",
                           (stop, ident, last[0]))
            return
    db.execute("INSERT INTO focus_intervals VALUES(?,?,?)", (ident, start, stop))


def for_day(db, day):
    rows = db.execute("""
        SELECT i.start_second AS start, i.end_second AS end, COALESCE(a.title,'') AS title
        FROM focus_sessions f
        JOIN focus_intervals i ON i.session_id=f.id
        LEFT JOIN focus_activities a ON a.id=f.id
        WHERE f.day=? AND f.seconds>0 ORDER BY i.start_second,i.end_second,f.id
    """, (day,))
    return [dict(row) for row in rows]


def export_sessions(db):
    # Keep old untimed records byte-compatible. One query per table, not per session.
    rows = [dict(row) for row in db.execute("SELECT id,day,seconds FROM focus_sessions")]
    index = {row["id"]: row for row in rows}
    for ident, start, stop in db.execute(
        "SELECT session_id,start_second,end_second FROM focus_intervals ORDER BY session_id,start_second"
    ):
        index[ident].setdefault("spans", []).append([start, stop])
    return rows


def validate(row):
    if "spans" not in row:
        return
    spans = row["spans"]
    if not isinstance(spans, list) or len(spans) > row["seconds"]:
        raise ValueError("집중 시간대를 확인하세요.")
    prev = total = 0
    for span in spans:
        if (not isinstance(span, list) or len(span) != 2 or any(type(n) is not int for n in span)
                or not prev <= span[0] < span[1] <= DAY):
            raise ValueError("집중 시간대를 확인하세요.")
        prev = span[1]
        total += span[1] - span[0]
    if total > row["seconds"]:
        raise ValueError("집중 시간대를 확인하세요.")


def coverage(row):
    return sum(stop - start for start, stop in row.get("spans", ()))


def missing_positions(target, other):
    """The archive sync format predates deletion receipts and per-session times."""
    timed = {row["id"]: row for row in other["focus_sessions"] if row.get("spans")}
    return bool(timed) and any(
        row["id"] in timed and timed[row["id"]]["day"] == row["day"]
        and coverage(row) < coverage(timed[row["id"]])
        for row in target["focus_sessions"]
    )


def merge_session(pc, server, previous):
    # One session ID contributes once, even if an older client saved a
    # longer total without the optional time information.
    latest = max((server, pc), key=lambda row: row["seconds"])
    timed = max((row for row in (latest, pc, server, previous)
                 if row and row["day"] == latest["day"] and row["seconds"] <= latest["seconds"]),
                key=coverage)
    return dict(latest, spans=timed["spans"]) if timed.get("spans") else latest
