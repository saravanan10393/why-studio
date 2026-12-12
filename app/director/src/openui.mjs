// The bridge to OpenUI Lang, which is done in Rust (`openui-fframes openui prompt|parse|
// stream|merge`): parsing a script, parsing it as it streams in, and the small edits
// made to a script's text.
//
// The component library lives in Rust (src/script.rs). We ask the binary for it, so the
// prompt, the parser and the renderer always agree.
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { BINARY } from "./paths.mjs";

/** Runs one OpenUI Lang command of the Rust binary: JSON in, text out. */
export function openui(command, input) {
  if (!existsSync(BINARY)) throw new Error(`The renderer is not at ${BINARY}. Check out openui-renderer-rs next to this repository and run cargo build --release there, or set OPENUI_FFRAMES_BIN.`);
  return execFileSync(BINARY, ["openui", command], { input: JSON.stringify(input), encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** Models sometimes wrap the program in a markdown fence; the parser wants it bare. */
export function cleanScript(text) {
  return text.split("\n").filter((line) => !line.trim().startsWith("```")).join("\n").trim();
}

/**
 * Parses the script and evaluates its expressions with its $variables, in Rust.
 * `state` overrides the defaults the program declares. Returns { root, problems, scenes,
 * defaults, values }; `root` is the finished element tree, or null when the script is
 * unusable.
 */
export function parseScript(source, state = {}) {
  return JSON.parse(openui("parse", { source: cleanScript(source), state: state ?? {} }));
}

/**
 * A streaming parse: one Rust process that is given the script piece by piece as the
 * model writes it, and answers each piece with the program so far.
 */
export function openStream(state = {}) {
  const child = spawn(BINARY, ["openui", "stream"], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting = [];
  let pending = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (text) => {
    pending += text;
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const line of lines) waiting.shift()?.resolve(JSON.parse(line));
  });
  const fail = (error) => waiting.splice(0).forEach((request) => request.reject(error));
  child.on("error", fail);
  child.on("close", () => fail(new Error("The OpenUI parser stopped early.")));
  return {
    push: (chunk, done = false) =>
      new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        child.stdin.write(JSON.stringify({ chunk, done, state }) + "\n");
      }),
    close: () => child.stdin.end(),
  };
}

/** Writes variable values into the script's own `$name = value` lines, so the script alone says what the video is. */
export function bakeState(source, state = {}) {
  return cleanScript(source)
    .split("\n")
    .map((line) => {
      const name = /^\s*(\$[A-Za-z_][\w]*)\s*=/.exec(line)?.[1];
      const value = name ? state[name] : undefined;
      return ["string", "number", "boolean"].includes(typeof value) ? `${name} = ${JSON.stringify(value)}` : line;
    })
    .join("\n");
}

/** The lines that declare a script's variables, as the control panel needs them. */
export function declarations(defaults) {
  return Object.entries(defaults).map(([name, value]) => `${name} = ${JSON.stringify(value)}`).join("\n");
}
