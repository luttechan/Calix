"""On-demand Atom metadata lookups. One outbound connection at a time."""
from collections import OrderedDict
import re
import threading
import time
from uuid import uuid4
from xml.etree import ElementTree as ET

from .research import _need, STALE

ENDPOINT = "https://export.arxiv.org/api/query"
QUERY = "논문 제목, 저자 또는 arXiv ID를 확인하세요."
UNAVAILABLE = "arXiv 검색에 실패했습니다. 잠시 후 다시 시도하세요."
THROTTLED = "arXiv 요청이 많습니다. 잠시 후 다시 시도하세요."
OPEN_ERROR = "브라우저를 열지 못했습니다."
PAGE = 10
FIELDS = {"all", "ti", "au", "abs", "cat", "id"}
IDENT = re.compile(r"(?:[0-9]{4}\.[0-9]{4,5}|[a-zA-Z][a-zA-Z0-9.-]{0,39}/[0-9]{7})(?:v[1-9][0-9]{0,4})?")
_PREFIX = re.compile(r"^(?:arxiv:\s*|https?://(?:www\.)?arxiv\.org/(?:abs|pdf)/)", re.I)
_NS = {"a": "http://www.w3.org/2005/Atom", "x": "http://arxiv.org/schemas/atom",
       "s": "http://a9.com/-/spec/opensearch/1.1/"}
_gate = threading.Lock()
_next = 0.0


def identifier(raw):
    _need(isinstance(raw, str) and bool(IDENT.fullmatch(raw)), QUERY)
    return raw


def parameters(p):
    raw, field, start = p.get("q"), p.get("field", "all"), p.get("start", 0)
    sort = p.get("sort", "relevance")
    _need(type(start) is int and 0 <= start < 1000 and start % PAGE == 0, QUERY)
    _need(isinstance(field, str) and field in FIELDS and sort in ("relevance", "submittedDate"), QUERY)
    _need(isinstance(raw, str) and 1 <= len(raw) <= 220 and raw.strip() and raw.isprintable(), QUERY)
    q = " ".join(raw.split())
    candidate = _PREFIX.sub("", q).removesuffix(".pdf")
    if field == "id" or _PREFIX.match(q) or (field == "all" and IDENT.fullmatch(candidate)):
        _need(start == 0, QUERY)
        return {"id_list": identifier(candidate), "max_results": 1}
    _need(not any(s in q for s in ("\\", "://", "\x00")) and not q.startswith(("/", "~")), QUERY)
    if field == "cat":
        _need(re.fullmatch(r"[a-zA-Z][a-zA-Z0-9.\-]{0,39}", q), QUERY)
    # Default is term-wise AND. Quoting the whole field asks for an exact phrase.
    if q.startswith('"') and q.endswith('"') and len(q) >= 3 and q.count('"') == 2:
        query = f"{field}:{q}"
    else:
        _need('"' not in q and len(q.split()) <= 24, QUERY)
        query = " AND ".join(f"{field}:{word}" for word in q.split())
    return dict(search_query=query, start=start, max_results=PAGE, sortBy=sort, sortOrder="descending")


def _clean(text, n):
    return " ".join("".join(c if c.isprintable() else " " for c in (text or "")).split())[:n]


def parse_feed(data, start=0):
    _need(len(data) <= 2_000_000, UNAVAILABLE)
    text = data.decode("utf-8-sig")
    _need(not re.search(r"<!\s*(?:DOCTYPE|ENTITY)|\x00", text, re.I), UNAVAILABLE)
    feed = ET.fromstring(text)
    _need(feed.tag == "{%s}feed" % _NS["a"], UNAVAILABLE)
    rows = []
    for entry in feed.findall("a:entry", _NS)[:PAGE]:
        def value(name, n):
            return _clean(entry.findtext(name, "", _NS), n)

        handle = _PREFIX.sub("", value("a:id", 160))
        if not IDENT.fullmatch(handle):
            if "errors" in handle:
                raise ValueError(QUERY)
            continue
        title = value("a:title", 300)
        if not title:
            continue
        authors = [_clean(a.text, 180) for a in entry.findall("a:author/a:name", _NS) if a.text]
        author = "; ".join(authors)
        if len(author) > 300:
            author = author[:289].rsplit("; ", 1)[0] + " et al."
        doi = value("x:doi", 201)
        year = value("a:published", 4)
        rows.append(dict(arxiv=handle, title=title, author=author, note=value("a:summary", 12000),
                         year=year if re.fullmatch(r"[12][0-9]{3}", year) else "",
                         venue=value("x:journal_ref", 180) or "arXiv",
                         doi=doi if re.fullmatch(r"10\.[0-9]{4,9}/[^\s]+", doi) and len(doi) <= 200 else "",
                         categories=[_clean(v.get("term"), 40) for v in entry.findall("a:category", _NS)[:8]]))
    total = feed.findtext("s:totalResults", "", _NS)
    return dict(rows=rows, total=int(total) if re.fullmatch(r"[0-9]{1,9}", total) else start + len(rows), start=start)


def fetch(params, stop):
    import requests
    global _next
    with _gate:
        if stop.wait(max(0, _next - time.monotonic())):
            return None
        _next = time.monotonic() + 3.1
        with requests.get(ENDPOINT, params=params, stream=True, allow_redirects=False, timeout=(7, 20),
                          headers={"User-Agent": "CalixAurora (https://luttechan.github.io/calix/)",
                                   "Accept": "application/atom+xml, application/xml"}) as res:
            if res.status_code in (429, 503):
                _next = max(_next, time.monotonic() + 12)
                raise ValueError(THROTTLED)
            _need(res.status_code == 200, UNAVAILABLE)
            data = bytearray()
            until = time.monotonic() + 35
            for block in res.iter_content(32768):
                if stop.is_set():
                    return None
                _need(time.monotonic() < until and len(data) + len(block) <= 2_000_000, UNAVAILABLE)
                data.extend(block)
            return parse_feed(data, params.get("start", 0))


class Search:
    def __init__(self, context, params, cached):
        self.id = uuid4().hex
        self.context, self.params = context, params
        self.stop = threading.Event()
        self.error = ""
        self.result = cached
        self.done = bool(cached)
        if not self.done:
            threading.Thread(target=self._work, name="Calix arXiv metadata", daemon=True).start()

    def _work(self):
        try:
            self.result = fetch(self.params, self.stop)
        except Exception as exc:
            self.error = str(exc) if str(exc) in (QUERY, THROTTLED) else UNAVAILABLE
        finally:
            self.done = True


def clear(api):
    if getattr(api, "arxiv_job", None):
        api.arxiv_job.stop.set()
    api.arxiv_job = None
    api.arxiv_cache = OrderedDict()


def dispatch(api, method, p):
    if method == "research.arxiv_open":
        import webbrowser
        handle = identifier(p.get("id"))
        _need(webbrowser.open("https://arxiv.org/abs/" + handle), OPEN_ERROR)
        return True
    if method == "research.arxiv_search":
        params = parameters(p)
        if not hasattr(api, "arxiv_cache"):
            clear(api)
        if api.arxiv_job:
            api.arxiv_job.stop.set()
        cached = api.arxiv_cache.get((p["context"], tuple(params.items())))
        hit = cached[1] if cached and time.monotonic() - cached[0] < 900 else None
        api.arxiv_job = Search(p["context"], params, hit)
        return dict(job=api.arxiv_job.id)
    job = getattr(api, "arxiv_job", None)
    _need(job and job.id == p.get("job") and job.context == p["context"], STALE)
    if method == "research.arxiv_cancel":
        job.stop.set()
        api.arxiv_job = None
        return True
    _need(method == "research.arxiv_poll", STALE)
    if not job.done:
        return dict(done=False)
    api.arxiv_job = None
    _need(not job.error and job.result, job.error or UNAVAILABLE)
    key = (job.context, tuple(job.params.items()))
    if key not in api.arxiv_cache:
        api.arxiv_cache[key] = time.monotonic(), job.result
        if len(api.arxiv_cache) > 12:
            api.arxiv_cache.popitem(last=False)
    return dict(done=True, **job.result)
