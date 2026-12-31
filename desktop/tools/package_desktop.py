"""Development artifacts only; this command never publishes a release."""

from pathlib import Path
import argparse, os, shutil, zipfile, hashlib, json, subprocess, sys

ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--lite", action="store_true")
    parser.add_argument("--build-editions", action="store_true",
                        help="Build the frozen engine, the Lite installer and the full updater installer.")
    args = parser.parse_args()
    desktop = ROOT / "desktop"
    if args.build_editions:
        pnpm = shutil.which("pnpm.cmd") or shutil.which("pnpm")
        if not pnpm:
            raise ValueError("pnpm is required")
        subprocess.run([sys.executable, "-B", str(desktop / "tools/build_engine.py")], check=True)
        for lite in (True, False):
            options = [] if lite else ["--config", "src-tauri/orchard-full.conf.json"]
            environment = dict(os.environ, CALIX_ORCHARD_FULL="0" if lite else "1")
            environment["PATH"] = str(Path(sys.executable).parent) + os.pathsep + os.environ["PATH"]
            subprocess.run([pnpm, "exec", "tauri", "build", "--ci", *options], cwd=desktop, env=environment, check=True)
            subprocess.run([sys.executable, __file__, *(["--lite"] if lite else [])], check=True)
        return
    release = Path(os.environ.get("CARGO_TARGET_DIR", desktop / "src-tauri/target")) / "release"
    output = desktop / ".build/packages"
    output.mkdir(parents=True, exist_ok=True)
    exe = release / "calix-desktop.exe"
    assert exe.is_file()
    config = json.loads((desktop / "src-tauri/tauri.conf.json").read_text(encoding="utf-8"))
    version = config["version"]
    assert version == json.loads((desktop / "package.json").read_text(encoding="utf-8"))["version"]
    setup = release / "bundle/nsis" / f"{config['productName']}_{version}_x64-setup.exe"
    assert setup.is_file(), f"Current installer missing: {setup.name}"
    print(json.dumps(dict(selected_installer=setup.name,available_installers=sorted(p.name for p in setup.parent.glob("*setup.exe")))))
    setup_output = output / f"Calix-{version}{'-Lite' if args.lite else ''}-Setup-x64.exe"
    orchard_pack = output / f"Calix-{version}-Orchard.zip"
    assert orchard_pack.is_file(), "Build and verify the orchard ZIP before packaging."
    installer = ROOT / "tools/aurora-installer"
    shell = desktop / "src-tauri/engine/calix-maintenance.exe"
    assert shell.is_file(), "Build the Tauri maintenance shell before packaging."
    subprocess.run(
        [sys.executable, str(installer / "pack_installer.py"),
         str(shell), str(setup), str(setup_output)],
        check=True,
    )
    archive = output / f"Calix-{version}-Windows-x64.zip"
    with zipfile.ZipFile(
        archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=5
    ) as z:
        z.write(exe, f"Calix {version}/Calix.exe")
        z.write(
            desktop / "src-tauri/binaries/calix-engine-x86_64-pc-windows-msvc.exe",
            f"Calix {version}/calix-engine.exe",
        )
        z.write(desktop / "src-tauri/engine/Calix-Interpreter.exe", f"Calix {version}/Calix-Interpreter.exe")
        z.write(desktop / "src-tauri/engine/Calix-Memoria.exe", f"Calix {version}/Calix-Memoria.exe")
        memoria = desktop / "src-tauri/engine/memoria"
        assert (memoria / "memoria-core.exe").is_file() and (memoria / "NOTICES.txt").is_file()
        for file in sorted(memoria.rglob("*")):
            if file.is_symlink() or file.is_junction():
                raise ValueError("Unexpected link in Memoria")
            if file.is_file():
                z.write(file, f"Calix {version}/_internal/memoria/" + file.relative_to(memoria).as_posix())
        internal = desktop / "src-tauri/engine/_internal"
        assert not any(path.name.lower() == "qtwebengineprocess.exe" for path in internal.rglob("*.exe")), "Legacy Qt video browser is still bundled"
        for path in internal.rglob("*"):
            if path.is_file():
                z.write(
                    path,
                    f"Calix {version}/_internal/" + path.relative_to(internal).as_posix(),
                )
        if not args.lite:
            z.write(orchard_pack, f"Calix {version}/calix-orchard.zip")
        for notice in ("LICENSE", "LICENSES/MIT.txt", "docs/licensing.md", "THIRD_PARTY_NOTICES.md"):
            z.write(ROOT / notice, f"Calix {version}/{notice}")
        z.write(
            ROOT / "asset/style/Pretendard-OFL.txt", f"Calix {version}/Pretendard-OFL.txt"
        )
        jp_license = ROOT / "asset/style/PretendardJP-OFL.txt"
        z.write(jp_license, f"Calix {version}/{jp_license.name}")
        z.writestr(
            f"Calix {version}/run.bat",
            '@echo off\r\nstart "" /D "%~dp0" "%~dp0Calix.exe"\r\n',
        )
    hashes = []
    lite = output / f"Calix-{version}-Lite-Setup-x64.exe"
    full = output / f"Calix-{version}-Setup-x64.exe"
    for path in (archive, orchard_pack, lite, full):
        if not path.is_file():
            continue
        with path.open("rb") as stream:
            hashes.append(
                f'{hashlib.file_digest(stream,"sha256").hexdigest()}  {path.name}'
            )
    (output / "SHA256SUMS.txt").write_text("\n".join(hashes) + "\n", encoding="utf-8")
    print(
        json.dumps(dict(artifacts=[archive.name, setup_output.name, orchard_pack.name], published=False))
    )


if __name__ == "__main__":
    main()
