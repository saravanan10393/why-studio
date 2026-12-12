// The agent that writes a film's script from a question, and changes one as asked.
import { generatorName, viaApi, viaCli } from "../llm.mjs";
import { cleanScript, openui } from "../openui.mjs";
import { FORMATS, systemPrompt } from "../prompts/film.mjs";
import { storyText, writeStory } from "./story.mjs";

/**
 * Streams the script text for a question as the model writes it. The film's story (its
 * idea and scenes, see story.mjs) is handed to the writer: `options.story` is one the
 * maker has seen, in OpenUI Lang; without it one is written first, unless
 * WHY_VIDEOS_STORY=0, and `options.onStory` receives it as plain text. `options.format`
 * and `options.captions` are what the maker picked, if anything.
 */
export async function* generateScript(request, audience = "", { format, captions, story = "", onStory = () => {} } = {}) {
  const generate = generatorName() === "the Claude API" ? viaApi : viaCli;
  if (!story && process.env.WHY_VIDEOS_STORY !== "0") {
    try {
      for await (const chunk of writeStory(request, { audience, format: FORMATS[format] ?? "" })) story += chunk;
    } catch {
      story = "";
    }
  }
  const treatment = story ? storyText(story) : "";
  if (treatment) onStory(treatment);
  const user = [
    `Make a video about: ${request}`,
    audience ? `It is for: ${audience}` : "",
    FORMATS[format] ? `Format: ${FORMATS[format]}. Write it as Video's format argument and lay every scene out for that canvas.` : "",
    ["subtitle", "kinetic", "karaoke", "word", "reveal", "highlight", "none"].includes(captions) ? `Captions: ${captions}. Write it as Video's captions argument.` : "",
    treatment ? `The creative director's story follows. Film it: keep its hook, motif, reveal and last image, its scene order and its narration, and choose the layers that show each scene best. Where it asks for something the components cannot do, do the nearest thing that looks good.\n\n${treatment}` : "",
  ].filter(Boolean).join("\n");
  yield* generate(systemPrompt(), user);
}

/**
 * Changes an existing script as asked. The model answers in OpenUI's edit mode: only the
 * statements that change, which are then merged into the script. Unchanged scenes keep
 * their text, so their pictures and narration are reused. Returns the merged script.
 */
export async function editScript(source, instruction, onText = () => {}) {
  const generate = generatorName() === "the Claude API" ? viaApi : viaCli;
  const user = `This is the current program:\n\n${cleanScript(source)}\n\nChange it as follows, replying with only the statements that change:\n${instruction}`;
  let patch = "";
  for await (const chunk of generate(systemPrompt(true), user)) {
    patch += chunk;
    onText(chunk);
  }
  return openui("merge", { source: cleanScript(source), patch: cleanScript(patch) });
}
