// The renderer (the Rust binary): its one-at-a-time queue, still frames, the timeline,
// the still shown while a control moves, and the live preview.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prepareMedia } from "./media/prepare.mjs";
import { parseScript } from "./openui.mjs";
import { BINARY, OUT_DIR, ROOT, SCRIPTS_DIR } from "./paths.mjs";
import { lookOf } from "./script.mjs";

function runRenderer(args, { inherit = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(BINARY, args, { cwd: ROOT, stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"] });
    let log = "";
    child.stdout?.on("data", (d) => (log += d));
    child.stderr?.on("data", (d) => (log += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(log) : reject(new Error(log.trim().split("\n").slice(-3).join("\n") || `renderer exited with code ${code}`)),
    );
  });
}

// The renderer uses the GPU, so renders run one at a time.
let renderQueue = Promise.resolve();

export function queueRender(args, inherit = false) {
  const job = renderQueue.then(() => runRenderer(args, { inherit }));
  // Keep the queue alive after a failed render.
  renderQueue = job.catch(() => {});
  return job;
}

/** Frames of the film at the given seconds, as PNG files in `folder`, in order. */
export async function stills(script, media, times, folder, scale) {
  rmSync(folder, { recursive: true, force: true });
  await queueRender(["frame", ...times.map((at) => `${at.toFixed(2)}s`), "-o", folder, "--script", script, "--media", media, "--scale", String(scale)]);
  const made = readdirSync(folder).filter((file) => file.endsWith(".png")).sort((a, b) => parseFloat(a) - parseFloat(b));
  if (made.length !== times.length) throw new Error("The renderer wrote fewer frames than asked for.");
  return made.map((file) => path.join(folder, file));
}

/** One still frame, as a PNG at `target`. `at` is in seconds. */
async function still(script, media, at, target, scale = 1) {
  const folder = `${target}.frames`;
  rmSync(folder, { recursive: true, force: true });
  try {
    await queueRender(["frame", `${Math.max(0, at).toFixed(2)}s`, "-o", folder, "--script", script, "--media", media, "--scale", String(scale)]);
    const made = readdirSync(folder).find((file) => file.endsWith(".png"));
    if (!made) throw new Error("The renderer wrote no frame.");
    renameSync(path.join(folder, made), target);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export async function timelineOf(script, media) {
  const out = await queueRender(["timeline", "--json", "--script", script, "--media", media]);
  // The renderer's warnings are one-line JSON before or after the report, which is spread
  // over many lines.
  const info = JSON.parse(/^\{$[\s\S]*^\}$/m.exec(out)?.[0] ?? out.slice(out.indexOf("{")));
  return { seconds: info.duration_seconds, scenes: info.scenes.map((scene) => ({ start: scene.start_seconds, end: scene.end_seconds })) };
}

/** When each scene plays, and a small picture of each, for the timeline strip. */
export async function describe(name) {
  const script = `scripts/${name}.json`;
  const media = `scripts/${name}.media`;
  const timeline = await timelineOf(script, media);
  const stamp = Date.now();
  for (const file of readdirSync(OUT_DIR)) {
    if (file.startsWith(`${name}.thumb-`)) rmSync(path.join(OUT_DIR, file), { force: true });
  }
  await Promise.all(
    timeline.scenes.map(async (scene, i) => {
      scene.thumb = `${name}.thumb-${i}-${stamp}.png`;
      await still(script, media, scene.start + (scene.end - scene.start) * 0.6, path.join(OUT_DIR, scene.thumb), 0.25).catch(() => (scene.thumb = null));
    }),
  );
  writeFileSync(path.join(SCRIPTS_DIR, `${name}.info.json`), JSON.stringify(timeline));
  return timeline;
}

/**
 * A still of the video as it would look with other variable values, without rendering
 * the video. Shows the moment `time` if that scene changed, otherwise the middle of the
 * first scene that did. Returns { frame, time, changed }.
 */
export async function tweakFrame({ name, state, time = 0, voice = true }) {
  const source = readFileSync(path.join(SCRIPTS_DIR, `${name}.openui`), "utf8");
  const parsed = parseScript(source, state);
  if (!parsed.root) throw new Error(parsed.problems.join("\n"));
  const { style, format } = lookOf(parsed.root);
  const folder = path.join(SCRIPTS_DIR, `${name}.media`);
  const problems = await prepareMedia(parsed.root, style, folder, { voice, format });
  const script = `scripts/${name}.tweak.json`;
  writeFileSync(path.join(ROOT, script), JSON.stringify(parsed.root));

  const rendered = existsSync(path.join(SCRIPTS_DIR, `${name}.json`))
    ? JSON.parse(readFileSync(path.join(SCRIPTS_DIR, `${name}.json`), "utf8")).props.scenes.filter(Boolean).map((scene) => JSON.stringify(scene))
    : [];
  const changed = parsed.root.props.scenes.filter(Boolean).map((scene, i) => JSON.stringify(scene) !== rendered[i]);
  const timeline = await timelineOf(script, `scripts/${name}.media`);
  const current = timeline.scenes.findLastIndex((scene) => scene.start <= time);
  // Show the scene being watched if it changed, otherwise the first one that did, at a
  // moment late enough for its titles to have arrived.
  const first = changed.indexOf(true);
  const shown = timeline.scenes[changed[current] || first < 0 ? Math.max(0, current) : first];
  const settled = shown.start + (shown.end - shown.start) * 0.6;
  const at = time >= settled && time < shown.end ? time : settled;
  for (const file of readdirSync(OUT_DIR)) {
    if (file.startsWith(`${name}.tweak-`)) rmSync(path.join(OUT_DIR, file), { force: true });
  }
  const frame = `${name}.tweak-${Date.now()}.png`;
  await still(script, `scripts/${name}.media`, at, path.join(OUT_DIR, frame), 0.5);
  // The rendered film's sound still fits if no scene changed its length.
  const infoFile = path.join(SCRIPTS_DIR, `${name}.info.json`);
  const before = existsSync(infoFile) ? JSON.parse(readFileSync(infoFile, "utf8")).scenes : [];
  const sound = before.length === timeline.scenes.length && timeline.scenes.every((scene, i) => Math.abs(scene.start - before[i].start) < 0.02 && Math.abs(scene.end - before[i].end) < 0.02);
  return { frame, time: at, scene: { start: shown.start, end: shown.end }, sound, changed: changed.filter(Boolean).length, problems };
}

/**
 * Plays a stretch of the video as it is with the controls' values (the script the last
 * tweakFrame wrote), in real time, again and again until it is stopped. Returns the
 * renderer's process: its stdout is frames, each two big-endian u32 (the frame's number,
 * the picture's length) and a JPEG.
 */
export function playLive({ name, from = 0, to, scale = 0.5 }) {
  const tweaked = `scripts/${name}.tweak.json`;
  const script = existsSync(path.join(ROOT, tweaked)) ? tweaked : `scripts/${name}.json`;
  const args = ["live", "--script", script, "--media", `scripts/${name}.media`, "--from", String(Math.max(0, from)), "--scale", String(scale)];
  if (Number.isFinite(to) && to > from) args.push("--to", String(to));
  return spawn(BINARY, args, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] });
}
