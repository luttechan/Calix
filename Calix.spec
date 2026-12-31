# Windows 10/11. Keep the operating system's ICU/UCRT DLLs out of the bundle.
from pathlib import Path
import os
import ssl
import sys
import _ssl,_hashlib,pefile
from importlib.metadata import distribution
from PyInstaller.utils.hooks import collect_data_files

root = Path(SPECPATH)
sys.path.insert(0,str(root/'tools'))
from bundle_policy import RUNTIME_ASSETS,keep_entry,keep_tls_library
# A missing pure-Python import is otherwise only a PyInstaller warning. HWP
# support is required in the frozen engine, including isolated build runtimes.
try:
    import olefile
except ImportError as error:
    raise SystemExit("Install the pinned olefile dependency from requirements.txt before building Calix.") from error
ole_root = Path(olefile.__file__).resolve().parent
ole_license = ole_root / "LICENSE.txt"
if not ole_license.is_file():
    raise SystemExit("The olefile distribution must include its license.")
product = 'calix-engine'
# The build runtime's ssl module loads an adjacent certificate policy file
# when creating SSLContext. Preserve that policy in the frozen runtime too.
tls_policy = Path(ssl.__file__).with_name('codex-rejected-cas.pem')
runtime_data = [(str(tls_policy), '.')] if tls_policy.is_file() else []
companion_index = root/'desktop/.build/companion-index.json'
if companion_index.is_file():
    runtime_data.append((str(companion_index), '.'))
asset_data=[(str(root/path),str(Path(path).parent)) for path in RUNTIME_ASSETS if path.startswith('asset/calendar/')]
license_data=[(str(root/'desktop/installer/LICENSE-MIT.txt'),'licenses/Tauri-Installer')]
license_data.extend([
    (str(root/'asset/licenses/SQLCipher-LICENSE.txt'),'licenses/SQLCipher'),
    (str(root/'asset/licenses/OpenSSL-LICENSE.txt'),'licenses/OpenSSL'),
    (str(root/'asset/licenses/qrcodegen-MIT.txt'),'licenses/qrcodegen'),
])
for name in ('PySide6','PySide6_Essentials','PySide6_Addons','PySide6_WebEngine','shiboken6','requests','cryptography','keyring','sqlcipher3','qrcodegen'):
    package=distribution(name)
    for item in package.files or ():
        if 'licenses' in item.parts or item.name.lower().startswith(('license','copying')):
            path=Path(package.locate_file(item))
            if path.is_file():license_data.append((str(path),f'licenses/{name}'))
a = Analysis(
    [str(root/'desktop/engine_main.py')], pathex=[str(root),str(root/'desktop'),str(ole_root.parent)],
    binaries=[], datas=[(str(root/'learning_calendar'/name),'learning_calendar') for name in ('media_types.json','orchard_badge_catalog.json')] + asset_data + collect_data_files('tzdata') + runtime_data + license_data + [(str(ole_license), 'olefile')],
    hiddenimports=['sqlcipher3.dbapi2','olefile','olefile.olefile'],
    hookspath=[str(root/'tools/pyinstaller_hooks')], hooksconfig={}, runtime_hooks=[],
    # CFFI's extension builder references setuptools. All Calix extensions are
    # precompiled, so the sidecar need not initialize a build tool at startup.
    excludes=['PySide6.QtTest','setuptools'], noarchive=False,
)
system_dlls = {'icuuc.dll', 'icuin.dll', 'ucrtbase.dll'}
python_tls=set()
for module in (_ssl,_hashlib):
    pe=pefile.PE(module.__file__,fast_load=True)
    pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_IMPORT']])
    python_tls.update(item.dll.decode('ascii').lower() for item in pe.DIRECTORY_ENTRY_IMPORT)
    pe.close()
a.datas=[item for item in a.datas if keep_entry(item[0])]
sealed = root / 'desktop/.build/arrival.enc'
if sealed.is_file():
    a.datas.append(('learning_calendar/arrival.enc', str(sealed), 'DATA'))
a.binaries = [item for item in a.binaries
              if keep_entry(item[0]) and keep_tls_library(item[0],python_tls) and Path(item[0]).name.lower() not in system_dlls
              and not Path(item[0]).name.lower().startswith(('icudt', 'api-ms-win-'))]
missing = {'olefile', 'olefile.olefile', 'learning_calendar.course_document'} - {item[0] for item in a.pure}
if missing:
    raise SystemExit(f"Missing timetable parser modules: {sorted(missing)}")
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name=product,
          debug=False, bootloader_ignore_signals=False, strip=False, upx=False,
          console=True, disable_windowed_traceback=False,
          icon=str(root / 'asset' / 'icons' / ('aurora2.ico' if os.environ.get('CALIX_DESKTOP_PREVIEW') == '1' else 'calix.ico')),
          version=str(root / 'version_info.txt'))
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name=product)
