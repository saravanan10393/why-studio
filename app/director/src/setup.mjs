// What the app needs before it can make a film, and whether this machine has it: the
// renderer, ffmpeg, something to write with, something to make pictures with, a voice.
// For the AI parts the local `claude` and `codex` CLIs are used when they are signed in;
// otherwise an OpenRouter key does all three.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { openRouterKey, pictureModel, voiceModel, writingModel } from "./openrouter.mjs";
import { BINARY } from "./paths.mjs";

const KEY_FIX = "Add a line OPENROUTER_API_KEY=<your key> to a file named .env in the repository's root (get a key at https://openrouter.ai/keys), then start the app again.";

/** What a command prints, or null if it is missing or fails. */
function output(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 15_000 });
  return result.error || result.status !== 0 ? null : `${result.stdout}${result.stderr}`;
}

const has = (command) => output("which", [command]) !== null;

function claudeSignedIn() {
  try {
    return JSON.parse(output("claude", ["auth", "status"]) ?? "{}").loggedIn === true;
  } catch {
    return false;
  }
}

const codexSignedIn = () => /logged in/i.test(output("codex", ["login", "status"]) ?? "");

function writing() {
  if (openRouterKey()) return { ok: true, using: `OpenRouter, ${writingModel()}` };
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return { ok: true, using: "the Claude API" };
  if (!has("claude")) return { ok: false, fix: KEY_FIX };
  if (claudeSignedIn()) return { ok: true, using: "the Claude CLI and its sign-in" };
  return { ok: false, fix: `Sign in to the Claude CLI (run: claude, then /login). Or: ${KEY_FIX}` };
}

function pictures() {
  if (openRouterKey()) return { ok: true, using: `OpenRouter, ${pictureModel()}` };
  if (!has("codex")) return { ok: false, fix: KEY_FIX };
  if (codexSignedIn()) return { ok: true, using: "the Codex CLI and its ChatGPT sign-in" };
  return { ok: false, fix: `Sign in to the Codex CLI (run: codex login). Or: ${KEY_FIX}` };
}

function voice() {
  if (openRouterKey() && voiceModel()) return { ok: true, using: `OpenRouter, ${voiceModel()}` };
  if (process.platform === "darwin") return { ok: true, using: "the Mac's own voice (say)" };
  if (has("espeak-ng")) return { ok: true, using: "espeak-ng" };
  return { ok: false, fix: "Install espeak-ng, or set OPENROUTER_API_KEY and WHY_VIDEOS_TTS_MODEL in .env." };
}

/**
 * Every requirement with how it is met or how to meet it: `{ ready, checks: [{ id, label,
 * ok, using?, fix? }] }`. Signing in to a CLI takes effect at once; a change to .env needs
 * the app started again.
 */
export function checkSetup() {
  const checks = [
    {
      id: "renderer",
      label: "Renderer",
      ...(existsSync(BINARY)
        ? { ok: true, using: BINARY }
        : { ok: false, fix: "Check out https://github.com/saravanan10393/openui-renderer-rs next to this repository and run: cargo build --release --manifest-path ../openui-renderer-rs/Cargo.toml" }),
    },
    { id: "ffmpeg", label: "ffmpeg", ...(has("ffmpeg") ? { ok: true, using: "found" } : { ok: false, fix: ffmpegInstaller() ? "Run: npm --prefix app/director run setup (it installs ffmpeg for you)." : ffmpegByHand() }) },
    { id: "writing", label: "Writing", ...writing() },
    { id: "pictures", label: "Pictures", ...pictures() },
    { id: "voice", label: "Narration", ...voice() },
  ];
  return { ready: checks.every((check) => check.ok), checks };
}

/**
 * How ffmpeg is installed on this machine, newest release: `{ command, args }`, or null
 * if there is no package manager we can run without asking for a password.
 */
export function ffmpegInstaller() {
  if (process.platform === "darwin" && has("brew")) return { command: "brew", args: ["install", "ffmpeg"] };
  if (process.platform === "win32" && has("winget")) return { command: "winget", args: ["install", "--id", "Gyan.FFmpeg", "-e"] };
  return null;
}

/** What to tell someone who has to install ffmpeg by hand. */
export function ffmpegByHand() {
  if (process.platform === "darwin") return "Install Homebrew from https://brew.sh, then run this again (or: brew install ffmpeg).";
  if (process.platform === "linux") return "Install it with your package manager, for example: sudo apt-get install ffmpeg";
  return "Download it from https://ffmpeg.org/download.html and put it on your PATH.";
}

/** Installs ffmpeg if it is missing. Returns true if it is there afterwards. */
export function installFfmpeg() {
  if (has("ffmpeg")) return true;
  const installer = ffmpegInstaller();
  if (!installer) return false;
  console.log(`ffmpeg is missing. Installing the latest version with: ${installer.command} ${installer.args.join(" ")}\n`);
  spawnSync(installer.command, installer.args, { stdio: "inherit" });
  return has("ffmpeg");
}

/** The checks as lines of text, for a terminal. */
export function setupReport({ ready, checks }) {
  const width = Math.max(...checks.map((check) => check.label.length));
  const lines = checks.map((check) => `  ${check.ok ? "ok     " : "MISSING"}  ${check.label.padEnd(width)}  ${check.ok ? check.using : check.fix}`);
  return [...lines, "", ready ? "Everything is in place." : "Fix what is missing above, then run this again."].join("\n");
}
