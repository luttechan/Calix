"""PDF positions exchanged only as part of a user-approved Vesper transfer."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
from time import monotonic, sleep
from uuid import uuid4


MAX_BOOKS = 2048
CAPS = {
    "pageIndex": (0, 19_999),
    "offset": (0, 1_000_000),
    "updatedAt": (1, 32_503_680_000_000),
    "aurora": (0, 1_000_000_000),
    "vesper": (0, 1_000_000_000),
}
FORMAT = "PDF 진도 형식을 확인하세요."
FILE = "reading-v1.json"


def validate(records):
    """Allowlist all fields. Never forward a file path, title, quote or bookmark."""
    if not isinstance(records, dict) or len(records) > MAX_BOOKS:
        raise ValueError(FORMAT)
    for digest, rows in records.items():
        if not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest):
            raise ValueError(FORMAT)
        if not isinstance(rows, list) or not 1 <= len(rows) <= 2:
            raise ValueError(FORMAT)
        for row in rows:
            if not isinstance(row, dict) or row.keys() != CAPS.keys():
                raise ValueError(FORMAT)
            if any(type(row[k]) is not int or not (lo <= row[k] <= hi)
                   for k, (lo, hi) in CAPS.items()):
                raise ValueError(FORMAT)
            if not (row["aurora"] or row["vesper"]):
                raise ValueError(FORMAT)
    return records


def dominates(new, old):
    return (new["aurora"] >= old["aurora"] and new["vesper"] >= old["vesper"]
            and (new["aurora"] > old["aurora"] or new["vesper"] > old["vesper"]))


def merge_rows(points):
    result = {}
    for row in points:
        if any(dominates(other, row) for other in points):
            continue
        key = (row["pageIndex"], row["offset"])
        current = result.setdefault(key, row.copy())
        for k in ("aurora", "vesper", "updatedAt"):
            current[k] = max(current[k], row[k])
    if len(result) > 2:
        raise ValueError("두 기기의 진도를 선택한 뒤 다시 연동하세요.")
    return sorted(result.values(), key=lambda x: (-x["aurora"], x["vesper"], x["pageIndex"], x["offset"]))


@contextmanager
def _lock(directory):
    # Same first byte as recent::lock in the native reader.
    directory.mkdir(parents=True, exist_ok=True)
    with (directory / ".lock").open("a+b") as lock:
        lock.seek(0)
        if os.name == "nt":
            import msvcrt

            until = monotonic() + 1.5
            while True:
                try:
                    msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                    break
                except OSError:
                    if monotonic() > until:
                        raise
                    sleep(.02)
        else:
            import fcntl

            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield


def reconcile_positions(directory: Path, incoming):
    validate(incoming)
    path = directory / FILE
    with _lock(directory):
        try:
            with path.open("rb") as f:
                raw = f.read(1_048_577)
            if len(raw) > 1_048_576:
                raise ValueError(FORMAT)
            local = validate(json.loads(raw))
        except FileNotFoundError:
            local = {}
        combined = {
            key: merge_rows(local.get(key, []) + incoming.get(key, []))
            for key in sorted(local.keys() | incoming.keys())
        }
        validate(combined)
        if combined != local:
            pending = directory / (uuid4().hex + ".tmp")
            try:
                with pending.open("x", encoding="utf-8") as f:
                    json.dump(combined, f, separators=(",", ":"))
                    f.flush()
                    os.fsync(f.fileno())
                os.replace(pending, path)
            finally:
                pending.unlink(missing_ok=True)
        return combined


def attach_positions(api, offer, snapshot, limit):
    if type(offer.get("readerVersion")) is not int or offer["readerVersion"] != 1:
        return
    directory = getattr(api, "reader_library", None)
    # A legacy build, failed profile, malformed file or oversized payload
    # should not disable the user's regular timetable or grade transfer.
    snapshot["readerVersion"] = 1
    snapshot["readerSkipped"] = True
    if directory is None:
        return
    try:
        progress = reconcile_positions(directory, offer.get("readerProgress", {}))
        size = len(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode())
        size += len(json.dumps(progress, separators=(",", ":")))
        if size + 48 > limit:
            return
    except (OSError, ValueError, RecursionError):
        return
    snapshot.update(readerProgress=progress, readerSkipped=False)
