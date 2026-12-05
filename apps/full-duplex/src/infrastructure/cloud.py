import httpx

MODEL = "gpt-live-1.1"


class LiveSessionError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


async def create_session(
    client: httpx.AsyncClient, api_key: str, sdp: str, instructions: str, voice: str
) -> str:
    if not api_key:
        raise LiveSessionError(
            503, "apps/full-duplex/.env に OPENAI_API_KEY を設定してください。"
        )
    try:
        response = await client.post(
            "https://api.openai.com/v1/live/sessions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "session": {
                    "model": MODEL,
                    "instructions": instructions,
                    "audio": {"output": {"voice": voice}},
                    "store": False,
                },
                "transport": {"type": "webrtc", "sdp": sdp},
            },
        )
    except (httpx.RequestError, ValueError) as exc:
        raise LiveSessionError(502, "OpenAI API に接続できませんでした。") from exc

    if response.status_code in (401, 403):
        raise LiveSessionError(
            502, "OpenAI API キーと GPT-Live-1.1 の利用権限を確認してください。"
        )
    if response.status_code == 429:
        raise LiveSessionError(429, "OpenAI API の利用上限に達しました。")
    if not response.is_success:
        raise LiveSessionError(
            502,
            f"OpenAI API で通話を開始できませんでした（HTTP {response.status_code}）。",
        )
    try:
        answer = response.json()["transport"]["sdp"]
        if isinstance(answer, str) and answer.startswith("v=0"):
            return answer
    except (KeyError, TypeError, ValueError):
        pass
    raise LiveSessionError(502, "OpenAI API の接続情報を読み取れませんでした。")
