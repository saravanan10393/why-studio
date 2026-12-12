// Pictures: through OpenRouter when its key is set, else through the Codex CLI.
import { copyFileSync, existsSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { openRouterKey, pictureModel, post } from "../openrouter.mjs";
import { run } from "../util.mjs";

// The Codex agent only has to call its image tool, so a small fast model does it.
const CODEX_MODEL = process.env.WHY_VIDEOS_CODEX_MODEL || "gpt-6-luna";

/**
 * One picture through the Codex CLI and the user's ChatGPT sign-in, about 20 seconds.
 * Codex saves what its image tool makes under ~/.codex/generated_images/<thread id>/, so
 * the agent is told to call the tool and nothing else, and the file is taken from there.
 */
const FRAMING = {
  landscape: "Wide 16:9 landscape image.",
  portrait: "Tall 9:16 portrait image, composed for a phone screen.",
  square: "Square 1:1 image.",
};

const ASPECT = { landscape: "16:9", portrait: "9:16", square: "1:1" };

/** One picture through OpenRouter's image models, saved as PNG. */
async function pictureViaOpenRouter(prompt, file, format, { fetch } = {}) {
  const response = await post("/images", { model: pictureModel(), prompt, aspect_ratio: ASPECT[format] ?? ASPECT.landscape, response_format: "b64_json", output_format: "png" }, { fetch });
  const picture = (await response.json()).data?.[0];
  if (!picture?.b64_json) throw new Error("OpenRouter finished without making a picture.");
  const bytes = Buffer.from(picture.b64_json, "base64");
  // The renderer reads PNG; a model that ignores the format asked for is converted.
  if (bytes.subarray(1, 4).toString("latin1") === "PNG") {
    writeFileSync(`${file}.part`, bytes);
  } else {
    writeFileSync(`${file}.source`, bytes);
    await run("ffmpeg", ["-v", "error", "-y", "-i", `${file}.source`, "-f", "image2", "-c:v", "png", `${file}.part`]).finally(() => rmSync(`${file}.source`, { force: true }));
  }
  renameSync(`${file}.part`, file);
}

export async function generatePicture(prompt, file, format = "landscape", options = {}) {
  if (openRouterKey()) return pictureViaOpenRouter(prompt, file, format, options);
  const out = await run(
    "codex",
    ["exec", "--json", "--skip-git-repo-check", "--ephemeral", "-s", "read-only", "-m", CODEX_MODEL,
      "-c", "model_reasoning_effort=low", "-C", os.tmpdir(),
      `Call the image_gen tool once, right now, with the prompt below. Do not read any skill or file, do not run any shell command, do not inspect or copy the result. After the tool returns, reply with the single word done.\n\nPrompt: ${FRAMING[format] ?? FRAMING.landscape} No text, letters, captions, watermarks or logos anywhere. ${prompt}`],
    { timeout: 5 * 60_000 },
  );
  const thread = /"thread_id":"([^"]+)"/.exec(out)?.[1];
  const folder = thread && path.join(os.homedir(), ".codex/generated_images", thread);
  const made = folder && existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".png")) : [];
  if (!made.length) throw new Error("Codex finished without making a picture.");
  copyFileSync(path.join(folder, made[made.length - 1]), `${file}.part`);
  renameSync(`${file}.part`, file);
}
