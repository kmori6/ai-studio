from collections.abc import AsyncGenerator, AsyncIterator
from contextlib import asynccontextmanager

import httpx
from websockets.asyncio.client import ClientConnection, connect

QueryValue = str | int | float | bool | None


def authorization_headers(api_key: str, multi_agent: bool) -> dict[str, str]:
    if not api_key:
        raise OpenAiError(503, "apps/llm/.env に OPENAI_API_KEY を設定してください。")
    headers = {"Authorization": f"Bearer {api_key}"}
    if multi_agent:
        headers["OpenAI-Beta"] = "responses_multi_agent=v1"
    return headers


@asynccontextmanager
async def connect_responses(
    api_key: str, multi_agent: bool
) -> AsyncGenerator[ClientConnection]:
    async with connect(
        "wss://api.openai.com/v1/responses",
        additional_headers=authorization_headers(api_key, multi_agent),
        proxy=None,
        max_size=64 * 1024 * 1024,
        max_queue=4,
    ) as upstream:
        yield upstream


class OpenAiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


async def request_responses(
    client: httpx.AsyncClient,
    api_key: str,
    method: str,
    path: str,
    *,
    body: dict[str, object] | None = None,
    params: list[tuple[str, QueryValue]] | None = None,
    multi_agent: bool = False,
) -> httpx.Response:
    headers = authorization_headers(api_key, multi_agent)
    try:
        request = client.build_request(
            method,
            f"https://api.openai.com/v1{path}",
            headers=headers,
            json=body,
            params=params,
        )
        response = await client.send(request, stream=True)
    except (httpx.RequestError, ValueError) as exc:
        raise OpenAiError(502, "クラウド API に接続できませんでした。") from exc

    if response.is_success:
        return response

    if response.status_code in (401, 403):
        await response.aclose()
        raise OpenAiError(
            502, "クラウド API のキーとモデル・機能の利用権限を確認してください。"
        )

    detail = "クラウド API の応答を開始できませんでした。"
    try:
        await response.aread()
        error = response.json()["error"]
        if isinstance(error["message"], str):
            detail = error["message"][:2000]
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        pass
    finally:
        await response.aclose()

    status = response.status_code
    raise OpenAiError(
        status if status in (400, 404, 409, 413, 422, 429) else 502, detail
    )


async def response_chunks(response: httpx.Response) -> AsyncIterator[bytes]:
    try:
        async for chunk in response.aiter_bytes():
            yield chunk
    finally:
        await response.aclose()
