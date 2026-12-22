"""Assemble a single Tauri setup executable from the shell and verified NSIS payload."""
import argparse
import hashlib
from pathlib import Path
import shutil
import struct
import tempfile

MAGIC = b"CALIX-NSIS-BIN\0\0"

def pe(path: Path) -> None:
    with path.open("rb") as stream:
        if stream.read(2) != b"MZ":
            raise ValueError(f"Expected a Windows executable: {path}")

def package(shell: Path, payload: Path, destination: Path) -> None:
    pe(shell)
    pe(payload)
    with payload.open("rb") as stream:
        sha256 = hashlib.file_digest(stream, "sha256").digest()
    output = tempfile.NamedTemporaryFile(
        prefix=destination.stem + "-", suffix=".packing", dir=destination.parent, delete=False
    )
    temporary = Path(output.name)
    try:
        with output:
            for path in (shell, payload):
                with path.open("rb") as stream:
                    shutil.copyfileobj(stream, output, 1024 * 1024)
            output.write(struct.pack("<16sQ32s", MAGIC, payload.stat().st_size, sha256))
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("shell", "payload", "destination"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    package(args.shell, args.payload, args.destination)
