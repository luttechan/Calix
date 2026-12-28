"""Check frozen source identity and a real packaged stdio round trip."""

from pathlib import Path
import sys, types, marshal, json, subprocess, tempfile, hashlib
from PyInstaller.archive.readers import CArchiveReader

ROOT = Path(__file__).resolve().parents[2]


def signature(value):
    if isinstance(value, types.CodeType):
        return (
            value.co_code,
            value.co_names,
            value.co_varnames,
            tuple(signature(x) for x in value.co_consts),
        )
    return value


def check(exe):
    version = json.loads((ROOT / "desktop/src-tauri/tauri.conf.json").read_text(encoding="utf-8"))["version"]
    exe = Path(exe)
    archive = CArchiveReader(str(exe))
    pyz = archive.open_embedded_archive(
        next(n for n in archive.toc if n.lower().endswith(".pyz"))
    )
    modules = []
    for name in pyz.toc:
        if name == "learning_calendar":
            path = ROOT / "learning_calendar/__init__.py"
        elif name.startswith("learning_calendar."):
            path = ROOT / (name.replace(".", "/") + ".py")
        elif name.startswith("engine_"):
            path = ROOT / "desktop" / (name + ".py")
        else:
            continue
        assert path.is_file(), name
        assert signature(pyz.extract(name)) == signature(
            compile(path.read_bytes(), str(path), "exec")
        ), name
        modules.append(name)
    for required in (
        "engine_api",
        "engine_cloud",
        "engine_profiles",
        "learning_calendar.course_document",
        "engine_account_import",
        "learning_calendar.account_keys",
        "learning_calendar.cloud_snapshot",
        "learning_calendar.cloud_decision",
        "learning_calendar.cloud_records",
        "learning_calendar.cloud_workspace",
        "learning_calendar.calix_cloud_client",
        "engine_utility",
        "engine_runtime",
        "engine_transport",
        "engine_updates",
        "engine_reset",
        "engine_webview",
        "engine_diagnostics",
        "engine_maintenance",
        "engine_upgrade",
        "learning_calendar.dom_videos",
        "learning_calendar.media_types",
        "learning_calendar.timetable_terms",
        "learning_calendar.reminders",
        "learning_calendar.worker",
        "learning_calendar.canvas_modules",
        "learning_calendar.attendance",
        "learning_calendar.focus",
        "learning_calendar.sync",
        "learning_calendar.secure_db",
        "learning_calendar.app_security",
        "learning_calendar.grades",
        "learning_calendar.anki",
        "learning_calendar.anki_rewards",
        "learning_calendar.home_stars",
        "learning_calendar.star_catalog",
        "learning_calendar.vesper_pairing",
        "learning_calendar.vesper_transfer",
        "learning_calendar.vesper_records",
    ):
        assert required in modules, required
    assert (
        exe.parent / "_internal/learning_calendar/media_types.json"
    ).read_bytes() == (ROOT / "learning_calendar/media_types.json").read_bytes()
    for module in ("olefile", "olefile.olefile"):
        assert module in pyz.toc, module
    assert (exe.parent / "_internal/olefile/LICENSE.txt").is_file()
    if __package__:
        from .check_catalog import check_catalog
    else:
        from check_catalog import check_catalog
    check_catalog(exe)
    assert signature(marshal.loads(archive.extract("engine_main"))) == signature(
        compile((ROOT / "desktop/engine_main.py").read_bytes(), "engine_main", "exec")
    )
    with tempfile.TemporaryDirectory(prefix="calix-engine-check-") as folder:
        requests = [
            dict(id=1, method="bootstrap", params={}),
            dict(id=2, method="vault.state", params={}),
            dict(id=3, method="vesper.pairing.preview", params={}),
            dict(id=5, method="vesper.transfer.addresses", params={}),
            dict(id=6, method="preferences.save", params={"developer_mode": True, "developer_acknowledged": True}),
            dict(id=7, method="diagnostics.ping", params={}),
            dict(id=8, method="diagnostics.metrics", params={}),
            dict(id=4, method="quit", params={}),
        ]
        completed = subprocess.run(
            [str(exe), "--data-dir", folder],
            input="".join(json.dumps(r) + "\n" for r in requests),
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=30,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        assert completed.returncode == 0, completed.stderr
        responses = [json.loads(line) for line in completed.stdout.splitlines()]
        assert (
            next(r for r in responses if r.get("id") == 1)["result"]["version"]
            == version
        )
        assert (
            next(r for r in responses if r.get("id") == 2)["result"]["initialized"]
            is False
        )
        pairing = next(r for r in responses if r.get("id") == 3)["result"]
        assert isinstance(next(r for r in responses if r.get("id") == 5)["result"], list)
        assert next(r for r in responses if r.get("id") == 7)["result"] is True
        assert next(r for r in responses if r.get("id") == 8)["result"]["rss_mb"] > 0
        qr_rows = pairing["rows"]
        assert pairing["expiresAt"] > 0 and len(qr_rows) >= 21
        assert all(len(row) == len(qr_rows) and set(row) <= {"0", "1"} for row in qr_rows)
        assert (exe.parent / "_internal/licenses/qrcodegen/qrcodegen-MIT.txt").is_file()
    with tempfile.TemporaryDirectory(prefix="calix-encryption-check-") as folder:
        password = "Packaged security fixture 160!"
        policy = dict(main=True, timetable=True, grades=True, idle_minutes=5)

        def exchange(requests):
            completed = subprocess.run(
                [str(exe), "--data-dir", folder],
                input="".join(json.dumps(request) + "\n" for request in requests),
                text=True, encoding="utf-8", capture_output=True, timeout=40,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            assert completed.returncode == 0, completed.stderr
            values = [json.loads(line) for line in completed.stdout.splitlines()]
            assert not any(value.get("error") for value in values), values
            return {value["id"]: value["result"] for value in values if "id" in value}

        exchange([
            dict(id=1, method="security.setup", params=dict(password=password, policy=policy)),
            dict(id=2, method="security.unlock", params=dict(password=password, scope="grades")),
            dict(id=3, method="grades.save", params=dict(title="Encrypted fixture", credits=3, grade="A+")),
            dict(id=4, method="quit", params={}),
        ])
        assert not (Path(folder) / "learning.db").read_bytes().startswith(b"SQLite format 3")
        values = exchange([
            dict(id=1, method="bootstrap", params={}),
            dict(id=2, method="security.unlock", params=dict(password=password, scope="grades")),
            dict(id=3, method="grades.read", params={}),
            dict(id=4, method="quit", params={}),
        ])
        assert values[1]["security"]["locked"]
        assert values[3]["summary"]["gpa"] == "4.50"
    with tempfile.TemporaryDirectory(prefix="calix-open-pipe-check-") as folder:
        process = subprocess.Popen(
            [str(exe), "--data-dir", folder],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        try:
            process.stdin.write(b'{"id":77,"method":"quit","params":{}}\n')
            process.stdin.flush()
            assert json.loads(process.stdout.readline()) == dict(id=77, result=True)
            assert process.wait(timeout=15) == 0, process.stderr.read().decode(
                "utf-8", "replace"
            )
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()
            process.stdin.close()
            process.stdout.close()
            process.stderr.close()
    result = dict(
        source_matches_exe=True,
        embedded_modules=len(modules),
        stdio_round_trip=True,
        clean_exit=True,
        encrypted_restart=True,
    )
    print(json.dumps(result))
    return result


if __name__ == "__main__":
    check(sys.argv[1])
