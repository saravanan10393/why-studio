// The agent that decides what the film is before it is written: hook, idea, motif,
// reveal and the scenes. It writes the story in OpenUI Lang, which the studio draws as it
// arrives; the writer gets the same story as plain text.
import { storyLibrary, studioOpenUI } from "../controls-library.mjs";
import { generatorName, viaApi, viaCli } from "../llm.mjs";
import { cleanScript } from "../openui.mjs";
import { storyPrompt } from "../prompts/story.mjs";

/**
 * Yields the story for a request as it is written. With `story` and `change`, yields
 * that story rewritten as the change says.
 */
export async function* writeStory(request, { audience = "", format = "", story = "", change = "" } = {}) {
  const generate = generatorName() === "the Claude API" ? viaApi : viaCli;
  const user = [
    `The film is about: ${request}`,
    audience ? `It is for: ${audience}` : "",
    format ? `Format: ${format}` : "",
    story && change ? `This is the story so far:\n\n${cleanScript(story)}\n\nThe maker wants this changed: ${change}\nWrite the whole story again with that change, keeping what was not asked to change.` : "",
  ].filter(Boolean).join("\n");
  let text = "";
  for await (const chunk of generate(storyPrompt(), user)) {
    text += chunk;
    // A fence would break the storyboard; whole lines are checked.
    const lines = text.split("\n");
    text = lines.pop();
    for (const line of lines) if (!line.trim().startsWith("```")) yield line + "\n";
  }
  if (text.trim() && !text.trim().startsWith("```")) yield text + "\n";
}

/** The scenes of a story in OpenUI Lang, in order: `[{ kind, seen, narration }]`. */
export function storyBeats(story) {
  const { root } = studioOpenUI.createParser(storyLibrary.toJSONSchema(), storyLibrary.root).parse(cleanScript(story));
  return (root?.props?.beats ?? []).map((beat) => beat?.props).filter(Boolean);
}

/** A story in OpenUI Lang as the plain-text treatment the writer films; "" if it has no scenes. */
export function storyText(story) {
  const { root } = studioOpenUI.createParser(storyLibrary.toJSONSchema(), storyLibrary.root).parse(cleanScript(story));
  const props = root?.props ?? {};
  const beats = storyBeats(story);
  if (!beats.length) return "";
  return [
    props.title ? `TITLE: ${props.title}` : "",
    `HOOK: ${props.hook ?? ""}`,
    `IDEA: ${props.idea ?? ""}`,
    `MOTIF: ${props.motif ?? ""}`,
    `REVEAL: ${props.reveal ?? ""}`,
    "SCENES:",
    ...beats.map((beat, index) => `${index + 1}. ${beat.kind}: ${beat.seen} "${beat.narration}"`),
    props.lastImage ? `LAST IMAGE: ${props.lastImage}` : "",
  ].filter(Boolean).join("\n");
}
