"""Native Anki deck, preset and note type operations. No private side tables."""
from __future__ import annotations

import copy
import hashlib
import json
import math

from anki.decks import UpdateDeckConfigs

if __package__:
    from .profiles import Problem, require, sibling_media
    from .mediafiles import render
else:
    from profiles import Problem, require, sibling_media
    from mediafiles import render


STALE = "Anki에서 변경된 내용이 있습니다. 다시 열어 확인하세요."
MAXLEN = 1024 * 1024
BOUNDS = {
    "new_per_day": (0, 9999), "reviews_per_day": (0, 9999), "new_per_day_minimum": (0, 9999),
    "graduating_interval_good": (1, 36500), "graduating_interval_easy": (1, 36500),
    "maximum_review_interval": (1, 36500), "minimum_lapse_interval": (1, 36500),
    "leech_threshold": (0, 9999), "cap_answer_time_to_secs": (1, 9999),
    "seconds_to_show_question": (0, 86400), "seconds_to_show_answer": (0, 86400),
    "desired_retention": (.7, .99), "initial_ease": (1.3, 5), "easy_multiplier": (1, 5),
    "hard_multiplier": (.5, 1.5), "interval_multiplier": (.1, 5), "lapse_multiplier": (0, 1),
}
TOGGLES = {"disable_autoplay", "show_timer", "stop_timer_on_answer", "wait_for_audio",
           "skip_question_when_replaying_answer", "bury_new", "bury_reviews", "bury_interday_learning"}
STEPS = {"learn_steps", "relearn_steps"}
LIMITS = ("new", "review", "new_today", "review_today", "desired_retention")
DECK_ACTIONS = {"deckInfo", "deckSave", "deckRemove", "deckClone", "deckRebuild", "deckEmpty",
                "deckOptions", "saveOptions", "filterInfo", "filterSave", "deckUnbury"}
NOTE_ACTIONS = {"modelInfo", "modelSave", "modelPreview", "modelClone", "modelDrop"}


def stamp(data):
    value = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(value).hexdigest()


def text(v, limit=150, empty=False, multiline=False):
    require(isinstance(v, str) and len(v) <= limit and
            not any(ord(c) < 32 and not (multiline and c in "\n\t\r") for c in v),
            "문자 수와 특수 문자를 확인하세요.")
    v = v if multiline else v.strip()
    require(v.strip() or empty, "비어 있는 항목을 확인하세요.")
    return v


def deck_name(value):
    name = text(value)
    require(all(t.strip() and t == t.strip() for t in name.split("::")), "덱 이름을 확인하세요.")
    return name


def integer(n, lo=0, hi=2**63-1):
    require(type(n) in (str, int) and str(n).isascii() and str(n).isdecimal() and len(str(n)) <= 19 and lo <= int(n) <= hi,
            "입력할 수 있는 범위를 확인하세요.")
    return int(n)


def real(n, lo, hi):
    require(type(n) in (float, int) and math.isfinite(n) and lo <= n <= hi, "입력할 수 있는 범위를 확인하세요.")
    return float(n)


def preset_fields(cfg):
    enum_keys = [f.name for f in cfg.DESCRIPTOR.fields if f.enum_type]
    return {**{k:getattr(cfg, k) for k in [*BOUNDS, *TOGGLES, *enum_keys]},
            **{k:list(getattr(cfg, k)) for k in STEPS}}


def set_fields(cfg, changes):
    require(isinstance(changes, dict))
    for k, val in changes.items():
        field = cfg.DESCRIPTOR.fields_by_name.get(k)
        require(field is not None)
        if k in STEPS:
            require(isinstance(val, list) and len(val) <= 32, "학습 단계는 32개까지 사용할 수 있습니다.")
            seq = getattr(cfg, k)
            del seq[:]
            seq.extend(real(v, .015, 525600) for v in val)
        elif k in TOGGLES:
            require(type(val) is bool)
            setattr(cfg, k, val)
        elif k in BOUNDS:
            lo, hi = BOUNDS[k]
            setattr(cfg, k, integer(val, lo, hi) if type(getattr(cfg, k)) is int else real(val, lo, hi))
        elif field.enum_type:
            require(integer(val) in field.enum_type.values_by_number)
            setattr(cfg, k, int(val))
        else:
            raise Problem("수정할 수 없는 설정입니다.")


def all_presets(q):
    return dict(current=str(q.current_deck.config_id), fsrs=q.fsrs,
                optimizeDays=q.days_since_last_fsrs_optimize, health=q.fsrs_health_check,
                presets=[dict(id=str(row.config.id), name=row.config.name, count=row.use_count,
                              weights=list(row.config.config.fsrs_params_6 or row.config.config.fsrs_params_5 or row.config.config.fsrs_params_4),
                              since=row.config.config.ignore_revlogs_before_date, search=row.config.config.param_search,
                              fields=preset_fields(row.config.config)) for row in q.all_config],
                limits={k:getattr(q.current_deck.limits, k) if q.current_deck.limits.HasField(k) else None for k in LIMITS})


def options(col, did, data, save):
    manager = col.decks
    q = manager.get_deck_configs_for_update(did)
    view = all_presets(q)
    view["version"] = stamp(view)
    if not save:
        return view
    require(view["version"] == data.get("version"), STALE)
    current = integer(data.get("preset"), 1)
    chosen = next((p.config for p in q.all_config if p.config.id == current), None)
    require(chosen, STALE)
    if data.get("copy") is True:
        name = text(data.get("name"))
        require(all(p.config.name.casefold() != name.casefold() for p in q.all_config), "이미 있는 설정 이름입니다.")
        chosen.id = 0
        chosen.name = name
    set_fields(chosen.config, data.get("changes", {}))
    if __package__:
        from . import memoryplan
    else:
        import memoryplan
    if "weights" in data:
        memoryplan.set_weights(chosen.config,data["weights"])
    if "since" in data:
        memoryplan.cutoff(data["since"])
        chosen.config.ignore_revlogs_before_date = data["since"]
    limits = q.current_deck.limits
    for k, val in data.get("limits", {}).items():
        require(k in LIMITS)
        if val is None:
            limits.ClearField(k)
        else:
            setattr(limits, k, real(val, .7, .99) if k == "desired_retention" else integer(val, 0, 9999))
        if k.endswith("_today"):
            setattr(limits, k+"_active", val is not None)
    fsrs = data.get("fsrs", q.fsrs)
    require(type(fsrs) is bool)
    request = UpdateDeckConfigs(target_deck_id=did, configs=[chosen], limits=limits,
            mode=1 if data.get("children") is True else 0, card_state_customizer=q.card_state_customizer,
            new_cards_ignore_review_limit=q.new_cards_ignore_review_limit, apply_all_parent_limits=q.apply_all_parent_limits,
            fsrs=fsrs, fsrs_health_check=q.fsrs_health_check, fsrs_reschedule=fsrs and data.get("reschedule") is True)
    manager.update_deck_configs(request)
    return dict(id=str(did))


def filtered(col, did, data, save):
    sched = col.sched
    if did:
        require(col.decks.is_filtered(did))
    job = sched.get_or_create_filtered_deck(did)
    cfg = job.config
    view = dict(name=job.name, reschedule=cfg.reschedule, order=list(sched.filtered_deck_order_labels()),
                terms=[dict(search=t.search, limit=t.limit, order=t.order) for t in cfg.search_terms])
    if not save:
        return dict(version=stamp(view) if did else "", **view)
    require(not did or stamp(view)==data.get("version"), STALE)
    name = deck_name(data.get("name"))
    require(col.decks.id_for_name(name) in (None, did), "이미 사용 중인 덱 이름입니다.")
    terms = data.get("terms")
    require(isinstance(terms, list) and 1 <= len(terms) <= 2)
    job.name = name
    require(type(data.get("reschedule")) is bool)
    cfg.reschedule = data["reschedule"]
    del cfg.search_terms[:]
    for t in terms:
        cfg.search_terms.add(search=text(t.get("search"), 8192), limit=integer(t.get("limit"), 1, 99999),
                             order=integer(t.get("order"), 0, len(view["order"])-1))
    try:
        new_id = sched.add_or_update_filtered_deck(job).id
    except Exception:
        raise Problem("검색식과 일치하는 카드가 있는지 확인하세요. 다른 필터 덱과 보류 카드는 제외됩니다.") from None
    reveal(col, name)
    return dict(id=str(new_id))


def reveal(col, name):
    from anki.decks import DeckCollapseScope
    parts = name.split("::")
    for n in range(1, len(parts)):
        did = col.decks.id_for_name("::".join(parts[:n]))
        if did and col.decks.get(did).get("collapsed"):
            col.decks.set_collapsed(did, False, DeckCollapseScope.REVIEWER)


def decks(col, action, data):
    manager = col.decks
    did = integer(data.get("deck", "0"))
    if action in ("filterInfo", "filterSave"):
        return filtered(col, did, data, action == "filterSave")
    deck = manager.get(did, default=False)
    require(deck and did, STALE)
    if action in ("deckOptions", "saveOptions"):
        require(not deck["dyn"], "필터 덱은 검색 조건으로 관리합니다.")
        return options(col, did, data, action=="saveOptions")
    if action == "deckUnbury":
        col.sched.unbury_deck(did)
        return {}
    if action in ("deckRebuild","deckEmpty"):
        require(deck["dyn"])
        if action=="deckRebuild":
            col.sched.rebuild_filtered_deck(did)
        else:
            col.sched.empty_filtered_deck(did)
        return {}
    links = [int(x) for x in manager.deck_and_child_ids(did)]
    info = dict(id=str(did), name=deck["name"], desc=deck.get("desc",""), filtered=bool(deck["dyn"]),
                preset=str(deck.get("conf","")), children=len(links)-1, cards=len(manager.cids(did, children=True)))
    info["version"] = stamp([deck, links, info])
    if action=="deckInfo":
        return info
    require(info["version"] == data.get("version"), STALE)
    if action=="deckRemove":
        require(1 not in links and data.get("name")==deck["name"], "기본 덱은 삭제할 수 없습니다.")
        manager.remove([did])
        return {}
    name = deck_name(data.get("name"))
    require(manager.id_for_name(name) in (None, did), "이미 사용 중인 덱 이름입니다.")
    if action=="deckClone":
        require(not deck["dyn"] and manager.id_for_name(name) is None)
        new = manager.new_deck_legacy(False)
        new.update(name=name, conf=deck["conf"], desc=deck.get("desc", ""))
        created = manager.add_deck_legacy(new).id
        reveal(col, name)
        return dict(id=str(created))
    require(action=="deckSave")
    if not deck["dyn"]:
        deck["desc"] = text(data.get("desc",""), MAXLEN, True, True)
    if name!=deck["name"]:
        require(not name.casefold().startswith(deck["name"].casefold()+"::"), "자기 자신의 하위로는 이동할 수 없습니다.")
    moved = deck["name"]!=name
    deck["name"] = name
    manager.update_dict(deck)
    if moved:
        reveal(col, name)
    return dict(id=str(did))


def model_data(col, model):
    used = col.db.scalar("select count(*) from notes where mid=?", model["id"])
    return dict(version=stamp([model, used]), id=str(model["id"]), name=model["name"],
                css=model["css"], count=used, cloze=model["type"]==1,
                fields=[dict(index=i, name=f["name"], font=f.get("font","Arial"), size=f.get("size",20),
                             rtl=bool(f.get("rtl")), sticky=bool(f.get("sticky")),
                             protected=bool(f.get("preventDeletion"))) for i,f in enumerate(model["flds"])],
                templates=[dict(index=i, name=t["name"], front=t["qfmt"], back=t["afmt"],
                                browserFront=t.get("bqfmt",""), browserBack=t.get("bafmt",""),
                                deck=str(t.get("did") or "")) for i,t in enumerate(model["tmpls"])])


def patch_model(col, model, info, data):
    manager = col.models
    model = copy.deepcopy(model)
    model["name"] = text(data.get("name"))
    model["css"] = text(data.get("css"), MAXLEN, True, True)
    fields = data.get("fields")
    templates = data.get("templates")
    require(isinstance(fields,list) and 1 <= len(fields) <= max(256,len(info["fields"])))
    require(isinstance(templates,list) and 1 <= len(templates) <= max(128,len(info["templates"])))
    require(not info["cloze"] or len(templates)==1, "빈칸 유형은 카드 서식 하나만 지원합니다.")
    lost, shape = False, False
    for kind, changes in (("flds", fields),("tmpls", templates)):
        original = model[kind]
        new, names, seen = [], set(), set()
        for i, value in enumerate(changes):
            idx = value.get("index")
            name = text(value.get("name"))
            require(name.casefold() not in names, "이름이 중복되었습니다.")
            names.add(name.casefold())
            if idx is None:
                entry = manager.new_field(name) if kind=="flds" else manager.new_template(name)
                shape = True
            else:
                idx = integer(idx, 0, len(original)-1)
                require(idx not in seen)
                seen.add(idx)
                entry = original[idx]
                shape = shape or idx!=i
            entry["name"] = name
            if kind=="flds":
                require(not any(c in "{}:" for c in name) and name[0] not in "#!^/", "필드 이름에 제어 문자를 사용할 수 없습니다.")
                entry.update(font=text(value.get("font","Arial"),200), size=integer(value.get("size",20),1,999),
                             rtl=value.get("rtl") is True, sticky=value.get("sticky") is True)
            else:
                entry.update(qfmt=text(value.get("front"),MAXLEN,False,True), afmt=text(value.get("back"),MAXLEN,True,True),
                             bqfmt=text(value.get("browserFront",""),MAXLEN,True,True),
                             bafmt=text(value.get("browserBack",""),MAXLEN,True,True))
                target = value.get("deck")
                if target:
                    target = integer(target,1)
                    if target!=entry.get("did"):
                        deck = col.decks.get(target, default=False)
                        require(deck and not deck["dyn"], "카드를 만들 덱을 선택하세요.")
                    entry["did"] = target
                else:
                    entry["did"] = None
            new.append(entry)
        if len(seen)<len(original):
            require(not any(e.get("preventDeletion") for i,e in enumerate(original) if i not in seen),
                    "이 유형의 기본 필드는 지울 수 없습니다.")
            lost = shape = True
        if kind=="flds":
            old = model.get("sortf",0)
            model["sortf"] = next((i for i,f in enumerate(new) if f.get("ord")==old),0)
        model[kind] = new
    return model, lost, shape


def models(lib, action, data):
    col = lib.col
    manager = col.models
    mid = integer(data.get("model"), 1)
    original = manager.get(mid)
    require(original, STALE)
    info = model_data(col, original)
    if action=="modelInfo":
        return info
    require(info["version"]==data.get("version"), STALE)
    if action=="modelDrop":
        require(info["count"]==0 and len(manager.all_names_and_ids())>1 and info["name"]==data.get("name"),
                "사용 중인 노트 유형은 삭제할 수 없습니다.")
        manager.remove(mid)
        return {}
    if action=="modelClone":
        new = manager.copy(original, add=False)
        new["name"] = text(data.get("name"))
        require(manager.id_for_name(new["name"]) is None, "이미 사용 중인 이름입니다.")
        return dict(id=str(manager.add_dict(new).id))
    model,lost,shape = patch_model(col,original,info,data)
    if action=="modelPreview":
        index = integer(data.get("index",0),0,len(model["tmpls"])-1)
        nid = col.db.scalar("select id from notes where mid=? order by id desc limit 1",mid)
        sample = col.new_note(original)
        sample.fields = [""] * len(model["flds"])
        old = col.get_note(nid) if nid else None
        for i,field in enumerate(model["flds"]):
            idx = field.get("ord")
            if idx is not None and old and idx<len(old.fields):
                sample.fields[i] = old.fields[idx]
        card = sample.ephemeral_card(index, custom_note_type=model, fill_empty=True)
        base = "http://memoria-media.localhost/" + lib.session + "/"
        return render(card,base,sibling_media(lib.path))
    require(action=="modelSave")
    require(manager.id_for_name(model["name"]) in (None,mid), "이미 사용 중인 노트 유형입니다.")
    if shape and info["count"]:
        require(data.get("structure") is True, "필드나 서식 구성을 바꾸면 전체 동기화가 필요할 수 있습니다.")
    if lost and info["count"]:
        require(data.get("drop") == original["name"], "필드 또는 카드 삭제를 확인하세요.")
    try:
        manager.update_dict(model)
    except Exception:
        raise Problem("서식을 저장하지 못했습니다. 필드 이름과 앞뒷면의 중괄호를 확인하세요.") from None
    return dict(id=str(mid))


def run_editor(lib, action, data):
    if action in DECK_ACTIONS:
        result = decks(lib.col, action, data)
    else:
        result = models(lib,action,data)
    if action not in {"deckInfo","deckOptions","filterInfo","modelInfo","modelPreview"}:
        lib.changed()
    return result
