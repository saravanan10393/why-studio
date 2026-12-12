// The agent that checks the frames of a film it wrote and corrects the script.
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { generatorName, viaApi, viaCli } from "../llm.mjs";
import { cleanScript, openui, parseScript } from "../openui.mjs";
import { SCRIPTS_DIR } from "../paths.mjs";
import { systemPrompt } from "../prompts/film.mjs";
import { REVIEW_BRIEF } from "../prompts/review.mjs";
import { stills, timelineOf } from "../render.mjs";
import { lookOf, sceneNames } from "../script.mjs";

/**
 * The model looks at frames of the film it wrote and corrects the script: layout that
 * only shows once drawn (overflow, overlap, unreadable text, empty scenes). Returns the
 * corrected script, or null when it found nothing to change or its changes do not parse.
 */
export async function reviewScript(name, script, root, state) {
  const timeline = await timelineOf(`scripts/${name}.json`, `scripts/${name}.media`);
  const names = sceneNames(script);
  // The late frame stays clear of the next scene's transition, which plays over this one's last seconds.
  const times = timeline.scenes.flatMap((scene) => [scene.start + (scene.end - scene.start) * 0.45, Math.max(scene.start + (scene.end - scene.start) * 0.6, scene.end - 2.2)]);
  const folder = path.join(SCRIPTS_DIR, `${name}.review`);
  try {
    // Wide frames at half size are enough to judge layout; tall ones need less.
    const { format } = lookOf(root);
    const frames = await stills(`scripts/${name}.json`, `scripts/${name}.media`, times, folder, format === "landscape" || !format ? 0.5 : 0.4);
    const content = [{ type: "text", text: `This is the program:\n\n${script}\n\nThese are its frames.` }];
    frames.forEach((file, i) => {
      const scene = Math.floor(i / 2);
      content.push({ type: "text", text: `Scene ${scene + 1}${names[scene] ? ` (${names[scene]})` : ""}, ${i % 2 ? "late" : "mid-scene"}:` });
      content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: readFileSync(file).toString("base64") } });
    });
    content.push({ type: "text", text: REVIEW_BRIEF });
    const generate = generatorName() === "the Claude API" ? viaApi : viaCli;
    let patch = "";
    for await (const chunk of generate(systemPrompt(true), content)) patch += chunk;
    patch = cleanScript(patch);
    if (!/=/.test(patch)) return null;
    const merged = openui("merge", { source: script, patch });
    const parsed = parseScript(merged, state);
    if (!parsed.root || parsed.problems.length || parsed.scenes === 0) return null;
    return { script: merged, changed: patch.split("\n").filter((line) => /^\$?\w+\s*=/.test(line)).length };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
