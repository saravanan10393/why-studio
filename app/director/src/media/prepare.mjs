// Gets a script's media ready for the renderer: pictures, narration, fonts, built-in
// animations, music and the user's own files, gathered in the video's media folder.
import { copyFileSync, constants, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ASSETS_DIR, GENERATED_DIR } from "../paths.mjs";
import { hash } from "../util.mjs";
import { googleFont } from "./fonts.mjs";
import { BUILT_IN, writeLottie } from "./lottie.mjs";
import { MOODS, synthMusic } from "./music.mjs";
import { speak } from "./narration.mjs";
import { generatePicture } from "./pictures.mjs";

// ---------- Media: generated pictures, spoken narration, and the user's own files ----------

function* elements(node) {
  if (Array.isArray(node)) {
    for (const item of node) yield* elements(item);
  } else if (node && typeof node === "object") {
    if (typeof node.typeName === "string" && node.props) yield node;
    for (const value of Object.values(node.props ?? node)) yield* elements(value);
  }
}

// A picture or a narration that is being made, by file name. A scene that streams in and
// the final render both ask for the same files; this makes each one only once.
const inFlight = new Map();

function once(file, make) {
  const target = path.join(GENERATED_DIR, file);
  if (existsSync(target)) return Promise.resolve();
  if (!inFlight.has(file)) {
    inFlight.set(file, make(target).finally(() => inFlight.delete(file)));
  }
  return inFlight.get(file);
}

/** A picture, tried twice: with many requests at once, one can be turned away. */
function picture(prompt, file, format) {
  return once(file, (target) => generatePicture(prompt, target, format).catch(() => generatePicture(prompt, target, format)));
}

/**
 * Makes what one part of the script needs: generates its pictures and narration (all at
 * the same time; each is kept and reused when the same text comes up again) and finds the
 * user's files. Edits the elements in place to name the files, and copies the files into
 * `folder`, which the renderer reads.
 */
export async function prepareMedia(node, style, folder, { voice = true, format = "landscape", onPicture = () => {} } = {}) {
  mkdirSync(GENERATED_DIR, { recursive: true });
  mkdirSync(folder, { recursive: true });
  const problems = [];
  const needed = new Map(); // file name in the media folder -> source path
  const jobs = [];

  const fonts = new Set(); // family|weight
  for (const element of elements(node)) {
    const props = element.props;
    // Any font a layer or the captions name is looked for on Google Fonts; a family
    // Google does not have is taken to be one of the system's.
    if (typeof props.font === "string" && props.font.trim() && process.env.WHY_VIDEOS_FONTS !== "0") {
      const weight = Math.min(900, Math.max(100, Math.round((Number(props.weight) || 400) / 100) * 100));
      fonts.add(`${props.font.trim()}|${weight}`);
    }
    if (element.typeName === "Picture" && typeof props.prompt === "string") {
      const prompt = style ? `${props.prompt.trim()} Style: ${style}` : props.prompt.trim();
      // A picture is made for one shape of canvas; landscape keeps the names it always had.
      const file = `${hash(format === "landscape" ? prompt : `${format}|${prompt}`)}.png`;
      props.file = file;
      needed.set(file, path.join(GENERATED_DIR, file));
      if (!existsSync(path.join(GENERATED_DIR, file))) {
        onPicture("started", file);
        jobs.push(
          picture(prompt, file, format)
            .catch((error) => problems.push(`A picture could not be generated: ${error.message}`))
            .finally(() => onPicture("finished", file)),
        );
      }
    } else if (element.typeName === "Lottie" && typeof props.file === "string" && BUILT_IN[props.file]) {
      // One of the animations this tool makes itself.
      const file = `lottie-${props.file}.json`;
      if (!existsSync(path.join(GENERATED_DIR, file))) writeLottie(props.file, path.join(GENERATED_DIR, file));
      props.file = file;
      needed.set(file, path.join(GENERATED_DIR, file));
    } else if (element.typeName === "Scene3D" && typeof props.environment === "string" && props.environment !== "studio") {
      // A panorama that lights the scene.
      const source = path.join(ASSETS_DIR, path.basename(props.environment));
      props.environment = path.basename(props.environment);
      if (existsSync(source)) needed.set(props.environment, source);
      else problems.push(`Scene3D environment not found in assets/: ${props.environment}`);
    } else if (["Image", "VideoClip", "Audio", "Lottie", "Model3D"].includes(element.typeName) && typeof props.file === "string") {
      const source = path.join(ASSETS_DIR, path.basename(props.file));
      props.file = path.basename(props.file);
      if (existsSync(source)) needed.set(props.file, source);
      else problems.push(`${element.typeName} file not found in assets/: ${props.file}`);
    } else if (element.typeName === "Scene" && voice && typeof props.narration === "string" && props.narration.trim()) {
      const file = `${hash(`sentences|${process.env.WHY_VIDEOS_VOICE ?? ""}|${props.narration}`)}.wav`;
      const target = path.join(GENERATED_DIR, file);
      jobs.push(
        once(file, () => speak(props.narration, target))
          .then(() => speak(props.narration, target))
          .then(({ seconds, cues }) => {
            if (seconds > 0) {
              props.voice = file;
              props.voiceSeconds = seconds;
              props.voiceCues = cues;
              needed.set(file, target);
            }
          })
          .catch((error) => problems.push(`Narration could not be spoken: ${error.message}`)),
      );
    }
  }

  for (const entry of fonts) {
    const [family, weight] = entry.split("|");
    jobs.push(
      googleFont(family, Number(weight), path.join(GENERATED_DIR, "fonts"))
        .then((file) => file && needed.set(path.basename(file), file))
        .catch((error) => problems.push(`The font ${family} could not be fetched: ${error.message}`)),
    );
  }
  await Promise.all(jobs);
  for (const [file, source] of needed) {
    const target = path.join(folder, file);
    if (existsSync(source) && !existsSync(target)) copyFileSync(source, target, constants.COPYFILE_FICLONE);
  }
  return problems;
}

/**
 * Makes the track each Music of the video asks for, `seconds` long, and names its file in
 * the element. Returns whether there was any.
 */
export function addMusic(root, seconds, folder) {
  const tracks = (Array.isArray(root.props.audio) ? root.props.audio : []).filter((sound) => sound?.typeName === "Music");
  for (const track of tracks) {
    const mood = MOODS[track.props.mood] ? track.props.mood : "calm";
    const length = Math.ceil(seconds * 10) / 10;
    const file = `music-${mood}-${length}.wav`;
    const source = path.join(GENERATED_DIR, file);
    if (!existsSync(source)) synthMusic(mood, length, source);
    if (!existsSync(path.join(folder, file))) copyFileSync(source, path.join(folder, file), constants.COPYFILE_FICLONE);
    track.props.file = file;
  }
  return tracks.length > 0;
}
