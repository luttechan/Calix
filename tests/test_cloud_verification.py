"""Calix Account prompts, device verification and mail links. No external deliveries."""
import base64
import hashlib
import json
import threading
from pathlib import Path
import sys
import time
from urllib.parse import parse_qs, urlsplit
from unittest.mock import Mock

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from learning_calendar import calix_cloud_client as client, cloud_snapshot as snap

EMAIL = "student@example.invalid"
PIN = "0123"
TOKEN = "f" * 56
CODE = "1a2b3c4d-1234-4567-8abc-123456789000"
UID = "11111111-2222-4333-8444-555555555555"
REDIRECT = "https://luttechan.github.io/calix/account/"
LINK = f"{client.PROJECT}/auth/v1/verify?token={TOKEN}&type=signup&redirect_to=http%3A%2F%2Flocalhost%3A3000"


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(client.requests, "post", lambda *args, **kwargs: pytest.fail("network request"))
    device = EngineAPI(tmp_path / "pc")
    try:
        device.dispatch("cloud.consent", dict(version=snap.NOTICE, allowed=True, transfer=True, age=True))
        yield device
    finally:
        device.close()


def call(api, cmd, **params):
    view = api.dispatch("cloud." + cmd, params)
    limit = time.monotonic() + 5
    while view["state"] == "busy":
        assert time.monotonic() < limit
        time.sleep(.01)
        view = api.dispatch("cloud.poll", {})
    return view


def setup(api, secret="private-example", mode="password", **policy):
    api.dispatch("security.setup", dict(password=secret, mode=mode,
                                        policy={**api.security.policy, "main": True, **policy}))


@pytest.mark.parametrize(("mode", "secret"), [
    ("password", "private-example"), ("legacy", "private-example"),
    pytest.param("pin4", PIN, marks=pytest.mark.skipif(sys.platform != "win32", reason="Windows PIN")),
    pytest.param("pin6", "001234", marks=pytest.mark.skipif(sys.platform != "win32", reason="Windows PIN")),
])
def test_first_prompt_is_not_an_error(api, mode, secret):
    assert call(api, "measure")["sizes"]["fits"]
    setup(api, secret, mode)
    for op in ("authorize", "measure", "authorize"):
        view = call(api, op)
        assert view["state"] == "localAuth" and view["credentialMode"] == mode
        assert not view.get("error") and not view["rejected"] and not view["retryAfter"]
    assert api.security.failures == 0
    bad = call(api, "authorize", password="999999" if mode == "pin6" else "9999")
    assert bad["rejected"] and api.security.failures == 1
    assert "sizes" not in bad
    assert call(api, "authorize", password=secret)["state"] == "authorized"
    assert api.security.failures == 0
    assert call(api, "measure")["sizes"]["fits"]
    api.dispatch("security.lock", {"scope": "main"})
    api.dispatch("security.unlock", {"password": secret})
    assert call(api, "measure")["state"] == "localAuth"


def test_rate_limit_does_not_show_incorrect_pin_or_accept_early(api):
    setup(api)
    for _ in range(4):
        assert call(api, "authorize", password="incorrect")["rejected"]
    view = call(api, "authorize", password="incorrect")
    assert 1 <= view["retryAfter"] <= 31
    assert call(api, "authorize", password="private-example")["retryAfter"] > 0
    assert api.security.failures == 5
    api.security.retry_at = time.monotonic() - 1
    assert not call(api, "authorize")["rejected"]
    assert call(api, "authorize", password="private-example")["state"] == "authorized"


def test_credential_change_and_scopes_revoke_authorization(api):
    setup(api, grades=True)
    assert call(api, "authorize", password="private-example")["error"] == "scopes"
    api.dispatch("security.unlock", dict(password="private-example", scope="grades"))
    assert call(api, "measure")["sizes"]["fits"]
    api.dispatch("security.configure", dict(password="private-example", policy={**api.security.policy, "grades": False},
                                            replacement="changed-private"))
    assert call(api, "measure")["state"] == "localAuth"
    assert call(api, "authorize", password="private-example")["rejected"]
    assert call(api, "authorize", password="changed-private")["state"] == "authorized"
    api.cloud.verified_until = time.monotonic() - 1
    assert call(api, "measure")["state"] == "localAuth"


def test_cloud_protected_records_require_explicit_confirmation_and_keep_pages_locked(api):
    setup(api, timetable=True, grades=True)
    challenge = call(api, "authorize")
    assert challenge["state"] == "localAuth"
    sections = challenge["protectedSections"]
    assert sections == ["timetable", "grades"]
    assert call(api, "authorize", protectedSections=sections)["state"] == "localAuth"
    assert call(api, "authorize", password="wrong", protectedSections=sections)["rejected"]
    for wrong in (None, ["grades"], ["grades", "diary"], True):
        assert call(api, "authorize", password="private-example", protectedSections=wrong)["error"] == "scopes"
    assert call(api, "authorize")["state"] == "localAuth"
    assert call(api, "authorize", password="private-example", protectedSections=sections)["state"] == "authorized"
    assert call(api, "measure")["sizes"]["fits"]
    for scope in sections:
        with pytest.raises(ValueError):
            api.dispatch(scope + ".read", {})
    assert api.security.scopes == set()
    api.dispatch("security.lock", {"scope": "grades"})
    assert call(api, "measure")["state"] == "localAuth"
    assert call(api, "authorize", protectedSections=sections)["state"] == "localAuth"


def test_mobile_and_photos_are_blocked_before_authorization(api, monkeypatch):
    setup(api)
    # Lock setup reopens the database. Sign into the reopened profile through
    # the same call the app uses, without contacting the real project.
    monkeypatch.setattr(client, "authenticate", lambda *args, **kwargs: dict(
        uid="7134b1b8-9a73-4a05-ae35-95a3c39fc986",email=EMAIL,
        refresh="test-refresh",access="test-access",expires=time.time()+3600))
    assert call(api, "login", email=EMAIL, password="account-only")["email"] == EMAIL
    for op in ("check", "mobile", "photos"):
        view = call(api, op, confirm=True)
        assert view["state"] == "localAuth" and not view["rejected"]
    assert api.security.failures == 0 and api.cloud.job is None


def test_registration_and_resend_use_fixed_https_destination(api, monkeypatch):
    network = Mock(return_value={})
    monkeypatch.setattr(client, "request", network)
    for action in ("signup", "resendEmail"):
        result = call(api, action, email=EMAIL, password="private-example", redirect_to="http://localhost")
        assert result["state"] == "verify" and not result.get("email")
    assert network.call_count == 2
    for i, endpoint in enumerate(["signup","resend"]):
        path, body = network.call_args_list[i].args
        parts = urlsplit(path)
        assert parts.path == "/auth/v1/" + endpoint
        assert parse_qs(parts.query) == {"redirect_to":[REDIRECT]}
        assert body["email"] == EMAIL
        assert len(body["code_challenge"]) == 43 and body["code_challenge_method"] == "s256"
        if i == 1:
            assert body["type"] == "signup" and "password" not in body
    assert network.call_args_list[0].args[1]["code_challenge"] != network.call_args_list[1].args[1]["code_challenge"]


@pytest.mark.parametrize("value", ["012345", "12345678", LINK, LINK.replace(TOKEN,"pkce_"+TOKEN),LINK.replace("signup","email")])
def test_verification_never_follows_link_or_changes_local_session(api, monkeypatch, value):
    network = Mock(return_value={"user": {"email": EMAIL, "email_confirmed_at": "done"},
                                "access_token": "private-session", "refresh_token":"private-refresh"})
    monkeypatch.setattr(client, "request", network)
    result = call(api, "confirmEmail", email=EMAIL, otp=value)
    assert result == {"state":"emailVerified","email":""}
    path, body = network.call_args.args
    assert path == "/auth/v1/verify" and body["type"]=="signup"
    if value.isdecimal():
        assert body == {"type":"signup","email":EMAIL,"token":value}
    else:
        assert body == {"type":"signup", "token_hash":parse_qs(urlsplit(value).query)["token"][0]}
    assert not api.cloud.account and not api.cloud.path.exists()
    assert "localhost" not in json.dumps(body)


@pytest.mark.parametrize("value", ["", "01234", "12345k", "x"*4100, "http://localhost:3000/#access_token=test",
    LINK.replace("https:", "http:"), LINK.replace(client.PROJECT, client.PROJECT+".invalid"),
    LINK.replace(client.PROJECT, "https://other.invalid"), LINK.replace("signup","recovery"),
    LINK.replace("signup","invite"), LINK.replace("signup","magiclink"),
    LINK+"&token="+TOKEN, LINK+"#access_token=test", LINK.replace("verify","resend"), LINK.replace("token=", "otp=")])
def test_unusable_link_never_leaves_desktop(api, monkeypatch, value):
    network = Mock()
    monkeypatch.setattr(client, "request", network)
    assert call(api, "confirmEmail", email=EMAIL, otp=value)["error"] == "mailCode"
    network.assert_not_called()


def test_email_verification_rejects_wrong_account_and_unconfirmed(api,monkeypatch):
    network = Mock(side_effect=[{"user":{"email":"other@example.invalid","email_confirmed_at":"done"}},
                                {"user":{"email":EMAIL}}, None, {"user":None}])
    monkeypatch.setattr(client, "request", network)
    for _ in range(4):
        assert call(api,"confirmEmail",email=EMAIL,otp=LINK)["error"] == "mailCode"
    assert not api.cloud.account and not api.cloud.path.exists()


@pytest.mark.parametrize(("route","status","code","error"), [
    ("signup", 422, "weak_password", "signup"), ("resend", 429, "over_email_send_rate_limit", "mailRate"),
    ("signup", 400, "email_address_not_authorized", "mailRestricted"), ("verify", 403, "otp_expired", "mailCode"),
    ("verify", 400, "invalid_otp", "mailCode"), ("resend", 500, "Error sending confirmation email", "mail"),
    ("token?grant_type=password", 400,"email_not_confirmed","confirm")])
def test_auth_errors_use_safe_codes(monkeypatch,route,status,code,error):
    from unittest.mock import MagicMock
    response = MagicMock()
    response.__enter__.return_value = response
    response.status_code = status
    response.iter_content.return_value = [json.dumps({"error_code":code, "message":EMAIL}).encode()]
    post = Mock(return_value=response)
    monkeypatch.setattr(client.requests,"post",post)
    with pytest.raises(client.CloudError) as raised:
        client.request("/auth/v1/"+route+("" if "?" in route else client._REDIRECT),{})
    assert str(raised.value)==error
    assert post.call_args.kwargs["allow_redirects"] is False

def approved_session(email=EMAIL):
    return dict(user=dict(email=email, id=UID, email_confirmed_at="done"),
                access_token="access-example", refresh_token="refresh-example", expires_in=3600)


@pytest.mark.parametrize("action", ["signup", "resendEmail"])
def test_mail_return_exchanges_once_with_original_challenge(api, monkeypatch, action):
    network = Mock(side_effect=[{}, approved_session(EMAIL.upper())])
    monkeypatch.setattr(client, "request", network)
    prompt = call(api, action, email=EMAIL, password="example-login")
    assert prompt["state"] == "verify" and not prompt["email"] and prompt["pendingEmail"] == EMAIL
    assert 0 < call(api, "status")["resendAfter"] <= 60000
    assert not api.cloud.account and not api.cloud.path.exists()
    result = call(api, "emailReturn", code=CODE, email="ignored@example.invalid")
    assert result == dict(state="signedIn", email=EMAIL.upper())
    path, request = network.call_args.args
    assert path == "/auth/v1/token?grant_type=pkce"
    assert set(request) == {"auth_code", "code_verifier"} and request["auth_code"] == CODE
    secret = request["code_verifier"]
    expected = base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest()).decode().rstrip("=")
    assert network.call_args_list[0].args[1]["code_challenge"] == expected
    assert api.cloud.path.exists() and api.cloud.signup_pending is None and not api.cloud.pending
    for value in [secret, CODE, "example-login", "access-example", "refresh-example"]:
        assert value not in json.dumps([result, prompt]) and value.encode() not in api.cloud.path.read_bytes()
    assert call(api, "emailReturn", code=CODE)["state"] == "ignored"
    assert call(api, "status")["email"] == EMAIL.upper()
    assert network.call_count == 2  # No implicit record upload, sync, or sign-in polling.


def test_email_callback_inactive_and_after_cancel_or_expiry(api, monkeypatch):
    network = Mock(return_value={})
    monkeypatch.setattr(client, "request", network)
    assert call(api, "emailReturn", code=CODE)["state"] == "ignored"
    call(api, "signup", email=EMAIL, password="example-login")
    call(api, "cancelEmail")
    assert call(api, "emailReturn", code=CODE)["state"] == "ignored"
    call(api, "resendEmail", email=EMAIL)
    email, verifier, started = api.cloud.signup_pending
    api.cloud.signup_pending = (email, verifier, started - 3601)
    assert call(api, "emailReturn", code=CODE)["state"] == "ignored"
    assert network.call_count == 2 and not api.cloud.account and not api.cloud.signup_pending


def test_mail_wrong_account_unconfirmed_and_malformed_never_persist(api, monkeypatch):
    unconfirmed = approved_session()
    del unconfirmed["user"]["email_confirmed_at"]
    network = Mock(side_effect=[{}, approved_session("other@example.invalid"), unconfirmed, None,
                                client.CloudError("network"), approved_session()])
    monkeypatch.setattr(client, "request", network)
    call(api, "signup", email=EMAIL, password="example-login")
    for malformed in ["", None, 123, "code", "a" * 129, CODE + "?access_token=x", LINK]:
        assert call(api, "emailReturn", code=malformed)["error"] == "mailReturn"
    assert network.call_count == 1
    for expected in ["mailReturn", "mailReturn", "mailReturn", "network"]:
        assert call(api, "emailReturn", code=CODE)["error"] == expected
        assert not api.cloud.account and not api.cloud.path.exists()
    assert call(api, "emailReturn", code=CODE)["email"] == EMAIL


def test_resend_replaces_verifier_only_on_success(api, monkeypatch):
    network = Mock(side_effect=[{}, client.CloudError("mailRate"), {}, client.CloudError("mailReturn"),
                                approved_session()])
    monkeypatch.setattr(client, "request", network)
    call(api, "signup", email=EMAIL, password="example-login")
    initial = api.cloud.signup_pending
    assert call(api, "resendEmail", email=EMAIL)["error"] == "mailRate"
    assert api.cloud.signup_pending == initial
    call(api, "resendEmail", email=EMAIL)
    assert api.cloud.signup_pending[1] != initial[1]
    assert call(api, "emailReturn", code=CODE)["error"] == "mailReturn"
    assert not api.cloud.account
    assert call(api, "emailReturn", code=CODE[:-1]+"1")["state"] == "signedIn"


@pytest.mark.parametrize("cancel", ["cancelEmail", "lock"])
def test_mail_cancel_in_flight_discards_stale_result(api, monkeypatch, cancel):
    setup(api)
    started = threading.Event()
    release = threading.Event()

    def network(route, data):
        if route.startswith("/auth/v1/signup"):
            return {}
        assert route == "/auth/v1/token?grant_type=pkce"
        started.set()
        assert release.wait(3)
        return approved_session()

    monkeypatch.setattr(client, "request", network)
    call(api, "signup", email=EMAIL, password="example-login")
    assert api.dispatch("cloud.emailReturn", dict(code=CODE))["state"] == "busy"
    worker = api.cloud.job[0]
    try:
        assert started.wait(2)
        assert api.dispatch("cloud.emailReturn", dict(code=CODE))["state"] == "ignored"
        if cancel == "lock":
            api.dispatch("security.lock", dict(scope="main"))
        else:
            call(api, "cancelEmail")
    finally:
        release.set()
        worker.join(3)
    if cancel == "lock":
        api.dispatch("security.unlock", dict(scope="main", password="private-example"))
    assert not call(api, "status")["email"]
    assert not api.cloud.path.exists() and not api.cloud.signup_pending
