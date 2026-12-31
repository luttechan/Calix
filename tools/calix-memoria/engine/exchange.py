"""Anki's native importers. Restores have no reference to an existing profile."""
from __future__ import annotations

from contextlib import contextmanager
from pathlib import Path
import os
import secrets
import tempfile

from anki import import_export_pb2 as ie
from anki.collection import CardIdsLimit, DeckIdLimit, NoteIdsLimit
from anki._backend import RustBackend

if __package__:
    from .profiles import Problem, require, ordinary, ensure, existing, register_new_profile, profile_name
    from .mediafiles import stable, digest
    from .decktools import integer
else:
    from profiles import Problem, require, ordinary, ensure, existing, register_new_profile, profile_name
    from mediafiles import stable, digest
    from decktools import integer

ACTIONS={"exportCollection","exportCsv","csvPreview","csvRemap","csvApply","exportSelection"}
RETRY="파일이 바뀌었습니다. 원본을 다시 선택하세요."


def restore(lib,path,name):
    require(not lib.col and not lib.bridge and not lib.hosted)
    require(path and path.is_absolute() and path.suffix.lower()==".colpkg" and ordinary(path),
            "Anki 전체 백업 파일(.colpkg)을 선택하세요.")
    name=profile_name(name)
    # Keep incomplete imports away from the profile discovery path.
    incoming=ensure(lib.libs.root/"incoming")
    target=ensure(lib.libs.root/"libraries")/secrets.token_hex(14)
    with tempfile.TemporaryDirectory(dir=incoming) as temp:
        root=Path(temp)
        folder=ensure(root/name)
        db=folder/"collection.anki2"
        try:
            RustBackend().import_collection_package(
                col_path=str(db),backup_path=str(path),media_folder=str(folder/"collection.media"),
                media_db=str(folder/"collection.media.db2"))
        except Exception:
            raise Problem("백업 파일을 열지 못했습니다. 파일과 남은 저장 공간을 확인하세요.") from None
        require(existing(db) and ordinary(folder,True) and ordinary(root,True))
        register_new_profile(folder)
        require(root.resolve().parent==incoming.resolve() and not os.path.lexists(target) and
                target.resolve().parent==(lib.libs.root/"libraries").resolve())
        os.rename(root,target)
    return lib.open(target/name/"collection.anki2",restored=True)


@contextmanager
def output(lib,path,ext):
    require(path and path.is_absolute() and path.suffix.lower() in ext and ordinary(path.parent,True),
            "파일 이름과 확장자를 확인하세요.")
    require(not os.path.lexists(path), "같은 이름의 파일이 있습니다. 다른 이름으로 저장하세요.")
    require(not path.resolve().is_relative_to((lib.path.parent/"collection.media").resolve()),
            "미디어 폴더 밖에 저장하세요.")
    temp=path.with_name(".memoria-"+secrets.token_hex(16)+path.suffix)
    try:
        yield str(temp)
        require(ordinary(temp) and temp.stat().st_size>0, "저장할 내용이 없습니다.")
        if os.name=="nt":
            os.rename(temp,path)
        else:
            os.link(temp,path)
    finally:
        temp.unlink(missing_ok=True)


def collection_backup(lib,path):
    require(not lib.hosted, "전체 백업은 Anki를 닫고 서재를 다시 연 뒤 만들 수 있습니다.")
    col=lib.col
    count=col.card_count()
    with output(lib,path,{".colpkg"}) as dest:
        try:
            col.export_collection_package(dest,include_media=True,legacy=False)
        finally:
            try:
                if col.db is None:
                    col.reopen()
                require(col.card_count()==count)
                lib.changed()
            except Exception:
                lib.col=None
                lib.close()
                raise Problem("백업 후 서재를 다시 열 수 없습니다. 서재를 다시 선택하세요.","closed") from None
    return dict(name=path.name,count=count)


def export(lib,args,path,package):
    col=lib.col
    notes=args.get("cards") is not True
    if package or args.get("selection"):
        ids=lib.selection(args)
        if package or notes:
            nids=list(dict.fromkeys(col.get_card(cid).nid for cid in ids))
            limit=NoteIdsLimit(nids)
        else:
            limit=CardIdsLimit(ids)
    elif args.get("deck"):
        limit=DeckIdLimit(lib.deck(args)["id"])
    else:
        limit=None
    with output(lib,path,{".apkg"} if package else {".txt",".tsv"}) as dest:
        if package:
            options=ie.ExportAnkiPackageOptions(with_scheduling=args.get("history") is True,
                with_deck_configs=args.get("history") is True,with_media=args.get("media") is not False,legacy=False)
            count=col.export_anki_package(out_path=dest,options=options,limit=limit)
        elif notes:
            count=col.export_note_csv(out_path=dest,limit=limit,with_html=args.get("html") is True,
                    with_tags=True,with_deck=True,with_notetype=True,with_guid=args.get("guid") is True)
        else:
            count=col.export_card_csv(out_path=dest,limit=limit,with_html=args.get("html") is True)
        if isinstance(limit,NoteIdsLimit):
            require(count==len(limit.note_ids),"내보낸 노트 수가 다릅니다. 선택을 다시 확인하세요.")
        elif isinstance(limit,CardIdsLimit):
            require(count==len(limit.card_ids),"내보낸 카드 수가 다릅니다. 선택을 다시 확인하세요.")
    return dict(name=path.name,count=count)


def preview(lib,path,delimiter=None):
    require(path and path.is_absolute() and ordinary(path) and path.suffix.lower() in {".txt",".tsv",".csv"},
            "CSV, TSV 또는 텍스트 파일을 선택하세요.")
    require(0<path.stat().st_size<=256*1024*1024,"비어 있거나 256MB를 넘는 파일입니다.")
    stamp=stable(path)
    fingerprint=digest(path)
    try:
        meta=lib.col.get_csv_metadata(str(path),delimiter)
    except Exception:
        raise Problem("표를 읽을 수 없습니다. UTF-8로 저장했는지 확인하세요.") from None
    require(stable(path)==stamp,RETRY)
    width=max([len(meta.column_labels)]+[len(r.vals) for r in meta.preview])
    require(0<width<=256 and meta.preview,"가져올 행과 열을 확인하세요.")
    token=secrets.token_hex(16)
    lib.table=(path,stamp,fingerprint,token,meta,width)
    return dict(name=path.name,token=token,labels=[x[:120] for x in meta.column_labels],width=width,
                delimiter=meta.delimiter,force=meta.force_delimiter,html=meta.is_html,
                tags=meta.tags_column,byModel=meta.notetype_column,byDeck=meta.deck_column,guid=meta.guid_column,
                model=str(meta.global_notetype.id),deck=str(meta.deck_id),
                rows=[[s[:240] for s in r.vals] for r in list(meta.preview)[:4]])


def apply(lib,action,args):
    require(lib.table and lib.table[3]==args.get("token"),RETRY)
    path,stamp,fingerprint,_,meta,width=lib.table
    require(ordinary(path) and stable(path)==stamp and digest(path)==fingerprint,RETRY)
    if action=="csvRemap":
        return preview(lib,path,integer(args.get("delimiter"),0,5))
    col=lib.col
    meta.dupe_resolution=integer(args.get("duplicates",1),0,2)
    meta.is_html=args.get("html") is True
    if not meta.deck_column:
        meta.deck_id=lib.deck(args,normal=True)["id"]
    if not meta.notetype_column:
        mid=integer(args.get("model"),1)
        m=col.models.get(mid)
        fields=args.get("columns")
        require(m and isinstance(fields,list) and len(fields)==len(m["flds"]), "필드 연결을 다시 확인하세요.")
        columns=[integer(x,0,width) for x in fields]
        require(columns[0],"첫 번째 필드에 연결할 열을 선택하세요.")
        columns_set=[v for v in columns if v]
        meta.tags_column=integer(args.get("tags",0),0,width)
        require(len(set(columns_set))==len(columns_set) and not
                set(columns_set).intersection((meta.tags_column,meta.guid_column,meta.deck_column)),
                "같은 열을 두 번 선택했습니다.")
        require(not meta.tags_column or meta.tags_column not in (meta.guid_column,meta.deck_column))
        meta.global_notetype.id=mid
        meta.global_notetype.field_columns[:]=columns
    lib.table=None
    try:
        log=col.import_csv(ie.ImportCsvRequest(path=str(path),metadata=meta)).log
    except Exception:
        raise Problem("표를 가져오지 못했습니다. 구분 기호와 열 순서를 확인하세요.") from None
    finally:
        lib.changed()
    return dict(total=log.found_notes,added=len(log.new),updated=len(log.updated),duplicates=len(log.duplicate),
                conflict=len(log.conflicting),empty=len(log.empty_first_field),first=len(log.first_field_match),
                missingDeck=len(log.missing_deck),missingType=len(log.missing_notetype))


def run(lib,action,args,path):
    if action=="exportCollection":
        return collection_backup(lib,path)
    if action in ("exportCsv","exportSelection"):
        return export(lib,args,path,action=="exportSelection")
    if action=="csvPreview":
        return preview(lib,path)
    return apply(lib,action,args)
