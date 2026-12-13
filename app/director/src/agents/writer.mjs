// The agent that writes a film's script from a question, and changes one as asked.
import { generate } from "../llm.mjs";
import { cleanScript, openui } from "../openui.mjs";
import { FORMATS, filmPrompt } from "../prompts/film.mjs";
import { storyBeats, storyText, writeStory } from "./story.mjs";

/**
 * Streams the script text for a question as the model writes it. The film's story (its
 * idea and scenes, see story.mjs) is handed to the writer: `options.story` is one the
 * maker has seen, in OpenUI Lang; without it one is written first, unless
 * WHY_VIDEOS_STORY=0, and `options.onStory` receives it as plain text. `options.format`
 * and `options.captions` are what the maker picked, if anything.
 */
export async function* generateScript(request, audience = "", { format, captions, story = "", onStory = () => {}, write = generate } = {}) {
  if (!story && process.env.WHY_VIDEOS_STORY !== "0") {
    try {
      for await (const chunk of writeStory(request, { audience, format: FORMATS[format] ?? "" })) story += chunk;
    } catch {
      story = "";
    }
  }
  const treatment = story ? storyText(story) : "";
  if (treatment) onStory(treatment);
  const brief = [
    `Make a video about: ${request}`,
    audience ? `It is for: ${audience}` : "",
    FORMATS[format] ? `Format: ${FORMATS[format]}. Write it as Video's format argument and lay every scene out for that canvas.` : "",
    ["subtitle", "kinetic", "karaoke", "word", "reveal", "highlight", "none"].includes(captions) ? `Captions: ${captions}. Write it as Video's captions argument.` : "",
    treatment ? `The creative director's story follows. Film it: keep its hook, motif, reveal and last image, its scene order and its narration, and choose the layers that show each scene best. Where it asks for something the components cannot do, do the nearest thing that looks good.\n\n${treatment}` : "",
  ].filter(Boolean).join("\n");
  const beats = treatment && process.env.WHY_VIDEOS_PARALLEL !== "0" ? storyBeats(story) : [];
  if (beats.length > 1) yield* writeInParallel(brief, beats, write);
  else yield* write(filmPrompt(), brief);
}

/** The name of a statement at the start of a line, or null if the line continues one. */
const statementName = (line) => /^([$\w]+)\s*=/.exec(line)?.[1] ?? null;

/** Whole statements of a model's reply, one at a time, as soon as each is complete. */
async function* statements(chunks) {
  let pending = "";
  let current = "";
  const lines = async function* () {
    for await (const chunk of chunks) {
      pending += chunk;
      const parts = pending.split("\n");
      pending = parts.pop();
      yield* parts;
    }
    if (pending) yield pending;
  };
  for await (const line of lines()) {
    if (!line.trim() || line.trim().startsWith("```")) continue;
    if (statementName(line) && current) {
      yield current;
      current = "";
    }
    current += (current ? "\n" : "") + line;
  }
  if (current) yield current;
}

/** How many times one scene is written before the film gives up on it. */
const SCENE_ATTEMPTS = 3;

/** Everything several generators yield, in the order it arrives. */
async function* together(generators) {
  const next = (generator, index) => generator.next().then((result) => ({ result, index }));
  const waiting = new Map(generators.map((generator, index) => [index, next(generator, index)]));
  while (waiting.size) {
    const { result, index } = await Promise.race(waiting.values());
    if (result.done) waiting.delete(index);
    else {
      waiting.set(index, next(generators[index], index));
      yield result.value;
    }
  }
}

/**
 * Writes a film scene by scene, all scenes at once. One call writes what the scenes
 * share (root, the $variables, shared layers and materials); then every scene of the
 * story gets its own call, which only has to plan that scene, so the script starts to
 * arrive in seconds, not minutes. A scene is named s1, s2, ... and its own statements
 * s1_..., so that scenes written apart cannot clash; a scene's Scene statement is sent
 * last, when everything it uses has been.
 */
async function* writeInParallel(brief, beats, write) {
  const names = beats.map((_, index) => `s${index + 1}`);
  const opening = [
    brief,
    `Write only the opening of the program now; each scene is written separately afterwards. Write: root = Video(...) whose scenes are exactly [${names.join(", ")}]; the $variables; and the statements several scenes share, with plain names: a vignette, a background, and the materials, shapes and colours of the motif, so that it looks the same wherever it returns. Do not write ${names[0]} to ${names.at(-1)} or anything only one scene uses.`,
  ].join("\n\n");
  let head = "";
  // The same prompt as the scenes' calls, which start together once this one has
  // finished: this call stores the prompt in the cache and all of them read it. (What
  // the scenes' messages share is not marked for caching: calls that start at the same
  // moment cannot read each other's entries, so each would only pay to store it.) It is
  // the writing prompt, not the editing one, whose advice to keep a reply to a few
  // statements a scene must not follow.
  for await (const statement of statements(write(filmPrompt(), opening, { effort: "low" }))) {
    // A scene written here would clash with the one written for it.
    if (/^s\d+(_|\s*=)/.test(statement)) continue;
    head += statement + "\n";
    yield statement + "\n";
  }
  if (!/^root\s*=/m.test(head)) throw new Error("The film's opening could not be written.");

  const scene = async function* (beat, index) {
    const name = names[index];
    const neighbour = (other) => (beats[other] ? `${beats[other].kind}: ${beats[other].seen}` : "none");
    const user = [
      brief,
      `This is the program so far. It has the film's opening and no scenes yet:\n\n${head}`,
      `Write scene ${index + 1} of ${beats.length} only: the statement ${name} = Scene(...) and the statements it uses, each named ${name}_something. This scene is a ${beat.kind} scene. Seen: ${beat.seen} Narration, word for word: "${beat.narration}"`,
      `The result is this one scene, finished: it fills the frame, shows everything the "Seen" text names, and moves for its whole length. This reply is one part of the program, so it has no root line, and it is as long as the scene needs: a diagram, data, type or object scene usually takes 15 to 30 statements, a photo scene 5 to 10.`,
      `Use the opening's $variables and shared statements by name; do not declare variables, do not write root, and do not write any other scene. The scene before is ${neighbour(index - 1)}. The scene after is ${neighbour(index + 1)}: give this scene a background and composition unlike both. ${index ? "Give it a Transition unlike a plain cut." : "It is the first scene: it has no Transition and moves from its first frame."}`,
      `Before you reply, check this scene against "Check before you reply": its layer count, the size of its subject, where every Text ends, and that each element enters on its word.`,
    ].join("\n\n");
    // One scene's call failing, or ending without its Scene, must not lose the film: it
    // is written again. Statements sent before the failure are simply defined again.
    let failure = null;
    for (let attempt = 0; attempt < SCENE_ATTEMPTS; attempt++) {
      let last = "";
      try {
        for await (const statement of statements(write(filmPrompt(), user))) {
          const defined = statementName(statement);
          if (defined === name) last = statement;
          else if (defined?.startsWith(`${name}_`)) yield statement + "\n";
        }
      } catch (error) {
        failure = error;
        continue;
      }
      if (last) return yield last + "\n";
      failure = new Error("the model did not write it");
    }
    throw new Error(`Scene ${index + 1} could not be written after ${SCENE_ATTEMPTS} tries: ${failure.message}`);
  };
  yield* together(beats.map(scene));
}

/**
 * Changes an existing script as asked. The model answers in OpenUI's edit mode: only the
 * statements that change, which are then merged into the script. Unchanged scenes keep
 * their text, so their pictures and narration are reused. Returns the merged script.
 */
export async function editScript(source, instruction, onText = () => {}) {
  const user = `This is the current program:\n\n${cleanScript(source)}\n\nChange it as follows, replying with only the statements that change:\n${instruction}`;
  let patch = "";
  for await (const chunk of generate(filmPrompt(true), user)) {
    patch += chunk;
    onText(chunk);
  }
  return openui("merge", { source: cleanScript(source), patch: cleanScript(patch) });
}
