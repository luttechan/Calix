"""Run the bundled PDF reader in a separate, time-limited helper.

It returns only bibliographic fields or a raster page. It does not load profiles,
evaluate document actions, follow links, or access the network.
"""
import base64
import json
from pathlib import Path
import re
import unicodedata
import sys


def _page_text(doc, index):
    raw = doc.getAllText(index).text()[:90000]
    return unicodedata.normalize("NFC", "\n".join(
        " ".join("".join(c if c.isprintable() else " " for c in line).split())
        for line in raw.splitlines() if line.strip()
    ))


def _matches(doc, term):
    # Literal text only. Nothing is indexed, written out or sent to a service.
    pattern = re.compile(re.escape(unicodedata.normalize("NFC", " ".join(term.split()))), re.I)
    count = min(doc.pageCount(), 4000)
    matches = []
    for index in range(count):
        text = " ".join(_page_text(doc, index).split())
        match = pattern.search(text)
        if match:
            matches.append(dict(page=index + 1, excerpt=text[max(0,match.start()-39):match.end()+55]))
            if len(matches) >= 100:
                return dict(matches=matches, truncated=index + 1 < doc.pageCount())
    return dict(matches=matches, truncated=count < doc.pageCount())


def inspect(filename, page, term=""):
    from PySide6.QtCore import QBuffer, QIODevice, QSize
    from PySide6.QtPdf import QPdfDocument

    doc = QPdfDocument()
    try:
        if doc.load(str(filename)) != QPdfDocument.Error.None_ or not doc.pageCount():
            return {}
        if term:
            return _matches(doc, term)
        if page:
            from PySide6.QtGui import QImage, QPainter
            if not 1 <= page <= doc.pageCount():
                return {}
            size = doc.pagePointSize(page - 1)
            # PDFs frequently do not paint the page background. Composite over
            # white before display and cap the transfer even for dense scans.
            for edge in (1680, 1120):
                ratio = edge / max(size.width(), size.height(), 1)
                bounds = QSize(max(1, round(size.width()*ratio)), max(1, round(size.height()*ratio)))
                layer = doc.render(page - 1, bounds)
                if layer.isNull():
                    return {}
                image = QImage(bounds, QImage.Format.Format_RGB888)
                image.fill(0xffffff)
                painter = QPainter(image)
                painter.drawImage(0, 0, layer)
                painter.end()
                output = QBuffer()
                if not output.open(QIODevice.OpenModeFlag.WriteOnly) or not image.save(output, "PNG"):
                    return {}
                if output.size() <= 4 * 1024 * 1024:
                    return dict(png=base64.b64encode(bytes(output.data())).decode("ascii"),
                                pages=doc.pageCount(), text=_page_text(doc, page-1))
            return {}
        meta = QPdfDocument.MetaDataField
        def text(key):
            return " ".join(str(doc.metaData(key) or "").split())[:300]
        return dict(title=text(meta.Title), author=text(meta.Author), pages=doc.pageCount(),
                    keywords=text(meta.Keywords))
    finally:
        doc.close()


def worker():
    from PySide6.QtCore import QCoreApplication

    app = QCoreApplication([])
    for request in sys.stdin.buffer:
        try:
            if len(request) > 32768:
                break
            message = json.loads(request)
            name, page, term = message if len(message) == 3 else (*message, "")
            if not isinstance(term, str) or len(term)>120:
                raise ValueError()
            path = Path(name)
            if (type(page) is not int or page < 0 or not path.is_absolute() or
                    path.suffix.lower() != ".pdf" or not path.is_file()):
                raise ValueError()
            value = inspect(path, page, term)
        except Exception:
            value = {}
        print(json.dumps(value, ensure_ascii=True, separators=(",", ":")), flush=True)
    return 0
