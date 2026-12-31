"""Build web font derivatives from the user's bundled Pretendard assets."""

from pathlib import Path
import shutil
import json
import re
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]


def copy_sound(source, output):
    faded = ROOT / "asset/sound/desktop-alerts" / source.parent.name / source.name
    shutil.copy2(faded if faded.is_file() else source, output / source.name)


def main():
    output = ROOT / "desktop/public/assets"
    fonts = output / "fonts"
    fonts.mkdir(parents=True, exist_ok=True)
    shutil.copytree(ROOT / "asset/style/growth", fonts / "growth", dirs_exist_ok=True)
    for source, name in [
        ("PretendardVariable.ttf", "CalixVariable.woff2"),
        ("PretendardJPVariable.ttf", "PretendardJPVariable.woff2"),
        ("CalixSans-Italic.ttf", "CalixItalic.woff2"),
        ("CalixSans-BoldItalic.ttf", "CalixBoldItalic.woff2"),
    ]:
        path = ROOT / "asset/style" / source
        target = fonts / name
        if target.exists() and target.stat().st_mtime >= path.stat().st_mtime:
            continue
        font = TTFont(path)
        font.flavor = "woff2"
        font.save(target)
        font.close()
    (output / "icons").mkdir(exist_ok=True)
    for source, target in [
        ("asset/icons/aurora2.svg", "icons/calix.svg"),
        ("asset/style/CalixWordmark.woff2", "fonts/CalixWordmark.woff2"),
        ("asset/style/OFL-WantedSans.txt", "fonts/OFL-WantedSans.txt"),
        ("asset/profile-avatar.png", "profile-avatar.png"),
        ("asset/lutein-studio.png", "lutein-studio.png"),
        ("asset/style/Pretendard-OFL.txt", "fonts/Pretendard-OFL.txt"),
        ("asset/style/PretendardJP-OFL.txt", "fonts/PretendardJP-OFL.txt"),
        ("asset/style/NotoSansSC-UI.woff2", "fonts/NotoSansSC-UI.woff2"),
        ("asset/style/NotoSansTC-UI.woff2", "fonts/NotoSansTC-UI.woff2"),
        ("asset/style/NotoSansCJK-OFL.txt", "fonts/NotoSansCJK-OFL.txt"),
    ]:
        shutil.copy2(ROOT / source, output / target)
    alarm = output / "alarm"
    alarm.mkdir(exist_ok=True)
    tracks = []
    for source in (ROOT / "asset/alarm").glob("*.mp3"):
        if re.fullmatch(r"(?:[1-9]|10|crit)\.mp3", source.name):
            copy_sound(source, alarm)
            if source.stem != "crit":
                tracks.append(int(source.stem))
    (alarm / "catalog.json").write_text(
        json.dumps(dict(tracks=sorted(tracks), critical=(alarm / "crit.mp3").exists())),
        encoding="utf-8",
    )
    sound = output / "sound"
    sound.mkdir(exist_ok=True)
    source_sound = ROOT / "asset/sound"
    for name in ("error.mp3", "logon.mp3"):
        copy_sound(source_sound / name, sound)
    if not (source_sound / "notify_1.mp3").is_file():
        raise FileNotFoundError("Default sync cue missing: asset/sound/notify_1.mp3")
    sync_tracks = []
    for track in range(1, 11):
        name = f"notify_{track}.mp3"
        source = source_sound / name
        if source.is_file():
            copy_sound(source, sound)
            sync_tracks.append(track)
        else:
            (sound / name).unlink(missing_ok=True)
    (sound / "catalog.json").write_text(json.dumps(sync_tracks), encoding="utf-8")
    print("Local web fonts and assets ready")


if __name__ == "__main__":
    main()
