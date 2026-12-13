// Writing with the Codex CLI and its ChatGPT sign-in. One `codex app-server` process is
// kept for the life of the app and spoken to in JSON lines; every call is a thread of its
// own with one turn, so calls run side by side, and the reply arrives piece by piece
// while the model writes it. The agent is given our prompt in place of its own, a
// read-only sandbox in an empty folder, and is told to answer in text only.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** The models to write with, best first; the first one the sign-in offers is used. */
const PREFERRED = ["gpt-6.3-astra", "gpt-6.2-astra", "gpt-6.2-sol", "gpt-6-astra"];

const TEXT_ONLY = "\n\nYou are used here as a writer, not as a coding agent. Answer with text only, in one reply. Never run a command, read or write a file, or call any tool.";

/** An empty folder for the agent to stand in, so there is no project for it to look at. */
const EMPTY = path.join(os.tmpdir(), "why-studio-codex");

let server = null;

/** The running app server, started on first use: `{ call, listen }`. */
function connect({ spawn: start = spawn } = {}) {
  if (server) return server;
  mkdirSync(EMPTY, { recursive: true });
  const child = start("codex", ["app-server"], { stdio: ["pipe", "pipe", "pipe"] });
  const waiting = new Map();
  const listeners = new Map();
  let next = 0;
  let stderr = "";
  const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
  const call = (method, params) =>
    new Promise((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      send({ id, method, params });
    });
  const stop = (error) => {
    if (server?.child === child) server = null;
    for (const { reject } of waiting.values()) reject(error);
    for (const listener of listeners.values()) listener({ method: "closed", params: { error } });
    waiting.clear();
    listeners.clear();
  };
  child.stderr.on("data", (data) => (stderr = `${stderr}${data}`.slice(-2000)));
  child.on("error", (error) => stop(new Error(error.code === "ENOENT" ? "The Codex CLI is not installed (https://developers.openai.com/codex/cli)." : error.message)));
  child.on("close", () => stop(new Error(stderr.trim().split("\n").pop() || "The Codex CLI stopped.")));
  let buffer = "";
  child.stdout.on("data", (data) => {
    buffer += data;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue;
      }
      if (message.method === undefined) {
        const asked = waiting.get(message.id);
        waiting.delete(message.id);
        if (message.error) asked?.reject(new Error(message.error.message ?? "Codex refused the request."));
        else asked?.resolve(message.result);
      } else if (message.id !== undefined) {
        // The agent asks for something (to run a command, say): it is a writer here.
        send({ id: message.id, error: { code: -32601, message: "Not available: answer in text." } });
      } else {
        listeners.get(message.params?.threadId)?.(message);
      }
    }
  });
  const ready = call("initialize", { clientInfo: { name: "why-studio", title: "Why Studio", version: "1.0.0" } }).then(() => send({ method: "initialized" }));
  // The app waits for this process only while a call is being answered, and takes it
  // along when it ends.
  let calls = 0;
  const hold = (on) => {
    calls += on ? 1 : -1;
    for (const handle of [child, child.stdin, child.stdout, child.stderr]) (calls > 0 ? handle.ref : handle.unref)?.call(handle);
  };
  process.once("exit", () => child.kill());
  server = { child, ready, call, listeners, hold, model: null };
  return server;
}

/** The model to write with: the one set in WHY_VIDEOS_CODEX_WRITER, else the best the sign-in offers. */
async function writer(connection) {
  if (process.env.WHY_VIDEOS_CODEX_WRITER) return process.env.WHY_VIDEOS_CODEX_WRITER;
  connection.model ??= connection
    .call("model/list", {})
    .then((listed) => {
      const offered = (listed.data ?? listed.models ?? []).map((model) => model.model ?? model.id ?? model.slug);
      // None of ours on offer: the sign-in's own default.
      return PREFERRED.find((model) => offered.includes(model)) ?? null;
    })
    .catch(() => null);
  return connection.model;
}

/** The message as Codex takes it; pictures go in as files, written to `folder`. */
function input(user, folder) {
  if (typeof user === "string") return [{ type: "text", text: user }];
  return user.map((block, index) => {
    if (block.type !== "image") return { type: "text", text: block.text };
    const file = path.join(folder(), `${index}.${block.source.media_type.split("/")[1] ?? "png"}`);
    writeFileSync(file, Buffer.from(block.source.data, "base64"));
    return { type: "localImage", path: file };
  });
}

/**
 * The model's reply to `user` under `system`, as text chunks. `system` is the prompt as
 * one text; `effort` is low, medium or high.
 */
export async function* viaCodex(system, user, { effort = "medium", ...options } = {}) {
  const connection = connect(options);
  connection.hold(true);
  let thread = null;
  let pictures = null;
  try {
    await connection.ready;
    const model = await writer(connection);
    const started = await connection.call("thread/start", {
      ...(model ? { model } : {}),
      cwd: EMPTY,
      sandbox: "read-only",
      approvalPolicy: "never",
      ephemeral: true,
      baseInstructions: system + TEXT_ONLY,
    });
    thread = started.thread.id;
    // What has arrived and not been handed on yet, and what to wake when more does.
    const queue = [];
    let wake = () => {};
    connection.listeners.set(thread, (message) => {
      queue.push(message);
      wake();
    });
    const folder = () => (pictures ??= mkdtempSync(path.join(os.tmpdir(), "why-studio-pictures-")));
    await connection.call("turn/start", { threadId: thread, effort, input: input(user, folder) });
    let failure = null;
    let streamed = false;
    for (;;) {
      if (!queue.length) await new Promise((resolve) => (wake = resolve));
      const { method, params } = queue.shift();
      if (method === "item/agentMessage/delta") {
        streamed = true;
        yield params.delta;
      } else if (method === "item/completed" && params.item?.type === "agentMessage" && !streamed && params.item.text) {
        yield params.item.text;
      } else if (method === "error" && !params.willRetry) {
        failure = params.error?.message ?? failure;
      } else if (method === "closed") {
        throw params.error;
      } else if (method === "turn/completed") {
        const { status, error } = params.turn ?? {};
        if (status && status !== "completed") throw new Error(`Codex: ${error?.message ?? failure ?? `the turn ended as ${status}`}`);
        return;
      }
    }
  } finally {
    connection.hold(false);
    connection.listeners.delete(thread);
    if (pictures) rmSync(pictures, { recursive: true, force: true });
  }
}
