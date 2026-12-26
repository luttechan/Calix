"""Build the optional Windows launcher/installer from the same manifest as Aurora.

Run after the installer-mode desktop build. --isolated builds an integration-test
installer that writes only to desktop/.build/companion-qa/Programs.
"""
import argparse
from hashlib import file_digest
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BUILD = ROOT / "desktop/.build"
sys.path.insert(0, str(ROOT / "desktop/tools"))
from pack_companion import ASSET, VERSION, describe  # noqa: E402


def hash_file(target):
    with target.open("rb") as handle:
        return file_digest(handle, "sha256").hexdigest()


def commands(table, directory):
    additions, removals = ["!macro put_assets"], ["!macro drop_assets"]
    for name, stamp in sorted(table.items()):
        if name != "companion.json" and not ASSET.fullmatch(name):
            raise ValueError(name)
        item = directory / name
        if item.is_symlink() or stamp != describe(item):
            raise ValueError("Stale content: " + name)
        additions.append(f'  File "{item}"')
        removals.append(f'  Delete "$INSTDIR\\{name}"')
    return "\n".join(additions + ["!macroend"] + removals + ["!macroend", ""])


def build(isolated=False):
    script = os.environ.get("MAKENSIS") or shutil.which("makensis") or str(
        Path(os.environ["LOCALAPPDATA"]) / "tauri/NSIS/makensis.exe")
    if not Path(script).is_file():
        raise RuntimeError("NSIS 3 is required")
    index = json.loads((BUILD / "companion-index.json").read_text(encoding="ascii"))
    if "companion.json" not in index:
        raise ValueError("Build the desktop installer assets first")
    receipt = json.loads((BUILD / "companion/companion.json").read_text(encoding="ascii"))
    if receipt.get("version") != VERSION or receipt.get("product") != "Calix Companion":
        raise ValueError("Companion version mismatch. Rebuild the desktop assets first.")
    target = BUILD / ("companion-qa" if isolated else "packages")
    target.mkdir(parents=True, exist_ok=True)
    listing = target / "companion-content.nsh"
    listing.write_text(commands(index, BUILD / "companion"), encoding="utf-8-sig")
    launcher = target / "Calix Companion.exe"
    mark = ROOT / "asset/icons/companion.ico"

    def compile_nsis(name, **options):
        flags = [f"/D{k}={v}" for k, v in options.items()]
        subprocess.run([script, "/V2", "/INPUTCHARSET", "UTF8", f"/DMARK={mark}",
                        *flags, str(HERE / name)], cwd=HERE, check=True)

    compile_nsis("launcher.nsi", OUTPUT=launcher)
    package = target / f"Calix-Companion-{VERSION}-Setup-x64.exe"
    opts = {"ISOLATED": target / "Programs/Calix Companion"} if isolated else {}
    size = (sum(n for n, _ in index.values()) + launcher.stat().st_size) // 1024 + 1
    compile_nsis("setup.nsi", OUTPUT=package, LAUNCHER=launcher, SIZE=size, LIST=listing, **opts)
    print(package, package.stat().st_size, hash_file(package))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--isolated", action="store_true")
    build(p.parse_args().isolated)
