"""Create a side-by-side Windows setup from an audited Calix Aurora 2.0 release."""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
SETUP = HERE.parent
ROOT = SETUP.parents[1]
APP = "Calix Aurora 2.0"
BETA_PRODUCT = APP + " Beta"
IDENTIFIER = "io.github.luttechan.calix.aurorapreview"
REQUIRED = {"Calix.exe", "calix-engine.exe", "Calix-Interpreter.exe", "calix-orchard.zip",
            "Calix-Memoria.exe", "_internal/memoria/memoria-core.exe",
            "_internal/memoria/NOTICES.txt", "_internal/memoria/LICENSE.txt",
            "_internal/memoria/Anki-LICENSE.txt", "_internal/memoria/Anki-CONTRIBUTORS.txt",
            "LICENSE", "LICENSES/MIT.txt", "docs/licensing.md", "THIRD_PARTY_NOTICES.md",
            "Pretendard-OFL.txt", "PretendardJP-OFL.txt", "_internal/base_library.zip"}
EXTRA = ("calix-remove-core.exe", "uninstall.exe", "aurora-preview.id")


def digest(path: Path) -> str:
    with path.open("rb") as inp:
        return hashlib.file_digest(inp, "sha256").hexdigest()


NOTICES = {
    "AGPL": "LICENSE",
    "SCOPE": "docs/licensing.md",
    "EARLIER": "LICENSES/MIT.txt",
    "COMPONENTS": "THIRD_PARTY_NOTICES.md",
}
EXPECTED = {
    "LICENSE": "0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0",
    "LICENSES/MIT.txt": "45d9fe688076ab1d15964f20fed772b80005b07c157ac4ca038d247d45ce0cb0",
}


def source_link(version: str) -> str:
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[\w.-]+)?", version):
        raise ValueError("Invalid source version")
    return f"https://github.com/luttechan/Calix/archive/refs/tags/v{version}.zip"


def check_notices(root: Path, version: str) -> None:
    for name in NOTICES.values():
        if digest(root / name) != EXPECTED.get(name, digest(ROOT / name)):
            raise ValueError("Incorrect license or notice: " + name)
    if source_link(version) not in (root / NOTICES["SCOPE"]).read_text(encoding="utf-8"):
        raise ValueError("Missing matching source link")


def setup_html(version: str) -> str:
    document = (HERE / "index.html").read_text(encoding="utf-8")
    values = {key: (ROOT / name).read_text(encoding="utf-8") for key, name in NOTICES.items()}
    # The setup UI shows plain text. Both complete Markdown files are installed.
    values["SCOPE"] = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", values["SCOPE"])
    values["SCOPE"] = re.sub(r"^#+ ", "", values["SCOPE"], flags=re.MULTILINE).replace("`", "")
    values["SOURCE"] = source_link(version)
    for key, value in values.items():
        placeholder = "{{" + key + "}}"
        if document.count(placeholder) != 1:
            raise ValueError("Installer notice missing: " + key)
        document = document.replace(placeholder, html.escape(value))
    return document


def check_configuration(settings: dict) -> None:
    if (settings.get("identifier") != IDENTIFIER or settings.get("productName") != APP or
            not re.fullmatch(r"2\.0\.(?:0|[1-9][0-9]*)", settings.get("version", ""))):
        raise ValueError("This installer only accepts isolated Aurora 2.0 releases")


def check_files(root: Path, manifest: Path) -> list[str]:
    """Require exact file names and bytes. Never glob the user's build output into setup."""
    index = {}
    prefix = root.name + "/"
    for line in manifest.read_text(encoding="utf-8-sig").splitlines():
        sha, _, rel = line.partition("  ")
        if rel.startswith(prefix):
            filename = rel[len(prefix):]
            if filename in index or not re.fullmatch("[0-9a-fA-F]{64}", sha):
                raise ValueError("Invalid checksum manifest")
            index[filename] = sha.lower()
    if not REQUIRED.issubset(index):
        raise ValueError("Incomplete Windows application")
    found = set()
    for item in root.rglob("*"):
        if item.is_symlink() or item.is_junction():
            raise ValueError("A build must not contain links")
        if item.is_dir():
            continue
        rel = item.relative_to(root).as_posix()
        if ((rel not in REQUIRED and not rel.startswith("_internal/")) or
                any(c in rel for c in '"$\r\n:*?<>|') or not item.is_file() or
                rel not in index or digest(item) != index[rel]):
            raise ValueError("Unlisted or modified file: " + rel)
        found.add(rel)
    if set(index) != found or len({f.casefold() for f in found}) != len(found):
        raise ValueError("Missing or conflicting payload files")
    return sorted(found)


def maintenance(work: Path, group: str, settings: dict, qa: bool, executable_hash: str, files=()) -> Path:
    # Build a separate binary without replacing the 1.x maintenance executable.
    shell = work / "shell"
    shell.mkdir()
    for file in ["Cargo.lock", "build.rs"]:
        shutil.copyfile(SETUP / file, shell / file)
    for folder in ["capabilities", "src", "frontend"]:
        shutil.copytree(SETUP / folder, shell / folder)
    # The verified payload, not a directory listing from the previous installation.
    inventory = sorted(p for p in files if p.startswith("_internal/") and not p.startswith("_internal/memoria/"))
    (shell / "src/legacy_payload.txt").write_text("\n".join(inventory) + "\n", encoding="utf-8")
    (shell / "frontend/index.html").write_text(setup_html(settings["version"]), encoding="utf-8")
    for file in ("setup.css", "aurora.svg"):
        shutil.copyfile(HERE / file, shell / "frontend" / file)
    shutil.copyfile(ROOT / "asset/icons/aurora2.ico", shell / "calix.ico")
    binary = "calix-preview-maintenance" + ("-qa" if qa else "")
    toml = (SETUP / "Cargo.toml").read_text(encoding="utf-8")
    toml = toml.replace("[package]", "[package]\nautobins = false", 1)
    toml += f'\n[[bin]]\nname = "{binary}"\npath = "src/main.rs"\n'
    (shell / "Cargo.toml").write_text(toml, encoding="utf-8")
    config = json.loads((SETUP / "tauri.conf.json").read_text(encoding="utf-8"))
    config["productName"] = group + " Setup"
    config["version"] = settings["version"]
    config["identifier"] = IDENTIFIER + (".setupqa" if qa else ".setup")
    config["bundle"]["icon"] = ["calix.ico"]
    config["app"]["windows"][0].update(title=group + " 설치", width=624, height=366,
                                       backgroundColor="#000000", shadow=True)
    (shell / "tauri.conf.json").write_text(json.dumps(config, ensure_ascii=False), encoding="utf-8")
    target = Path(os.environ.get("CARGO_TARGET_DIR", work / "target")).resolve()
    subprocess.run(["cargo", "build", "--release", "--locked", "--features", "preview",
                    "--bin", binary, "--target-dir", str(target)], cwd=shell, check=True,
                   env=dict(os.environ, CALIX_PREVIEW_GROUP=group, CALIX_PREVIEW_SHA256=executable_hash))
    result = work / "maintenance.exe"
    shutil.copyfile(target / "release" / (binary + ".exe"), result)
    return result


def file_list(files: list[str], root: Path) -> dict[str, list[str]]:
    # A Light repair of a Full installation should recognize only the
    # known optional archive in addition to its own files.
    maintenance_files = EXTRA if "calix-orchard.zip" in files else (*EXTRA, "calix-orchard.zip")
    folders = {p.as_posix() for file in files for p in Path(file).parents if p.as_posix() != "."}
    groups = sorted(folders, key=lambda s: (s.count("/"), s))
    copied, checked, erased, known = [], [], [], []
    sizes = {file: (root / file).stat().st_size for file in files}
    total = sum(sizes.values())
    completed, last = 0, 0
    # Only delete known files from a verified preview. Empty directories only.
    for folder in groups:
        full = folder.replace("/", "\\")
        checked.append(f'!insertmacro RejectLink "$R9\\{full}"')
    for number, folder in enumerate([".", *groups]):
        sub = "" if folder == "." else "\\" + folder.replace("/", "\\")
        # Do not move an unrelated file into a backup during repair.
        entries = [Path(name).name for name in [*groups, *files, *maintenance_files]
                   if Path(name).parent.as_posix() == folder]
        known.extend([f'FindFirst $0 $1 "$R9{sub}\\*"', f'loop{number}:',
                      f'StrCmp $1 "" done{number}'])
        known.extend(f'StrCmp $1 "{name}" next{number}' for name in [".", "..", *entries])
        known.extend(['FindClose $0', 'SetErrorLevel 12', 'Quit', f'next{number}:',
                      'FindNext $0 $1', f'Goto loop{number}', f'done{number}:', 'FindClose $0'])
        copied.append(f'SetOutPath "$Stage{sub}"')
        for file in files:
            if Path(file).parent.as_posix() == folder:
                rel = file.replace("/", "\\")
                copied.append('File "' + '$' + '{PAYLOAD}\\' + rel + '"')
                completed += sizes[file]
                percent = completed * 100 // total
                if percent > last:
                    copied.extend(["IfErrors abandon", f'!insertmacro Phase "copy:{percent}"'])
                    last = percent
                erased.append(f'Delete "$R9\\{rel}"')
    for name in maintenance_files:
        erased.append(f'Delete "$R9\\{name}"')
    for folder in reversed(groups):
        full = folder.replace("/", "\\")
        erased.append(f'RMDir "$R9\\{full}"')
    erased.append('RMDir "$R9"')
    return {"copy": copied, "check": checked, "clean": erased, "known": known}


def compile_nsis(work: Path, root: Path, files: list[str], version: str, group: str, qa: bool,
                 makensis: Path) -> Path:
    for key, data in file_list(files, root).items():
        (work / (key + ".nsh")).write_text("\n".join(data) + "\n", encoding="utf-8-sig")
    shell = work / "maintenance.exe"
    if not shell.is_file():
        raise ValueError("Build maintenance shell first")
    size = sum((root / file).stat().st_size for file in files) + shell.stat().st_size
    dotted = version + ".0"
    defs = dict(PAYLOAD=root, PRODUCT=group, BETA_PRODUCT=BETA_PRODUCT + (" QA" if qa else ""),
                VERSION=version, NUMVERSION=dotted, HANDOFF_SHA=digest(shell),
                SIZE_KB=(size + 1023) // 1024, ICON=work / "shell/calix.ico",
                ID=IDENTIFIER + (".qa" if qa else ""))
    if qa:
        defs["QA"] = "1"
    if any('"' in str(v) or '$' in str(v) or '\n' in str(v) for v in defs.values()):
        raise ValueError("Invalid NSIS build directory")
    (work / "config.nsh").write_text("".join(f'!define {k} "{v}"\n' for k,v in defs.items()),
                                      encoding="utf-8-sig")
    shutil.copyfile(HERE / "setup.nsi", work / "setup.nsi")
    subprocess.run([str(makensis), "/INPUTCHARSET", "UTF8", "/V2", "setup.nsi"], cwd=work, check=True)
    return work / "payload.exe"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--work", type=Path, required=True, help="A new scratch directory")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--qa", action="store_true", help="Separate test paths and registry entry")
    parser.add_argument("--light", action="store_true", help="Omit the verified optional Orchard archive from the installer")
    parser.add_argument("--makensis", type=Path)
    parser.add_argument("--step", choices=["all", "shell", "package"], default="all")
    args = parser.parse_args()
    settings = json.loads((ROOT / "desktop/preview.local.json").read_text(encoding="utf-8"))
    check_configuration(settings)
    group = APP + (" QA" if args.qa else "")
    root, work, output = args.input.resolve(), args.work.resolve(), args.output.resolve()
    if root == work or root in work.parents or root in output.parents or root == output:
        raise ValueError("Build directories must be outside the payload")
    files = check_files(root, args.manifest)
    check_notices(root, settings["version"])
    print(f"Verified {len(files)} files", flush=True)
    file_info = json.loads(subprocess.check_output([
        "powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
        "(Get-Item -LiteralPath $env:CALIX_FILE_INFO).VersionInfo | "
        "Select-Object ProductName,ProductVersion | ConvertTo-Json -Compress"
    ], env=dict(os.environ, CALIX_FILE_INFO=str(root / "Calix.exe")), text=True))
    if file_info != {"ProductName": APP, "ProductVersion": settings["version"]}:
        raise ValueError("The executable is not the requested Aurora version")
    info = {"group": group, "version": settings["version"], "manifest": digest(args.manifest)}
    if args.step != "package":
        work.mkdir(parents=True, exist_ok=False)
        subprocess.run([sys.executable, "-B", str(SETUP / "prepare_assets.py")], check=True)
        exe = maintenance(work, group, settings, args.qa, digest(root / "Calix.exe"), files)
        (work / "build.json").write_text(json.dumps(dict(info, shell=digest(exe))), encoding="utf-8")
        print(f"Maintenance shell: {exe}", flush=True)
        if args.step == "shell":
            return
    if json.loads((work / "build.json").read_text(encoding="utf-8")) != dict(info, shell=digest(work / "maintenance.exe")):
        raise ValueError("This shell belongs to another preview")
    if output.exists():
        raise FileExistsError(output)
    compiler = args.makensis or Path(os.environ["LOCALAPPDATA"]) / "tauri/NSIS/makensis.exe"
    # Both packs use one audited manifest, pinned archive and shell.
    if args.light:
        files.remove("calix-orchard.zip")
    payload = compile_nsis(work, root, files, settings["version"], group, args.qa, compiler)
    output.parent.mkdir(exist_ok=True, parents=True)
    subprocess.run([sys.executable, "-B", str(SETUP / "pack_installer.py"), str(work / "maintenance.exe"),
                    str(payload), str(output)], check=True)
    print(f"{digest(output)}  {output.name} ({output.stat().st_size:,} bytes)", flush=True)


if __name__ == "__main__":
    main()
