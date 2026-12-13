"""Small shared guard for common identifiers before a model request."""

import re
import unicodedata


def redact_personal_identifiers(text: str) -> str:
    """Avoid transmitting common personal identifiers to third-party inference.

    Keep the original sentence for the local deterministic analyzer. This is
    best-effort redaction, NOT a substitute for a sensitive-data warning.
    """
    scrubbed = unicodedata.normalize("NFKC", str(text or ""))
    scrubbed = re.sub(r"[\u200b-\u200f\ufeff]", "", scrubbed)
    scrubbed = re.sub(r"(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", "[email]", scrubbed)
    scrubbed = re.sub(r"(?<!\d)\d{6}\s*[-]?\s*[1-8]\d{6}(?!\d)", "[identity]", scrubbed)
    scrubbed = re.sub(r"(?<!\d)01[016789][-\s]?\d{3,4}[-\s]?\d{4}(?!\d)", "[phone]", scrubbed)
    # Some passports mix letters and digits. Treat a long identifier as
    # private even if the user typed it without a field label. Do not redact
    # short occupation codes, ordinary dates or visa labels like E-7-4.
    scrubbed = re.sub(
        r"(?i)(?<![a-z0-9])(?:[a-z]\d{3}[a-z]\d{4}|[a-z]{1,2}\d{7,9})(?![a-z0-9])",
        "[passport]", scrubbed,
    )
    scrubbed = re.sub(r"(?<!\d)(?:\d{2,4}[ .-]?\d{3,4}[ .-]?\d{4}|\d{9,})(?!\d)", "[number]", scrubbed)
    return scrubbed


def has_personal_identifier(text: str) -> bool:
    """Match the redactor's patterns without changing safe official text."""
    normalized = unicodedata.normalize("NFKC", str(text or ""))
    normalized = re.sub(r"[\u200b-\u200f\ufeff]", "", normalized)
    return redact_personal_identifiers(normalized) != normalized
