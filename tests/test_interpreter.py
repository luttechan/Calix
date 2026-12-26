"""Windows PDF handoff, installer association and Tauri reader packaging."""
import json
from pathlib import Path
import sys

import pytest

from learning_calendar import paper_library

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "desktop"
READER = ROOT / "tools/calix-interpreter"


def test_optional_registration_and_cleanup():
    setup = (DESKTOP / "installer" / "installer.nsi").read_text(encoding="utf-8")
    assert 'WriteRegStr SHCTX "Software\\Classes\\.pdf\\OpenWithProgids" "Calix.Interpreter.PDF" ""' in setup
    assert 'DeleteRegValue SHCTX "Software\\Classes\\.pdf\\OpenWithProgids" "Calix.Interpreter.PDF"' in setup
    for extension in ("epub", "txt", "docx", "md", "markdown"):
        assert f'!insertmacro CalixTextReader "{extension}" "{extension.upper()}"' in setup
        assert f'!insertmacro CalixRemoveTextReader "{extension}" "{extension.upper()}"' in setup
        assert f'"Software\\Classes\\.{extension}" ""' not in setup
        assert f'DeleteRegKey SHCTX "Software\\Classes\\.{extension}' not in setup
    assert "UserChoice" not in setup
    assert '"Software\\Classes\\.pdf" ""' not in setup
    assert 'DeleteRegKey SHCTX "Software\\Classes\\.pdf' not in setup
    assert 'Calix-Interpreter.exe$\\" $\\"%1$\\"' in setup
    assert '!insertmacro CalixCheckInterpreter "$INSTDIR"' in setup


@pytest.mark.parametrize("frozen", [True, False])
@pytest.mark.parametrize("page", [None, 1, 20000])
def test_handoff_to_dedicated_window(monkeypatch, tmp_path, frozen, page):
    launches = []
    monkeypatch.setattr(sys, "frozen", frozen, raising=False)
    monkeypatch.setattr(sys, "executable", str(tmp_path / "calix-engine.exe"))
    monkeypatch.setenv("CALIX_DEV_TOKEN", "test-placeholder")
    monkeypatch.setenv("_PYI_APPLICATION_HOME_DIR", "sidecar-only")
    monkeypatch.setattr(paper_library.subprocess, "Popen",
                        lambda args, **kw: launches.append((args, kw)))
    path = tmp_path / "연구 & 정리 (2).pdf"
    paper_library._interpreter(path, page)
    (args, opts), = launches
    folder = tmp_path if frozen else DESKTOP / "src-tauri/engine"
    expected = [str(folder / "Calix-Interpreter.exe")]
    if page is not None:
        expected.extend(["--page", str(page)])
    assert args == [*expected, str(path)]
    assert not opts.get("shell") and opts["close_fds"]
    assert "CALIX_DEV_TOKEN" not in opts["env"]
    assert "_PYI_APPLICATION_HOME_DIR" not in opts["env"]


def test_tauri_shell_separate_from_accounts():
    config = json.loads((READER / "tauri.conf.json").read_text(encoding="utf-8"))
    assert config["identifier"] == "io.github.luttechan.calix.interpreter"
    assert config["app"]["windows"][0]["dragDropEnabled"]
    policy = config["app"]["security"]["csp"]
    assert "object-src 'none'" in policy and "frame-src 'none'" in policy
    assert "https:" not in policy and "'unsafe-eval'" not in policy
    permissions = json.loads((READER / "capabilities/interpreter.json").read_text(encoding="utf-8"))
    assert all(p.startswith(("core:event:", "core:window:")) for p in permissions["permissions"])
    setup = json.loads((DESKTOP / "src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
    assert setup["bundle"]["resources"]["engine/Calix-Interpreter.exe"] == "Calix-Interpreter.exe"


def test_reader_asset_corruption_is_rejected(tmp_path, monkeypatch):
    from runpy import run_path
    package = tmp_path / "unexpected.tgz"
    package.write_bytes(b"corrupt")
    monkeypatch.setenv("CALIX_PDFJS_PACKAGE", str(package))
    with pytest.raises(ValueError, match="integrity"):
        run_path(str(READER / "prepare.py"))["get_package"]()


def test_reader_ui_has_no_remote_dependencies():
    import re
    import tomllib
    version = json.loads((DESKTOP / "package.json").read_text(encoding="utf-8"))["version"]
    cargo = tomllib.loads((READER / "Cargo.toml").read_text(encoding="utf-8"))
    assert cargo["package"]["version"] == version
    html = (READER / "web/index.html").read_text(encoding="utf-8")
    assert "http:" not in html and "https:" not in html
    for path in re.findall(r'(?:href|src)="[.]/([^"]+)"', html):
        if path != "calix.svg":
            assert (READER / "web" / path).is_file()
