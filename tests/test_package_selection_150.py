import importlib.util
from pathlib import Path
import json
import hashlib
import struct
import sys
import pytest
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('package_current_desktop',ROOT/'desktop/tools/package_desktop.py')
packager=importlib.util.module_from_spec(spec);spec.loader.exec_module(packager)

def prepare(tmp_path):
    files={
        'desktop/package.json':json.dumps(dict(version='1.5.0')),
        'desktop/src-tauri/tauri.conf.json':json.dumps(dict(productName='Calix',version='1.5.0')),
        'desktop/src-tauri/target/release/calix-desktop.exe':'current-ui',
        'desktop/src-tauri/binaries/calix-engine-x86_64-pc-windows-msvc.exe':'current-engine',
        'desktop/src-tauri/engine/_internal/runtime.txt':'current-runtime',
        'desktop/src-tauri/engine/Calix-Interpreter.exe':'current-reader',
        'desktop/src-tauri/engine/Calix-Memoria.exe':'current-memoria',
        'desktop/src-tauri/engine/memoria/memoria-core.exe':'current-memoria-core',
        'desktop/src-tauri/engine/memoria/NOTICES.txt':'memoria-notices',
        'desktop/src-tauri/engine/calix-maintenance.exe':'MZ-current-Tauri-shell',
        'desktop/.build/packages/Calix-1.5.0-Orchard.zip':'fixture-orchard-pack',
        'tools/aurora-installer/pack_installer.py':(ROOT/'tools/aurora-installer/pack_installer.py').read_text(encoding='utf-8'),
        'desktop/src-tauri/target/release/bundle/nsis/Calix_1.4.21_x64-setup.exe':'old-cached-installer',
        'LICENSE':'license','asset/style/Pretendard-OFL.txt':'font license',
        'LICENSES/MIT.txt':'retained notice',
        'docs/licensing.md':'scope',
        'THIRD_PARTY_NOTICES.md':'components',
        'asset/style/PretendardJP-OFL.txt':'Japanese font license',
    }
    for name,text in files.items():
        path=tmp_path/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text,encoding='utf-8')

def test_cached_installer_from_old_version_is_never_selected(tmp_path,monkeypatch):
    prepare(tmp_path)
    payload = b'MZ-current-installer' + bytes(4096)
    (tmp_path/'desktop/src-tauri/target/release/bundle/nsis/Calix_1.5.0_x64-setup.exe').write_bytes(payload)
    monkeypatch.setattr(packager,'ROOT',tmp_path)
    monkeypatch.setattr(sys,'argv',[packager.__file__])
    monkeypatch.delenv('CARGO_TARGET_DIR',raising=False)
    packager.main()
    wrapper = (tmp_path/'desktop/.build/packages/Calix-1.5.0-Setup-x64.exe').read_bytes()
    magic, length, digest = struct.unpack('<16sQ32s', wrapper[-56:])
    assert magic == b'CALIX-NSIS-BIN\0\0' and length == len(payload)
    assert digest == hashlib.sha256(payload).digest()
    assert wrapper[:-56] == b'MZ-current-Tauri-shell' + payload
    with ZipFile(tmp_path/'desktop/.build/packages/Calix-1.5.0-Windows-x64.zip') as archive:
        assert archive.read('Calix 1.5.0/Calix-Interpreter.exe') == b'current-reader'
        assert archive.read('Calix 1.5.0/Calix-Memoria.exe') == b'current-memoria'
        assert archive.read('Calix 1.5.0/_internal/memoria/memoria-core.exe') == b'current-memoria-core'
        assert archive.read('Calix 1.5.0/_internal/memoria/NOTICES.txt') == b'memoria-notices'
        for name in ('LICENSE', 'LICENSES/MIT.txt', 'docs/licensing.md', 'THIRD_PARTY_NOTICES.md'):
            assert archive.read('Calix 1.5.0/' + name) == (tmp_path / name).read_bytes()
        assert archive.read('Calix 1.5.0/PretendardJP-OFL.txt') == b'Japanese font license'

def test_missing_current_installer_never_falls_back_to_old_version(tmp_path,monkeypatch):
    prepare(tmp_path);monkeypatch.setattr(packager,'ROOT',tmp_path)
    monkeypatch.setattr(sys,'argv',[packager.__file__])
    monkeypatch.delenv('CARGO_TARGET_DIR',raising=False)
    with pytest.raises(AssertionError,match='Current installer missing'):packager.main()
