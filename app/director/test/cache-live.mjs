// A check against the real API that the film prompt is cached: two short calls with the
// same prompt, the second of which must read it from the cache. It costs two small calls
// and needs API credentials (ANTHROPIC_API_KEY or a signed-in profile):
//   node test/cache-live.mjs
import Anthropic from "@anthropic-ai/sdk";
import { cachedSystem } from "../src/llm.mjs";
import { filmPrompt } from "../src/prompts/film.mjs";

const client = new Anthropic();
const ask = async (editMode, question) => {
  const message = await client.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16,
    output_config: { effort: "low" },
    system: cachedSystem(filmPrompt(editMode)),
    messages: [{ role: "user", content: question }],
  });
  const { input_tokens: input, cache_read_input_tokens: read, cache_creation_input_tokens: write } = message.usage;
  console.log(`${editMode ? "editing" : "writing"} prompt: input ${input}, cache read ${read}, cache write ${write}`);
  return { read, write };
};

await ask(true, "Reply with the word one.");
const again = await ask(true, "Reply with the word two.");
const other = await ask(false, "Reply with the word three.");
if (!(again.read > 0 && again.write === 0)) throw new Error("The second call did not read the whole prompt from the cache.");
if (!(other.read > 0)) throw new Error("The writing prompt did not read the block it shares with the editing prompt.");
console.log("Caching works: the prompt is read from the cache, and both prompts share their first block.");
