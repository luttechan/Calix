"""Copy the Calix brand assets into the installer's WebView bundle."""
from pathlib import Path
from shutil import copy2

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "desktop/public/assets"
TARGET = Path(__file__).resolve().parent / "frontend/assets"
TARGET.mkdir(parents=True, exist_ok=True)

for source in ("icons/calix.svg", "fonts/PretendardJPVariable.woff2", "fonts/PretendardJP-OFL.txt"):
    copy2(APP / source, TARGET / Path(source).name)
