// The agent that writes the control panel shown beside a video.
import { generatorName, viaApi, viaCli } from "../llm.mjs";
import { cleanScript, declarations } from "../openui.mjs";
import { controlsPrompt } from "../prompts/controls.mjs";

// ---------- The control panel: OpenUI written for the browser ----------

/**
 * Has the model write the control panel for a video. The panel is an OpenUI Lang program
 * in the browser's library, bound to the video's own $variables, so the declarations are
 * copied from the video and put first. Yields the panel as it is written.
 */
export async function* writeControls(script, defaults, note = "") {
  // A scene's own variables (`$sc_…`) belong to that scene's panel.
  const declared = declarations(Object.fromEntries(Object.entries(defaults).filter(([name]) => !name.startsWith("$sc_"))));
  const generate = generatorName() === "the Claude API" ? viaApi : viaCli;
  const user = [
    note ? `What the user asked for: ${note}` : "",
    `The video program:\n\n${cleanScript(script)}`,
    `Its $variables and current values:\n${declared || "(none: write only a summary and suggestions, with an empty groups list)"}`,
  ].filter(Boolean).join("\n\n");
  let text = "";
  for await (const chunk of generate(controlsPrompt(), user)) {
    text += chunk;
    // A fence or a stray declaration would break the panel; whole lines are checked.
    const lines = text.split("\n");
    text = lines.pop();
    for (const line of lines) {
      if (!line.trim().startsWith("```") && !line.trim().startsWith("$")) yield line + "\n";
    }
  }
  if (text.trim() && !text.trim().startsWith("```") && !text.trim().startsWith("$")) yield text + "\n";
}
