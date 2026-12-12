// Where things are: the repository's folders, the renderer's binary, and the name a
// video's files get.
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The repository: this file is in app/director/src.
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const SCRIPTS_DIR = path.join(ROOT, "scripts");
export const OUT_DIR = path.join(ROOT, "out");
/** Your own pictures, clips, music and fonts go here; generated ones go in assets/generated. */
export const ASSETS_DIR = path.join(ROOT, "assets");
export const GENERATED_DIR = path.join(ASSETS_DIR, "generated");

/**
 * The renderer: the `openui-fframes` binary of
 * https://github.com/saravanan10393/openui-renderer-rs. OPENUI_FFRAMES_BIN names it; else
 * it is looked for in that repository checked out next to this one, then where
 * `cargo install` puts it. Its other files (the engine it links to) sit beside it, so it
 * is run from where it was built, not copied.
 */
export const BINARY = [
  process.env.OPENUI_FFRAMES_BIN,
  path.join(ROOT, "../openui-renderer-rs/target/release/openui-fframes"),
  path.join(os.homedir(), ".cargo/bin/openui-fframes"),
].find((file) => file && existsSync(file)) ?? path.join(ROOT, "../openui-renderer-rs/target/release/openui-fframes");

export function slugify(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "video";
}
