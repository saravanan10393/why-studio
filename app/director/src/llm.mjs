// Talking to the model: through OpenRouter when its key is set, else through the Claude
// API when its credentials are, else through the local Claude Code CLI. All three stream
// the reply as text; agents call `generate` and do not care which it is.
import { spawn } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";
import { content, events, openRouterKey, post, writingModel } from "./openrouter.mjs";

/**
 * A system prompt is one text, or blocks ordered most stable first: `[{ text, ttl? }]`.
 * Each block ends a cached prefix on the API, so two prompts that start with the same
 * block share its cache entry. `ttl` is "1h" for a prefix that is used again after
 * pauses of more than five minutes; without it the entry lives five minutes from its
 * last use. The API allows four cached prefixes in a request.
 */
const blocksOf = (system) => (Array.isArray(system) ? system : [{ text: system }]);

/** The whole prompt as one text. */
export const promptText = (system) => blocksOf(system).map((block) => block.text).join("");

/** The prompt as the API takes it, with a cache breakpoint at the end of every block. */
export function cachedSystem(system) {
  const blocks = blocksOf(system).filter((block) => block.text);
  if (blocks.length > 4) throw new Error("A system prompt can have at most four cached blocks.");
  return blocks.map(({ text, ttl }) => ({ type: "text", text, cache_control: ttl ? { type: "ephemeral", ttl } : { type: "ephemeral" } }));
}

/**
 * What the API calls of this process have used, in tokens. `cacheRead` is the part of the
 * prompts served from cache (billed at a fraction), `cacheWrite` the part stored for later
 * calls (billed at a premium), `input` the rest of the prompts, at full price. A film's
 * calls should show cacheRead many times cacheWrite; if cacheRead stays at zero, something
 * changes the prompt's bytes between calls.
 */
export const usage = { calls: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

function record(used) {
  if (!used) return;
  const call = { input: used.input_tokens ?? 0, cacheRead: used.cache_read_input_tokens ?? 0, cacheWrite: used.cache_creation_input_tokens ?? 0, output: used.output_tokens ?? 0 };
  usage.calls += 1;
  for (const [key, tokens] of Object.entries(call)) usage[key] += tokens;
  if (process.env.WHY_VIDEOS_USAGE === "1") {
    console.error(`[claude] input ${call.input}, cache read ${call.cacheRead}, cache write ${call.cacheWrite}, output ${call.output} (so far: ${JSON.stringify(usage)})`);
  }
}

/**
 * Claude API: used when an API key or auth token is configured. The system prompt is
 * cached (see `cachedSystem`); the user message is not, because it differs every call.
 */
export async function* viaApi(system, user, { client = new Anthropic(), effort = "medium" } = {}) {
  const stream = client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 64000,
    output_config: { effort },
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: cachedSystem(system),
    messages: [{ role: "user", content: user }],
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
  const message = await stream.finalMessage();
  record(message.usage);
  if (message.stop_reason === "refusal") throw new Error("The model declined this question.");
}

/** No API credentials: use the local Claude Code CLI and its own login. */
export async function* viaCli(system, user, { effort = "medium" } = {}) {
  const child = spawn(
    "claude",
    ["-p", "--system-prompt", promptText(system), "--tools", "", "--restricted", "--strict-mcp-config", "--model", "opus", "--effort", effort,
      "--output-format", "stream-json", "--verbose", "--include-partial-messages",
      // Text and pictures together go in as one message of content blocks.
      ...(typeof user === "string" ? [] : ["--input-format", "stream-json"])],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  child.stdin.end(typeof user === "string" ? user : JSON.stringify({ type: "user", message: { role: "user", content: user } }) + "\n");
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += d));
  let buffer = "";
  let streamed = false;
  for await (const chunk of child.stdout) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      const delta = msg.type === "stream_event" ? msg.event?.delta : undefined;
      if (delta?.type === "text_delta") {
        streamed = true;
        yield delta.text;
      } else if (msg.type === "result") {
        if (msg.is_error) throw new Error(String(msg.result ?? "Claude CLI failed"));
        if (!streamed && typeof msg.result === "string") yield msg.result;
      }
    }
  }
  const code = await new Promise((resolve) => child.on("close", resolve));
  if (code !== 0) throw new Error(stderr.trim() || `claude exited with code ${code}`);
}

/**
 * OpenRouter: used when OPENROUTER_API_KEY is set. The system prompt goes as content
 * blocks with the same cache breakpoints as on the Claude API (OpenRouter passes them to
 * Anthropic's models; other models ignore them or cache on their own).
 */
export async function* viaOpenRouter(system, user, { fetch, effort = "medium" } = {}) {
  const response = await post("/chat/completions", {
    model: writingModel(),
    stream: true,
    max_tokens: 64000,
    reasoning: { effort },
    usage: { include: true },
    messages: [
      { role: "system", content: cachedSystem(system) },
      { role: "user", content: content(user) },
    ],
  }, { fetch });
  let finish = null;
  for await (const event of events(response)) {
    // A failure after the stream began arrives as an event, not as a status.
    if (event.error) throw new Error(`OpenRouter: ${event.error.message ?? "the model stopped with an error"}`);
    const choice = event.choices?.[0];
    if (choice?.delta?.content) yield choice.delta.content;
    if (choice?.finish_reason) finish = choice.finish_reason;
    if (event.usage) {
      const details = event.usage.prompt_tokens_details ?? {};
      const read = details.cached_tokens ?? 0;
      const written = details.cache_write_tokens ?? 0;
      record({ input_tokens: (event.usage.prompt_tokens ?? 0) - read - written, cache_read_input_tokens: read, cache_creation_input_tokens: written, output_tokens: event.usage.completion_tokens ?? 0 });
    }
  }
  if (finish === "content_filter") throw new Error("The model declined this question.");
}

/** Which of the three is in use, for messages. */
export function generatorName() {
  if (openRouterKey()) return `OpenRouter (${writingModel()})`;
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "the Claude API" : "the Claude CLI";
}

/**
 * The model's reply to `user` under `system`, as text chunks, from whichever is in use.
 * `effort` is how long the model may think before it writes: "low" for a narrow task
 * with a short answer, "medium" (the default) for writing a film.
 */
export function generate(system, user, { effort } = {}) {
  const options = effort ? { effort } : {};
  if (openRouterKey()) return viaOpenRouter(system, user, options);
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? viaApi(system, user, options) : viaCli(system, user, options);
}
