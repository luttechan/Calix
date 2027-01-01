"""All writes and scheduling go through the upstream Anki Python/Rust API."""
from __future__ import annotations

from datetime import datetime, timedelta
import os
from pathlib import Path
import re
import secrets
import unicodedata

from anki.collection import Collection, SearchNode
from anki import hooks, latex, import_export_pb2 as ie
from anki.lang import set_lang
from anki.scheduler.v3 import CardAnswer

if __package__:
    from .profiles import Libraries, Problem, backup, ordinary, require, sibling_media
    from .mediafiles import MediaImport, attach, plain, render, style_references, clipboard_image, pasted_markup, image_fields
    from . import decktools, memoryplan, rehearsal, irisdeck, linking, study_options, bulk, exchange, note_edit
else:
    from profiles import Libraries, Problem, backup, ordinary, require, sibling_media
    from mediafiles import MediaImport, attach, plain, render, style_references, clipboard_image, pasted_markup, image_fields
    import decktools, memoryplan, rehearsal, irisdeck, linking, study_options, bulk, exchange, note_edit

UNKNOWN = "Memoria::모름"
FILTERS = {
    "all": "", "unknown": "tag:"+UNKNOWN, "miss": "rated:7:1", "due": "is:due",
    "new": "is:new", "review": "is:review", "suspended": "is:suspended",
    "leech": "tag:leech", "buried": "is:buried", "flag": "-flag:0", "today": "rated:1",
}
RATINGS = [CardAnswer.AGAIN, CardAnswer.HARD, CardAnswer.GOOD, CardAnswer.EASY]
PAGE = 50
MAX_SELECT = 20000
RELOAD = "목록이 바뀌었습니다. 다시 확인하세요."


def number(value, start=1, end=2**63-1):
    require(type(value) in (str, int) and re.fullmatch(r"[0-9]{1,19}", str(value)), "숫자를 확인하세요.")
    n = int(value)
    require(start <= n <= end, "범위를 확인하세요.")
    return n


def label(value, limit=150, empty=False):
    require(isinstance(value, str) and len(value) <= limit and
            not any(ord(c)<32 for c in value), "길이와 특수 문자를 확인하세요.")
    value = unicodedata.normalize("NFC", value.strip())
    require(value or empty, "이름을 입력하세요.")
    return value


def key():
    return secrets.token_hex(16)


def field_literal(col, field, text):
    # Anki escapes user-entered wildcards, quotes and backslashes. Only
    # unescape our two boundaries to implement a literal "contains" search.
    marker = key()
    term = SearchNode(field=SearchNode.Field(field_name=field, text=marker+text+marker))
    prefix="nc:" if col.get_preferences().editing.ignore_accents_in_search else ""
    return col.build_search_string(term).replace(marker,prefix+"*",1).replace(marker,"*")


def queue_name(q):
    return {-3: "buried", -2: "buried", -1: "suspended", 0: "new", 1: "learning", 2: "review",
            3: "learning", 4: "preview"}.get(q, "other")


def fill_fields(note):
    return [dict(name=k, value=v) for k, v in note.items()]


def item(card, deck, today):
    note = card.note()
    values = [plain(t)[:180] for t in note.fields[:2]]
    if "image-occlusion:" in note.fields[0] and len(note.fields)>2:
        values=[plain(note.fields[2])[:180] or "이미지 가리기",f"{card.ord+1}번 가림 영역"]
    return dict(id=str(card.id), nid=str(note.id), deck=deck, first=values[0],
                second=values[1] if len(values)>1 else "", unknown=note.has_tag(UNKNOWN),
                lapses=card.lapses, interval=card.ivl, state=queue_name(card.queue),
                due=card.due-today if card.queue == 2 and not card.odid else None,
                reps=card.reps, flag=int(card.flags)&7, tags=note.tags)


def model_list(col):
    types = []
    for x in col.models.all_names_and_ids():
        model = col.models.get(x.id)
        if model:
            types.append(dict(name=x.name, id=str(x.id), fields=[f["name"] for f in model["flds"]],
                              cloze=model["type"] == 1, occlusion=any("image-occlusion" in t["qfmt"] for t in model["tmpls"])))
    return types


class Library:
    def __init__(self, libs: Libraries, *, hosted=False):
        self.hosted=hosted
        self.bridge=None
        if not hosted:
            set_lang("ko")
            # Only touch hooks in the standalone Memoria process.
            hooks.card_did_render.remove(latex.on_card_did_render)
        self.libs = libs
        self.iris = irisdeck.Delivery()
        self.col = self.path = None
        self.session = None
        self.handoff = None
        self.reset_views()

    def reset_views(self):
        self.duplicate_cache = self.bank_cache = self.exam = None
        self.table = self.study = self.pending = self.media = self.browse_cache = self.score_cache = None
        self.practice = []

    def close(self):
        if self.col and not self.hosted:
            self.col.close()
        self.bridge=None
        self.iris.clear()
        self.col = self.path = self.session = None
        self.reset_views()

    def open(self, path: Path, create=False, restored=False):
        require(not self.col and not self.bridge and not self.hosted, "현재 서재를 먼저 닫으세요.")
        if not create and not restored:
            endpoint=linking.detect(self.libs,path)
            if endpoint:
                return linking.connect(self,endpoint,path)
            backup(path, self.libs.recovery(path))
        else:
            require(self.libs.managed(path) and (restored or not os.path.lexists(path)))
        try:
            col = Collection(str(path))
        except Exception as exc:
            if any(word in str(exc).casefold() for word in ["lock", "busy", "잠겨", "사용 중"]):
                raise Problem("다른 앱에서 사용 중입니다. Anki를 닫고 다시 연결하세요.", "busy") from None
            raise Problem("Anki에서 서재를 열 수 없습니다. Anki 버전과 데이터베이스를 확인하세요.", "open") from None
        try:
            require(Path(col.media.dir()) == sibling_media(path) and ordinary(Path(col.media.dir()), True),
                    "미디어 경로가 일치하지 않습니다.")
            self.col, self.path = col, path
            self.session = key()
            self.reset_views()
            result = self.overview()
            self.libs.opened(path)
            self.handoff = None
            return result
        except BaseException:
            self.col = col
            self.close()
            raise

    def undo_status(self):
        status = self.col.undo_status()
        return dict(undo=status.undo, redo=status.redo)

    def changed(self, clear_study=True):
        self.duplicate_cache = self.bank_cache = self.browse_cache = self.score_cache = self.pending = None
        if clear_study:
            self.study = self.exam = None
            self.practice = []

    def overview(self):
        c = self.col
        tree = c.sched.deck_due_tree()
        decks = []

        def walk(node, prefix="", parent=""):
            for child in node.children:
                name = prefix + child.name
                decks.append(dict(id=str(child.deck_id), name=name, short=child.name, level=child.level,
                                  new=child.new_count, learning=child.learn_count, review=child.review_count,
                                  total=child.total_including_children, filtered=child.filtered,
                                  collapsed=child.collapsed, parent=parent, branch=bool(child.children)))
                walk(child, name+"::", str(child.deck_id))
        walk(tree)
        if not self.score_cache or self.score_cache["today"] != c.sched.today:
            self.score_cache = dict(today=c.sched.today, unknown=len(c.find_cards(FILTERS["unknown"])),
                                    miss=len(c.find_cards(FILTERS["miss"])), done=len(c.find_cards(FILTERS["today"])),
                                    total=c.card_count())
        return dict(profile=self.libs.details(self.path), session=self.session, current=str(c.decks.get_current_id()),
                    decks=decks, models=model_list(c), score=self.score_cache,
                    defaultModel=str(c.defaults_for_adding(current_review_card=None).notetype_id),
                    prefs=study_options.public(c.get_preferences()), **self.undo_status())

    def deck(self, data, normal=False):
        did = number(data.get("deck"))
        deck = self.col.decks.get(did, default=False)
        require(deck and (not normal or not deck["dyn"]), "일반 덱을 선택하세요." if normal else "덱을 다시 선택하세요.")
        return deck

    def query(self, data):
        cond = []
        if data.get("deck"):
            deck = self.deck(data)
            # Anki reserves these two labels even in a literal deck SearchNode.
            # Use IDs for those decks only. A typed advanced query keeps Anki's semantics.
            if deck["name"].casefold() in {"current", "filtered"}:
                ids = self.col.decks.deck_and_child_ids(int(deck["id"]))
                cond.append("did:" + ",".join(str(int(did)) for did in ids))
            else:
                cond.append(SearchNode(deck=deck["name"]))
        mode = data.get("filter", "all")
        require(mode in FILTERS)
        if FILTERS[mode]:
            cond.append(FILTERS[mode])
        text = label(data.get("q", ""), 1800, True)
        field = label(data.get("field", ""), 256, True)
        if text:
            if data.get("advanced"):
                cond.append(text)
            elif field:
                require(field in {f for m in model_list(self.col) for f in m["fields"]}, "필드를 다시 선택하세요.")
                cond.append(field_literal(self.col, field, text))
            else:
                cond.append(SearchNode(literal_text=text))
        try:
            return self.col.build_search_string(*cond) if cond else ""
        except Exception:
            raise Problem("검색식을 확인하세요. 예: deck:영어 is:due", "search") from None

    def matches(self, data):
        query = self.query(data)
        if not self.browse_cache or self.browse_cache[:2] != (query, self.col.sched.today):
            try:
                ids = list(self.col.find_cards(query))
            except Exception:
                raise Problem("검색식을 확인하세요. 필드 이름과 따옴표가 맞아야 합니다.", "search") from None
            self.browse_cache = (query, self.col.sched.today, ids)
        return self.browse_cache[2]

    def search(self, data):
        ids = self.matches(data)
        limit = 8 if data.get("view") == "deck" else PAGE
        start = min(number(data.get("offset", 0), 0, 10**8), max(0, ((len(ids)-1)//limit)*limit))
        decks = {x.id:x.name for x in self.col.decks.all_names_and_ids()}
        records = []
        for cid in ids[start:start+limit]:
            card = self.col.get_card(cid)
            records.append(item(card, decks.get(card.did, ""), self.col.sched.today))
        return dict(total=len(ids), offset=start, limit=limit, items=records, **self.undo_status())

    def selection(self, data):
        if data.get("allMatches") is True:
            require(isinstance(data.get("search"), dict))
            ids = list(self.matches(data["search"]))
            require(len(ids) == data.get("count"), RELOAD)
        else:
            rows = data.get("ids")
            require(isinstance(rows, list))
            ids = list(dict.fromkeys(number(x) for x in rows))
        require(0 < len(ids) <= MAX_SELECT, "카드를 1장 이상, 2만 장 이하로 선택하세요.")
        return ids

    def tag(self, ids, enable):
        note_ids = list(dict.fromkeys(self.col.get_card(x).nid for x in ids))
        edit = self.col.tags.bulk_add if enable else self.col.tags.bulk_remove
        result = edit(note_ids, UNKNOWN)
        self.changed(clear_study=False)
        return result.count

    def edit(self, data):
        if data.get("id"):
            model = number(data["model"]) if "model" in data else None
            current = note_edit.Existing(self.col, number(data["id"]), model)
            if "version" in data:
                require(current.version == data["version"], note_edit.STALE)
            return current.form()
        model = self.col.models.get(number(data.get("model")))
        require(model, "노트 유형을 선택하세요.")
        note = self.col.new_note(model)
        preferred=self.col.default_deck_for_notetype(note.mid)
        return dict(model=str(note.mid),fields=fill_fields(note),tags="",cardCount=0,
                    preferredDeck=str(preferred) if preferred else "", masks=image_fields(self.col,model,note.fields))

    def save(self, data):
        c = self.col
        is_edit = bool(data.get("id"))
        if is_edit:
            target = number(data["model"]) if "model" in data else None
            current = note_edit.Existing(c, number(data["id"]), target)
            require(current.version == data.get("version"), note_edit.STALE)
            deck = self.deck(data, normal=True)["id"] if "deck" in data else current.deck
            model = current.model
        else:
            deck = self.deck(data, normal=True)["id"]
            model = c.models.get(number(data.get("model")))
            require(model, "노트 유형을 선택하세요.")
        note = c.new_note(model)
        fields = data.get("fields", [])
        require(isinstance(fields, list) and len(fields)==len(note.fields), RELOAD)
        for i, value in enumerate(fields):
            require(isinstance(value,str) and len(value)<=2_000_000 and
                    not any(ch in value for ch in ("\x00","\x1f","\x1e")), "입력한 내용을 확인하세요.")
            note.fields[i] = value
        note.tags = label(data.get("tags", ""), 8192, True).split()
        content_changed = not is_edit or current.change or note.fields != current.note.fields
        if content_changed:
            require(plain(note.fields[0]) or "<img" in note.fields[0].lower(), "첫 번째 필드를 입력하세요.", "empty")
        if not is_edit:
            from anki.notes import NoteFieldsCheckResult
            check = note.fields_check()
            if check == NoteFieldsCheckResult.DUPLICATE and not data.get("allowDuplicate"):
                raise Problem("첫 필드가 같은 노트가 있습니다. 한 장 더 추가할까요?", "duplicate")
            require(check in (NoteFieldsCheckResult.NORMAL, NoteFieldsCheckResult.DUPLICATE),
                    "빈칸 표기와 필드 내용을 확인하세요. 예: {{c1::정답}}")
            c.add_note(note, deck)
        else:
            if content_changed:
                bulk.check_cloze(note)
            note = current.save(data, deck, note)
        self.changed()
        return dict(id=str(note.id), cards=len(note.card_ids()), **self.undo_status())

    def plan(self, data):
        ids = self.selection(data)
        action = data.get("action")
        result = dict(token=key(), action=action, selected=len(ids), count=len(ids))
        if action in bulk.OPERATIONS:
            ids = bulk.plan(self.col, result, data, ids)
        elif action == "postpone":
            days = number(data.get("days"), 1, 365)
            today = self.col.sched.today
            target = today + days
            cards = [self.col.get_card(cid) for cid in ids]
            valid = [c for c in cards if c.queue == 2 and c.type == 2 and not c.odid and c.due < target]
            later = sum(1 for c in cards if c.queue==2 and c.type==2 and not c.odid and c.due>=target)
            date = datetime.fromtimestamp(self.col.sched.day_cutoff).date() + timedelta(days=days-1)
            result.update(days=days, count=len(valid), later=later, other=len(cards)-len(valid)-later, date=date.isoformat())
            ids = [c.id for c in valid]
        elif action == "delete":
            ids = list(dict.fromkeys(self.col.get_card(x).nid for x in ids))
            result.update(notes=len(ids), count=sum(len(self.col.get_note(x).card_ids()) for x in ids))
        elif action == "move":
            deck = self.deck(data, normal=True)
            result.update(deck=deck["name"], did=deck["id"])
            cards = [self.col.get_card(x) for x in ids]
            require(not any(card.odid for card in cards), "필터 덱의 카드는 원래 덱에서 이동하세요.")
            ids = [card.id for card in cards if card.did != deck["id"]]
            result["count"] = len(ids)
        elif action in ("suspend", "restore", "bury", "unbury"):
            eligible = {"suspend":lambda q:q>=0, "restore":lambda q:q==-1,
                        "bury":lambda q:q>=0, "unbury":lambda q:q in (-3,-2)}[action]
            ids = [x for x in ids if eligible(self.col.get_card(x).queue)]
            result["count"] = len(ids)
        else:
            raise Problem("작업을 선택하세요.")
        self.pending = (result, ids, self.col.sched.today)
        return result

    def apply(self, data):
        pending, self.pending = self.pending, None
        require(pending and data.get("token")==pending[0]["token"] and pending[2]==self.col.sched.today, RELOAD)
        result, ids, _ = pending
        require(ids, "변경할 카드가 없습니다.")
        c = self.col
        action = result["action"]
        if action in bulk.OPERATIONS:
            bulk.apply(c, result, ids)
        elif action == "postpone":
            c.sched.set_due_date(ids, str(result["days"]))
        elif action == "delete":
            c.remove_notes(ids)
        elif action == "move":
            c.set_deck(ids, result["did"])
        elif action == "suspend":
            c.sched.suspend_cards(ids)
        elif action == "restore":
            c.sched.unsuspend_cards(ids)
        elif action == "bury":
            c.sched.bury_cards(ids)
        else:
            c.sched.unbury_cards(ids)
        self.changed()
        return dict(count=result["count"], **self.undo_status())

    def present(self, card, *, mode, counts=None, states=None):
        stamp = key()
        card.start_timer()
        base = "http://memoria-media.localhost/" + self.session + "/"
        faces = render(card, base, sibling_media(self.path))
        deck = self.col.decks.name(card.did)
        if mode != "preview":
            self.study = (stamp, card, states)
        intervals = self.col.sched.describe_next_states(states) if states is not None else []
        return dict(mode=mode, card=item(card, deck, self.col.sched.today), counts=counts, remaining=len(self.practice),
                    token=stamp, choices=list(intervals), options=study_options.options(self.col,card),
                    **faces, **self.undo_status())

    def next(self):
        self.study = None
        q = self.col.sched.get_queued_cards()
        if not q.cards:
            return dict(done=True, counts=study_options.remaining(self.col), **self.undo_status())
        head = q.cards[0]
        counts = [q.new_count, q.learning_count, q.review_count]
        return self.present(self.col.get_card(head.card.id), mode="review", counts=counts, states=head.states)

    def drill(self):
        self.study = None
        if not self.practice:
            return dict(done=True, **self.undo_status())
        return self.present(self.col.get_card(self.practice[-1]), mode="drill")

    def answer(self, data):
        require(self.study and self.study[0] == data.get("token"), "이미 처리한 카드입니다.", "stale")
        _, card, states = self.study
        rating = number(data.get("rating"), 1, 4)
        if states is None:
            require(self.practice and self.practice[-1] == card.id)
            if data.get("mastered") is True:
                self.tag([card.id], False)
            self.practice.pop()
            return self.drill()
        sched = self.col.sched
        # Use the exact states delivered with the question, including FSRS fuzz.
        answer = sched.build_answer(card=card, states=states, rating=RATINGS[rating-1])
        sched.answer_card(answer)
        self.changed()
        return self.next()

    def package(self, action, path):
        require(path and path.is_absolute() and path.suffix.lower()==".apkg" and ordinary(path.parent, True))
        require(not path.is_relative_to(sibling_media(self.path)), "미디어 폴더 밖에 저장하세요.")
        c = self.col
        if action == "exportPackage":
            require(not os.path.lexists(path), "같은 이름의 파일이 있습니다. 다른 이름으로 저장하세요.")
            tmp = path.with_name(".memoria-" + key() + ".apkg")
            try:
                count = c.export_anki_package(out_path=str(tmp), options=ie.ExportAnkiPackageOptions(
                    with_scheduling=True, with_deck_configs=True, with_media=True, legacy=False), limit=None)
                if os.name == "nt":
                    os.rename(tmp, path)
                else:
                    os.link(tmp, path)
                return dict(count=count, name=path.name)
            finally:
                tmp.unlink(missing_ok=True)
        require(ordinary(path), "Anki 덱 파일을 선택하세요.")
        before = c.card_count()
        self.changed()
        options = ie.ImportAnkiPackageOptions(with_scheduling=True, with_deck_configs=True,
                                             merge_notetypes=False, update_notes=2, update_notetypes=2)
        req = ie.ImportAnkiPackageRequest(package_path=str(path), options=options)
        try:
            c.import_anki_package(req)
        except Exception:
            raise Problem("덱을 가져오지 못했습니다. .apkg 파일을 확인하세요.") from None
        return dict(count=c.card_count()-before, name=path.name)

    def statistics(self):
        cutoff = datetime.fromtimestamp(self.col.sched.day_cutoff)
        days = [cutoff - timedelta(days=i) for i in range(7,-1,-1)]
        points = [dict(day=t.date().isoformat(), count=0, again=0, seconds=0) for t in days[:-1]]
        for ts, ease, spent in self.col.db.all(
                "select id,ease,time from revlog where id>=? and id<? and ease>0 and type<4",
                int(days[0].timestamp()*1000),int(days[-1].timestamp()*1000)):
            t = datetime.fromtimestamp(ts/1000)
            for i in range(7):
                if days[i] <= t < days[i+1]:
                    points[i]["count"] += 1
                    points[i]["again"] += int(ease==1)
                    points[i]["seconds"] += spent/1000
                    break
        return dict(days=points)

    def execute(self, action, data, selected=None):
        if action == "libraries":
            return self.libs.list()
        if action == "close" and not self.col and not self.bridge:
            return self.libs.list()
        if action == "theme":
            require(data.get("mode") in ("light", "dark", "system"))
            self.libs.save(theme=data["mode"])
            return {}
        if self.bridge:
            return linking.forward(self,action,data,selected)
        if action == "startAnki":
            require(not self.col and not self.hosted, "현재 서재를 먼저 닫으세요.")
            from handoff import official_app, launch
            exe = official_app()
            require(exe, "Anki를 찾을 수 없습니다. Anki를 직접 열거나 전체 백업으로 복원하세요.")
            try:
                launch(exe)
            except OSError:
                raise Problem("Anki를 열지 못했습니다. 시작 메뉴에서 Anki를 실행하세요.") from None
            return {}
        if action == "choose":
            require(selected and selected.is_absolute())
            if selected.is_dir():
                choices = self.libs.discover(selected)
                require(choices, "선택한 폴더에서 Anki 서재를 찾을 수 없습니다.", "missing")
                return choices[0] if len(choices)==1 else dict(profiles=choices)
            return self.libs.register(selected)
        if action == "irisWait":
            return self.iris.wait()
        if action in {"open","create","importCollection"} and self.iris.process:
            require(self.iris.wait()["exit"], "아이리스 설치기를 닫은 후 서재를 열어 주세요.")
        if action == "importCollection":
            return exchange.restore(self,selected,label(data.get("name"),48))
        if action == "create":
            require(not self.col)
            return self.open(self.libs.new_path(label(data.get("name"), 48)), create=True)
        if action == "open":
            return self.open(self.libs.resolve(data.get("id")))
        if action in {"syncCheck","syncWait"}:
            from handoff import continue_request
            require(not self.col and not self.hosted)
            return continue_request(self.libs,self.handoff,data.get("token"),anki_connect=action=="syncCheck")
        c = self.col
        require(c and self.session==data.get("session"), "서재를 다시 열어 주세요.", "closed")
        if action in irisdeck.ACTIONS:
            return self.iris.execute(self,action,data)
        if action == "close":
            self.close()
            return self.libs.list()
        if action == "syncInfo":
            from handoff import sync_info
            require(not self.hosted)
            from sync_progress import last_sync
            return dict(sync_info(self.libs,self.path), **last_sync(c))
        if action == "sync":
            from handoff import official_app, ready_for_anki, launch, install_link, sync_info, start_request
            require(not self.hosted)
            exe = official_app()
            require(exe, "PC 서재 동기화에는 Windows용 Anki가 필요합니다.", "anki")
            path = self.path
            ready_for_anki(self.libs, path)
            info = sync_info(self.libs, path)
            automatic = data.get("autoLink") is True
            if data.get("installLink") is True or (automatic and (info["install"] or info.get("update"))):
                try:
                    install_link(self.libs, path, upgrade=bool(automatic and info.get("update")))
                except OSError:
                    raise Problem("Memoria Link를 설치하지 못했습니다. Anki만 열어 직접 동기화하세요.") from None
                info = sync_info(self.libs, path)
            auto = data.get("openDialog") is True and info["link"]
            self.close()
            self.handoff = start_request(path,key(),auto)
            try:
                launch(exe, path)
            except OSError:
                self.handoff["link"]=False
                return dict(token=self.handoff["token"], launched=False, profile=self.libs.details(path))
            return dict(token=self.handoff["token"], launched=True, auto=auto, profile=self.libs.details(path))
        if action in exchange.ACTIONS:
            return exchange.run(self,action,data,selected)
        if action in study_options.ACTIONS:
            return study_options.execute(self,action,data)
        if action.startswith("exam"):
            return rehearsal.handle(self,action,data,item)
        if action in memoryplan.OPERATIONS:
            return memoryplan.analyze(c, action, data)
        if action in decktools.DECK_ACTIONS or action in decktools.NOTE_ACTIONS:
            return decktools.run_editor(self,action,data)
        if action == "overview":
            return self.overview()
        if action == "statistics":
            return self.statistics()
        if action == "collapse":
            from anki.decks import DeckCollapseScope
            did = self.deck(data)["id"]
            require(type(data.get("collapsed")) is bool)
            c.decks.set_collapsed(did, data["collapsed"], DeckCollapseScope.REVIEWER)
            return self.undo_status()
        if action == "deckCreate":
            name = label(data.get("name"))
            require(all(x.strip() for x in name.split("::")) and c.decks.id_for_name(name) is None,
                    "이미 사용 중인 덱 이름입니다.")
            did = c.decks.add_normal_deck_with_name(name).id
            decktools.reveal(c, name)
            self.changed()
            return dict(id=str(did))
        if action == "deckRename":
            deck, name = self.deck(data), label(data.get("name"))
            require(all(x.strip() for x in name.split("::")) and c.decks.id_for_name(name) in (None, deck["id"]),
                    "다른 덱 이름을 입력하세요.")
            c.decks.rename(deck["id"], name)
            self.changed()
            return self.undo_status()
        if action == "duplicates":
            return bulk.duplicates(self, data)
        if action == "search":
            return self.search(data)
        if action == "preview":
            return self.present(c.get_card(number(data.get("id"))), mode="preview")
        if action == "mark":
            require(type(data.get("enable")) is bool)
            count = self.tag(self.selection(data), data["enable"])
            return dict(count=count, **self.undo_status())
        if action == "flag":
            result = c.set_user_flag_for_cards(number(data.get("flag"),0,7), self.selection(data))
            self.changed()
            return dict(count=result.count, **self.undo_status())
        if action == "pasteImage":
            return clipboard_image(c,data)
        if action == "pasteRich":
            return pasted_markup(data.get("html"))
        if action == "maskModel":
            existing=next((m for m in model_list(c) if m["occlusion"]),None)
            if not existing:
                c.add_image_occlusion_notetype()
                self.changed()
            return self.overview()
        if action == "edit":
            return self.edit(data)
        if action == "save":
            return self.save(data)
        if action == "plan":
            return self.plan(data)
        if action == "apply":
            return self.apply(data)
        if action == "start":
            self.study = self.exam = None
            self.practice = []
            if data.get("drill"):
                if data.get("ids") or data.get("allMatches"):
                    ids = self.selection(data)
                else:
                    ids = self.matches({"filter":"unknown", "deck":data.get("deck")})
                excluded = set(c.find_cards("is:suspended OR is:buried"))
                self.practice = [x for x in reversed(ids) if x not in excluded]
                return self.drill()
            did = self.deck(data)["id"]
            if c.decks.get_current_id()!=did:
                c.decks.select(did)
            return self.next()
        if action == "answer":
            return self.answer(data)
        if action in ("undo","redo"):
            require(self.undo_status()[action], "되돌릴 작업이 없습니다.")
            getattr(c,action)()
            self.changed()
            return self.next() if data.get("review") else self.undo_status()
        if action in ("styleFiles","mediaPlan"):
            scope=irisdeck.identify(c,models_only=True) if data.get("iris") is True else None
            if action=="styleFiles":
                return style_references(c,model_ids=scope)
            require(selected is not None)
            self.media = MediaImport(c, selected, only_missing=scope is not None or data.get("missing") is True,
                                     model_ids=scope)
            return self.media.preview()
        if action == "mediaApply":
            require(self.media, "폴더를 다시 선택하세요.")
            return self.media.apply(c, data.get("token"))
        if action == "attach":
            require(selected is not None)
            return attach(c, selected)
        if action in ("exportPackage","importPackage"):
            return self.package(action, selected)
        raise Problem("지원하지 않는 작업입니다.", "request")
