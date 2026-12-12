// Two small helpers shared by the media makers and the film: running a command and
// naming a file by what it was made from.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

export function run(command, args, { timeout = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], timeout });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(out.trim().split("\n").slice(-2).join(" ") || `${command} exited with code ${code}`))));
  });
}

export const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
