"""Import into a new disposable Anki collection. Never open an installed profile."""
from pathlib import Path
import sys,tempfile
from anki.collection import Collection, ImportCsvRequest
path=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix="calix-anki-") as d:
    c=Collection(str(Path(d)/"test.anki2"))
    try:
        meta=c.get_csv_metadata(str(path),None)
        print("metadata",str(meta)[:580])
        log=c.import_csv(ImportCsvRequest(path=str(path),metadata=meta))
        assert c.note_count()==1 and c.card_count()==1
        note=c.get_note(c.find_notes("")[0])
        print("Anki",note.fields)
        assert len(note.fields)==2 and note.fields[0]=="study"
        back=note.fields[1]
        assert all(s in back for s in ("공부하다","Study groups","comprehension","A simple study","easier","review.pdf","1쪽","2쪽","&lt;sample&gt;"))
        print("T08 PASS. One note, one card, two quotations with sources.")
    finally:
        c.close()
