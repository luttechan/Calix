"""Selection actions. Keep Anki's undo grouping and preview the affected notes."""
from __future__ import annotations

from datetime import datetime, timedelta
import re
import unicodedata

if __package__:
    from .decktools import integer
    from .profiles import require, Problem
    from .mediafiles import plain
else:
    from decktools import integer
    from profiles import require, Problem
    from mediafiles import plain


OPERATIONS={"addTags","removeTags","replaceField","forget","reposition","setDue"}
PAGE=40


def check_cloze(note):
    if note.note_type()["type"]:
        from anki.notes import NoteFieldsCheckResult
        require(note.fields_check() in (NoteFieldsCheckResult.NORMAL, NoteFieldsCheckResult.DUPLICATE),
                "빈칸 표기를 확인하세요. 예: {{c1::정답}}")


def validate_text(value, *, allow_empty=False, limit=512):
    require(isinstance(value,str) and len(value)<=limit and (value or allow_empty)
            and not any(ord(c)<32 for c in value), "입력한 내용을 확인하세요.")
    return unicodedata.normalize("NFC", value)


def field_name(col, value):
    name=validate_text(value, limit=256)
    require(any(name==f["name"] for m in col.models.all() for f in m["flds"]), "필드를 다시 선택하세요.")
    return name


def duplicates(lib,args):
    field=field_name(lib.col,args.get("field"))
    offset=integer(args.get("offset",0),0,10000000)
    key=(field,lib.query(args.get("where") or {}))
    if not lib.duplicate_cache or lib.duplicate_cache[0]!=key:
        lib.duplicate_cache=(key,lib.col.find_dupes(field, key[1]))
    groups=lib.duplicate_cache[1]
    offset=min(offset,max(0,(len(groups)-1)//PAGE*PAGE))
    rows=[]
    for text, ids in groups[offset:offset+PAGE]:
        # Limit only the displayed group. A search for all members must never silently miss a note.
        rows.append(dict(text=plain(text)[:180],count=len(ids),
                         query="nid:"+",".join(map(str,ids)) if len(ids)<=100 else None))
    return dict(total=len(groups),notes=sum(len(ids) for _,ids in groups),offset=offset,items=rows,page=PAGE)


def plan(col,result,args,ids):
    cards=[col.get_card(x) for x in ids]
    action=result["action"]
    if action=="reposition":
        start=integer(args.get("start"),0,99999999)
        step=integer(args.get("step"),1,100000)
        ids=[x.id for x in cards if x.type==0 and x.queue==0 and not x.odid]
        require(start+step*max(0,len(ids)-1)<=99999999,"카드 번호가 너무 큽니다.")
        result.update(start=start,step=step,random=args.get("random") is True,shift=args.get("shift") is True)
    elif action=="forget":
        ids=[x.id for x in cards if x.type!=0 and x.queue>=0 and not x.odid]
        result.update(reset=args.get("resetCounts") is True,original=args.get("original") is True)
    elif action=="setDue":
        days=integer(args.get("days"),0,36500)
        ids=[x.id for x in cards if x.queue>=0 and not x.odid]
        date=datetime.fromtimestamp(col.sched.day_cutoff).date()+timedelta(days=days-1)
        result.update(date=date.isoformat(),days=days,reset=args.get("resetInterval") is True)
    else:
        nids=list(dict.fromkeys(x.nid for x in cards))
        result.update(noteTotal=len(nids),unit="notes")
        ids=[]
        if action in ("addTags","removeTags"):
            tags=list(dict.fromkeys(validate_text(args.get("tags"),limit=8192).split()))
            require(tags and len(tags)<=128 and all(not set('*?"\\').intersection(t) and
                    all(t.split("::")) and len(t)<=256 for t in tags),"태그는 공백으로 구분하세요. 별표와 물음표는 사용할 수 없습니다.")
            result.update(tags=" ".join(tags))
            requested=set(t.casefold() for t in tags)
            sample=[]
            for nid in nids:
                present={t.casefold() for t in col.get_note(nid).tags}
                if action=="addTags":
                    if not requested.issubset(present):
                        ids.append(nid)
                elif any(t==x or t.startswith(x+"::") for t in present for x in requested):
                    ids.append(nid)
                    if len(sample)<6:
                        sample.extend(t for t in sorted(present) if t not in sample and
                                      any(t.startswith(x+"::") for x in requested))
            result.update(children=sample[:6])
        elif action=="replaceField":
            field=field_name(col,args.get("field"))
            source=validate_text(args.get("source"))
            target=validate_text(args.get("target"),allow_empty=True,limit=4096)
            require(source!=target,"찾을 내용과 바꿀 내용이 같습니다.")
            case=args.get("case") is True
            pattern=re.compile(re.escape(source),0 if case else re.IGNORECASE)
            samples=[]
            total=0
            byte_size=0
            for nid in nids:
                note=col.get_note(nid)
                if field not in note.keys():
                    continue
                raw=note[field]
                match=pattern.search(raw)
                if not match:
                    continue
                # Count and cap the result before expanding any replacement.
                hits=sum(1 for _ in pattern.finditer(raw))
                require(len(raw)+(len(target)-len(source))*hits<=2000000,"변경 후 필드가 너무 깁니다.")
                value=pattern.sub(lambda _:target,raw)
                if raw==value:
                    continue
                byte_size+=len(value)
                require(byte_size<=16000000,"변경할 내용이 많습니다. 범위를 나눠 주세요.")
                require(note.keys()[0]!=field or plain(value) or "<img" in value.lower(),
                        "첫 필드가 비게 되는 노트가 있습니다. 변경 범위를 확인하세요.")
                note[field]=value
                check_cloze(note)
                ids.append(nid)
                total+=hits
                if len(samples)<3:
                    i=match.start()
                    samples.append([raw[max(0,i-28):i+min(75,len(source)+28)],value[max(0,i-28):i+min(75,len(target)+28)]])
            result.update(source=source,target=target,case=case,field=field,hits=total,samples=samples)
        else:
            raise Problem("작업을 다시 선택하세요.")
    result.update(count=len(ids))
    return ids


def apply(col,result,ids):
    action=result["action"]
    if action=="reposition":
        col.sched.reposition_new_cards(ids,result["start"],result["step"],result["random"],result["shift"])
    elif action=="forget":
        col.sched.schedule_cards_as_new(ids,restore_position=result["original"],reset_counts=result["reset"])
    elif action=="setDue":
        col.sched.set_due_date(ids, str(result["days"])+("!" if result["reset"] else ""))
    elif action in ("addTags","removeTags"):
        fn=col.tags.bulk_add if action=="addTags" else col.tags.bulk_remove
        result["count"]=fn(ids,result["tags"]).count
    elif action=="replaceField":
        # Use the same literal comparison for preview and write, including Unicode case variants.
        pattern=re.compile(re.escape(result["source"]),0 if result["case"] else re.IGNORECASE)
        field=result["field"]
        notes=[]
        for nid in ids:
            note=col.get_note(nid)
            note[field]=pattern.sub(lambda _:result["target"],note[field])
            check_cloze(note)
            notes.append(note)
        col.update_notes(notes)
