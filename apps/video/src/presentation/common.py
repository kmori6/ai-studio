import os
from secrets import compare_digest

from fastapi import HTTPException, Request, UploadFile

TOKEN = os.getenv("STUDIO_VIDEO_TOKEN", "")
MAX_IMAGE_BYTES = 8 * 1024 * 1024


def authorize(request: Request) -> None:
    supplied = request.headers.get("authorization", "").encode()
    if not TOKEN or not compare_digest(supplied, f"Bearer {TOKEN}".encode()):
        raise HTTPException(401)


async def read_image(upload: UploadFile) -> tuple[str, bytes]:
    data = await upload.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "参照画像は 8 MiB までです。")
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", data
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", data
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", data
    raise HTTPException(422, "参照画像には JPEG、PNG、WebP を指定してください。")
