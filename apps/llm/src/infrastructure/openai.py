from collections.abc import AsyncIterator

import httpx


class OpenAiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


async def open_stream(
    client: httpx.AsyncClient,
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    instructions: str,
) -> httpx.Response:
    if not api_key:
        raise OpenAiError(503, "apps/llm/.env に OPENAI_API_KEY を設定してください。")
    body: dict[str, object] = {
        "model": model,
        "input": messages,
        "stream": True,
        "store": False,
    }
    if instructions:
        body["instructions"] = instructions
    try:
        request = client.build_request(
            "POST",
            "https://api.openai.com/v1/responses",
            headers={"Authorization": f"Bearer {api_key}"},
            json=body,
        )
        response = await client.send(request, stream=True)
    except (httpx.RequestError, ValueError) as exc:
        raise OpenAiError(502, "OpenAI API に接続できませんでした。") from exc

    if response.is_success and response.headers.get("content-type", "").startswith(
        "text/event-stream"
    ):
        return response
    await response.aclose()

    status = response.status_code
    if status in (401, 403):
        raise OpenAiError(502, "OpenAI API キーとモデルの利用権限を確認してください。")
    if status in (400, 404):
        raise OpenAiError(
            400, "モデル ID、Responses API への対応、入力を確認してください。"
        )
    if status == 429:
        raise OpenAiError(429, "OpenAI API の利用上限またはレート制限に達しました。")
    raise OpenAiError(502, "OpenAI API の応答を開始できませんでした。")


async def response_chunks(response: httpx.Response) -> AsyncIterator[bytes]:
    try:
        async for chunk in response.aiter_bytes():
            yield chunk
    finally:
        await response.aclose()
