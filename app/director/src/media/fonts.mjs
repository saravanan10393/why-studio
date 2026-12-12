// Fonts from Google Fonts, fetched the first time a video names them and kept in
// assets/generated/fonts. The renderer loads every font file in a video's media folder.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

// Without a browser's name, Google's stylesheet lists TrueType files, one per weight.
const AGENT = "Mozilla/5.0";
const slug = (family) => family.trim().replace(/\s+/g, "");
const asked = new Map(); // family|weight -> promise

async function download(family, weight, folder) {
  const target = path.join(folder, `${slug(family)}-${weight}.ttf`);
  const missing = path.join(folder, `${slug(family)}.missing`);
  if (existsSync(target)) return target;
  // Not a Google font (a system font, most likely): asked once, remembered.
  if (existsSync(missing)) return null;
  const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family.trim()).replace(/%20/g, "+")}:wght@${weight}`, { headers: { "User-Agent": AGENT } });
  if (css.status === 400 || css.status === 404) {
    // The family may exist without this weight: ask for whatever it has.
    const any = weight === 400 ? css : await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family.trim()).replace(/%20/g, "+")}`, { headers: { "User-Agent": AGENT } });
    if (!any.ok) {
      writeFileSync(missing, "");
      return null;
    }
    return save(await any.text(), path.join(folder, `${slug(family)}-400.ttf`));
  }
  if (!css.ok) throw new Error(`Google Fonts answered ${css.status} for ${family}`);
  return save(await css.text(), target);
}

async function save(stylesheet, target) {
  if (existsSync(target)) return target;
  const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.(?:ttf|otf))\)/.exec(stylesheet)?.[1];
  if (!url) return null;
  const file = await fetch(url);
  if (!file.ok) throw new Error(`The font file could not be fetched (${file.status})`);
  writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return target;
}

/**
 * The font files for `family` at `weight`, from the cache or from Google Fonts. Returns
 * the file's path, or null when Google has no such family.
 */
export function googleFont(family, weight, folder) {
  mkdirSync(folder, { recursive: true });
  const key = `${slug(family)}|${weight}`;
  if (!asked.has(key)) asked.set(key, download(family, weight, folder).finally(() => asked.delete(key)));
  return asked.get(key);
}

/** Every cached file of a family, for weights fetched by earlier videos. */
export function cachedFonts(family, folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((file) => file.startsWith(`${slug(family)}-`) && file.endsWith(".ttf")).map((file) => path.join(folder, file));
}
