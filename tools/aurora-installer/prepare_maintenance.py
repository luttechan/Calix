"""Build the shared Tauri maintenance shell before bundling the desktop app."""

import os
from pathlib import Path
from shutil import copy2
import subprocess
import sys

INSTALLER = Path(__file__).resolve().parent
DESKTOP = INSTALLER.parents[1] / "desktop"
target = Path(os.environ.get("CARGO_TARGET_DIR", DESKTOP / ".build/setup-target")).resolve()
subprocess.run([sys.executable, "-B", str(INSTALLER / "prepare_assets.py")], check=True)
subprocess.run(["cargo", "build", "--release", "--locked", "--target-dir", str(target)],
               cwd=INSTALLER, check=True)
output = DESKTOP / "src-tauri/engine/calix-maintenance.exe"
output.parent.mkdir(parents=True, exist_ok=True)
copy2(target / "release/calix-aurora-setup.exe", output)
print("Calix maintenance shell ready")
subprocess.run([sys.executable, "-B", str(INSTALLER.parent / "calix-interpreter/prepare.py")],
               check=True)
