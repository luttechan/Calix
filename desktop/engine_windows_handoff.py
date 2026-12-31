"""Per-user, installed Aurora handoff. Never execute a command read from 1.x."""
from __future__ import annotations

import ctypes
import os
from pathlib import Path
import re
import subprocess
import sys
import threading

from learning_calendar import __version__ as VERSION

PRODUCT = "Calix Aurora 2.0"
BETA_FOLDER = "Calix Aurora 2.0 Beta"
APP_ID = "io.github.luttechan.calix.aurorapreview"
UNINSTALL = r"Software\Microsoft\Windows\CurrentVersion\Uninstall"
OLD = UNINSTALL + r"\Calix"
CURRENT = UNINSTALL + "\\" + PRODUCT
CLASSES = r"Software\Classes"
READER = "Calix-Interpreter.exe"
APPLICATION = "Applications\\" + READER
CAPS = r"Software\Lutein Studio\Calix Interpreter 2\Capabilities"
REGISTERED = r"Software\RegisteredApplications"
LABEL = "Calix Interpreter 2.0"
FORMATS = ("md", "markdown", "txt", "docx", "epub", "pdf")


class Registry:
    def __init__(self):
        import winreg
        self.api = winreg

    def read(self, path, name=""):
        w = self.api
        try:
            with w.OpenKey(w.HKEY_CURRENT_USER, path, 0, w.KEY_READ | w.KEY_WOW64_64KEY) as key:
                data, kind = w.QueryValueEx(key, name)
                return data if kind == w.REG_SZ else None
        except FileNotFoundError:
            return None

    def write(self, path, name, value):
        if self.read(path, name) == value:
            return False
        w = self.api
        with w.CreateKeyEx(w.HKEY_CURRENT_USER, path, 0, w.KEY_SET_VALUE | w.KEY_WOW64_64KEY) as key:
            w.SetValueEx(key, name, 0, w.REG_SZ, value)
        return True

    def forget(self, path, name=None):
        w = self.api
        try:
            if name is None:
                w.DeleteKeyEx(w.HKEY_CURRENT_USER, path, w.KEY_WOW64_64KEY)
            else:
                with w.OpenKey(w.HKEY_CURRENT_USER, path, 0, w.KEY_SET_VALUE | w.KEY_WOW64_64KEY) as key:
                    w.DeleteValue(key, name)
        except FileNotFoundError:
            pass


def register_reader(reg, root):
    """Both Windows 'Open with' identities must resolve to the same 2.0 binary."""
    reader = root / READER
    icon = f'"{reader}",0'
    command = f'"{reader}" "%1"'
    changed = False

    def put(key, value, name=""):
        nonlocal changed
        changed |= reg.write(key, name, value)

    app = CLASSES + "\\" + APPLICATION
    put(app, LABEL, "FriendlyAppName")
    put(app + r"\DefaultIcon", icon)
    put(app + r"\shell\open\command", command)
    put(CAPS, LABEL, "ApplicationName")
    put(CAPS, "Calix Interpreter", "ApplicationDescription")
    put(CAPS, icon, "ApplicationIcon")
    for ext in FORMATS:
        prog = "Calix.Interpreter." + ext.upper()
        key = CLASSES + "\\" + prog
        assoc = CLASSES + "\\." + ext
        put(key, "Markdown 문서" if ext in ("md", "markdown") else ext.upper() + " 문서")
        put(key + r"\Application", LABEL, "ApplicationName")
        put(key + r"\Application", icon, "ApplicationIcon")
        put(key + r"\DefaultIcon", icon)
        put(key + r"\shell\open\command", command)
        put(app + r"\SupportedTypes", "", "." + ext)
        put(assoc + r"\OpenWithProgids", "", prog)
        put(CAPS + r"\FileAssociations", prog, "." + ext)
        # Windows UserChoice remains authoritative. Do not replace an unrelated editor.
        if ext in ("md", "markdown"):
            default = reg.read(assoc) or ""
            if not default or default.casefold() in {prog.casefold(), APPLICATION.casefold(),
                                                      "calix.interpreter.md", "calix.interpreter.markdown"}:
                put(assoc, prog)
    put(REGISTERED, CAPS, LABEL)
    return changed


def _plain(path, *, directory=False):
    import stat
    entry = path.lstat()
    return not (getattr(entry, "st_file_attributes", 0) & 0x400) and (
        stat.S_ISDIR(entry.st_mode) if directory else stat.S_ISREG(entry.st_mode) and entry.st_nlink == 1)


def installed(reg, local, executable):
    # Installed beta shortcuts and pins point to the original directory. A
    # completed upgrade must still have the stable registration and app ID.
    root = executable.parent
    if root not in (local / "Programs" / PRODUCT, local / "Programs" / BETA_FOLDER):
        return None
    if (not local.is_absolute() or executable != root / "calix-engine.exe"
            or reg.read(CURRENT, "AppId") != APP_ID or reg.read(CURRENT, "Publisher") != "Lutein Studio"
            or reg.read(CURRENT, "DisplayVersion") != VERSION or reg.read(CURRENT, "DisplayName") != PRODUCT
            or reg.read(CURRENT, "InstallLocation") != f'"{root}"'):
        return None
    if any(not _plain(p, directory=True) for p in [local, root.parent, root]):
        return None
    if any(not _plain(root / name) for name in ("Calix.exe", "calix-engine.exe", READER, "aurora-preview.id")):
        return None
    if (root / "aurora-preview.id").read_bytes() != APP_ID.encode("ascii"):
        return None
    return root


def legacy_identity(reg):
    version = reg.read(OLD, "DisplayVersion") or ""
    if (not re.fullmatch(r"1\.\d+\.\d+(?:-(?:beta|rc)\.\d+)?", version, flags=re.ASCII)
            or reg.read(OLD, "Publisher") != "Lutein Studio"
            or reg.read(OLD, "DisplayName") not in
            {n for p in ("Calix", "Calix Aurora") for n in (p, f"{p} ({version})")}):
        return None
    path = Path((reg.read(OLD, "InstallLocation") or "").strip('"'))
    if (not path.is_absolute() or path == path.parent or ".." in path.parts
            or reg.read(OLD, "UninstallString") != f'"{path / "uninstall.exe"}"'):
        return None
    return version, path


def finish_registration(reg, old):
    # Re-read after the native operation. An installation racing this one wins.
    if not old or legacy_identity(reg) != old:
        return False
    _, root = old
    for name in ("Calix.exe", "calix-desktop.exe", "calix-engine.exe", READER, "uninstall.exe", "calix-remove-core.exe"):
        try:
            (root / name).lstat()
            return False
        except FileNotFoundError:
            pass
    for key in (r"Software\Lutein Studio\Calix", r"Software\Lutté Laurent\Calix"):
        if (reg.read(key) or "").strip('"') == str(root):
            reg.forget(key, "")
    key = r"Software\Microsoft\Windows\CurrentVersion\Run"
    command = reg.read(key, "Calix") or ""
    if any(command == f'"{root / exe}"' or command.startswith(f'"{root / exe}" ')
           for exe in ("Calix.exe", "calix-desktop.exe")):
        reg.forget(key, "Calix")
    reg.forget(OLD)
    return True


def _native_cleanup(reg, root, state):
    # Only the new, hash-checked preview shell accepts this maintenance operation.
    from engine_upgrade import _hash
    shell = root / "uninstall.exe"
    digest = reg.read(CURRENT, "HandoffSHA256")
    if not digest or not _plain(shell) or _hash(shell).hex() != digest:
        return False
    env = os.environ.copy()
    for key in ("WEBVIEW2_USER_DATA_FOLDER", "CALIX_PREVIEW_ROOT", "CALIX_V1_LOCAL", "CALIX_V1_ROAMING",
                "CALIX_UNINSTALL_DIR", "CALIX_SETUP_STATUS"):
        env.pop(key, None)
    result = subprocess.run([str(shell), "/CALIX-HANDOFF-V1"], input=state.encode("ascii"), env=env,
                            cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            creationflags=subprocess.CREATE_NO_WINDOW, timeout=120, check=False)
    return result.returncode == 0


def apply(upgrade, reg, root, *, notify, cleanup=_native_cleanup):
    # File associations can always be repaired. Removing the previous installation
    # additionally requires an independent verified 2.0 profile, or no 1.x data.
    if register_reader(reg, root):
        notify()
    old = legacy_identity(reg)
    if not old:
        return "ready"
    proof = upgrade.handoff_proof()
    if not proof or upgrade.closing.is_set() or legacy_identity(reg) != old:
        return "deferred"
    # A power loss can leave only the old uninstall entry behind. Resume only
    # the exact operation previously started, after rechecking the profile.
    receipt = f"{old[0]}|{old[1]}"
    resuming = reg.read(CURRENT, "RetiringLegacy") == receipt
    reg.write(CURRENT, "RetiringLegacy", receipt)
    if ((resuming and finish_registration(reg, old))
            or (cleanup(reg, root, proof) and finish_registration(reg, old))):
        reg.forget(CURRENT, "RetiringLegacy")
        notify()
        return "retired"
    return "pending"


def launch(upgrade):
    if os.name != "nt" or not getattr(sys, "frozen", False):
        return

    def work():
        try:
            reg = Registry()
            root = installed(reg, upgrade.local, Path(sys.executable))
            if not root or upgrade.closing.is_set():
                return
            def refresh():
                ctypes.windll.shell32.SHChangeNotify(0x08000000, 0, None, None)
            upgrade.program_status = apply(upgrade, reg, root, notify=refresh)
        except (OSError, ValueError, subprocess.SubprocessError):
            # Nothing about Windows maintenance may interrupt sign-in or unlock.
            upgrade.program_status = "pending"

    threading.Thread(name="AuroraHandoff", target=work, daemon=True).start()
