from __future__ import annotations
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import sleep

SERVICE = "Calix"
LEGACY_SERVICE = "BUFS Learning Calendar"
ACCOUNT_KEY = "__account_id__"
LANGUAGES = ("ko", "en", "ja", "zh-Hans", "zh-Hant", "de", "es", "fr", "pt-BR", "vi", "ru", "ar")
DEFAULT_THEME = "aurora"
HOME_CLOCKS = ("plain", "minimal", "twelve", "mono", "serif",
               "dial", "numerals", "index", "fine", "duo",
               "nixie", "flip", "led", "lcd", "matrix", "tape",
               "terminal", "studio", "classic", "rings", "orchard", "orbit", "sunset", "tide")
DATE_ERAS = ("gregorian", "dangi", "buddhist", "japanese")
THEMES = (DEFAULT_THEME, "aurora-dawn", "aurora-dusk", "pink", "sky", "mint", "purple", "dark", "peach", "amber", "olive", "lavender")
PALETTE_COLORS = {"canvas", "surface", "accent", "muted"}
_credential_backend_ready = False


def default_timetable_colors():
    return {"base": {"theme": 0, "mode": "manual", "colors": {}, "slots": []}, "terms": {}, "presets": {}}


def _timetable_hex(color):
    return isinstance(color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", color)


def _timetable_style(value):
    if not isinstance(value, dict):
        raise ValueError("시간표 색상을 확인하세요.")
    theme, mode = value.get("theme"), value.get("mode")
    colors, slots = value.get("colors"), value.get("slots", [])
    if (type(theme) is not int or not 0 <= theme < 16 or mode not in ("auto", "custom", "manual")
            or not isinstance(colors, dict) or len(colors) > 500
            or not isinstance(slots, list) or len(slots) not in (0, 8)
            or not all(_timetable_hex(color) for color in slots)
            or any(not isinstance(key, str) or not key.startswith(("course:", "title:")) or len(key) > 210
                   or not _timetable_hex(color) for key, color in colors.items())):
        raise ValueError("시간표 색상을 확인하세요.")
    return dict(theme=theme, mode=mode, colors={key: color.lower() for key, color in colors.items()},
                slots=[color.lower() for color in slots])


def validate_timetable_colors(value):
    if not isinstance(value, dict):
        raise ValueError("시간표 색상을 확인하세요.")
    presets, terms = value.get("presets"), value.get("terms")
    if not isinstance(presets, dict) or len(presets) > 24 or not isinstance(terms, dict) or len(terms) > 256:
        raise ValueError("시간표 색상을 확인하세요.")
    for name in (*presets, *terms):
        if not isinstance(name, str) or not 0 < len(name) <= 32 or name.strip() != name or not name.isprintable():
            raise ValueError("시간표 테마 이름을 확인하세요.")
    return dict(base=_timetable_style(value.get("base")),
                terms={term: _timetable_style(style) for term, style in terms.items()},
                presets={name: _timetable_style(style) for name, style in presets.items()})


def read_timetable_colors(value):
    if isinstance(value, dict) and "active" in value:
        default = default_timetable_colors()
        active = value["active"]
        presets = value.get("presets")
        if not isinstance(active, str) or not isinstance(presets, dict):
            raise ValueError("시간표 색상을 확인하세요.")
        default["presets"] = {name: dict(theme=0, mode="custom", colors={}, slots=swatches)
                              for name, swatches in presets.items()}
        if active in default["presets"]:
            default["base"] = default["presets"][active]
        elif active == "auto":
            default["base"]["mode"] = "auto"
        value = default
    return validate_timetable_colors(value)


def validate_theme_palette(value):
    if not isinstance(value, dict) or value.keys() - PALETTE_COLORS or any(
        not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color)
        for color in value.values()
    ):
        raise ValueError("Use six-digit hex colors.")
    return {name: color.lower() for name, color in value.items()}


def prepare_credentials():
    global _credential_backend_ready
    if _credential_backend_ready:
        return
    import sys, keyring

    if sys.platform == "win32":
        from keyring.backends.Windows import WinVaultKeyring

        keyring.set_keyring(WinVaultKeyring())
    _credential_backend_ready = True


AUTOSAVE_MINUTES = (0, 1, 3, 5, 10, 15)


def valid_department(value):
    return isinstance(value, str) and 0 < len(value.strip()) <= 80 and value.strip().isprintable()


def valid_graduation_year(value):
    return type(value) is int and 1900 <= value <= 2199


def valid_graduation_month(value):
    return type(value) is int and 1 <= value <= 12


def read_settings(path: str | Path) -> dict:
    try:
        settings = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        settings = {}
    return normalize_settings(settings)


def normalize_settings(settings) -> dict:
    from .reminders import DEFAULTS, validate as validate_reminders

    defaults = {
        "reminders": DEFAULTS.copy(),
        "attendance_visible": False,
        "attendance_sync": False,
        "anki_sync": False,
        "anki_auto_focus": True,
        "window_width": 1240,
        "window_height": 840,
        "active_db": "learning.db",
        "theme": DEFAULT_THEME,
        "home_clock": HOME_CLOCKS[0],
        "theme_palettes": {},
        "timetable_colors": default_timetable_colors(),
        "notifications": False,
        "glass": True,
        "reduce_motion": False,
        "autosave_minutes": 5,
        "developer_mode": False,
        "developer_acknowledged": False,
        "beta_updates": False,
        "font_mode": "pretendard",
        "language": "ko",
        "date_era": "gregorian",
        "avatar": "",
        "nickname": "",
        "department": "",
        "graduation_year": None,
        "graduation_month": None,
        "greeting": "{닉네임}님, 오셨군요!",
        "onboarding_complete": False,
    }
    try:
        if isinstance(settings, dict):
            try:
                reminders = validate_reminders(settings.get("reminders", {}))
                unit = settings.get("reminder_urgent_unit")
                if unit == "minutes" or (
                    unit == "hours" and reminders["urgent_minutes"] % 60 == 0
                ):
                    reminders["urgent_unit"] = unit
                defaults["reminders"] = reminders
            except (ValueError, TypeError):
                pass
            minutes = settings.get("autosave_minutes")
            if type(minutes) is int and minutes in AUTOSAVE_MINUTES:
                defaults["autosave_minutes"] = minutes
            for key in ("window_width", "window_height"):
                value = settings.get(key)
                if type(value) is int and 240 <= value <= 16384:
                    defaults[key] = value
            for key in (
                "notifications",
                "glass",
                "reduce_motion",
                "attendance_visible",
                "attendance_sync",
                "anki_sync",
                "anki_auto_focus",
                "onboarding_complete",
                "developer_mode",
                "developer_acknowledged",
                "beta_updates",
            ):
                if type(settings.get(key)) is bool:
                    defaults[key] = settings[key]
            for key, limit in (("nickname", 30), ("greeting", 120)):
                value = settings.get(key)
                if (
                    isinstance(value, str)
                    and 0 < len(value.strip()) <= limit
                    and not any(ord(c) < 32 and c != "\n" for c in value)
                ):
                    defaults[key] = value.strip()
            department = settings.get("department")
            if valid_department(department):
                defaults["department"] = department.strip()
            year = settings.get("graduation_year")
            if valid_graduation_year(year):
                defaults["graduation_year"] = year
                month = settings.get("graduation_month")
                if valid_graduation_month(month):
                    defaults["graduation_month"] = month
            from .avatar import validate_avatar

            try:
                defaults["avatar"] = validate_avatar(settings.get("avatar", ""))
            except ValueError:
                pass
            if settings.get("home_clock") in HOME_CLOCKS:
                defaults["home_clock"] = settings["home_clock"]
            if settings.get("theme") in THEMES:
                defaults["theme"] = settings["theme"]
            try:
                defaults["timetable_colors"] = read_timetable_colors(settings.get("timetable_colors"))
            except ValueError:
                pass
            palettes = settings.get("theme_palettes")
            if isinstance(palettes, dict):
                for name in THEMES:
                    if name in palettes:
                        try:
                            defaults["theme_palettes"][name] = validate_theme_palette(palettes[name])
                        except ValueError:
                            pass
            if settings.get("font_mode") in ("pretendard", "windows"):
                defaults["font_mode"] = settings["font_mode"]
            if settings.get("language") in LANGUAGES:
                defaults["language"] = settings["language"]
            if settings.get("date_era") in DATE_ERAS:
                defaults["date_era"] = settings["date_era"]
            name = settings.get("active_db")
            reserved = {
                "CON",
                "PRN",
                "AUX",
                "NUL",
                *(f"COM{i}" for i in range(1, 10)),
                *(f"LPT{i}" for i in range(1, 10)),
            }
            if (
                isinstance(name, str)
                and 3 < len(name) <= 128
                and name.endswith(".db")
                and name[0].isalnum()
                and all(c.isascii() and (c.isalnum() or c in "._-") for c in name)
                and not any(c in name for c in '/\\:<>"|?*')
                and Path(name).name == name
                and name.split(".")[0].upper() not in reserved
            ):
                defaults["active_db"] = name
    except (OSError, ValueError):
        pass
    defaults["developer_mode"] = (
        defaults["developer_mode"] and defaults["developer_acknowledged"]
    )
    defaults["beta_updates"] = defaults["developer_mode"] and defaults["beta_updates"]
    return defaults


def write_settings(path: str | Path, settings: dict):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    safe = {
        k: v
        for k, v in settings.items()
        if k
        in {
            "window_width",
            "window_height",
            "active_db",
            "theme",
            "home_clock",
            "theme_palettes",
            "timetable_colors",
            "notifications",
            "reminders",
            "attendance_visible",
            "attendance_sync",
            "anki_sync",
            "anki_auto_focus",
            "glass",
            "reduce_motion",
            "autosave_minutes",
            "developer_mode",
            "developer_acknowledged",
            "beta_updates",
            "font_mode",
            "language",
            "date_era",
            "nickname",
            "department",
            "graduation_year",
            "graduation_month",
            "greeting",
            "onboarding_complete",
            "avatar",
        }
    }
    reminders = safe.get("reminders")
    if isinstance(reminders, dict) and "urgent_unit" in reminders:
        safe["reminder_urgent_unit"] = reminders["urgent_unit"]
        safe["reminders"] = {key: value for key, value in reminders.items() if key != "urgent_unit"}
    # A reader may briefly hold the published file open on Windows. Keep
    # the last settings intact and use a private staging file for each save.
    pending = NamedTemporaryFile("w", encoding="utf-8", dir=path.parent,
                                 prefix=path.name + ".", suffix=".tmp", delete=False)
    staging = Path(pending.name)
    try:
        with pending:
            json.dump(safe, pending, ensure_ascii=False, indent=2)
        for attempt in range(5):
            try:
                staging.replace(path)
                return
            except PermissionError as error:
                if getattr(error, "winerror", None) not in (5, 32, 33) or attempt == 4:
                    raise
                sleep(.025 * (attempt + 1))
    except BaseException:
        staging.unlink(missing_ok=True)
        raise


def read_account() -> str:
    prepare_credentials()
    import keyring

    return (
        keyring.get_password(SERVICE, ACCOUNT_KEY)
        or keyring.get_password(LEGACY_SERVICE, ACCOUNT_KEY)
        or ""
    )


def store_account(student_id: str, password: str | None = None):
    prepare_credentials()
    import keyring

    old = read_account()
    student_id = student_id.strip()
    if student_id:
        keyring.set_password(SERVICE, ACCOUNT_KEY, student_id)
        if password is not None and password:
            keyring.set_password(SERVICE + "/password", student_id, password)
    else:
        # Remove both generations so a legacy fallback cannot restore a deleted account.
        identifiers = {old}
        identifiers.update(
            keyring.get_password(service, ACCOUNT_KEY)
            for service in (SERVICE, LEGACY_SERVICE)
        )
        for service in (SERVICE, LEGACY_SERVICE):
            for identifier in filter(None, identifiers):
                for password_service in (service + "/password", service):
                    try:
                        keyring.delete_password(password_service, identifier)
                    except keyring.errors.PasswordDeleteError:
                        pass
            try:
                keyring.delete_password(service, ACCOUNT_KEY)
            except keyring.errors.PasswordDeleteError:
                pass


def read_password(student_id: str) -> str:
    prepare_credentials()
    import keyring

    return (
        keyring.get_password(SERVICE + "/password", student_id)
        or keyring.get_password(LEGACY_SERVICE + "/password", student_id)
        or ""
    )


def migrate_legacy_account(path: str | Path):
    """Move v0.2 plaintext ID into Credential Manager and scrub legacy settings."""
    path = Path(path)
    try:
        settings = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    if not isinstance(settings, dict) or "student_id" not in settings:
        return
    legacy = str(settings.get("student_id") or "").strip()
    try:
        if legacy:
            store_account(legacy)
            import keyring

            oldpw = keyring.get_password(SERVICE, legacy)
            if oldpw:
                keyring.set_password(SERVICE + "/password", legacy, oldpw)
                try:
                    keyring.delete_password(SERVICE, legacy)
                except keyring.errors.PasswordDeleteError:
                    pass
    finally:
        # Always scrub the previous plaintext account field even if keyring fails.
        write_settings(path, settings)
