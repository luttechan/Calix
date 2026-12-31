"""Build Memoria separately. The generated runtime is shared by Aurora packages
and the portable ZIP. No installed profile or network is needed by this script."""
from pathlib import Path
import argparse
import hashlib
import importlib.metadata as metadata
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DESKTOP = ROOT / "desktop"
WORK = DESKTOP / ".build" / "memoria"
ENGINE = DESKTOP / "src-tauri" / "engine"
VERSION = json.loads((DESKTOP / "package.json").read_text(encoding="utf-8"))["version"]
UPSTREAM = "3bd448040c3dd432134fa2e0284dd9a703b0b726"


def notices(output, anki):
    for source in ["LICENSE", "CONTRIBUTORS"]:
        sourcefile = anki / source
        ref = subprocess.check_output(["git","-C",str(anki),"show",UPSTREAM+":"+source])
        if sourcefile.read_bytes().replace(b"\r\n",b"\n")!=ref.replace(b"\r\n",b"\n"):
            raise ValueError("Unexpected upstream notice")
        (output / ("Anki-"+source+".txt")).write_bytes(ref)
    shutil.copyfile(ROOT / "LICENSE", output/"LICENSE.txt")
    notices = [
        "Calix Memoria "+VERSION+" | Lutein Studio",
        "AGPL-3.0-only. For local previews, see the accompanying source archive.",
        "Base release source and build instructions",
        "https://github.com/luttechan/Calix/archive/refs/tags/v"+VERSION+".zip",
        "Anki 26.11, Copyright Anki Software, LLC and contributors, AGPL-3.0-or-later",
        "https://github.com/ankitects/anki/tree/"+UPSTREAM,
        "https://github.com/ankitects/anki/archive/"+UPSTREAM+".zip",
        "https://apps.ankiweb.net/ | https://pypi.org/project/anki/26.11/",
        "Profiles use adapted defaults from qt/aqt/profiles.py. Upstream engine is unmodified.",
        "Base reviewer and webview styles, aqt 26.11. Distributed under Anki's AGPL license.",
        "https://github.com/ankitects/anki/blob/"+UPSTREAM+"/ts/reviewer/reviewer.scss",
        "https://github.com/ankitects/anki/blob/"+UPSTREAM+"/qt/aqt/data/web/css/webview.scss",
        "Image occlusion review adapted for Memoria from the same upstream version (AGPL).",
        "https://github.com/ankitects/anki/blob/"+UPSTREAM+"/ts/routes/image-occlusion/review.ts",
        "KaTeX 0.19.1, MathML renderer, https://github.com/KaTeX/KaTeX",
        (DESKTOP/"node_modules/katex/LICENSE").read_text(encoding="utf-8"),
        "Memoria is an independent application by Lutein Studio.",
        (ROOT/"THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8"),
        (ROOT/"docs/licensing.md").read_text(encoding="utf-8"),
    ]
    for filename in ["OFL-WantedSans.txt","Pretendard-OFL.txt"]:
        notices.append((ROOT/"asset/style"/filename).read_text(encoding="utf-8"))
    notices.extend(["Python "+sys.version, (Path(sys.base_prefix)/"LICENSE.txt").read_text(encoding="utf-8")])
    for pin in (HERE/"requirements.txt").read_text(encoding="utf-8").splitlines():
        if "==" not in pin:
            continue
        name, ver = pin.split("==")
        dist = metadata.distribution(name)
        if dist.version != ver:
            raise ValueError("Unexpected dependency "+pin)
        notices.append(f"{pin}\nhttps://pypi.org/project/{name}/{ver}/")
        files = [file for file in dist.files or [] if ".dist-info/" in str(file)
                 and file.name.upper().startswith(("LICENSE","COPYING","NOTICE","AUTHORS"))]
        if not files and name!="anki":
            raise ValueError("Missing notice for "+name)
        notices.extend(dist.locate_file(file).read_text(encoding="utf-8", errors="replace") for file in files)
    (output/"NOTICES.txt").write_text("\n\n".join(notices), encoding="utf-8")


def link_addon(target):
    with zipfile.ZipFile(target,"w",zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
        for name in ("__init__.py","manifest.json"):
            archive.write(HERE/"addon"/name,name)
        for src in sorted((HERE/"engine").glob("*.py")):
            if src.name not in {"handoff.py","memoria_core.py"}:
                archive.write(src,src.name)
        archive.write(ROOT/"LICENSE","LICENSE.txt")


def bundle_engine(anki):
    if sys.version_info[:2]!=(3,13) or os.name!="nt":
        raise RuntimeError("Use 64-bit Windows CPython 3.13")
    WORK.mkdir(exist_ok=True,parents=True)
    ENGINE.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        base=Path(tmp)
        addon=base/"Memoria-Link.ankiaddon"
        link_addon(addon)
        digest=hashlib.sha256(addon.read_bytes()).hexdigest()
        (base/"_memoria_link_bundle.py").write_text(f'DIGEST="{digest}"\n',encoding="ascii")
        subprocess.run([sys.executable,"-B","-m","PyInstaller","--noconfirm","--noupx","--onedir",
                        "--console","--name","memoria-core","--distpath",str(base/"dist"),
                        "--workpath",str(base/"work"),"--specpath",str(base),
                        "--exclude-module","aqt","--exclude-module","PyQt6","--exclude-module","tkinter",
                        "--exclude-module","PIL","--exclude-module","pytest",
                        "--paths",str(base),"--hidden-import","_memoria_link_bundle",
                        "--hidden-import","handoff","--copy-metadata","anki",
                        str(HERE/"engine/memoria_core.py")],check=True,cwd=HERE)
        source=base/"dist/memoria-core"
        notices(source,anki)
        shutil.copyfile(addon,source/addon.name)
        check_env=dict(os.environ,APPDATA=str(base/"isolated/Roaming"),LOCALAPPDATA=str(base/"isolated/Local"),
                       ANKI_BASE="",PYINSTALLER_RESET_ENVIRONMENT="1")
        result=subprocess.run([str(source/"memoria-core.exe")],input=b'{"action":"libraries","args":{}}\n',
                              capture_output=True,env=check_env,timeout=60,check=True)
        check=json.loads(result.stdout)["result"]
        if check["engine"]!="26.11" or check["libraries"]:
            raise ValueError("Incorrect engine or profile isolation")
        destination=ENGINE/"memoria"
        if destination.exists():
            if destination.is_symlink() or destination.is_junction() or destination.resolve().parent!=ENGINE.resolve():
                raise ValueError("Unexpected engine directory")
            if not (destination/"memoria-core.exe").is_file():
                raise ValueError("Unrecognized previous build")
            destination.rename(base/"previous")
        try:
            source.rename(destination)
        except Exception:
            if (base/"previous").exists():
                (base/"previous").rename(destination)
            raise
        print("Memoria",check["engine"],"private backend ready")


def frontend(debug=False):
    cmd=["cargo","build","--locked"]
    if not debug:
        cmd.append("--release")
    subprocess.run(cmd,cwd=HERE,check=True)
    bins=Path(os.environ.get("CARGO_TARGET_DIR",HERE/"target"))
    src=bins/("debug" if debug else "release")/"calix-memoria.exe"
    ENGINE.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src,ENGINE/"Calix-Memoria.exe")


def portable(output):
    target=output/f"Calix-Memoria-{VERSION}-Windows-x64.zip"
    prefix=f"Calix Memoria {VERSION}/"
    folder=ENGINE/"memoria"
    output.mkdir(parents=True, exist_ok=True)
    assert (folder/"memoria-core.exe").is_file() and (folder/"NOTICES.txt").is_file()
    with zipfile.ZipFile(target,"x",zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
        archive.write(ENGINE/"Calix-Memoria.exe",prefix+"Calix-Memoria.exe")
        archive.write(HERE/"README.md",prefix+"README.md")
        archive.write(HERE/"COVERAGE.md",prefix+"COVERAGE.md")
        for file in sorted(folder.rglob("*")):
            if file.is_symlink() or file.is_junction() or not file.resolve().is_relative_to(folder.resolve()):
                raise ValueError("Unexpected link")
            if file.is_file():
                if file.suffix.lower() in {".key",".db",".sqlite",".anki2",".jsonl",".har",".pdb"}:
                    raise ValueError("Unexpected private file")
                archive.write(file,prefix+"_internal/memoria/"+file.relative_to(folder).as_posix())
    with zipfile.ZipFile(target) as archive:
        assert not archive.testzip()
    with target.open("rb") as data:
        print(target,hashlib.file_digest(data,"sha256").hexdigest())


if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--engine",type=Path,help="Path to a clean upstream Anki 26.11 source checkout")
    cli.add_argument("--app",action="store_true")
    cli.add_argument("--debug",action="store_true")
    cli.add_argument("--portable",type=Path)
    args=cli.parse_args()
    if args.engine:
        bundle_engine(args.engine.resolve())
    if args.app:
        frontend(args.debug)
    if args.portable:
        portable(args.portable)
    if not (args.engine or args.app or args.portable):
        cli.print_help()
