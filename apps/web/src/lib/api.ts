export async function checkResponse(response: Response) {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = body?.detail ?? body?.error?.message;
    throw new Error(
      typeof message === "string"
        ? message
        : "AI Studio API に接続できませんでした。",
    );
  }
  return response;
}

export type RuntimeState = {
  loaded: boolean;
  busy: boolean;
  device: string | null;
};
