export type VoiceEvent =
  | { type: "ready" | "ended" }
  | { type: "transcript"; speaker: "user" | "model"; text: string }
  | { type: "error"; message: string };

export async function requestJson<T>(
  path: string,
  signal: AbortSignal,
  message: string,
  options?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
    });
  } catch (error) {
    signal.throwIfAborted();
    throw new Error(message, { cause: error });
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const detail = body?.detail ?? body?.error;
    throw new Error(typeof detail === "string" ? detail : message);
  }
  return body as T;
}

export function jsonPost(body: object): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
