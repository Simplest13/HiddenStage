"""Attachment validation and the malware-scanning integration point (D-013).

No scanning vendor is approved. `scan_attachment` is the single seam where a
scanner plugs in; it must be called before a download is authorised when a vendor
is configured. Attachments stay private regardless.
"""

import logging

from django.conf import settings
from rest_framework.exceptions import ValidationError

from apps.events.models import ScanStatus

logger = logging.getLogger(__name__)

MAGIC_PREFIXES = {
    b"\xff\xd8\xff": "image/jpeg",
    b"\x89PNG\r\n\x1a\n": "image/png",
    b"RIFF": "image/webp",
    b"GIF87a": "image/gif",
    b"GIF89a": "image/gif",
    b"BM": "image/bmp",
    b"II*\x00": "image/tiff",
    b"MM\x00*": "image/tiff",
    b"\x00\x00\x01\x00": "image/x-icon",
    b"%PDF-": "application/pdf",
    b"PK\x03\x04": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def detect_content_type(head: bytes, ext: str = "") -> str | None:
    """Return a MIME type when the file signature matches an allowed type."""
    for prefix, content_type in MAGIC_PREFIXES.items():
        if head.startswith(prefix):
            if content_type == "image/webp" and len(head) >= 12 and head[8:12] != b"WEBP":
                continue
            return content_type

    # ISO Base Media File Format (AVIF, HEIC, HEIF)
    if len(head) >= 12 and head[4:8] == b"ftyp":
        brand = head[8:12].lower()
        if brand in (b"avif", b"avis"):
            return "image/avif"
        if brand in (b"heic", b"heix", b"hevc", b"heim", b"heis", b"mif1", b"msf1"):
            return "image/heic"

    # SVG format
    stripped = head.lstrip()
    if stripped.startswith(b"<svg") or (stripped.startswith(b"<?xml") and b"<svg" in head.lower()):
        return "image/svg+xml"

    # Legacy DOC binary format
    if head.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1") and ext in (".doc", ".dot"):
        return "application/msword"

    return None


def validate_attachment_upload(*, upload, declared_type: str | None, existing_count: int):
    import os

    max_bytes = settings.ATTACHMENT_MAX_BYTES
    allowed = settings.ATTACHMENT_ALLOWED_CONTENT_TYPES
    allowed_image_exts = {
        ".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".bmp",
        ".tiff", ".tif", ".ico", ".avif", ".heic", ".heif"
    }
    allowed_doc_exts = {".pdf", ".docx", ".doc"}
    allowed_exts = allowed_image_exts | allowed_doc_exts

    if existing_count >= settings.ATTACHMENT_MAX_PER_EVENT:
        raise ValidationError(
            {"attachments": f"An event can hold at most {settings.ATTACHMENT_MAX_PER_EVENT} attachments."}
        )
    if upload.size <= 0:
        raise ValidationError({"file": "The file is empty."})
    if upload.size > max_bytes:
        raise ValidationError(
            {"file": f"Files must be {max_bytes // (1024 * 1024)} MB or smaller."}
        )

    ext = os.path.splitext(upload.name or "")[1].lower()
    if ext not in allowed_exts:
        raise ValidationError(
            {"file": f"File type '{ext}' not allowed. Any image format (JPG, PNG, WebP, GIF, SVG, etc.) or document (PDF, DOCX) is accepted."}
        )

    upload.seek(0)
    head = upload.read(128)
    upload.seek(0)
    detected = detect_content_type(head, ext=ext)
    if detected is None or (detected not in allowed and not detected.startswith("image/")):
        raise ValidationError(
            {"file": "Only images (JPG, PNG, WebP, GIF, SVG, etc.) and PDF/DOCX documents are accepted."}
        )
    if declared_type:
        if declared_type.startswith("image/") and detected.startswith("image/"):
            pass
        elif declared_type not in (detected, "application/octet-stream"):
            raise ValidationError({"file": "The file content does not match its declared type."})
    return detected


def scan_attachment(attachment) -> str:
    """Scanner integration point. Returns a ScanStatus value.

    Without a configured scanner the file is marked SKIPPED, which is recorded
    explicitly rather than being reported as clean.
    """
    return ScanStatus.SKIPPED
