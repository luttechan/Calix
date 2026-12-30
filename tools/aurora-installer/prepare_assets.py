"""Stage the Calix wordmark and the glyphs used by the Korean setup UI."""
from pathlib import Path
from shutil import copy2

from fontTools import subset
from fontTools.ttLib import TTFont


HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / "asset"
TARGET = HERE / "frontend/assets"
TARGET.mkdir(parents=True, exist_ok=True)

for source in ("icons/calix.svg", "icons/aurora2.svg", "style/CalixWordmark.woff2", "style/OFL-WantedSans.txt",
               "style/Pretendard-OFL.txt"):
    copy2(ASSETS / source, TARGET / Path(source).name)

# The same Tauri program is embedded twice (setup and uninstall). Only ship
# glyphs for its fixed strings. Native OS error text can use the system font.
texts = [HERE / "frontend/index.html", HERE / "frontend/setup.js", *sorted((HERE / "src").rglob("*.rs"))]
if (HERE / "preview/index.html").is_file():
    texts.append(HERE / "preview/index.html")
letters = "".join(p.read_text(encoding="utf-8") for p in texts)
font = TTFont(ASSETS / "style/PretendardVariable.ttf", recalcTimestamp=False)
selector = subset.Subsetter()
selector.populate(text=letters, unicodes=range(32, 127))
selector.subset(font)
font.flavor = "woff2"
font.save(TARGET / "CalixSetup.woff2")
font.close()

# Clean just the superseded generated assets from incremental build folders.
for old in ("PretendardJPVariable.woff2", "PretendardJP-OFL.txt"):
    (TARGET / old).unlink(missing_ok=True)
