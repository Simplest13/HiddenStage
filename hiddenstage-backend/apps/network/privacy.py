"""Privacy checks for bounded pre-acceptance connection context."""

import re

from rest_framework.exceptions import ValidationError


_CONTACT_PATTERNS = (
    re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE),
    re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE),
    re.compile(r"\b(?:wa\.me|whatsapp(?:\.com)?|t\.me)/\S+", re.IGNORECASE),
    re.compile(r"\b(?:instagram|linkedin|twitter|x)\.com/\S+", re.IGNORECASE),
    re.compile(r"(?<!\w)@[_a-z0-9][\w.-]{2,}(?!\w)", re.IGNORECASE),
)
_PHONE_CANDIDATE = re.compile(r"(?<!\d)(?:\+?\d[\d\s().-]{8,}\d)(?!\d)")
_TELEGRAM_HANDLE = re.compile(r"\b(?:telegram|tg)\s*[:@]?[\s/]*@?[_a-z0-9][\w.-]{2,}", re.IGNORECASE)
_SOCIAL_HANDLE = re.compile(r"\b(?:instagram|linkedin|twitter|x|facebook|snapchat)\s*[:@/]\s*@?[_a-z0-9][\w.-]{2,}", re.IGNORECASE)

CONTACT_REDACTION_MARKER = "[Contact information hidden]"


def contains_contact_information(value: str) -> bool:
    """Detect straightforward contact sharing without attempting comprehensive DLP."""

    text = value or ""
    if any(pattern.search(text) for pattern in (*_CONTACT_PATTERNS, _TELEGRAM_HANDLE, _SOCIAL_HANDLE)):
        return True
    return any(sum(character.isdigit() for character in match.group()) >= 10 for match in _PHONE_CANDIDATE.finditer(text))


def redact_contact_information(value: str) -> str:
    """Return a safe counterpart-facing representation without mutating stored text."""

    text = value or ""
    if not contains_contact_information(text):
        return text
    return CONTACT_REDACTION_MARKER


def validate_introductory_context(value: str) -> str:
    """Reject obvious direct contact-sharing while allowing ordinary event details."""

    text = (value or "").strip()
    if len(text) > 1000:
        raise ValidationError({"notes": "Introductory context must be 1000 characters or fewer."})
    if contains_contact_information(text):
        raise ValidationError({"notes": "Please remove direct contact details or external contact links from the introductory context."})
    for match in _PHONE_CANDIDATE.finditer(text):
        if sum(character.isdigit() for character in match.group()) >= 10:
            raise ValidationError({"notes": "Please remove direct contact details or external contact links from the introductory context."})
    return text
