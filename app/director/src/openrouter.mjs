// OpenRouter: one key for the model that writes, the pictures and the voice. Used when
// OPENROUTER_API_KEY is set (see llm.mjs, media/pictures.mjs, media/narration.mjs).
//   WHY_VIDEOS_MODEL        the writing model          (default anthropic/claude-opus-5.5)
//   WHY_VIDEOS_IMAGE_MODEL  the picture model          (default openai/gpt-image-2.5-flare)
//   WHY_VIDEOS_TTS_MODEL    the voice model; narration uses OpenRouter only when this is set
//   WHY_VIDEOS_VOICE        a voice of that model

const BASE = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";

export const openRouterKey = () => process.env.OPENROUTER_API_KEY || "";
export const writingModel = () => process.env.WHY_VIDEOS_MODEL || "anthropic/claude-opus-5.5";
export const pictureModel = () => process.env.WHY_VIDEOS_IMAGE_MODEL || "openai/gpt-image-2.5-flare";
export const voiceModel = () => process.env.WHY_VIDEOS_TTS_MODEL || "";

/** A POST to OpenRouter. Throws with the service's own message when it refuses. */
export async function post(route, body, { fetch = globalThis.fetch, signal } = {}) {
  const response = await fetch(`${BASE}${route}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${openRouterKey()}`, "Content-Type": "application/json", "X-Title": "Why Studio" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let message = text;
    try {
      message = JSON.parse(text).error?.message ?? text;
    } catch {}
    throw new Error(`OpenRouter answered ${response.status}: ${String(message).slice(0, 300)}`);
  }
  return response;
}

/** The events of a streamed reply (`data: {...}` lines), parsed. */
export async function* events(response) {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const bytes of response.body) {
    pending += decoder.decode(bytes, { stream: true });
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const line of lines) {
      // Lines that start with a colon are keep-alive comments.
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        yield JSON.parse(data);
      } catch {}
    }
  }
}

/** A message's content as OpenRouter takes it: text, or blocks with pictures as data URLs. */
export function content(user) {
  if (typeof user === "string") return user;
  return user.map((block) =>
    block.type === "image"
      ? { type: "image_url", image_url: { url: `data:${block.source.media_type};base64,${block.source.data}` } }
      : { type: "text", text: block.text },
  );
}
