// The agent that checks the frames of a scene it wrote and corrects that scene's statements.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { generate } from "../llm.mjs";
import { cleanScript, openui, parseScript } from "../openui.mjs";
import { SCRIPTS_DIR } from "../paths.mjs";
import { filmPrompt } from "../prompts/film.mjs";
import { sceneReviewBrief } from "../prompts/review.mjs";
import { stills, timelineOf } from "../render.mjs";
import { sceneExcerpt } from "../script.mjs";

/** The statements of `patch` that belong to scene `name`: the scene and its `name_…` parts. */
export function ownStatements(patch, name) {
  const own = new RegExp(`^${name}(_\\w+)?\\s*=`);
  return patch.split("\n").filter((line) => own.test(line));
}

/**
 * The model looks at two frames of one scene as rendered and corrects what only shows
 * once drawn (overflow, overlap, unreadable text). One scene per call, so the scenes of
 * a film are checked side by side and each answer is short.
 *
 * `scene` is the scene's element with its media ready, `look` what the film's scenes
 * share, `media` the film's media folder, `name` the scene's statement name. Returns the
 * changed statements of that scene; none when the frames are good.
 */
export async function reviewScene({ film, index, name, scene, look, script, write = generate }) {
  const part = `${film}.check-${index}`;
  const json = path.join(SCRIPTS_DIR, `${part}.json`);
  const folder = path.join(SCRIPTS_DIR, `${part}.frames`);
  const media = `scripts/${film}.media`;
  writeFileSync(json, JSON.stringify({ type: "element", typeName: "Video", props: { title: look.title, scenes: [scene], format: look.format, captions: look.captions } }));
  try {
    const { seconds } = await timelineOf(`scripts/${part}.json`, media);
    // The late frame is where everything should have arrived.
    const times = [seconds * 0.45, Math.max(seconds * 0.6, seconds - 2.2)];
    // Wide frames at half size are enough to judge layout; tall ones need less.
    const frames = await stills(`scripts/${part}.json`, media, times, folder, look.format === "landscape" || !look.format ? 0.5 : 0.4);
    // Only what this scene is made of goes to the model: the other scenes are most of the
    // script, and nothing in them may change here.
    const content = [{ type: "text", text: `This is the program, with the other scenes left out:\n\n${sceneExcerpt(script, name)}\n\nThese are two frames of scene ${name}.` }];
    frames.forEach((file, i) => {
      content.push({ type: "text", text: i ? "Late in the scene:" : "Mid-scene:" });
      content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: readFileSync(file).toString("base64") } });
    });
    content.push({ type: "text", text: sceneReviewBrief(name) });
    let answer = "";
    for await (const chunk of write(filmPrompt(true), content, { effort: "low" })) answer += chunk;
    return ownStatements(cleanScript(answer), name);
  } finally {
    rmSync(json, { force: true });
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * `script` with the scenes' changed statements merged in. A scene whose changes do not
 * parse is left as it was. Returns { script, changed } or null when nothing was changed.
 */
export function mergeReviews(script, patches, state) {
  let changed = 0;
  for (const patch of patches) {
    if (!patch.length) continue;
    try {
      const merged = openui("merge", { source: script, patch: patch.join("\n") });
      const parsed = parseScript(merged, state);
      if (!parsed.root || parsed.problems.length || parsed.scenes === 0) continue;
      script = merged;
      changed += patch.length;
    } catch {
      // This scene keeps its statements as written.
    }
  }
  return changed ? { script, changed } : null;
}
