import os
from secrets import compare_digest

TOKEN = os.environ.get("STUDIO_FULL_DUPLEX_TOKEN", "")


def authorized(header: str | None) -> bool:
    return bool(TOKEN) and compare_digest(
        (header or "").encode(), f"Bearer {TOKEN}".encode()
    )
