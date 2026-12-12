#!/usr/bin/env node
// The studio's server: serves the web app (app/studio/dist), makes and changes videos, and
// streams what happens.   node app/director/server.mjs   ->  http://localhost:5190
import "./src/env.mjs";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scenePanels, writeSceneControls } from "./src/agents/scene-controls.mjs";
import { writeStory } from "./src/agents/story.mjs";
import { FORMATS } from "./src/prompts/film.mjs";
import { editScript, generateScript } from "./src/agents/writer.mjs";
import { makeVideo } from "./src/film.mjs";
import { generatorName } from "./src/llm.mjs";
import { checkSetup, setupReport } from "./src/setup.mjs";
import { bakeState, declarations, parseScript } from "./src/openui.mjs";
import { OUT_DIR, SCRIPTS_DIR, slugify } from "./src/paths.mjs";
import { playLive, tweakFrame } from "./src/render.mjs";
import { sceneNames } from "./src/script.mjs";

const PORT = Number(process.env.PORT) || 5190;
const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../studio/dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".mp4": "video/mp4" };

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Videos need byte-range responses, or the browser cannot seek. */
function sendFile(req, res, file) {
  const { size } = statSync(file);
  const headers = { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? "");
  if (!range) {
    res.writeHead(200, { ...headers, "Content-Length": size });
    return createReadStream(file).pipe(res);
  }
  const start = range[1] ? Number(range[1]) : 0;
  const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) {
    res.writeHead(416, { "Content-Range": `bytes */${size}` });
    return res.end();
  }
  res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
  createReadStream(file, { start, end }).pipe(res);
}

const readIf = (file, fallback) => (existsSync(file) ? readFileSync(file, "utf8") : fallback);
const out = (file) => (file ? `/out/${file}` : null);

function panel(source, body) {
  return body.trim() ? `${declarations(parseScript(source).defaults)}\n${body}` : "";
}

/** Everything the studio needs to reopen a video. */
function project(name) {
  const file = path.join(SCRIPTS_DIR, `${name}.openui`);
  const source = readFileSync(file, "utf8");
  const video = path.join(OUT_DIR, `${name}.mp4`);
  const timeline = JSON.parse(readIf(path.join(SCRIPTS_DIR, `${name}.info.json`), "null"));
  for (const scene of timeline?.scenes ?? []) scene.thumb = out(scene.thumb);
  return {
    name,
    title: /Video\("((?:[^"\\]|\\.)*)"/.exec(source)?.[1] ?? name,
    source,
    // The panel binds to the script's variables, so their declarations come from the script.
    controls: panel(source, readIf(path.join(SCRIPTS_DIR, `${name}.controls.openui`), "")),
    // A panel per scene, written the first time the scene is opened.
    sceneNames: sceneNames(source),
    sceneControls: scenePanels(name, source),
    timeline,
    video: existsSync(video) ? `/out/${name}.mp4?t=${statSync(video).mtimeMs}` : null,
    modified: statSync(file).mtimeMs,
  };
}

function listProjects() {
  if (!existsSync(SCRIPTS_DIR)) return [];
  return readdirSync(SCRIPTS_DIR)
    .filter((file) => file.endsWith(".openui") && !file.endsWith(".controls.openui"))
    .map((file) => project(file.replace(/\.openui$/, "")))
    .sort((a, b) => b.modified - a.modified);
}

const routes = {
  // What the app needs and whether this machine has it, for the studio's setup screen.
  "GET /api/setup": (req, res) => sendJson(res, 200, checkSetup()),

  "GET /api/videos": (req, res) => sendJson(res, 200, { videos: listProjects(), generator: generatorName() }),

  "POST /api/check": async (req, res) => {
    const { source } = await readJson(req);
    const { problems, scenes } = parseScript(String(source ?? ""));
    sendJson(res, 200, { problems, scenes });
  },

  // The story of a film, before the film: streams {story} as it is written in OpenUI Lang,
  // then {done} or {error}.
  //   { question, audience, format }          a new story
  //   { question, story, change }             that story, changed as asked
  "POST /api/story": async (req, res) => {
    const { question, audience, format, story, change } = await readJson(req);
    if (typeof question !== "string" || !question.trim()) {
      return sendJson(res, 400, { error: "Say what the video should be about first." });
    }
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" });
    const send = (message) => res.write(JSON.stringify(message) + "\n");
    try {
      const options = { audience: String(audience ?? "").trim(), format: FORMATS[format] ?? "", story: String(story ?? ""), change: String(change ?? "").trim() };
      for await (const chunk of writeStory(question.trim(), options)) send({ story: chunk });
      send({ done: true });
    } catch (error) {
      send({ error: error.message });
    }
    res.end();
  },

  // One request makes or changes a video, and streams what happens as one JSON object per
  // line: {text} as the script is written, {scenes} and {scene} as each scene gets its
  // pictures and is rendered on its own, {panel} then {controls} as the control panel is
  // written, {timeline}, {status}, then {done} or {error}.
  //   { question, audience, format, captions, story }   write a new video, from the story if given
  //   { name, source, edit }      change the script as the instruction says
  //   { name, source, state }     render the script with these variable values
  "POST /api/make": async (req, res) => {
    const { question, audience, source, name, voice, edit, state, format, captions, story } = await readJson(req);
    const writing = typeof source !== "string";
    if (writing && (typeof question !== "string" || !question.trim())) {
      return sendJson(res, 400, { error: "Say what the video should be about first." });
    }
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" });
    const send = (message) => res.write(JSON.stringify(message) + "\n");
    try {
      const slug = slugify(writing ? question : name);
      const editing = !writing && typeof edit === "string" && edit.trim();
      // What the controls were set to becomes part of the script.
      let script = writing ? source : bakeState(source, state);
      if (!writing) send({ script });
      if (editing) {
        send({ status: "Rewriting the parts that change…" });
        script = await editScript(script, edit.trim());
        send({ script });
      }
      send({ name: slug });
      if (writing) send({ status: typeof story === "string" && story.trim() ? "Writing the film…" : "Finding the story…" });
      const result = await makeVideo({
        name: slug,
        chunks: writing ? generateScript(question.trim(), String(audience ?? "").trim(), { format, captions, story: typeof story === "string" ? story : "", onStory: () => send({ status: "Writing the film…" }) }) : [script + "\n"],
        previews: writing || Boolean(editing),
        voice: voice !== false,
        // A new or rewritten video gets a new panel; new variable values keep the one it has.
        controls: writing || editing ? { note: writing ? question.trim() : edit.trim() } : null,
        // The model checks the frames of what it wrote or rewrote before the final render.
        review: writing || Boolean(editing),
        onEvent: (event) => {
          if (event.scene?.video) event.scene.video = `${out(event.scene.video)}?t=${Date.now()}`;
          for (const scene of event.timeline?.scenes ?? []) scene.thumb = out(scene.thumb);
          send(event);
        },
      });
      send({ done: { ...project(result.name), seconds: result.seconds, scenes: result.scenes, problems: result.problems } });
    } catch (error) {
      send({ error: error.message });
    }
    res.end();
  },

  // The panel for one scene, written when the scene is first opened: {status}, {script}
  // once the scene's values are variables, {controls} as the panel is written, {done}.
  "POST /api/scene-controls": async (req, res) => {
    const { name, scene, state } = await readJson(req);
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" });
    const send = (message) => res.write(JSON.stringify(message) + "\n");
    try {
      for await (const event of writeSceneControls({ name: slugify(name), index: Number(scene) || 0, state: state ?? {} })) send(event);
    } catch (error) {
      send({ error: error.message });
    }
    res.end();
  },

  // A still of the video with other variable values: what a control shows while it moves.
  "POST /api/tweak": async (req, res) => {
    const { name, state, time, voice } = await readJson(req);
    try {
      const result = await tweakFrame({ name: slugify(name), state: state ?? {}, time: Number(time) || 0, voice: voice !== false });
      sendJson(res, 200, { ...result, frame: out(result.frame) });
    } catch (error) {
      sendJson(res, 422, { error: error.message });
    }
  },

  // The live preview: a stretch of the video with the controls' values, played in real
  // time as a stream of JPEG frames until the page stops reading.
  "GET /api/live": (req, res, url) => {
    const name = slugify(url.searchParams.get("name") ?? "");
    if (!name || !existsSync(path.join(SCRIPTS_DIR, `${name}.json`))) return sendJson(res, 404, { error: "No such video" });
    const player = playLive({ name, from: Number(url.searchParams.get("from")) || 0, to: Number(url.searchParams.get("to")) });
    res.writeHead(200, { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" });
    player.stdout.pipe(res);
    player.on("error", () => res.end());
    res.on("close", () => player.kill());
  },
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && url.pathname.startsWith("/out/")) {
      // basename() keeps requests inside the output folder.
      const file = path.join(OUT_DIR, path.basename(decodeURIComponent(url.pathname)));
      if ([".mp4", ".png"].includes(path.extname(file)) && existsSync(file)) return sendFile(req, res, file);
      return sendJson(res, 404, { error: "Not found" });
    }
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) return await route(req, res, url);
    if (req.method === "GET") {
      const asset = path.join(APP_DIR, "assets", path.basename(url.pathname));
      if (url.pathname.startsWith("/assets/") && existsSync(asset)) return sendFile(req, res, asset);
      // Files at the studio's root, such as the logo. basename() keeps requests inside it.
      const own = path.join(APP_DIR, path.basename(url.pathname));
      if (path.extname(own) === ".svg" && existsSync(own)) return sendFile(req, res, own);
      const page = path.join(APP_DIR, "index.html");
      if (existsSync(page)) return sendFile(req, res, page);
      return sendJson(res, 503, { error: "The studio is not built yet. Run: npm --prefix app/studio run build" });
    }
    sendJson(res, 404, { error: "Not found" });
  } catch (error) {
    if (res.headersSent) res.end();
    else sendJson(res, 500, { error: error.message });
  }
}).listen(PORT, "127.0.0.1", () => {
  const setup = checkSetup();
  console.log(`The studio is running at http://localhost:${PORT} (scripts written with ${generatorName()})`);
  if (!setup.ready) console.log(`\nNot everything it needs is in place:\n${setupReport(setup)}`);
});
