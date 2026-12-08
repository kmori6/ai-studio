import base64
import os
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from infrastructure.document import DocumentError, open_page
from infrastructure.ocr_model import DocumentReader

TOKEN = os.environ.get("STUDIO_OCR_TOKEN", "")
MAX_FILE_SIZE = 20 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.reader = DocumentReader(Path(os.environ["STUDIO_OCR_MODEL_PATH"]))
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["ocr"]}


@app.get("/health")
def health(authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
    if not TOKEN or not secrets.compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/parse")
def parse(
    request: Request,
    file: Annotated[UploadFile, File()],
    page: Annotated[int, Form(ge=1)] = 1,
    authorization: Annotated[str, Header()] = "",
) -> JSONResponse:
    health(authorization)
    data = file.file.read(MAX_FILE_SIZE + 1)
    if not data or len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "20 MB 以下の画像または PDF を選んでください。")
    try:
        document = open_page(data, page)
    except DocumentError as error:
        raise HTTPException(422, str(error)) from None

    reader: DocumentReader = request.app.state.reader
    blocks, markdown = reader.read(document.image)
    preview = BytesIO()
    document.image.save(preview, format="JPEG", quality=90)
    encoded = base64.b64encode(preview.getvalue()).decode("ascii")
    return JSONResponse(
        {
            "page": document.number,
            "pages": document.pages,
            "width": document.image.width,
            "height": document.image.height,
            "preview": f"data:image/jpeg;base64,{encoded}",
            "blocks": blocks,
            "markdown": markdown,
        },
        headers={"Cache-Control": "no-store"},
    )
