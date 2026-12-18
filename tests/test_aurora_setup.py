"""The Full and Light packages must ship the same window for install and remove."""

import json
from pathlib import Path
import re

import pytest


ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "desktop"
TEMPLATE = (DESKTOP / "installer/installer.nsi").read_text(encoding="utf-8-sig")
SHARED = "engine/calix-maintenance.exe"


@pytest.mark.parametrize("variant", ("tauri.conf.json", "orchard-full.conf.json"))
def test_windows_apps_opens_tauri_shell(variant):
    config = json.loads((DESKTOP / "src-tauri" / variant).read_text(encoding="utf-8"))
    assert config["bundle"]["resources"][SHARED] == "uninstall.exe"
    assert r'WriteUninstaller "$INSTDIR\calix-remove-core.exe"' in TEMPLATE
    assert r'"UninstallString" "$\"$INSTDIR\uninstall.exe$\""' in TEMPLATE
    assert r'"QuietUninstallString" "$\"$INSTDIR\calix-remove-core.exe$\" /S"' in TEMPLATE
    assert 'MUI_UNPAGE_' not in TEMPLATE


def test_remove_uses_temporary_shell_and_keeps_personal_data():
    init = TEMPLATE.partition("Function un.onInit")[2].partition("FunctionEnd")[0]
    assert "InstallLocation" in init
    assert all('CopyFiles /SILENT "$INSTDIR\\' + n + '" "$PLUGINSDIR"' in init
               for n in ("uninstall.exe", "calix-remove-core.exe"))
    assert r'"$PLUGINSDIR\uninstall.exe" /UNINSTALL' in init
    action = TEMPLATE.partition("Section Uninstall")[2].partition("SectionEnd")[0]
    assert r'Delete "$INSTDIR\calix-remove-core.exe"' in action
    assert "DeleteAppData" not in TEMPLATE
    assert not re.search(r'(?im)^\s*(?:RMDir|Delete)\b.*\$(?:LOCAL)?APPDATA', action)
    assert "CalixResetSelectedData" not in action
    assert r'Delete "$INSTDIR\$OldMainBinaryName"' not in TEMPLATE


def test_both_generations_support_silent_update():
    for worker in ("calix-remove-core.exe", "uninstall.exe"):
        assert f'"$4\\{worker}" /S /P /UPDATE _?=$4' in TEMPLATE
    assert "WebviewWindow" in (ROOT / "tools/aurora-installer/src/main.rs").read_text(encoding="utf-8")
