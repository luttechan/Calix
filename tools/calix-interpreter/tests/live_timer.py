"""Optional 10-minute T09 transport check on Windows. No existing profile is used."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT / "desktop"), str(ROOT)]
from engine_api import EngineAPI
from engine_reader import ReaderServer
from PySide6.QtCore import QCoreApplication


def check(test_binary):
    app = QCoreApplication([])
    with tempfile.TemporaryDirectory(prefix="calix-reader-T09-") as test:
        folder = Path(test)
        api = EngineAPI(folder)
        library = folder / "library"
        pipe = ReaderServer(api, lambda: None, library)
        (library / "qa-only").touch()
        before = api.focus.rewards()["points"]
        state = api.dispatch("focus.command", {"action":"begin","mode":"pomodoro","work":10,"short":5,"long":15,
                                            "activity":"T09"})
        session = state["session_id"]
        start = time.monotonic()
        helper = subprocess.Popen([test_binary, "--ignored", "--nocapture", "--exact", "study::live_pomodoro"],
                                  env=dict(os.environ, CALIX_QA_LIBRARY=str(library)))
        try:
            connected = False
            while helper.poll() is None:
                app.processEvents()
                if pipe.link.links:
                    assert set(pipe.link.links.values())=={session}
                    connected = True
                api.focus.tick()
                assert time.monotonic()-start < 640
                time.sleep(0.04)
            assert helper.returncode==0 and connected
            state=api.dispatch("focus.state", {})
            assert state["session_id"]==session and state["finished"]
            assert sum(day["seconds"] for day in api.focus.totals())==600
            assert api.focus.rewards()["points"]-before==1
            assert api.focus.history()[0]["title"]=="T09"
            print("T09 Windows named pipe PASS.",round(time.monotonic()-start,2),"wall seconds, 600 credited, +1 point.")
        finally:
            if helper.poll() is None:
                helper.terminate()
                helper.wait(4)
            pipe.close()
            api.close()


if __name__=="__main__":
    check(sys.argv[1])
