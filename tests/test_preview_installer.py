"""Regression tests for the isolated Aurora 2.0 installer, using temporary files only."""

import hashlib
import importlib.util
from pathlib import Path
import re

import pytest

ROOT = Path(__file__).resolve().parents[1]
PREVIEW = ROOT / "tools/aurora-installer/preview"
SPEC = importlib.util.spec_from_file_location("preview_package", PREVIEW / "build.py")
build = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(build)
NSIS = (PREVIEW / "setup.nsi").read_text(encoding="utf-8-sig")


def make_build(tmp_path):
    app = tmp_path / "test"
    rows = []
    for rel in sorted(build.REQUIRED | {"_internal/pkg/native.dll", "_internal/fonts/sample.otf"}):
        payload = rel.encode()
        dest = app / rel
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_bytes(payload)
        rows.append(f"{hashlib.sha256(payload).hexdigest()}  test/{rel}\n")
    manifest = tmp_path / "SHA256SUMS.txt"
    manifest.write_text("".join(rows), encoding="utf-8")
    return app, manifest


def test_agpl_text_and_old_copyright_are_both_required(tmp_path):
    version = "2.0.2"
    build.check_notices(ROOT, version)
    source = build.source_link(version)
    document = build.setup_html(version)
    assert source in document and "{{" not in document
    assert "GNU AFFERO GENERAL PUBLIC LICENSE" in document
    assert "Copyright (c) 2026 Lutté Laurent" in document
    with pytest.raises(ValueError, match="source link"):
        build.check_notices(ROOT, "2.0.0-beta.9999")
    with pytest.raises(ValueError, match="source version"):
        build.setup_html("../bad")
    for rel in build.NOTICES.values():
        target = tmp_path / rel
        target.parent.mkdir(exist_ok=True, parents=True)
        target.write_bytes((ROOT / rel).read_bytes())
    build.check_notices(tmp_path, version)
    for rel in build.NOTICES.values():
        target = tmp_path / rel
        target.write_bytes((ROOT / "LICENSES/MIT.txt").read_bytes() if rel == "LICENSE" else b"")
        with pytest.raises(ValueError, match="Incorrect license"):
            build.check_notices(tmp_path, version)
        target.write_bytes((ROOT / rel).read_bytes())


def test_stable_2_requires_its_own_identity_and_rejects_beta():
    valid = {"productName": build.APP, "identifier": build.IDENTIFIER, "version": "2.0.0"}
    build.check_configuration(valid)
    for key, value in [("productName", "Calix"), ("identifier", "io.github.luttechan.calix"),
                       ("version", "1.10.7"), ("version", "2.0.0-beta.6"), ("version", "2.0.0-rc.1")]:
        with pytest.raises(ValueError):
            build.check_configuration({**valid, key: value})


@pytest.mark.parametrize("case", ["extra", "changed", "missing", "duplicate", "extra-root-file"])
def test_refuse_drift_and_private_files(tmp_path, case):
    app, manifest = make_build(tmp_path)
    assert len(build.check_files(app, manifest)) == len(build.REQUIRED) + 2
    if case == "missing":
        (app / "Calix.exe").unlink()
    elif case == "changed":
        (app / "_internal/pkg/native.dll").write_bytes(b"other")
    elif case == "duplicate":
        manifest.write_bytes(manifest.read_bytes() * 2)
    else:
        path = app / "personal.db"
        path.write_bytes(b"")
        if case == "extra-root-file":
            with manifest.open("a", encoding="utf-8") as out:
                out.write(f"{build.digest(path)}  test/personal.db\n")
    with pytest.raises(ValueError):
        build.check_files(app, manifest)


def test_progress_after_success_and_explicit_cleanup(tmp_path):
    app, manifest = make_build(tmp_path)
    names = build.check_files(app, manifest)
    lists = build.file_list(names, app)
    assert len([s for s in lists["copy"] if s.startswith("File ")]) == len(names)
    assert len([s for s in lists["clean"] if s.startswith("Delete ")]) == len(names) + 3
    marks = [int(re.search(r"copy:(\d+)", s)[1]) for s in lists["copy"] if "copy:" in s]
    assert marks == sorted(set(marks)) and marks[-1] == 100
    for i, line in enumerate(lists["copy"]):
        if "copy:" in line:
            assert lists["copy"][i - 1] == "IfErrors abandon"
    assert lists["clean"][-1] == 'RMDir "$R9"'
    assert not any("*" in line or "/r " in line.lower() for line in lists["clean"])
    assert any(r'$_' not in line and '_internal\\pkg"' in line for line in lists["check"])


def test_light_setup_can_repair_full_setup_without_including_optional_zip(tmp_path):
    app, manifest = make_build(tmp_path)
    names = build.check_files(app, manifest)
    names.remove("calix-orchard.zip")
    parts = build.file_list(names, app)
    assert not any("calix-orchard.zip" in entry for entry in parts["copy"])
    assert any('"calix-orchard.zip"' in entry for entry in parts["known"])
    assert parts["clean"].count(r'Delete "$R9\calix-orchard.zip"') == 1
    for item in ("Calix-Interpreter.exe", "Calix-Memoria.exe", "memoria-core.exe", "Anki-LICENSE.txt"):
        assert any(item in entry for entry in parts["copy"])
    assert '!insertmacro Phase "copy:100"' in parts["copy"]
    assert not any("*" in entry or "/r " in entry.lower() for entry in parts["clean"])


def test_preview_version_matches_every_shipped_process():
    import json
    import tomllib
    from learning_calendar import __version__

    root = PREVIEW.parents[2]
    meta = json.loads((root / "desktop/preview.local.json").read_text(encoding="utf-8"))
    desktop = json.loads((root / "desktop/src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
    build.check_configuration(meta)
    build.check_configuration(desktop)
    assert not desktop["bundle"]["active"]
    for path in ("desktop/src-tauri", "tools/aurora-installer", "tools/calix-interpreter", "tools/calix-memoria"):
        manifest = tomllib.loads((root / path / "Cargo.toml").read_text(encoding="utf-8"))
        assert manifest["package"]["version"] == __version__
    web = json.loads((root / "desktop/package.json").read_text(encoding="utf-8"))
    assert meta["version"] == desktop["version"] == web["version"] == __version__


def test_removal_never_targets_a_user_profile_or_legacy_installation():
    assert r'!define DEST "$LOCALAPPDATA\Programs\$' in NSIS
    assert "RequestExecutionLevel user" in NSIS
    assert NSIS.count("!insertmacro VerifyInstallation") == 2
    assert r'!include "known.nsh"' in NSIS
    assert r'!include "check.nsh"' in NSIS
    assert r'!insertmacro CheckBusy "Calix-Interpreter.exe"' in NSIS
    assert r'!insertmacro CheckBusy "Calix.exe"' in NSIS
    assert r'!insertmacro CheckBusy "Calix-Memoria.exe"' in NSIS
    assert r'!insertmacro CheckBusy "_internal\memoria\memoria-core.exe"' in NSIS
    assert r"Calix-2-Local" not in NSIS
    assert "LutteLaurent" not in NSIS
    assert not re.search(r"(?im)^\s*(?:RMDir\s+/r|Delete\s+.*\*|(?:DeleteReg|WriteReg)\w+\s+HKLM)", NSIS)
    assert "SetOverwrite try" not in NSIS and "taskkill" not in NSIS.lower()
    assert NSIS.index('!include "copy.nsh"') < NSIS.index("WriteUninstaller")
    assert "Function un.onInit" in NSIS and ' /UNINSTALL' in NSIS


def test_only_uninstall_deregisters_our_interpreter_and_rollback_restores_shell_digest():
    install, uninstall = NSIS.split('Section "Uninstall"', 1)
    assert "!insertmacro ForgetInterpreter" not in install
    assert '!insertmacro ForgetInterpreter' in uninstall
    assert uninstall.index('!insertmacro Fail 13') < uninstall.index('!insertmacro ForgetInterpreter')
    assert 'HandoffSHA256' in install and 'OldHandoffSHA' in install.split("rollback:")[1]
    assert '!insertmacro ForgetReader "md" "MD"' in install
    assert 'UserChoice' not in NSIS
