"""Bounded desktop diagnostics with authentication values redacted."""

import logging
import re


class SecretSafeFormatter(logging.Formatter):
    def format(self, record):
        message = super().format(record)
        # Hide whole lines for unstructured values, including clipped JSON and
        # quoted fields that may contain spaces. Never retain local documents.
        sensitive = re.compile(
            r"(?ix)\b(?:authorization|proxy-authorization|set-cookie|cookie|bearer|basic"
            r"|document|upload|password|passwd|secret|client[_-]?secret|access[_-]?key|api[_-]?key|refresh"
            r"|recovery[_-]?(?:key|answer)|answer|ticket|passphrase|password[_-]?hash|otp"
            r"|[a-z0-9_-]*(?:token|session)[a-z0-9_-]*|(?:e-?)?mail)"
            r"\b[\"']?\s*(?:[=:]|\s+(?=\S))"
            r"|(?<![\w])(?:[a-z]:[\\/]|\\\\[^\s\\]+\\|file://|/(?:home|users)/)"
            r"|[^\s@]+@[^\s@]+\.[^\s@]+"
            r"|\b(?:https?://|(?:^|[\s=:])/[^\s?#]*\?)[^\r\n]*"
            r"|(?:^|\s)[a-z0-9_.-]+=[^\s]*[?&][^= ]+="
            r"|\b(?:eyJ[A-Za-z0-9_\-]{8,}\.|sb_(?:secret|publishable)_|gh[pousr]_)"
        )
        message = "\n".join("[REDACTED]" if sensitive.search(line) else line
                            for line in message.splitlines())
        secret = r"(?:password|passwd|api[_-]?key|[a-z0-9_-]*(?:token|session)[a-z0-9_-]*)"
        quoted = r"""(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')"""
        for pattern, replacement in (
            (
                rf"""(?i)(['"](?:authorization|cookie|set-cookie|{secret})['"]\s*:\s*){quoted}""",
                r'\1"[REDACTED]"',
            ),
            (
                r"(?im)(\b(?:authorization|cookie|set-cookie)\s*:\s*)[^\r\n]*",
                r"\1[REDACTED]",
            ),
            (rf"(?i)(\b(?:cookie|{secret})\s*[=:]\s*){quoted}", r'\1"[REDACTED]"'),
            (rf"(?i)(\b(?:cookie|{secret})\s*[=:]\s*)[^\s;,&]+", r"\1[REDACTED]"),
        ):
            message = re.sub(pattern, replacement, message)
        return message


def configure(folder):
    # Normal operation neither collects diagnostics nor opens a log file.
    logger = logging.getLogger()
    logger.setLevel(logging.WARNING)
    logger.addHandler(logging.NullHandler())
