// Prompt caching: what is sent to the API must be the same bytes every time, split at the
// right places. Run with `npm test` (needs the renderer built, for the film prompt).
import assert from "node:assert/strict";
import { test } from "node:test";
import { cachedSystem, promptText, usage, viaApi } from "../src/llm.mjs";
import { filmPrompt, systemPrompt } from "../src/prompts/film.mjs";
import { storyPrompt } from "../src/prompts/story.mjs";

/** Stands in for the API client: keeps the requests and answers with `text` and `used`. */
function fakeClient(used = {}) {
  const requests = [];
  const stream = (params) => {
    requests.push(params);
    return {
      async *[Symbol.asyncIterator]() {
        yield { type: "content_block_delta", delta: { type: "text_delta", text: "ok" } };
      },
      finalMessage: async () => ({ stop_reason: "end_turn", usage: used }),
    };
  };
  return { requests, beta: { messages: { stream } } };
}

test("the film prompt's blocks join to the prompt, byte for byte", () => {
  for (const editMode of [false, true]) assert.equal(promptText(filmPrompt(editMode)), systemPrompt(editMode));
});

test("writing and editing share their first block, and it is most of the prompt", () => {
  const [writing, editing] = [filmPrompt(false), filmPrompt(true)];
  assert.equal(writing[0].text, editing[0].text);
  assert.notEqual(writing[1].text, editing[1].text);
  assert.ok(writing[0].text.length > 0.7 * systemPrompt().length);
  assert.ok(writing[0].text.endsWith("\n"));
});

test("prompts are the same bytes every time they are built", () => {
  assert.deepEqual(filmPrompt(true), filmPrompt(true));
  assert.equal(storyPrompt(), storyPrompt());
  // Nothing that changes from call to call may be in a cached prefix.
  for (const text of [systemPrompt(), systemPrompt(true), storyPrompt()]) {
    assert.doesNotMatch(text, /\b20\d\d-\d\d-\d\d\b|\d{2}:\d{2}:\d{2}/, "a date or time in a prompt");
  }
});

test("every block of the system prompt ends a cached prefix, an hour for the film prompt", () => {
  const film = cachedSystem(filmPrompt(true));
  assert.equal(film.length, 2);
  for (const block of film) assert.deepEqual(block.cache_control, { type: "ephemeral", ttl: "1h" });
  assert.deepEqual(cachedSystem("a prompt"), [{ type: "text", text: "a prompt", cache_control: { type: "ephemeral" } }]);
  assert.throws(() => cachedSystem(["a", "b", "c", "d", "e"].map((text) => ({ text }))));
});

test("calls with the same prompt send the same system, and only the user message differs", async () => {
  const client = fakeClient({ input_tokens: 40, cache_read_input_tokens: 21000, cache_creation_input_tokens: 0, output_tokens: 900 });
  const before = { ...usage };
  for (const user of ["scene 1", "scene 2"]) for await (const _ of viaApi(filmPrompt(true), user, { client }));
  const [first, second] = client.requests;
  assert.deepEqual(first.system, second.system);
  assert.equal(JSON.stringify(first.system), JSON.stringify(second.system));
  assert.notDeepEqual(first.messages, second.messages);
  // The user message carries no cache marker: it is different in every call.
  assert.equal(JSON.stringify(first.messages).includes("cache_control"), false);
  assert.equal(usage.calls - before.calls, 2);
  assert.equal(usage.cacheRead - before.cacheRead, 42000);
});
