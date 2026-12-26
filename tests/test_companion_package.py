import importlib.util
from pathlib import Path


def test_installer_manifest_keeps_webview_and_sidecar_in_sync(tmp_path):
    script = Path(__file__).resolve().parents[1] / "desktop/tools/pack_companion.py"
    spec = importlib.util.spec_from_file_location("companion_build", script)
    package = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(package)
    root = tmp_path / "desktop"
    staging = root / ".build"
    staging.mkdir(parents=True)
    engine = root / "src-tauri/engine/_internal"
    package.stage_index(root, b"first")
    assert (staging / "companion-index.json").read_bytes() == b"first"
    assert not engine.exists()
    engine.mkdir(parents=True)
    (engine / "companion-index.json").write_bytes(b"stale")
    package.stage_index(root, b"current")
    for location in (staging, engine):
        assert (location / "companion-index.json").read_bytes() == b"current"
        assert not (location / "companion-index.tmp").exists()
