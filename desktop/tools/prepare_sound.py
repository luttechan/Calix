"""Create the smaller, faded audio files used by the desktop app."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[2]
BINAURAL = {"alpha", "beta", "gamma", "delta", "theta"}
SOUND_TYPES = {".mp3", ".wav", ".ogg", ".opus", ".flac", ".m4a"}


def encode(source, target, ffmpeg, probe, *, focus=False, offset=0):
    duration = float(subprocess.check_output([
        probe, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(source),
    ], text=True).strip()) - offset
    if duration <= 0:
        raise ValueError(f"{source.name} ends before its start offset")
    fade_in, fade_out = (1.8, 2.4) if focus else (0.06, 0.24)
    fade_in = min(fade_in, duration / 4)
    fade_out = min(fade_out, duration / 4)
    filters = (
        f"afade=t=in:d={fade_in:.6f}:curve=qsin,"
        f"afade=t=out:st={duration - fade_out:.6f}:d={fade_out:.6f}:curve=qsin"
    )
    if offset:
        filters = f"atrim=start={offset},asetpts=PTS-STARTPTS," + filters
    if focus:
        bitrate = "48k" if target.stem in BINAURAL else "40k"
        codec = ["-c:a", "libopus", "-b:a", bitrate, "-vbr", "constrained", "-application", "audio", "-f", "ogg"]
    else:
        codec = ["-c:a", "libmp3lame", "-q:a", "2", "-f", "mp3"]

    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as directory:
        temp = Path(directory) / target.name
        subprocess.run([
            ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error", "-i", str(source),
            "-map", "0:a:0", "-vn", "-map_metadata", "-1", "-af", filters, *codec, str(temp),
        ], check=True)
        os.replace(temp, target)


def prepare(source_root, ffmpeg, probe):
    meditation = source_root / "asset/sound/meditation"
    output = ROOT / "desktop/src/assets/focus-audio"
    seen = set()
    for source in sorted(meditation.iterdir()):
        if not source.is_file() or source.suffix.lower() not in SOUND_TYPES:
            continue
        name = re.sub(r"[ _]+", "-", source.stem.strip().lower())
        if name == "car":
            name = "inside-car"
        if name == "library":
            continue
        if name in seen:
            raise ValueError(f"Duplicate focus sound: {name}")
        seen.add(name)
        encode(source, output / f"{name}.ogg", ffmpeg, probe, focus=True, offset=7 if name == "inside-car" else 0)

    cues = ROOT / "asset/sound/desktop-alerts"
    for folder, pattern in (("alarm", r"(?:[1-9]|10|crit)\.mp3"), ("sound", r"(?:error|logon|notify_(?:[1-9]|10))\.mp3")):
        for source in sorted((source_root / "asset" / folder).glob("*.mp3")):
            if re.fullmatch(pattern, source.name):
                encode(source, cues / folder / source.name, ffmpeg, probe)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=ROOT)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    options = parser.parse_args()
    prepare(options.source_root, options.ffmpeg, options.ffprobe)
