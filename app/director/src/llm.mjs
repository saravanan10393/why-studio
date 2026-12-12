// Talking to the model: through the Claude API when credentials are configured,
// otherwise through the local Claude Code CLI. Both stream the reply as text.
import { spawn } from "node:child_process";
import Anthropic from "@anthropic-ai/sdk";

/** Claude API: used when an API key or auth token is configured. */
export async function* viaApi(system, user) {
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: "claude-opus-5-5",
    max_tokens: 64000,
    output_config: { effort: "medium" },
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
  const message = await stream.finalMessage();
  if (message.stop_reason === "refusal") throw new Error("The model declined this question.");
}

/** No API credentials: use the local Claude Code CLI and its own login. */
export async function* viaCli(system, user) {
  const child = spawn(
    "claude",
    ["-p", "--system-prompt", system, "--tools", "", "--restricted", "--strict-mcp-config", "--model", "opus",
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

export function generatorName() {
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "the Claude API" : "the Claude CLI";
}
