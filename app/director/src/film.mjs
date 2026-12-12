// Makes a video: follows the script as it is written, previews each scene, gets the
// media ready, has the panel written and each scene's frames checked, and renders the whole.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { writeControls } from "./agents/controls.mjs";
import { mergeReviews, reviewScene } from "./agents/review.mjs";
import { addMusic, prepareMedia } from "./media/prepare.mjs";
import { cleanScript, declarations, openStream, parseScript } from "./openui.mjs";
import { OUT_DIR, SCRIPTS_DIR } from "./paths.mjs";
import { describe, queueRender, timelineOf } from "./render.mjs";
import { lookOf, sceneNames } from "./script.mjs";
import { hash } from "./util.mjs";

/**
 * Makes a video from script text that may still be arriving.
 *
 * `chunks` yields the script as it is written. OpenUI Lang is one statement per line and
 * allows a statement to be used before it is defined, so the list of scenes is known
 * early and each scene is usable the moment its line is complete. With `previews`, each
 * scene's pictures and narration are started as soon as its line arrives, and the scene is
 * rendered on its own as soon as they are ready, while later scenes are still being
 * written. The whole video is rendered once at the end.
 *
 * Events: {text}, {status}, {scenes: [id or null for a scene not written yet]},
 * {scene: {id, state, video?}}.
 * Returns { name, output, seconds, problems, scenes }.
 */
export async function makeVideo({ name, chunks, previews = false, voice = true, draft = false, inherit = false, state = {}, controls = null, review = false, onEvent = () => {} }) {
  mkdirSync(SCRIPTS_DIR, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const folder = path.join(SCRIPTS_DIR, `${name}.media`);
  rmSync(folder, { recursive: true, force: true });
  // Scene clips from an earlier run of this video.
  for (const file of readdirSync(OUT_DIR)) {
    if (file.startsWith(`${name}.part-`)) rmSync(path.join(OUT_DIR, file), { force: true });
  }

  // By file: a scene's preview and the final render both ask for the same picture.
  const pictures = { started: new Set(), finished: new Set() };
  const onPicture = (what, file) => {
    pictures[what].add(file);
    onEvent({ status: `Pictures: ${pictures.finished.size} of ${pictures.started.size} ready…` });
  };
  const started = new Map(); // scene text -> promise of its preview
  let order = [];

  const preview = async (scene, id, { style, title, format, captions }) => {
    onEvent({ scene: { id, state: "media" } });
    const problems = await prepareMedia(scene, style, folder, { voice, format, onPicture });
    if (problems.length) return onEvent({ scene: { id, state: "failed", problems } });
    onEvent({ scene: { id, state: "rendering" } });
    const part = `${name}.part-${id}`;
    const json = path.join(SCRIPTS_DIR, `${part}.json`);
    writeFileSync(json, JSON.stringify({ type: "element", typeName: "Video", props: { title, scenes: [scene], format, captions } }));
    try {
      await queueRender(["render", "--script", `scripts/${part}.json`, "--media", `scripts/${name}.media`, "-o", `out/${part}.mp4`, "--draft"]);
      onEvent({ scene: { id, state: "ready", video: `${part}.mp4` } });
    } catch (error) {
      onEvent({ scene: { id, state: "failed", problems: [error.message] } });
    } finally {
      rmSync(json, { force: true });
    }
  };

  const watch = ({ root }) => {
    // The root names its scenes before they are written: one not written yet is null
    // here, and is reported as null so that its place in the film is known at once.
    const scenes = Array.isArray(root?.props?.scenes) ? root.props.scenes : [];
    const look = lookOf(root);
    const ids = scenes.map((scene) => (scene ? hash(JSON.stringify(scene)) : null));
    if (ids.join() !== order.join()) {
      order = ids;
      onEvent({ scenes: ids });
    }
    scenes.forEach((scene, i) => {
      if (scene && !started.has(ids[i])) started.set(ids[i], preview(structuredClone(scene), ids[i], look));
    });
  };

  let source = "";
  let seen = 0;
  const stream = previews ? openStream(state) : null;
  try {
    for await (const chunk of chunks) {
      source += chunk;
      onEvent({ text: chunk });
      // Only whole lines are given to the parser: a statement is final once its line has ended.
      const complete = source.lastIndexOf("\n") + 1;
      if (stream && complete > seen) {
        watch(await stream.push(source.slice(seen, complete)));
        seen = complete;
      }
    }
  } finally {
    stream?.close();
  }

  let script = cleanScript(source);
  let parsed = parseScript(script, state);
  if (!parsed.root || parsed.scenes === 0) {
    throw new Error(parsed.problems.join("\n") || "The script has no scenes to render.");
  }
  writeFileSync(path.join(SCRIPTS_DIR, `${name}.openui`), script + "\n");
  // The panel is written while the pictures are made and the video renders.
  const panel = controls
    ? (async () => {
        let text = "";
        onEvent({ panel: declarations(parsed.defaults) + "\n" });
        for await (const chunk of writeControls(script, parsed.defaults, controls.note)) {
          text += chunk;
          onEvent({ controls: chunk });
        }
        writeFileSync(path.join(SCRIPTS_DIR, `${name}.controls.openui`), text);
      })().catch((error) => onEvent({ status: `The control panel could not be written: ${error.message}` }))
    : null;
  if (previews) watch(parsed);
  const json = path.join(SCRIPTS_DIR, `${name}.json`);
  /** Every scene's frames looked at by the model: the changed statements of each, in order. */
  const checkScenes = () => {
    const look = lookOf(parsed.root);
    const names = sceneNames(script);
    const text = script;
    let checked = 0;
    return Promise.all(
      parsed.root.props.scenes.map(async (written, index) => {
        if (!written || !names[index]) return [];
        try {
          // The scene's own preview gets its media made first; here they are only looked up.
          await started.get(hash(JSON.stringify(written)));
          const scene = structuredClone(written);
          if ((await prepareMedia(scene, look.style, folder, { voice, format: look.format, onPicture })).length) return [];
          const patch = await reviewScene({ film: name, index, name: names[index], scene, look, script: text });
          onEvent({ status: `Scenes checked: ${++checked} of ${names.length}${patch.length ? ` · scene ${index + 1} corrected` : ""}` });
          return patch;
        } catch (error) {
          onEvent({ status: `Scene ${index + 1} was not checked: ${error.message.split("\n")[0]}` });
          return [];
        }
      }),
    );
  };
  /** Pictures, narration and music for the script as it stands, and the file the renderer reads. */
  const prepare = async () => {
    const { style, format } = lookOf(parsed.root);
    parsed.problems.push(...(await prepareMedia(parsed.root, style, folder, { voice, format, onPicture })));
    writeFileSync(json, JSON.stringify(parsed.root, null, 2));
    // Music is made to the video's length, which is known once the narration is.
    if (addMusic(parsed.root, (await timelineOf(`scripts/${name}.json`, `scripts/${name}.media`)).seconds, folder)) {
      writeFileSync(json, JSON.stringify(parsed.root, null, 2));
    }
  };
  onEvent({ status: "Getting pictures and narration ready…" });
  // Each scene is checked as soon as its own pictures and narration are ready, all scenes
  // side by side, while the rest of the film's media is still being made.
  const checking = review && process.env.WHY_VIDEOS_REVIEW !== "0";
  const checks = checking ? checkScenes() : null;
  await prepare();
  if (checks) {
    const better = mergeReviews(script, await checks, state);
    if (better) {
      script = better.script;
      parsed = parseScript(script, state);
      writeFileSync(path.join(SCRIPTS_DIR, `${name}.openui`), script + "\n");
      onEvent({ script, status: `The check changed ${better.changed} statement${better.changed === 1 ? "" : "s"}. Getting anything new ready…` });
      await prepare();
    } else {
      onEvent({ status: "Every scene passed its check." });
    }
  }
  await Promise.allSettled(started.values());

  onEvent({ status: "Rendering the whole video…" });
  const began = Date.now();
  await queueRender(["render", "--script", `scripts/${name}.json`, "-o", `out/${name}.mp4`, ...(draft ? ["--draft"] : [])], inherit);
  const seconds = (Date.now() - began) / 1000;
  const timeline = await describe(name);
  onEvent({ timeline });
  await panel;
  return {
    name,
    output: path.join(OUT_DIR, `${name}.mp4`),
    seconds,
    problems: parsed.problems,
    scenes: parsed.scenes,
    timeline,
    state: parsed.values,
  };
}

/** Renders a finished script. */
export function renderScript({ name, source, draft = false, inherit = false, onStatus = () => {}, voice = true, state = {} }) {
  return makeVideo({
    name,
    chunks: [source],
    state,
    draft,
    inherit,
    voice,
    onEvent: (event) => event.status && onStatus(event.status),
  });
}
