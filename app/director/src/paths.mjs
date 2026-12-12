// Where things are: the repository's folders, the renderer's binary, and the name a
// video's files get.
import path from "node:path";
import { fileURLToPath } from "node:url";

// The repository: this file is in app/director/src.
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const SCRIPTS_DIR = path.join(ROOT, "scripts");
export const OUT_DIR = path.join(ROOT, "out");
/** Your own pictures, clips, music and fonts go here; generated ones go in assets/generated. */
export const ASSETS_DIR = path.join(ROOT, "assets");
export const GENERATED_DIR = path.join(ASSETS_DIR, "generated");
export const BINARY = path.join(ROOT, "target/release/why-videos");

export function slugify(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "video";
}
