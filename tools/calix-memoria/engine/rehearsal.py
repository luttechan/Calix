"""Repeat study outside the Anki scheduler. Session answers never write cards."""
from __future__ import annotations

from collections import deque
from datetime import datetime
import random

if __package__:
    from .profiles import require
    from .decktools import integer
else:
    from profiles import require
    from decktools import integer


GROUPS = {
    "seen": "-is:new", "today":"rated:1", "week":"rated:7",
    "ahead":"is:review -is:due", "miss":"rated:7:1", "unknown":"tag:Memoria::모름",
    "due":"is:due", "all":"", "new":"is:new",
}


def query(lib, data):
    kind = data.get("group","seen")
    require(kind in GROUPS)
    search = lib.query({"q":data.get("q",""),"field":data.get("field",""),
                        "advanced":data.get("advanced") is True,"deck":data.get("deck")})
    clauses = [search, GROUPS[kind]]
    if data.get("includeHidden") is not True:
        clauses.append("-is:suspended -is:buried")
    return lib.col.build_search_string(*(c for c in clauses if c)) if any(clauses) else ""


def bank(lib, data):
    phrase=query(lib,data)
    marker=(phrase,lib.col.sched.today)
    if getattr(lib,"bank_cache",None) and lib.bank_cache[0]==marker:
        return lib.bank_cache[1]
    ids=list(lib.col.find_cards(phrase))
    lib.bank_cache=(marker,ids)
    return ids


def rows(lib, data, item):
    ids=bank(lib,data)
    size=40
    offset=min(integer(data.get("offset",0)),max(0,(len(ids)-1)//size*size))
    page=ids[offset:offset+size]
    c=lib.col
    last={}
    if page:
        marks=",".join("?" for _ in page)
        last=dict(c.db.all(f"select cid,max(id) from revlog where ease>0 and cid in ({marks}) group by cid",*page))
    decks={d.id:d.name for d in c.decks.all_names_and_ids()}
    result=[]
    for cid in page:
        card=c.get_card(cid)
        row=item(card,decks.get(card.did, ""),c.sched.today)
        try:
            row["last"]=datetime.fromtimestamp(last[cid]/1000).strftime("%Y. %m. %d.") if cid in last else ""
        except (OSError,OverflowError,ValueError):
            row["last"]=""
        result.append(row)
    return dict(items=result,total=len(ids),offset=offset,limit=size)


class Recap:
    def __init__(self,lib,data):
        if data.get("selection"):
            ids=lib.selection(data["selection"])
            if data.get("includeHidden") is not True:
                hidden=set(lib.col.find_cards("is:suspended OR is:buried"))
                ids=[i for i in ids if i not in hidden]
        else:
            ids=list(bank(lib,data))
            require(data.get("count")==len(ids),"목록이 바뀌었습니다. 범위를 다시 확인하세요.")
            if data.get("ids"):
                selected=data["ids"]
                require(isinstance(selected,list))
                chosen={integer(x,1) for x in selected}
                ids=[cid for cid in ids if cid in chosen]
                require(len(ids)==len(chosen),"선택한 카드가 바뀌었습니다.")
        require(ids,"연습할 카드가 없습니다. 범위나 숨김 설정을 확인하세요.")
        self.shuffle=data.get("shuffle") is True
        self.goal=integer(data.get("goal",1),1,3)
        self.reverse=data.get("reverse") is True
        self.typed=data.get("typed") is True
        limit=integer(data.get("limit",0),0,1000000)
        if self.shuffle:
            random.shuffle(ids)
        self.original=ids[:limit or None]
        self.streak={}
        self.round=0
        self.start(self.original.copy())

    def start(self,ids):
        require(ids)
        self.round+=1
        self.order=ids
        self.queue=deque(ids)
        self.missed=[]
        self.history=[]

    def repeat(self,kind):
        require(kind in ("wrong","all","next") and not self.queue)
        if kind=="all":
            self.streak={}
            ids=self.original.copy()
        elif kind=="wrong":
            ids=self.missed.copy()
        else:
            ids=[cid for cid in self.original if self.streak.get(cid,0)<self.goal]
        if self.shuffle:
            random.shuffle(ids)
        self.start(ids)

    def answer(self,cid,correct):
        require(type(correct) is bool and self.queue and self.queue[0]==cid)
        old=self.streak.get(cid,0)
        self.history.append((cid,correct,old))
        self.queue.popleft()
        if correct:
            self.streak[cid]=old+1
        else:
            self.streak[cid]=0
            self.missed.append(cid)

    def undo(self):
        require(self.history,"취소할 답이 없습니다.")
        cid,correct,old=self.history.pop()
        if not correct:
            self.missed.pop()
        self.queue.appendleft(cid)
        self.streak[cid]=old

    def show(self,lib):
        lib.study=None
        count=len(self.order)
        meter=dict(round=self.round,total=count,remaining=len(self.queue),
                   missed=len(self.missed),goal=self.goal,answered=len(self.history),
                   typed=self.typed,reverse=self.reverse,original=len(self.original))
        if not self.queue:
            meter["unfinished"]=sum(self.streak.get(cid,0)<self.goal for cid in self.original)
            return dict(done=True,mode="exam",meter=meter)
        card=lib.col.get_card(self.queue[0])
        row=lib.present(card,mode="exam")
        row["remaining"]=len(self.queue)
        row["meter"]=meter
        row["streak"]=self.streak.get(card.id,0)
        if self.reverse:
            # FrontSide is often part of the answer. Use the independent second
            # field instead of displaying a solution that includes the question.
            if __package__:
                from .mediafiles import reverse_prompt
            else:
                from mediafiles import reverse_prompt
            reverse_prompt(row,card,lib.path)
        return row


def handle(lib,action,data,item):
    if action=="examList":
        return rows(lib,data,item)
    if action=="examStart":
        lib.exam=Recap(lib,data)
    elif action=="examEnd":
        lib.study=lib.exam=None
        return {}
    else:
        require(getattr(lib,"exam",None),"시험 연습을 다시 시작하세요.")
        if action=="examAgain":
            lib.exam.repeat(data.get("kind"))
        elif action=="examUndo":
            lib.exam.undo()
        elif action=="examGrade":
            require(lib.study and data.get("token")==lib.study[0],"이미 처리한 카드입니다.","stale")
            lib.exam.answer(lib.study[1].id,data.get("correct"))
        else:
            require(action=="examResume")
    return lib.exam.show(lib)
