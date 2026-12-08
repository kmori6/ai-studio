import os
from secrets import compare_digest

from fastapi import HTTPException, Request

TOKEN = os.getenv("STUDIO_IMAGE_TOKEN", "")


def authorize(request: Request) -> None:
    supplied = request.headers.get("authorization", "").encode()
    if not TOKEN or not compare_digest(supplied, f"Bearer {TOKEN}".encode()):
        raise HTTPException(401)
