"""Reset only Calix-owned data after explicit confirmation in EngineAPI."""

from pathlib import Path
import logging
import re
import tempfile
import shutil


def reset_data(api):
    folder = api.folder.resolve()
    device = api.device_folder
    names = {
        "app-lock.json",
        "learning.db",
        "journals.db",
        "private-diary.db",
        "holidays.db",
        api.store.path.name,
        "settings.json",
        "canvas_session.dpapi",
        "calix-cloud.dpapi",
        "account-switch.dpapi",
        "account-key.dpapi",
    }
    owned = []
    for path in folder.iterdir():
        if path.name == "developer-recovery":
            if (
                path.is_symlink()
                or not path.is_dir()
                or path.resolve().parent != folder
            ):
                raise ValueError("Developer recovery directory is invalid.")
            for backup in path.iterdir():
                if (
                    backup.is_symlink()
                    or not backup.is_file()
                    or not re.fullmatch(
                        r"learning-[a-f0-9]{32}\.db(?:-(?:wal|shm|journal))?",
                        backup.name,
                    )
                ):
                    raise ValueError(
                        "Developer recovery directory contains unknown files."
                    )
            owned.append(path)
            continue
        base = re.sub(r"-(wal|shm|journal)$", "", path.name)
        if (
            base in names
            or re.fullmatch(r"learning-user-[0-9]+\.db", base)
            or re.fullmatch(r"recovery-[0-9-]+\.calix", path.name)
            or re.fullmatch(r"recovery-[0-9]{8}-[0-9]{6}-[0-9]{6}\.profile\.dpapi", path.name)
        ):
            if (
                path.is_symlink()
                or not path.is_file()
                or path.resolve().parent != folder
            ):
                raise ValueError("자료 경로를 확인하세요.")
            owned.append(path)
    staging = Path(tempfile.mkdtemp(prefix=".calix-reset-", dir=folder))
    moved = []
    api.close()
    try:
        for path in owned:
            if not path.exists():
                continue
            target = staging / path.name
            path.replace(target)
            moved.append((path, target))
    except OSError:
        for path, target in reversed(moved):
            target.replace(path)
        staging.rmdir()
        api.__init__(device)
        raise ValueError("자료를 사용하는 다른 창을 닫은 뒤 다시 초기화하세요.")
    try:
        api.__init__(device)
    except Exception:
        for path in folder.iterdir():
            if path.is_file() and (
                path.name in names
                or re.sub(r"-(wal|shm|journal)$", "", path.name) in names
            ):
                path.unlink()
        for path, target in reversed(moved):
            target.replace(path)
        staging.rmdir()
        api.__init__(device)
        raise
    assert staging.resolve().parent == folder and staging.name.startswith(
        ".calix-reset-"
    )
    try:
        shutil.rmtree(staging)
    except OSError:
        logging.error("Reset completed but retired data could not be removed")
        raise ValueError(
            "데이터베이스는 초기화됐지만 일부 자료가 남았습니다. 앱을 종료한 뒤 다시 확인하세요."
        )
