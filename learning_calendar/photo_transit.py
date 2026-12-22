"""Temporary encrypted calendar photo delivery. Only the UI thread touches the profile DB."""
import base64
import hashlib
import hmac
import json
import re
import secrets
from typing import NamedTuple
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from . import calix_cloud_client as client, planner, study_photos as album
from .calix_cloud_client import CloudError

LIMIT = 3 * 1024 * 1024
SENDER = "aurora"
PEER = "vesper"
_PRIVATE = "photo_local_only_"
_RECEIPT = "photo_received_"
_TOKEN = re.compile(r"[0-9a-f]{32}")


def _hash(raw):
    return hashlib.sha256(raw).hexdigest()


def _mac(raw, label):
    return hmac.digest(raw, label.encode("ascii"), "sha256")


def scope(uid, workspace, key):
    if not _TOKEN.fullmatch(workspace):
        raise CloudError("account")
    master=client.key_bytes(key)
    context=uid.lower()+"|"+workspace
    channel=_mac(master,"calix-photo-channel-v1|"+context).hex()[:32]
    secret=_mac(master,"calix-photo-key-v1|"+context)
    return channel,secret


def _aad(channel, ident, side):
    if not _TOKEN.fullmatch(ident) or side not in (SENDER,PEER):
        raise CloudError("photoData")
    return ("calix-photo-v1|"+channel+"|"+ident+"|"+side).encode("ascii")


def pack(channel, secret, day, media, *, side=SENDER, nonce=None):
    raw=planner._day(day).encode("ascii")+media
    if not 65 <= len(raw)+28 <= LIMIT:
        raise CloudError("photoSize")
    token=hmac.digest(secret,side.encode("ascii")+b"|"+raw,"sha256").hex()[:32]
    nonce=nonce or secrets.token_bytes(12)
    sealed=nonce+AESGCM(secret).encrypt(nonce,raw,_aad(channel,token,side))
    return dict(p_channel=channel,p_sender=side,p_id=token,p_body=base64.b64encode(sealed).decode("ascii"))


def unpack(channel, secret, item, response):
    try:
        body=response["body"]
        if not isinstance(body,str) or len(body)>LIMIT*4//3:
            raise ValueError()
        sealed=base64.b64decode(body,validate=True)
        if not 65<=len(sealed)<=LIMIT or len(sealed)!=item["bytes"] or item["sender"]!=PEER:
            raise ValueError()
        aad=_aad(channel,item["id"],PEER)
        raw=AESGCM(secret).decrypt(sealed[:12],sealed[12:],aad)
        if not hmac.compare_digest(hmac.digest(secret,b"vesper|"+raw,"sha256").hex()[:32],item["id"]):
            raise ValueError()
        day=planner._day(raw[:10].decode("ascii"))
        if day>planner.today_key():
            raise ValueError()
        return day,raw[10:],_hash(sealed)
    except (TypeError,IndexError,KeyError,ValueError,InvalidTag,UnicodeError):
        raise CloudError("photoData") from None


def _image(raw):
    # Only jpeg and webp from signed, paired devices. Never hand arbitrary resources to Qt.
    from PySide6.QtCore import QBuffer,QIODevice
    from PySide6.QtGui import QImageReader,QImage
    if raw.startswith(b"\xff\xd8\xff"):
        codec=b"jpeg"
    elif raw.startswith(b"RIFF") and raw[8:12]==b"WEBP":
        album._check(raw)
        codec=b"webp"
    else:
        raise CloudError("photoData")
    buf=QBuffer()
    buf.setData(raw)
    buf.open(QIODevice.OpenModeFlag.ReadOnly)
    reader=QImageReader(buf,codec)
    reader.setAutoDetectImageFormat(False)
    size=reader.size()
    if min(size.width(),size.height())<1 or max(size.width(),size.height())>2048:
        raise CloudError("photoSize")
    reader.setAutoTransform(True)
    image=reader.read()
    if image.isNull() or max(image.height(),image.width())>2048:
        raise CloudError("photoData")
    return image.convertToFormat(QImage.Format.Format_RGB32)


def _encode(image, small):
    from PySide6.QtCore import QBuffer,QIODevice,Qt
    from PySide6.QtGui import QImageWriter
    if small:
        side=min(image.width(),image.height())
        image=image.copy((image.width()-side)//2,(image.height()-side)//2,side,side)
    for limit in ((192,) if small else (1600,1344,1100,900)):
        scaled=image
        if small or max(image.height(),image.width())>limit:
            scaled=image.scaled(limit,limit,Qt.AspectRatioMode.KeepAspectRatio,Qt.TransformationMode.SmoothTransformation)
        for q in (88,78,65,48,30,18):
            out=QBuffer()
            out.open(QIODevice.OpenModeFlag.WriteOnly)
            writer=QImageWriter(out,b"webp")
            writer.setQuality(q)
            if not writer.write(scaled):
                raise CloudError("photoCodec")
            raw=bytes(out.data())
            if len(raw)<=(album.THUMB_LIMIT if small else album.FILE_LIMIT):
                album._check(raw,small)
                return raw
    raise CloudError("photoSize")


def history(db, channel):
    row=db.execute("select value from meta where key=?",(_RECEIPT+channel,)).fetchone()
    return json.loads(row[0]) if row else {}


def remember(store, channel, items):
    store.set_meta(_RECEIPT+channel,json.dumps(items,separators=(",",":")),_commit=False)


def forget(store, channel, ident, digest):
    with store.db as db:
        recent=history(db,channel)
        if recent.get(ident)==digest:
            recent.pop(ident)
            remember(store,channel,recent)


class PreparedPhoto(NamedTuple):
    day: str
    photo: bytes
    thumb: bytes
    origin: str
    digest: str


def prepare(channel, secret, item, response):
    """Validate and convert the encrypted parcel without holding a database or profile."""
    return _album_data(*unpack(channel, secret, item, response))


def _album_data(day, raw, digest):
    image = _image(raw)
    photo = raw if raw.startswith(b"RIFF") else _encode(image, False)
    origin = _hash(day.encode("ascii") + raw)
    return PreparedPhoto(day, photo, _encode(image, True), origin, digest)


def receive(store, channel, item, prepared):
    """Commit one photo and its pending acknowledgement together. Never overwrite an existing day."""
    if not isinstance(prepared, PreparedPhoto):
        prepared = _album_data(*prepared)
    day, photo, thumb, origin, digest = prepared
    ident = album._identity(day, photo)
    with store.db as db:
        old=db.execute("SELECT id FROM study_photos JOIN meta ON meta.key=?||study_photos.id WHERE meta.value=? AND day=?",
                       (_PRIVATE,origin,day)).fetchone()
        if old:
            ident=old[0]
        elif not db.execute("SELECT 1 FROM study_photos WHERE id=?",(ident,)).fetchone():
            current=[x[0] for x in db.execute("SELECT id FROM study_photos WHERE day=? ORDER BY cover DESC,rowid",(day,))]
            if len(current)>=album.PER_DAY:
                raise CloudError("photoLimit")
            album._edit(db,"album.add",day,dict(expected=current,photos=[
                dict(image=album._url(photo),thumb=album._url(thumb))]))
        store.set_meta(_PRIVATE+ident,origin,_commit=False)
        pending=history(db,channel)
        pending[item["id"]]=digest
        remember(store,channel,pending)
    row=store.db.execute("SELECT day,photo,thumb FROM study_photos WHERE id=?",(ident,)).fetchone()
    if (not row or row[0]!=day or album._identity(day,row[1])!=ident or
            history(store.db,channel).get(item["id"])!=digest):
        forget(store,channel,item["id"],digest)
        raise CloudError("local")
    album._check(row[1])
    album._check(row[2],True)
    return digest


def outbound(store, channel, secret, day, ident):
    if not isinstance(ident,str) or not _TOKEN.fullmatch(ident):
        raise CloudError("stale")
    row=store.db.execute("select photo from study_photos where day=? and id=?",(planner._day(day),ident)).fetchone()
    if not row or album._identity(day,row[0])!=ident:
        raise CloudError("stale")
    album._check(row[0])
    packet=pack(channel,secret,day,row[0])
    if not store.get_meta(_PRIVATE+ident):
        store.set_meta(_PRIVATE+ident,_hash(day.encode("ascii")+row[0]))
    return packet


def local_ids(db):
    return {r[0][len(_PRIVATE):] for r in db.execute(
        "select key from meta where key glob 'photo_local_only_*'")}


def local_markers(db, photos):
    active={item["id"] for item in photos}
    return {key[len(_PRIVATE):]:digest for key,digest in db.execute(
        "select key,value from meta where key glob 'photo_local_only_*'") if key[len(_PRIVATE):] in active}


def validate_markers(photos,markers):
    active={item["id"] for item in photos}
    if (not isinstance(markers,dict) or not markers.keys()<=active
            or any(not isinstance(v,str) or not re.fullmatch(r"[0-9a-f]{64}",v) for v in markers.values())):
        raise ValueError("사진 전송 기록 오류")


def restore_markers(store,photos,markers):
    validate_markers(photos,markers)
    for ident,digest in markers.items():
        store.set_meta(_PRIVATE+ident,digest,_commit=False)


def private_rows(db):
    ids=local_ids(db)
    if not ids:return []
    result=[]
    for day,ident,cover,photo,thumb in db.execute("""select day,id,cover,photo,thumb from study_photos
            where exists (select 1 from meta where key=?||study_photos.id) order by rowid""",(_PRIVATE,)):
        result.append(dict(day=day,id=ident,cover=bool(cover),photo=photo,thumb=thumb,sha256=_hash(photo+thumb)))
    return result


def select_album(items, hidden):
    """When a private photo is the cover, elect one temporary cover for the portable album."""
    output=[dict(row) for row in items if row["id"] not in hidden]
    covers={}
    for row in output:
        if row["day"] not in covers or (row["cover"] and not covers[row["day"]]["cover"]):
            covers[row["day"]]=row
    for row in output:
        row["cover"]=row is covers[row["day"]]
    return output


def preserve(db, incoming):
    records=private_rows(db)
    if not records:return incoming
    visible=select_album(incoming,{r["id"] for r in records})
    merged=select_album(records+visible,set())
    if merged:
        try:album.validate(merged)
        except ValueError:raise CloudError("photoLimit") from None
    return merged


def pending(rows):
    if not isinstance(rows,list) or len(rows)>48:raise CloudError("photoData")
    for row in rows:
        if (not isinstance(row,dict) or row.get("sender") not in (SENDER,PEER)
            or not isinstance(row.get("id"),str) or not _TOKEN.fullmatch(row["id"])
            or type(row.get("bytes")) is not int or not 65<=row["bytes"]<=LIMIT):
            raise CloudError("photoData")
    return [r for r in rows if r["sender"]==PEER]


def request(task, payload, token):
    if task not in ("list","get","put","ack"):raise CloudError("photoData")
    try:
        result=client.request("/rest/v1/rpc/calix_photo_"+task,payload,token)
    except CloudError as error:
        if str(error)=="schema":raise CloudError("photoSchema") from None
        if str(error)=="quota":raise CloudError("photoSize") from None
        if str(error)=="stale" and task=="put":
            # The same photo has already been queued. Do not replace another ciphertext.
            return True
        raise
    if task=="ack" and result is False:
        return False  # Same content ID, new encryption nonce. Verify the replacement first.
    if task in ("ack","put") and result is not True:
        raise CloudError("photoPending" if task=="ack" else "photoData")
    return result
