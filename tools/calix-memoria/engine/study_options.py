"""Review options, per-card records and collection settings from Anki."""
from __future__ import annotations

from bs4 import BeautifulSoup

if __package__:
    from .profiles import require
    from .decktools import integer
else:
    from profiles import require
    from decktools import integer

ACTIONS={"preferences","setPreferences","cardHistory","extendDay","compareAnswer","reviewBury"}
PREFS={
    "reviewing":{
        "show_remaining_due_counts":None,"show_intervals_on_buttons":None,
        "hide_audio_play_buttons":None,"interrupt_audio_when_answering":None,
        "load_balancer_enabled":None,"fsrs_short_term_with_steps_enabled":None,
        "time_limit_secs":(0,86400)},
    "scheduling":{"rollover":(0,23),"learn_ahead_secs":(0,86400)},
    "editing":{"adding_defaults_to_current_deck":None,"ignore_accents_in_search":None,
               "paste_strips_formatting":None,"paste_images_as_png":None}
}


def public(prefs):
    return {field:getattr(getattr(prefs,group),field) for group,fields in PREFS.items() for field in fields}


def settings(col,args):
    prefs=col.get_preferences()
    before=public(prefs)
    require(args.get("before")==before,"Anki 설정이 변경되었습니다. 다시 열어 주세요.")
    changes=args.get("changes")
    require(isinstance(changes,dict) and changes.keys()<=before.keys())
    for group,fields in PREFS.items():
        for name,bounds in fields.items():
            if name not in changes:
                continue
            value=changes[name]
            if bounds:
                value=integer(value,*bounds)
            else:
                require(type(value) is bool)
            setattr(getattr(prefs,group),name,value)
    if public(prefs)!=before:
        col.set_preferences(prefs)
    return public(col.get_preferences())


def options(col,card):
    cfg=col.decks.config_dict_for_deck_id(card.current_deck_id())
    prefs=col.get_preferences().reviewing
    return dict(timer=bool(cfg.get("timer")),stopTimer=bool(cfg.get("stopTimerOnAnswer")),
                maximum=int(cfg.get("maxTaken",60)),autoplay=cfg.get("autoplay",True),
                replayFront=cfg.get("replayq",True),waitForAudio=cfg.get("waitForAudio",True),
                frontTime=cfg.get("secondsToShowQuestion",0),backTime=cfg.get("secondsToShowAnswer",0),
                frontAction=cfg.get("questionAction",0),backAction=cfg.get("answerAction",0),
                counts=prefs.show_remaining_due_counts,intervals=prefs.show_intervals_on_buttons,
                hideAudio=prefs.hide_audio_play_buttons,interrupt=prefs.interrupt_audio_when_answering,
                sessionTime=prefs.time_limit_secs)


def remaining(col):
    info=col.sched.congratulations_info()
    return dict(learning=info.learn_remaining,seconds=info.secs_until_next_learn,
                new=info.new_remaining,review=info.review_remaining,
                hidden=bool(info.have_sched_buried or info.have_user_buried),filtered=info.is_filtered_deck,
                deck=str(col.decks.get_current_id()))


def history(col,args):
    cid=integer(args.get("id"),1)
    v=col.card_stats_data(cid)
    offset=integer(args.get("offset",0),0,10000000)
    rows=sorted(v.revlog,key=lambda x:x.time,reverse=True)
    def strength(x):
        if x.HasField("memory_state"):
            return dict(stability=x.memory_state.stability,difficulty=x.memory_state.difficulty)
    return dict(id=str(cid),nid=str(v.note_id),deck=v.deck,original=v.original_deck,
                model=v.notetype,template=v.card_type,preset=v.preset,created=v.added,
                first=v.first_review,last=v.latest_review,due=v.due_date,position=v.due_position,
                lapses=v.lapses,reviews=v.reviews,total=v.total_secs,average=v.average_secs,
                fsrs=v.fsrs_enabled,memory=strength(v),recall=v.fsrs_retrievability,target=v.desired_retention,
                count=len(rows),offset=offset,logs=[
                    dict(time=x.time,rating=x.button_chosen,kind=x.review_kind,interval=x.interval,
                         seconds=x.taken_secs,memory=strength(x)) for x in rows[offset:offset+50]])


def compared(col,args):
    expected,actual=args.get("expected"),args.get("actual")
    require(all(isinstance(x,str) and len(x)<=16384 for x in (expected,actual)))
    markup=col.compare_answer(expected=expected,provided=actual,
                              combining=args.get("combining",True) is not False,
                              ignore_case=args.get("ignoreCase") is True)
    soup=BeautifulSoup(markup,"html.parser")
    rows=[[]]
    for seg in soup.select("code span,code br"):
        if seg.name=="br":
            if rows[-1]:
                rows.append([])
            continue
        if seg.get("id")=="typearrow":
            continue
        cl=next(iter(seg.get("class",[])),None)
        if cl in ("typeGood","typeBad","typeMissed"):
            rows[-1].append([cl,seg.get_text()])
    return [row for row in rows if row]


def execute(lib,cmd,args):
    col=lib.col
    if cmd=="preferences":
        return public(col.get_preferences())
    if cmd=="setPreferences":
        result=settings(col,args)
        lib.changed()
        return result
    if cmd=="cardHistory":
        return history(col,args)
    if cmd=="compareAnswer":
        return compared(col,args)
    if cmd=="extendDay":
        deck=lib.deck(args,normal=True)
        new=integer(args.get("new"),0,9999)
        review=integer(args.get("review"),0,9999)
        require(new+review,"추가할 카드 수를 입력하세요.")
        if col.decks.get_current_id()!=deck["id"]:
            col.decks.select(deck["id"])
        col.sched.extend_limits(new,review)
        lib.changed()
        return lib.undo_status()
    if cmd=="reviewBury":
        require(lib.study and lib.study[0]==args.get("token") and lib.study[2],"이미 처리한 카드입니다.","stale")
        col.sched.bury_cards([lib.study[1].id])
        lib.changed()
        return lib.next()
