// The OpenRouter path, against a stand-in for the network: what is sent, and how the
// streamed reply, its usage and its failures are read.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { generatorName, usage, viaOpenRouter } from "../src/llm.mjs";
import { generatePicture } from "../src/media/pictures.mjs";
import { filmPrompt } from "../src/prompts/film.mjs";

process.env.OPENROUTER_API_KEY = "test-key";

/** A fetch that records requests and answers with `chunks` as a stream, or `json`. */
function fakeFetch({ chunks = [], json = null, status = 200 } = {}) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return {
      ok: status < 400,
      status,
      text: async () => JSON.stringify(json),
      json: async () => json,
      body: (async function* () {
        for (const chunk of chunks) yield new TextEncoder().encode(chunk);
      })(),
    };
  };
  return { fetch, requests };
}

const event = (data) => `data: ${JSON.stringify(data)}\n\n`;
const text = (content) => event({ choices: [{ delta: { content } }] });

test("the reply is read as it streams, across chunk boundaries and keep-alive lines", async () => {
  const whole = text("root = ") + ": OPENROUTER PROCESSING\n\n" + text("Video()") + event({ choices: [{ delta: {}, finish_reason: "stop" }] }) + "data: [DONE]\n\n";
  // Cut in the middle of a line.
  const { fetch } = fakeFetch({ chunks: [whole.slice(0, 25), whole.slice(25, 70), whole.slice(70)] });
  let reply = "";
  for await (const chunk of viaOpenRouter("system", "user", { fetch })) reply += chunk;
  assert.equal(reply, "root = Video()");
});

test("the request carries the model, the cached system blocks and pictures as data URLs", async () => {
  const { fetch, requests } = fakeFetch({ chunks: ["data: [DONE]\n\n"] });
  const user = [{ type: "text", text: "These are its frames." }, { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } }];
  for await (const _ of viaOpenRouter(filmPrompt(true), user, { fetch }));
  const [{ url, headers, body }] = requests;
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(headers.Authorization, "Bearer test-key");
  assert.equal(body.model, "anthropic/claude-opus-5.5");
  assert.equal(body.stream, true);
  const [system, message] = body.messages;
  assert.equal(system.role, "system");
  assert.equal(system.content.length, 2);
  for (const block of system.content) assert.deepEqual(block.cache_control, { type: "ephemeral", ttl: "1h" });
  assert.deepEqual(message.content[1], { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } });
  assert.equal(JSON.stringify(message).includes("cache_control"), false);
});

test("usage is tallied with what was read from and written to the cache", async () => {
  const before = { ...usage };
  const { fetch } = fakeFetch({ chunks: [text("ok"), event({ choices: [], usage: { prompt_tokens: 22000, completion_tokens: 900, prompt_tokens_details: { cached_tokens: 21000, cache_write_tokens: 400 } } }), "data: [DONE]\n\n"] });
  for await (const _ of viaOpenRouter("system", "user", { fetch }));
  assert.equal(usage.cacheRead - before.cacheRead, 21000);
  assert.equal(usage.cacheWrite - before.cacheWrite, 400);
  assert.equal(usage.input - before.input, 600);
  assert.equal(usage.output - before.output, 900);
});

test("a refusal, an error in the stream and an error status all throw", async () => {
  const run = async (options) => {
    for await (const _ of viaOpenRouter("system", "user", { fetch: fakeFetch(options).fetch }));
  };
  await assert.rejects(run({ chunks: [event({ choices: [{ delta: {}, finish_reason: "content_filter" }] })] }), /declined/);
  await assert.rejects(run({ chunks: [text("root"), event({ error: { message: "Provider returned error" } })] }), /Provider returned error/);
  await assert.rejects(run({ status: 402, json: { error: { message: "Insufficient credits" } } }), /402: Insufficient credits/);
});

test("a picture is asked for in the film's shape and saved as PNG", async () => {
  const png = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n", "latin1"), Buffer.from("pixels")]);
  const { fetch, requests } = fakeFetch({ json: { data: [{ b64_json: png.toString("base64") }] } });
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "why-studio-")), "picture.png");
  await generatePicture("A lighthouse at dusk", file, "portrait", { fetch });
  assert.deepEqual(readFileSync(file), png);
  assert.equal(requests[0].url, "https://openrouter.ai/api/v1/images");
  assert.equal(requests[0].body.model, "openai/gpt-image-2.5-flare");
  assert.equal(requests[0].body.aspect_ratio, "9:16");
});

test("the key decides who writes", () => {
  assert.match(generatorName(), /^OpenRouter \(anthropic\/claude-opus-5\.5\)$/);
  delete process.env.OPENROUTER_API_KEY;
  assert.doesNotMatch(generatorName(), /OpenRouter/);
  process.env.OPENROUTER_API_KEY = "test-key";
});
