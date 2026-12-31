import json
from pathlib import Path


def test_local_photo_decode_is_allowed_without_broadening_other_policies():
    root = Path(__file__).resolve().parents[1]
    policy = json.loads(
        (root / "desktop/src-tauri/tauri.conf.json").read_text(encoding="utf-8")
    )["app"]["security"]["csp"]
    directives = {
        parts[0]: parts[1:]
        for line in policy.split(";")
        if (parts := line.strip().split())
    }
    assert "blob:" in directives["img-src"] and "data:" in directives["img-src"]
    assert directives["script-src"] == ["'self'"]
    # Detached orchard assets are fetched from the app's registered local protocol.
    assert directives["connect-src"] == [
        "'self'", "ipc:", "http://ipc.localhost", "http://orchard.localhost",
        "https://api.open-meteo.com/v1/forecast", "https://geocoding-api.open-meteo.com/v1/search",
    ]
    assert directives["object-src"] == directives["frame-src"] == ["'none'"]
    assert "*" not in directives["img-src"] and "https:" not in directives["img-src"]
