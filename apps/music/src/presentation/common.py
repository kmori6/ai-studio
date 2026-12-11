import os
from secrets import compare_digest
from typing import Annotated

from fastapi import Form, HTTPException, Request

TOKEN = os.getenv("STUDIO_MUSIC_TOKEN", "")
Prompt = Annotated[str, Form(min_length=1, max_length=2000)]
Lyrics = Annotated[str, Form(max_length=4000)]


def authorize(request: Request) -> None:
    supplied = request.headers.get("authorization", "").encode()
    if not TOKEN or not compare_digest(supplied, f"Bearer {TOKEN}".encode()):
        raise HTTPException(401)


def require_prompt(prompt: str) -> str:
    prompt = prompt.strip()
    if not prompt:
        raise HTTPException(422, "曲の説明を入力してください。")
    return prompt
