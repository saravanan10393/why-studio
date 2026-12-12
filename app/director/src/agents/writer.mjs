// The agent that writes a film's script from a question, and changes one as asked.
import { generatorName, viaApi, viaCli } from "../llm.mjs";
import { cleanScript, openui } from "../openui.mjs";
import { FORMATS, systemPrompt } from "../prompts/film.mjs";

/** Streams the script text for a question as the model writes it. */
/** `options.format` and `options.captions` are what the maker picked, if anything. */
export async function* generateScript(request, audience = "", { format, captions } = {}) {
  const generate = generatorName() === "the Claude API" ? viaApi : viaCli;
  const user = [
    `Make a video about: ${request}`,
    audience ? `It is for: ${audience}` : "",
    FORMATS[format] ? `Format: ${FORMATS[format]}. Write it as Video's format argument and lay every scene out for that canvas.` : "",
    ["subtitle", "kinetic", "karaoke", "word", "reveal", "highlight", "none"].includes(captions) ? `Captions: ${captions}. Write it as Video's captions argument.` : "",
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
