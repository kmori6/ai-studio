import os
from pathlib import Path

from fastapi import FastAPI

from infrastructure.meanvc import MeanVoice
from presentation.routes import router

model = MeanVoice(Path(os.environ["STUDIO_VC_MODEL_PATH"]), Path("/app/wavlm-large.pt"))
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(router(model, model.device(), os.environ["STUDIO_VC_TOKEN"]))
