// The agent that writes the panel of one scene, and the panels stored per video.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { generate } from "../llm.mjs";
import { cleanScript, openui, parseScript } from "../openui.mjs";
import { SCRIPTS_DIR } from "../paths.mjs";
import { FORMATS, systemPrompt } from "../prompts/film.mjs";
import { scenePanelPrompt } from "../prompts/scene-controls.mjs";
import { lookOf, panelVariables, sceneExcerpt, sceneNames } from "../script.mjs";

// ---------- A panel per scene: every value of the scene becomes a control ----------

/** What a program draws, without the parser's note of which props came from variables. */
const drawn = (root) => JSON.stringify(root, (key, value) => (key === "hasDynamicProps" ? undefined : value));

const scenePanelsFile = (name) => path.join(SCRIPTS_DIR, `${name}.scenes.json`);

/** The stored panel of each scene that still fits the script: { sceneName: panel body }. */
export function scenePanels(name, source) {
  if (!existsSync(scenePanelsFile(name))) return {};
  const stored = JSON.parse(readFileSync(scenePanelsFile(name), "utf8"));
  const names = sceneNames(source);
  const declared = new Set(source.split("\n").map((line) => /^\s*(\$[A-Za-z_]\w*)\s*=/.exec(line)?.[1]).filter(Boolean));
  // A scene rewritten since (by chat) may have lost the variables its panel binds to.
  return Object.fromEntries(Object.entries(stored).filter(([scene, body]) => names.includes(scene) && panelVariables(body).every((variable) => declared.has(variable))));
}

/**
 * Writes the panel for one scene. The model turns every value of the scene into a
 * variable (checked: the scene must evaluate to exactly what it was) and writes the
 * controls bound to them. Yields { status }, { script } once the script has its new
 * variables, then { controls } as the panel is written.
 */
export async function* writeSceneControls({ name, index, state = {} }) {
  const file = path.join(SCRIPTS_DIR, `${name}.openui`);
  const source = cleanScript(readFileSync(file, "utf8"));
  const scene = sceneNames(source)[index];
  if (!scene) throw new Error("That scene is not in the script.");
  const before = parseScript(source, state);
  if (!before.root) throw new Error(before.problems.join("\n"));
  // The film library is the same for every scene of every film, so it goes with the
  // prompt, where it is cached for an hour; the message carries only this scene.
  const system = [
    { text: scenePanelPrompt(), ttl: "1h" },
    { text: `\n\n---\n\nFor reference, this is how the film library is written:\n\n${systemPrompt()}`, ttl: "1h" },
  ];
  const user = [
    `The video program, with the other scenes left out:\n\n${sceneExcerpt(source, scene)}`,
    `Build the panel for scene ${index + 1}, the statement named ${scene}. Canvas: ${FORMATS[lookOf(before.root).format] ?? FORMATS.landscape}.`,
  ].join("\n\n---\n\n");

  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    yield { status: attempt ? "The scene did not match after rewriting; trying once more…" : `Reading scene ${index + 1} and designing its controls…` };
    let patch = "";
    let pending = "";
    let merged = null;
    let body = "";
    let failed = "";
    const accept = (line) => !line.trim().startsWith("```") && !line.trim().startsWith("$");
    for await (const chunk of generate(system, user + feedback)) {
      pending += chunk;
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (failed) continue;
        if (merged === null && line.trim() !== "---") {
          patch += line + "\n";
        } else if (merged === null) {
          // Part 1 is complete: the scene with its variables must be the scene it was.
          const candidate = openui("merge", { source, patch: cleanScript(patch) });
          const after = parseScript(candidate, state);
          if (!after.root || after.problems.length) failed = `The rewritten scene has problems: ${after.problems.join("; ") || "it does not parse"}.`;
          else if (drawn(after.root) !== drawn(before.root)) failed = "The rewritten scene does not evaluate to the same scene: a value or an argument position changed.";
          if (failed && process.env.WHY_VIDEOS_DEBUG) writeFileSync(path.join(process.env.WHY_VIDEOS_DEBUG, `scene-patch-${attempt}.txt`), `${failed}\n\n${patch}\n\n=== before\n${JSON.stringify(before.root, null, 1)}\n=== after\n${JSON.stringify(after.root, null, 1)}`);
          if (failed) continue;
          {
            merged = candidate;
            writeFileSync(file, merged + "\n");
            yield { script: merged };
          }
        } else if (accept(line)) {
          body += line + "\n";
          yield { controls: line + "\n" };
        }
      }
    }
    if (merged && pending.trim() && accept(pending)) {
      body += pending + "\n";
      yield { controls: pending + "\n" };
    }
    if (merged && /\bStudio\(/.test(body)) {
      const stored = existsSync(scenePanelsFile(name)) ? JSON.parse(readFileSync(scenePanelsFile(name), "utf8")) : {};
      writeFileSync(scenePanelsFile(name), JSON.stringify({ ...stored, [scene]: body }, null, 2));
      yield { done: { scene, body, source: merged } };
      return;
    }
    feedback = `\n\n---\n\nYour last attempt failed: ${failed || "the panel after the --- line was missing"} Write both parts again, changing only literals into variables that hold the same values.`;
  }
  throw new Error("The controls for this scene could not be built. Try again.");
}
