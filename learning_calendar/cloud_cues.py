"""User-selected exam clips. No file paths or references to the originating device."""
import base64
import re
from .calix_cloud_client import CloudError, MAX_RAW

SLICE = 384 * 1024
SLOTS = {"english", *(f"slot{i}" for i in range(1,11))}


def check(item):
    if not isinstance(item,dict) or set(item) != {"name","parts"}:
        raise CloudError("invalid")
    name, parts = item["name"],item["parts"]
    if not isinstance(name,str) or not re.fullmatch(r"[^\\/\x00-\x1f]{1,250}\.(mp3|wav|m4a|ogg|aac)",name,re.I):
        raise CloudError("invalid")
    if not isinstance(parts,list) or not 1<=len(parts)<=128:
        raise CloudError("size")
    total = 0
    for i,part in enumerate(parts):
        if not isinstance(part,str) or len(part)>SLICE*4//3:
            raise CloudError("invalid")
        size=len(base64.b64decode(part,validate=True))
        if not size or (i<len(parts)-1 and size!=SLICE):
            raise CloudError("invalid")
        total+=size
    return total


def validate(cues):
    if not isinstance(cues,dict) or not set(cues)<=SLOTS:
        raise CloudError("invalid")
    total=0
    for key,value in cues.items():
        size=check(value)
        total+=size
        if (key!="english" and size>24*1024*1024) or total*4//3>MAX_RAW:
            raise CloudError("size")
    return cues


def add(cues,p):
    slot = p["slot"]
    if slot not in SLOTS:
        raise CloudError("invalid")
    item = cues.get(slot,dict(name=p["name"],parts=[]))
    if item["name"]!=p["name"] or len(item["parts"])!=p["index"]:
        raise CloudError("stale")
    if len(item["parts"]) and len(item["parts"][-1])!=SLICE*4//3:
        raise CloudError("invalid")
    check(dict(name=p["name"],parts=[p["part"]]))
    if sum(len(row["parts"]) for row in cues.values())>=128:
        raise CloudError("size")
    item["parts"].append(p["part"])
    cues[slot]=item
