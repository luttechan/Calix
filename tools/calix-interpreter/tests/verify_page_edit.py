"""Independent checks of the PDFs written by page-edit.mjs (no input files changed)."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from pypdf import PdfReader


def verify_labels(page, label):
    # A valid ToUnicode mapping can still point at empty or corrupt outlines.
    # Render the annotated blank page in an independent engine and require four
    # separate clusters of ink (오, 답, 정, 리) on the expected text line.
    import pypdfium2 as pdfium

    with pdfium.PdfDocument(str(folder / label)) as doc:
        sheet = doc[page]
        try:
            bitmap = sheet.render(scale=3)
            try:
                im = bitmap.to_pil().convert("L")
                left, top, right, bottom = im.point(lambda v: 255 if v < 190 else 0).getbbox()
                assert 0.13 <= left / im.width <= 0.15
                assert 0.13 <= top / im.height <= 0.17
                assert right - left > 140 and bottom - top > 25
                for delta in (14, 56, 111, 153):
                    assert im.crop((left + delta - 10, top, left + delta + 10, bottom)).getextrema()[0] < 160
            finally:
                bitmap.close()
        finally:
            sheet.close()


folder = Path(__file__).resolve().parents[3] / "desktop/.build/interpreter-qa/tauri-pdf"
edited = PdfReader(folder / "edited.pdf")
assert len(edited.pages) == 6
assert [p.rotation for p in edited.pages] == [0, 90, 0, 0, 0, 0]
labels = ("/   02", "/   02", "/   03", "/   01", "Existing 2", "/   05")
for page, label in zip(edited.pages, labels):
    assert label in page.extract_text()
assert b" re" not in edited.pages[0].get_contents().get_data().split(b"Q")[-1]
for phrase in ("다음 주 복습", "도표 확인"):
    assert phrase in edited.pages[1].extract_text(), edited.pages[1].extract_text()[-100:]
    assert phrase not in edited.pages[0].extract_text()
with ZipFile(folder / "edited-parts.zip") as parts:
    assert len(parts.namelist()) == 6
    for i, n in enumerate(sorted(parts.namelist())):
        pdf = PdfReader(BytesIO(parts.read(n)))
        assert len(pdf.pages) == 1
        assert labels[i] in pdf.pages[0].extract_text()
        assert pdf.pages[0].rotation == edited.pages[i].rotation
        assert ("다음 주 복습" in pdf.pages[0].extract_text()) == (i == 1)
compressed = PdfReader(folder / "edited-compressed.pdf")
assert len(compressed.pages) == 6
assert "다음 주 복습" in compressed.pages[1].extract_text()
for suffix in ["", "-shrink"]:
    pdf = PdfReader(folder / ("cropped" + suffix + ".pdf"))
    assert len(pdf.pages) == 9
    expected = [0, 90, 180, 270] if not suffix else [0] * 4
    assert [p.rotation for p in pdf.pages[:4]] == expected
    source = pdf.pages[4].mediabox
    blank = pdf.pages[5]
    assert abs(blank.mediabox.width - source.width) < 1
    assert abs(blank.mediabox.height - source.height) < 1
    assert "오답 정리" in blank.extract_text(), blank.extract_text()
    verify_labels(5, "cropped" + suffix + ".pdf")
    for i, p in enumerate(pdf.pages[:4]):
        w, h = float(p.cropbox.width), float(p.cropbox.height)
        if suffix and i % 2:
            w, h = h, w
        assert abs(w / float(source.width) - .726) < .007, w
        assert abs(h / float(source.height) - .455) < .007, h
        if not suffix:
            assert "/   01" in p.extract_text()
            assert abs(float(p.cropbox.left) / float(source.width) - .068) < .006
            assert abs(float(p.cropbox.bottom) / float(source.height) - .48) < .006
print("PASS searchable Korean, page order, copy isolation, split, compression, blank pages and crop coordinates")
