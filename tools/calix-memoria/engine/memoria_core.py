"""One private, serial JSON stream per desktop instance. All paths are
provided by the native file picker or by the profile manager."""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys

from library import Library
from profiles import Libraries, Problem
from anki.errors import DBError, NotFoundError


def local():
    bases = [Path(os.environ["APPDATA"]) / "Anki2"]
    if os.environ.get("ANKI_BASE") and Path(os.environ["ANKI_BASE"]).is_absolute():
        bases.append(Path(os.environ["ANKI_BASE"]))
    return Library(Libraries(Path(os.environ["LOCALAPPDATA"]) / "Lutein Studio" / "Calix Memoria", bases))


def process(lib, line):
    try:
        req = json.loads(line)
        args = req["args"]
        if not isinstance(args, dict):
            raise ValueError()
        selected = Path(req["selected"]) if req.get("selected") else None
        payload = lib.execute(req["action"], args, selected)
        return dict(ok=True, result=payload)
    except Problem as e:
        return dict(ok=False, error=str(e), code=e.code)
    except NotFoundError:
        return dict(ok=False, error="카드를 찾을 수 없습니다. 목록을 새로 고치세요.", code="missing")
    except DBError:
        return dict(ok=False, error="저장할 수 없습니다. 다른 창에서 서재를 사용 중인지 확인하세요.", code="db")
    except OSError:
        return dict(ok=False, error="파일을 열 수 없습니다. 저장 공간과 접근 권한을 확인하세요.", code="file")
    except Exception as e:
        # Never send a stack trace, a note body or SQL to a shared log.
        return dict(ok=False, code="engine", error="처리하지 못했습니다. 다시 시도해 주세요.", kind=type(e).__name__)


def main():
    out = sys.stdout.buffer
    sys.stdout = sys.stderr
    lib = local()
    try:
        for line in sys.stdin.buffer:
            result = process(lib,line)
            out.write(json.dumps(result, ensure_ascii=False, separators=(",",":")).encode()+b"\n")
            out.flush()
    finally:
        lib.close()


if __name__ == "__main__":
    main()
