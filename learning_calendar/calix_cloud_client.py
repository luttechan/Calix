"""Supabase public client. Tokens, ciphertext and server error bodies never reach the WebView."""
import base64
import hashlib
import json
import re
import secrets
import time
from urllib.parse import parse_qs, urlencode, urlsplit
import uuid
import zlib

import requests
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PROJECT = "https://suoshfcspxexucqmgctj.supabase.co"
CONFIRMATION_URL = "https://luttechan.github.io/calix/account/"
_REDIRECT = "?" + urlencode({"redirect_to": CONFIRMATION_URL})
PUBLIC_KEY = "sb_publishable_KONrGHFZR-gxwvT3FXqr2Q_hjZlgYge"
MAX_BLOB = 48 * 1024 * 1024
MAX_RAW = 64 * 1024 * 1024


class CloudError(ValueError):
    """Only these short, non-sensitive codes may cross the bridge."""


def canonical(value):
    return json.dumps(value, sort_keys=True, allow_nan=False, ensure_ascii=False,
                      separators=(",", ":")).encode("utf-8")


def fingerprint(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def new_key():
    return secrets.token_urlsafe(32)


def key_bytes(text):
    if not isinstance(text, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{43}", text):
        raise CloudError("key")
    raw = base64.urlsafe_b64decode(text + "=")
    if base64.urlsafe_b64encode(raw).decode()[:-1] != text:
        raise CloudError("key")
    return raw


def _aad(user_id, revision):
    return canonical(["calix-sync-v1", PROJECT, user_id, revision])


def measure(value):
    """Bytes for canonical JSON, AES-GCM including IV and tag, and the base64 body."""
    raw = canonical(value)
    size = len(zlib.compress(raw, 5)) + 12 + 16
    return {"raw":len(raw), "encrypted":size, "body":4*((size+2)//3),
            "fits":len(raw)<=MAX_RAW and size<=MAX_BLOB}


def encrypt(value, key, user_id, revision):
    raw = canonical(value)
    if len(raw) > MAX_RAW:
        raise CloudError("size")
    nonce = secrets.token_bytes(12)
    data = nonce + AESGCM(key_bytes(key)).encrypt(nonce, zlib.compress(raw, 5), _aad(user_id, revision))
    if len(data) > MAX_BLOB:
        raise CloudError("size")
    return base64.b64encode(data).decode("ascii")


def decrypt(body, key, user_id, revision):
    if not isinstance(body, str) or len(body) > MAX_BLOB * 4 // 3:
        raise CloudError("size")
    try:
        binary = base64.b64decode(body, validate=True)
        raw = AESGCM(key_bytes(key)).decrypt(binary[:12], binary[12:], _aad(user_id, revision))
        decoder = zlib.decompressobj()
        data = decoder.decompress(raw, MAX_RAW + 1)
        if not decoder.eof or decoder.unused_data or len(data) > MAX_RAW:
            raise CloudError("size")
        return json.loads(data)
    except InvalidTag:
        raise CloudError("key") from None
    except CloudError:
        raise
    except (ValueError, zlib.error, RecursionError):
        raise CloudError("invalid") from None


def request(path, payload, bearer=None):
    headers = {"apikey": PUBLIC_KEY, "Accept": "application/json"}
    if bearer:
        headers["Authorization"] = "Bearer " + bearer
    try:
        with requests.post(PROJECT + path, headers=headers, json=payload, timeout=(5, 18),
                           allow_redirects=False, stream=True) as response:
            code = response.status_code
            buf = bytearray()
            for part in response.iter_content(65536):
                buf.extend(part)
                if len(buf) > (24_000_000 if path in ('/rest/v1/rpc/calix_mobile_read','/rest/v1/rpc/calix_photo_get') else 3_000_000):
                    raise CloudError("size")
            if code >= 400 and path.startswith("/auth/v1/"):
                if b"over_email_send_rate_limit" in buf:
                    raise CloudError("mailRate")
                if b"email_address_not_authorized" in buf:
                    raise CloudError("mailRestricted")
                if b"email_send_failed" in buf or b"Error sending confirmation email" in buf:
                    raise CloudError("mail")
            if code == 429:
                raise CloudError("rate")
            if path.startswith("/rest/") and code in (401, 403, 404):
                raise CloudError("expired" if code == 401 else "schema")
            if code == 409:
                raise CloudError("stale")
            if code == 413:
                raise CloudError("quota")
            if code >= 500 or 300 <= code < 400:
                raise CloudError("network")
            if code >= 400:
                route = path.partition("?")[0]
                if b"email_not_confirmed" in buf:
                    raise CloudError("confirm")
                if b"over_request_rate_limit" in buf:
                    raise CloudError("rate")
                if path == "/auth/v1/token?grant_type=pkce":
                    raise CloudError("mailReturn")
                if route == "/auth/v1/verify":
                    raise CloudError("mailCode")
                if route == "/auth/v1/resend":
                    raise CloudError("mail")
                if "refresh_token" in path or code == 401:
                    raise CloudError("expired")
                raise CloudError("signup" if route == "/auth/v1/signup" else "login" if "grant_type" in path else "invalid")
            return json.loads(buf) if buf else None
    except requests.RequestException:
        raise CloudError("network") from None
    except CloudError:
        raise
    except (ValueError, TypeError, RecursionError):
        raise CloudError("invalid") from None


def _valid_email(value):
    return isinstance(value, str) and len(value) <= 254 and re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value)


def new_email_verifier():
    return secrets.token_urlsafe(48)


def _email_options(verifier):
    # Only the challenge leaves the engine before the mail link returns.
    secret = verifier or new_email_verifier()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(secret.encode("ascii")).digest())
    return {"code_challenge": challenge.rstrip(b"=").decode("ascii"), "code_challenge_method": "s256"}


def resend_signup(email, *, verifier=None):
    if not _valid_email(email):
        raise CloudError("email")
    request("/auth/v1/resend" + _REDIRECT, {"type": "signup", "email": email, **_email_options(verifier)})


def _confirmation_payload(email, otp):
    if not _valid_email(email):
        raise CloudError("email")
    if not isinstance(otp, str) or len(otp) > 4096:
        raise CloudError("mailCode")
    value = otp.strip()
    if re.fullmatch(r"[0-9]{6,10}", value):
        return {"type": "signup", "email": email, "token": value}
    # Support previously delivered Supabase links without following any pasted
    # address or its redirect_to (including localhost links from old installs).
    try:
        parsed = urlsplit(value)
        if (parsed.scheme != "https" or parsed.netloc != urlsplit(PROJECT).netloc
                or parsed.path != "/auth/v1/verify" or parsed.fragment
                or any(ch.isspace() or ord(ch) < 32 for ch in value)):
            raise ValueError()
        fields = parse_qs(parsed.query, keep_blank_values=True, strict_parsing=True, max_num_fields=8)
        if (set(fields) - {"type", "token", "redirect_to"} or any(len(v) != 1 for v in fields.values())
                or fields["type"] not in (["signup"], ["email"])):
            raise ValueError()
        token = fields["token"][0]
        if not re.fullmatch(r"(?:pkce_)?[A-Za-z0-9_-]{32,256}", token):
            raise ValueError()
        return {"type": "signup", "token_hash": token}
    except (KeyError, ValueError):
        raise CloudError("mailCode") from None


def verify_signup(email, otp):
    result = request("/auth/v1/verify", _confirmation_payload(email, otp))
    user = result.get("user") if isinstance(result, dict) else None
    if (not isinstance(user, dict) or not user.get("email_confirmed_at")
            or not isinstance(user.get("email"), str) or user["email"].casefold() != email.casefold()):
        raise CloudError("mailCode")
    # Never persist a session obtained from a pasted link or change local identity.


def authenticate(email="", password="", *, refresh=None, register=False, verifier=None):
    if refresh:
        data = request("/auth/v1/token?grant_type=refresh_token", {"refresh_token": refresh})
    else:
        if (not _valid_email(email)
                or not isinstance(password, str) or not 1 <= len(password) <= 512 or (register and (len(password) < 6 or len(password.encode("utf-8")) > 72))):
            raise CloudError("signup" if register else "login")
        path = "/auth/v1/signup" + _REDIRECT if register else "/auth/v1/token?grant_type=password"
        body = {"email": email, "password": password}
        if register:
            body.update(_email_options(verifier))
        data = request(path, body)
        if register and isinstance(data, dict) and not data.get("access_token"):
            return None
    session = _session(data)
    if not refresh:
        from .account_keys import login_key
        session["seal"] = login_key(session["email"], password)
    return session


def exchange_signup(email, code, verifier):
    if (not _valid_email(email) or not isinstance(code, str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", code)
            or not isinstance(verifier, str) or not re.fullmatch(r"[A-Za-z0-9_-]{64}", verifier)):
        raise CloudError("mailReturn")
    # Never send a URL supplied by a browser to the network or trust its identity.
    response = request("/auth/v1/token?grant_type=pkce", {"auth_code": code, "code_verifier": verifier})
    try:
        session = _session(response)
    except CloudError:
        raise CloudError("mailReturn") from None
    if session["email"].casefold() != email.casefold():
        raise CloudError("mailReturn")
    return session


def _session(data):
    try:
        user = data["user"]
        if not user.get("email_confirmed_at"):
            raise CloudError("confirm")
        if not all(isinstance(s, str) and s for s in (data["refresh_token"], data["access_token"], user["email"])):
            raise CloudError("invalid")
        return dict(uid=str(uuid.UUID(user["id"])), email=user["email"], refresh=data["refresh_token"],
                    access=data["access_token"], expires=int(time.time()) + int(data["expires_in"]))
    except CloudError:
        raise
    except (TypeError, KeyError, AttributeError, ValueError):
        raise CloudError("invalid") from None


def head(token):
    result = request("/rest/v1/rpc/calix_head", {}, token)
    if not isinstance(result, dict) or type(result.get("revision")) is not int or result["revision"] < 0:
        raise CloudError("invalid")
    if result["revision"] and (not isinstance(result.get("body"), str) or not isinstance(result.get("savedAt"), str)):
        raise CloudError("invalid")
    if result.get("body","").startswith("parts1:"):
        parts = result["body"][7:].split(",")
        if not 1 <= len(parts) <= 64 or any(not re.fullmatch("[a-f0-9]{64}", i) for i in parts):
            raise CloudError("invalid")
        result["body"] = "".join(_part(token, part) for part in parts)
    return result


def _part(token, part):
    value = request("/rest/v1/rpc/calix_chunk", {"p_part": part}, token)
    data = value.get("body") if isinstance(value, dict) else None
    if not isinstance(data, str) or len(data)>1048576 or hashlib.sha256(data.encode()).hexdigest()!=part:
        raise CloudError("invalid")
    return data


def append(token, previous, encrypted):
    body = encrypted
    if len(body)>2796204:
        hashes = []
        for offset in range(0,len(encrypted),1048576):
            part = encrypted[offset:offset+1048576]
            digest = hashlib.sha256(part.encode()).hexdigest()
            request("/rest/v1/rpc/calix_save_chunk", {"p_part":digest, "p_data":part},token)
            if _part(token,digest) != part:
                raise CloudError("invalid")
            hashes.append(digest)
        body = "parts1:" + ",".join(hashes)
    rev = request("/rest/v1/rpc/calix_put", {"p_expected": previous, "p_body": body}, token)
    if type(rev) is not int or rev != previous + 1:
        raise CloudError("invalid")
    check = head(token)
    if check["revision"] != rev or check["body"] != encrypted:
        raise CloudError("stale")
    return check
