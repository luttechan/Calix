"""Independent parser and renderer verification for T01, T02 and T06."""
from pathlib import Path
import sys
import subprocess
from zipfile import ZipFile
import io

from pypdf import PdfReader
from PIL import Image

out = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[3]/"desktop/.build/interpreter-qa/tauri-pdf"
assert len(PdfReader(out/"range-print.pdf").pages)==3
assert len(PdfReader(out/"marked-print.pdf").pages)==1
marks=[]
for filename in ("editable","fixed","shrink"):
    path=out/(filename+".pdf")
    pdf=PdfReader(path)
    assert len(pdf.pages)==5
    marked=pdf.pages[1]
    if filename!="shrink":
        assert [p.rotation for p in pdf.pages]==[0,90,0,0,0]
        for p, phrase in zip(pdf.pages, ["Existing 3","/   01","Existing 1","/   03","/   04"]):
            assert phrase in p.extract_text()
    else:
        assert marked.mediabox.width>marked.mediabox.height
    if filename=="editable":
        note=marked["/Annots"][0].get_object()
        assert str(note["/Contents"])=="중요한 문장 두 줄" and len(note["/QuadPoints"])==16
    else:
        assert not marked.get("/Annots")
    subprocess.run(["pdftoppm","-f","2","-l","2","-singlefile","-png","-scale-to","920",str(path),str(out/filename)],check=True)
    im=Image.open(out/(filename+".png")).convert("RGB")
    assert im.width>im.height
    pixels=[(x,y) for x in range(im.width) for y in range(im.height) if (lambda r,g,b:r>205 and g>=180 and b<205 and r-b>47)(*im.getpixel((x,y)))]
    assert len(pixels)>3000,filename
    marks.append(tuple(round(sum(x[i] for x in pixels)/len(pixels)) for i in (0,1)))
assert all(abs(x[0]-marks[0][0])<5 and abs(x[1]-marks[0][1])<8 for x in marks),marks
with ZipFile(out/"parts.zip") as parts:
    assert len(parts.namelist())==5
    for entry in parts.namelist():
        assert len(PdfReader(io.BytesIO(parts.read(entry))).pages)==1
assert Image.open(out/"native-pixels.png").size==(1500,790)
assert Image.open(out/"crop.png").size!=(1500,790)
print("T06 PASS, other viewer marks",marks)
