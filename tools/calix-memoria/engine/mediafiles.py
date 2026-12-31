"""Resolve card resources against the active profile. Input HTML stays inert."""
from __future__ import annotations

import hashlib
import html
import os
from pathlib import Path
import re
import secrets
import unicodedata
from urllib.parse import quote, unquote

from bs4 import BeautifulSoup, Comment
from anki.sound import SoundOrVideoTag, TTSTag, strip_av_refs
from anki.utils import strip_html
if __package__:
    from .template_actions import actions
    from .profiles import require, ordinary, Problem
else:
    from template_actions import actions
    from profiles import require, ordinary, Problem

IMAGE = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".bmp", ".svg", ".apng"}
SOUND = {".mp3", ".ogg", ".flac", ".wav", ".aac", ".m4a", ".opus", ".weba", ".oga"}
VIDEO = {".mp4", ".m4v", ".webm", ".mov", ".ogv"}
FONTS = {".woff", ".woff2", ".ttf", ".otf"}
PLAYABLE = SOUND | VIDEO
MEDIA = IMAGE | PLAYABLE | FONTS | {".css", ".ico", ".jxl", ".3gp", ".aif", ".aiff", ".mkv"}
SAFE_ELEMENTS = set(("a abbr address article aside b bdi bdo blockquote br caption center cite code "
                     "col colgroup data dd del details dfn div dl dt em figcaption figure font footer "
                     "h1 h2 h3 h4 h5 h6 header hr i img ins kbd label li mark ol p picture pre q "
                     "rp rt ruby rb rtc s samp section small source span strike strong style sub summary sup "
                     "table tbody td tfoot th thead time tr tt u ul var wbr audio video big "
                     "button main nav canvas select optgroup option input fieldset legend output "
                     "meter progress textarea hgroup dialog search menu slots "
                     "svg g path circle line polyline polygon rect ellipse text tspan defs "
                     "lineargradient radialgradient stop clippath mask use symbol pattern "
                     "math mrow msqrt mroot mn mi mo mtext mspace mfrac msup msub msubsup "
                     "ms mmultiscripts mover munder munderover mtable mtr mtd semantics annotation").split())
SAFE_ATTR = set(("align bgcolor border cellpadding cellspacing class color colspan dir face height id "
                 "lang loop muted open rowspan size start style title valign width alt controls preload "
                 "hidden role checked selected min max step disabled readonly multiple name value for "
                 "placeholder tabindex maxlength wrap rows cols scope datetime reversed translate "
                 "data-list type draggable contenteditable spellcheck "
                 "xmlns viewbox preserveaspectratio fill fill-rule fill-opacity stroke stroke-width "
                 "stroke-linecap stroke-linejoin stroke-opacity stroke-dasharray stroke-dashoffset "
                 "clip-path clip-rule transform d x y x1 y1 x2 y2 cx cy r rx ry pathlength "
                 "points opacity vector-effect font-family font-size font-weight text-anchor "
                 "dominant-baseline focusable version offset stop-color stop-opacity mask "
                 "gradientunits gradienttransform fr fx fy encoding display mathvariant").split())
SVG_CASE = {v.lower(): v for v in ("viewBox", "preserveAspectRatio", "gradientUnits",
                                    "gradientTransform", "pathLength", "linearGradient", "radialGradient", "clipPath")}
INPUTS = {"checkbox", "radio", "range", "number", "text", "button", "hidden", "color"}
TYPE = re.compile(r"\[\[type:([^\]]+)\]\]", re.IGNORECASE)
BLOCK_BREAK = re.compile(r"</?(?:br|p|div|li|tr|th|td|hr|h[1-6]|section|article|blockquote|pre)\b[^>]*>", re.I)


def permitted(name, extensions=MEDIA):
    return (name and len(name) <= 255 and name not in (".", "..") and
            not any(ch in '/\\:"<>|*?' or ord(ch) < 32 for ch in name)
            and not getattr(os.path, "isreserved", lambda _: False)(name)
            and (Path(name).suffix.lower() in extensions or (extensions is MEDIA and name == "_kanjilist.json")))


def local_file(p, extensions=MEDIA):
    return permitted(p.name, extensions) and ordinary(p) and p.stat().st_nlink == 1


def stable(p):
    item = p.stat()
    return (item.st_size, item.st_mtime_ns, item.st_ino)


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").digest()


def check_size(p):
    # The upstream media server accepts up to 100 MiB per file.
    return 0 < p.stat().st_size <= 100 * 1024 * 1024


def normalized(name):
    return unicodedata.normalize("NFC", name).casefold()


class MediaImport:
    """Read only top-level media. Never overwrite the active profile's files."""

    def __init__(self, col, folder: Path, *, only_missing=False, model_ids=None):
        require(folder.is_absolute() and ordinary(folder, True), "가져올 미디어 폴더를 선택하세요.")
        self.folder = folder
        self.target = Path(col.media.dir())
        require(ordinary(self.target, True), "이 서재의 미디어 폴더를 확인하세요.")
        require(not os.path.samefile(folder, self.target), "이미 이 폴더의 사진과 소리를 사용 중입니다.", "same")
        self.key = secrets.token_hex(16)
        self.rows = []
        self.errors = []
        self.conflicts = []
        self.total = self.skipped = self.same = self.processed = self.copied = self.size = self.renamed = 0
        names = {normalized(p.name): p for p in self.target.iterdir()}
        needed = {normalized(x["name"]) for x in style_references(col, folder,model_ids) if not x["present"]} if only_missing else None
        for candidate in folder.iterdir():
            if needed is not None and normalized(candidate.name) not in needed:
                continue
            self.total += 1
            try:
                if not (local_file(candidate) and check_size(candidate)):
                    self.skipped += 1
                    continue
                key = normalized(candidate.name)
                other = names.get(key)
                if other:
                    if (local_file(other) and candidate.stat().st_size == other.stat().st_size
                            and digest(candidate) == digest(other)):
                        self.same += 1
                    else:
                        self.conflicts.append(candidate.name)
                    continue
                snapshot = stable(candidate)
                self.rows.append((candidate, snapshot))
                self.size += snapshot[0]
                names[key] = candidate
            except OSError:
                self.skipped += 1

    def preview(self):
        return dict(token=self.key, folder=str(self.folder), files=self.total,
                    count=len(self.rows), bytes=self.size, same=self.same, skipped=self.skipped,
                    conflicts=len(self.conflicts), names=self.conflicts[:8])

    def apply(self, col, key):
        require(key == self.key and self.processed < len(self.rows), "가져올 파일을 다시 확인하세요.")
        require(ordinary(self.folder, True) and ordinary(self.target, True)
                and self.target == Path(col.media.dir()), "폴더가 변경되었습니다. 다시 선택하세요.")
        budget = 16 * 1024 * 1024
        for source, snapshot in self.rows[self.processed:self.processed+80]:
            self.processed += 1
            try:
                target = self.target / unicodedata.normalize("NFC", source.name)
                if not local_file(source) or stable(source) != snapshot or os.path.lexists(target):
                    self.errors.append(source.name)
                    continue
                result = col.media.add_file(str(source))
                if normalized(result) != normalized(source.name):
                    self.renamed += 1
                self.copied += 1
                budget -= snapshot[0]
                if budget <= 0:
                    break
            except Exception:
                self.errors.append(source.name)
        return dict(done=self.processed == len(self.rows), count=len(self.rows), processed=self.processed,
                    copied=self.copied, errors=len(self.errors), names=self.errors[:8], renamed=self.renamed)


def attach(col, path):
    require(local_file(path, IMAGE | PLAYABLE) and check_size(path), "사진과 음성, 동영상은 한 파일에 100MB까지 첨부할 수 있습니다.")
    filename = col.media.add_file(str(path))
    if path.suffix.lower() in IMAGE:
        return dict(name=filename, markup='<img src="' + html.escape(filename, quote=True) + '">')
    return dict(name=filename, markup="[sound:" + filename + "]")


def clipboard_image(col,data):
    import base64
    import binascii
    raw=data.get("data")
    require(isinstance(raw,str) and 0<len(raw)<=24*1024*1024,"붙여넣을 그림이 너무 큽니다. 파일로 첨부하세요.")
    try:
        img=base64.b64decode(raw,validate=True)
    except (ValueError,binascii.Error):
        raise Problem("그림을 읽을 수 없습니다.") from None
    if img.startswith(b"\x89PNG\r\n\x1a\n") and img.endswith(b"IEND\xaeB\x60\x82"):
        ext="png"
    elif img.startswith(b"\xff\xd8\xff") and img.endswith(b"\xff\xd9"):
        ext="jpg"
    else:
        raise Problem("PNG나 JPEG 이미지를 붙여넣으세요.")
    name="paste-"+hashlib.sha256(img).hexdigest()[:32]+"."+ext
    result=col.media.write_data(name,img)
    return dict(name=result,markup='<img src="'+html.escape(result,quote=True)+'">')


def pasted_markup(text):
    require(isinstance(text,str) and 0<len(text)<=1500000,"붙여넣을 내용이 너무 깁니다.")
    soup=BeautifulSoup(text,"html.parser")
    for el in soup.find_all(["script","style","svg","head","iframe","object","template","noscript"]):
        if el.name:
            el.decompose()
    for c in soup.find_all(string=lambda n:isinstance(n,Comment)):
        c.extract()
    for el in list(soup.find_all(True)):
        if el.name not in {"p","div","span","font","b","strong","i","em","u","s","sup","sub","br","code","pre",
                            "hr","ruby","rt","rp","ul","ol","li","blockquote","table","tr","th","td","thead","tbody",
                            "h1","h2","h3","h4","h5","h6","kbd","small","mark"}:
            el.unwrap()
            continue
        style=[]
        for pair in el.get("style","").split(";"):
            name,_,value=pair.partition(":")
            name,value=name.strip().lower(),value.strip()
            if name in {"color","background-color","font-style","font-weight","font-size","text-decoration",
                        "text-align","vertical-align"} and re.fullmatch(r"(?:[a-zA-Z0-9# .%_-]{1,48}|rgba?\([0-9,. %]+\))",value):
                style.append(name+":"+value)
        direction=el.get("dir")
        el.attrs={"style":";".join(style)} if style else {}
        if direction in ("rtl","ltr","auto"):
            el["dir"]=direction
    return str(soup)


def image_fields(col,model,fields):
    if not any("image-occlusion" in t["qfmt"] for t in model["tmpls"]):
        return None
    try:
        slots=col._backend.get_image_occlusion_fields(notetype_id=model["id"])
    except Exception:
        return None
    positions=dict(shapes=slots.occlusions,image=slots.image,header=slots.header,extra=slots.back_extra)
    if len(set(positions.values()))!=4 or max(positions.values())>=len(fields):
        return None
    el=BeautifulSoup(fields[slots.image],"html.parser").find("img")
    source=reference(el.get("src")) if el else None
    return dict(**positions,filename=source if permitted(source, IMAGE) else "")


def plain(text):
    without_sound = re.sub(r"\[sound:([^\]]+)\]", r" [\1] ", text, flags=re.I)
    imgs = re.sub(r"<img\b[^>]*>", " [사진] ", without_sound, flags=re.I)
    return " ".join(strip_html(BLOCK_BREAK.sub(" ", imgs)).split())


def type_answer(card, key):
    parts = key.split(":")
    expected = card.note().get(parts[-1], "") if hasattr(card.note(), "get") else (
        card.note()[parts[-1]] if parts[-1] in card.note() else "")
    if "cloze" in (p.casefold() for p in parts[:-1]):
        expected = card.col.extract_cloze_for_typing(expected, card.ord + 1)
    return plain(expected)


CSS_URL = re.compile(r"""(?i)\burl\(\s*(?:'([^'\r\n]*)'|"([^"\r\n]*)"|([^'")\r\n]+))\s*\)""")
CSS_IMPORT = re.compile(r"""(?i)@import\s+(['"])([^\r\n"']+)\1""")
MARKUP_FILE = re.compile(r"""(?i)\b(?:src|poster|href)\s*=\s*(['"])([^"']+)\1""")
COMMENT = re.compile(r"/\*.*?\*/", re.S)


def reference(value):
    if not value or not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw or len(raw)>4096:
        return None
    if raw.startswith(("#","//")) or re.match(r"^(?:https?:|ftp:|data:|blob:|javascript:)", raw, re.I):
        return None
    if '%' not in raw and permitted(raw):
        return raw
    raw = raw.partition("?")[0].partition("#")[0]
    name = unicodedata.normalize("NFC",unquote(raw)).replace("\\","/")
    if name.startswith("./"):
        name = name[2:]
    if "/" in name:
        if not re.fullmatch(r"(?:.*/)?collection\.media/[^/]+", name, re.I):
            return None
        name = name.rsplit("/",1)[1]
    return name if permitted(name) else None


def css_files(css):
    for match in CSS_URL.finditer(css):
        yield next((s for s in match.groups() if s), "")
    for match in CSS_IMPORT.finditer(css):
        yield match[2]


SRCSET_ITEM = re.compile(r"(?:^|,\s*)([^,\s]+)(?:\s+([0-9]{1,5}w|(?:\d+(?:\.\d+)?|\.\d+)x))?(?=\s*(?:,|$))", re.I)
SRCSET_FILE = re.compile(r"""(?i)\bsrcset\s*=\s*(['"])([^"']+)\1""")
MARKUP_SOUND = re.compile(r"\[sound:([^\]]+)\]", re.I)


def css_dependencies(names,media,other=None):
    """Follow relative @imports, bounded and cycle-safe. Prefer the active profile's CSS."""
    refs=set(names)
    todo=[(name,0) for name in refs if name.lower().endswith(".css")]
    budget=8*1024*1024
    steps=0
    while todo and steps<64 and budget>0:
        name,depth=todo.pop()
        steps+=1
        path=media/name
        try:
            if other and not path.exists():
                path=other/name
            if not local_file(path,{".css"}):
                continue
            size=path.stat().st_size
            if size>min(1024*1024,budget):
                continue
            budget-=size
            content=COMMENT.sub("",path.read_text(encoding="utf-8-sig"))
        except (OSError,UnicodeError):
            continue
        for value in css_files(content):
            dep=reference(value)
            if dep and dep not in refs:
                refs.add(dep)
                if depth<8 and dep.lower().endswith(".css"):
                    todo.append((dep,depth+1))
    return refs


def style_references(col,source_folder=None,model_ids=None):
    media = Path(col.media.dir())
    refs = {}
    for item in col.models.all_names_and_ids():
        if model_ids is not None and item.id not in model_ids:
            continue
        model = col.models.get(item.id)
        if not model:
            continue
        markup = "\n".join(t["qfmt"]+"\n"+t["afmt"] for t in model["tmpls"])
        content = COMMENT.sub("", model["css"]+"\n"+markup)
        urls = set(css_files(content))
        urls.update(html.unescape(s[1]) for s in MARKUP_FILE.findall(markup))
        urls.update(MARKUP_SOUND.findall(markup))
        for _,srcset in SRCSET_FILE.findall(markup):
            urls.update(name for name,_ in SRCSET_ITEM.findall(srcset))
        if "_kanjilist.json" in markup:
            urls.add("_kanjilist.json")
        names={name for source in urls if "{{" not in source and (name:=reference(source))}
        for name in css_dependencies(names,media,source_folder):
            refs.setdefault(name,set()).add(item.name)
    return [dict(name=k,models=sorted(v),present=local_file(media/k)) for k,v in sorted(refs.items())]


def localized_css(css, media, base, missing=None):
    def replace(source, prefix):
        name = reference(source)
        if not name:
            return prefix if source.startswith(('#','data:')) else 'none'
        if not local_file(media/name):
            if missing is not None:
                missing.add(name)
            # Keep the rest of a multi-format @font-face source list valid,
            # without issuing a failing web request for an absent format.
            return 'local("__memoria_no_such_face__")' if Path(name).suffix.lower() in FONTS else "none"
        return 'url("'+base+quote(name, safe="")+'")'
    if missing is not None and "@import" in css.lower():
        names={name for url in css_files(COMMENT.sub("",css)) if (name:=reference(url))}
        missing.update(name for name in css_dependencies(names,media) if not local_file(media/name))
    css = CSS_IMPORT.sub(lambda m: "@import url('"+m[2]+"')", css)
    return CSS_URL.sub(lambda m: replace(next((s for s in m.groups() if s),""),m[0]),css)


def face(markup, tags, media, base):
    missing = set()
    sounds = []
    voices = []
    order = []

    def resolve(name, decoded=False):
        if not name or not isinstance(name, str):
            return None
        if not decoded:
            name = reference(name)
        if not permitted(name):
            return None
        if not local_file(media / name):
            missing.add(name)
            return None
        return base + quote(name, safe="")

    soup = BeautifulSoup(TYPE.sub('<span data-memoria-type="1"></span>', strip_av_refs(markup)), "html.parser")
    iris = "iris-deck" in markup and soup.select_one(".cl-app.iris-deck") is not None
    commands, blocked = actions(soup)
    for link in soup.find_all("link"):
        name = reference(link.get("href"))
        if "stylesheet" in link.get("rel", []) and permitted(name, {".css"}):
            if not local_file(media/name,{".css"}):
                missing.add(name)
                continue
            try:
                if (media / name).stat().st_size < 1024 * 1024:
                    css = (media / name).read_text("utf-8-sig")
                    style = soup.new_tag("style")
                    style.string = re.sub(r"</style", r"<\\/style", css, flags=re.I)
                    link.replace_with(style)
            except (OSError, UnicodeError):
                pass
    for drop in soup.find_all(["script", "object", "embed", "iframe", "frame", "template",
                               "noscript", "meta", "base", "link", "title", "foreignobject", "applet", "portal"]):
        if drop.name:
            drop.decompose()
    for comment in soup.find_all(string=lambda node: isinstance(node, Comment)):
        comment.extract()
    for tag in list(soup.find_all(True)):
        if tag.name not in SAFE_ELEMENTS:
            tag.unwrap()
            continue
        attrs = {SVG_CASE.get(k,k): v for k,v in tag.attrs.items() if k in SAFE_ATTR or
                 re.fullmatch(r"(?:aria|data)-[\w:_.-]+", k)}
        if "data-cloze" in attrs and "image-occlusion" not in markup:
            attrs.pop("data-cloze")
        if tag.name == "style" and tag.string and ("url(" in tag.string.lower() or "@import" in tag.string.lower()):
            tag.string = localized_css(str(tag.string), media, base, missing)
        if "style" in attrs:
            attrs["style"] = localized_css(attrs["style"], media, base, missing)
        if tag.name == "button":
            attrs["type"] = "button"
        if tag.name == "input":
            if attrs.get("type") not in INPUTS:
                attrs["type"] = "text"
            attrs["autocomplete"] = "off"
        if tag.name in ("a","use"):
            ref = tag.get("href") or tag.get("xlink:href","")
            if re.fullmatch(r"#[\w.:-]+",ref):
                attrs["href"] = ref
        if tag.name in {"img","audio","video","source"}:
            src = tag.get("src","")
            if tag.name == "img" and re.match(r"data:image/(?:gif|png|jpe?g|webp|avif|bmp);base64,",src,re.I):
                attrs["src"] = src
            else:
                url = resolve(src)
                if url:
                    attrs["src"] = url
            if tag.name in {"img","source"} and "srcset" in tag.attrs:
                entries=[]
                for candidate,descriptor in SRCSET_ITEM.findall(str(tag.get("srcset",""))):
                    url=resolve(candidate)
                    if url:
                        entries.append((url+" "+descriptor).strip())
                if entries:
                    attrs["srcset"]=", ".join(entries)
                    for key in ("sizes","media"):
                        if key in tag.attrs:
                            attrs[key]=tag[key]
            if tag.name=="video" and "poster" in tag.attrs:
                poster=resolve(tag.get("poster"))
                if poster:
                    attrs["poster"]=poster
            if tag.name in {"audio","video"}:
                if "hidden" not in attrs and not commands:
                    attrs["controls"] = ""
                attrs["preload"] = "metadata"
        tag.attrs = attrs
        tag.name = SVG_CASE.get(tag.name,tag.name)
    for entry in tags:
        if isinstance(entry, SoundOrVideoTag):
            url = resolve(entry.filename, True)
            if url:
                order.append(len(sounds))
                sounds.append(dict(url=url, video=Path(entry.filename).suffix.lower() in VIDEO))
        elif isinstance(entry, TTSTag):
            order.append(-1-len(voices))
            voices.append(dict(lang=entry.lang, text=entry.field_text, speed=entry.speed))
    return dict(html=str(soup), media=sounds, tts=voices, order=order, missing=sorted(missing), iris=iris, commands=commands, blocked=blocked)


def render(card, base, media):
    question = card.question()
    needs_type = TYPE.search(question)
    front = face(question, card.question_av_tags(), media, base)
    back = face(card.answer(), card.answer_av_tags(), media, base)
    mods=needs_type[1].split(":") if needs_type else [""]
    field=next((f for f in card.note_type()["flds"] if f["name"]==mods[-1]),{})
    return dict(front=front,back=back,template=card.ord+1,base=base,
                combining="nc" not in mods[:-1],ignoreCase="ci" in mods[:-1],
                typeFont=field.get("font",""),typeSize=field.get("size",20),
                expected=(type_answer(card,needs_type[1]) or None) if needs_type else None)


def reverse_prompt(row,card,path):
    note=card.note()
    if (len(note.fields)<2 or note.note_type()["type"] or card.ord!=0 or
            not (plain(note.fields[1]) or re.search(r"<(?:video|audio|svg|math)\b",note.fields[1],re.I))):
        row["standardSide"]=True
        return
    tags=[]
    def collect(match):
        tags.append(SoundOrVideoTag(filename=match[1]))
        return ""
    body=re.sub(r"\[sound:([^\]]+)\]",collect,note.fields[1],flags=re.I)
    question=face("<style>"+note.note_type()["css"]+"</style>"+body,
                  tags,path.parent/"collection.media",row["base"])
    row.update(front=question,back=row["front"],expected=None)
