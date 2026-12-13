"""Hand the official AnkiConnect add-on to Anki after a user installation request."""

import io
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import BadZipFile, ZipFile

CODE = "2055492159"
URL = f"https://ankiweb.net/shared/download/{CODE}?v=2.1"
MAX_SIZE = 2 * 1024 * 1024
INVALID = "AnkiConnect 설치 파일을 확인할 수 없습니다."


def validate_package(data):
    if not data or len(data) > MAX_SIZE:
        raise ValueError(INVALID)
    try:
        with ZipFile(io.BytesIO(data)) as package:
            entries = package.infolist()
            names = {f.filename for f in entries}
            if (len(names) != len(entries) or len(entries) > 256
                    or not {"manifest.json", "__init__.py"}.issubset(names)
                    or sum(f.file_size for f in entries) > 12 * 1024 * 1024
                    or package.getinfo("manifest.json").file_size > 32 * 1024
                    or any(n.startswith("/") or "\\" in n or ":" in n or ".." in n.split("/") for n in names)
                    or any((f.external_attr >> 16) & 0o170000 == 0o120000 for f in entries)
                    or package.testzip() is not None):
                raise ValueError(INVALID)
            manifest = json.loads(package.read("manifest.json"))
            if (not isinstance(manifest, dict) or manifest.get("package") != CODE
                    or manifest.get("name") not in ("AnkiConnect", "Anki-Connect")):
                raise ValueError(INVALID)
    except (BadZipFile, TypeError, ValueError, RuntimeError, RecursionError, OSError) as error:
        raise ValueError(INVALID) from error


def download_package():
    import requests

    try:
        with requests.get(URL, timeout=(6, 15), stream=True) as response:
            response.raise_for_status()
            for hop in [*response.history, response]:
                url = urlsplit(hop.url)
                if url.scheme != "https" or url.netloc != "ankiweb.net":
                    raise ValueError(INVALID)
            data = bytearray()
            for chunk in response.iter_content(65536):
                if len(data) + len(chunk) > MAX_SIZE:
                    raise ValueError(INVALID)
                data.extend(chunk)
    except requests.RequestException as error:
        raise ValueError("AnkiWeb에서 설치 파일을 받지 못했습니다.") from error
    validate_package(data)
    return bytes(data)


def handoff(data, folder):
    # Never write to addons21, edit the collection, or replace an existing file.
    # Windows dispatches this file type to Anki, which owns the install dialog.
    folder = Path(folder)
    if not folder.is_absolute() or not folder.is_dir():
        raise ValueError("다운로드 폴더를 확인하세요.")
    validate_package(data)
    for index in range(100):
        name = "AnkiConnect" + (f" ({index})" if index else "") + ".ankiaddon"
        path = folder / name
        try:
            with path.open("xb") as output:
                output.write(data)
        except FileExistsError:
            continue
        except OSError as error:
            raise ValueError("다운로드 폴더를 확인하세요.") from error
        try:
            os.startfile(str(path))
        except (OSError, AttributeError):
            return {"file": name, "opened": False}
        return {"file": name, "opened": True}
    raise ValueError("다운로드 폴더를 확인하세요.")
