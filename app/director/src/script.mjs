// Facts read out of a script or its element tree: the names of its scenes, the
// variables a panel binds to, and the look every scene shares.

/** The statement names of a video's scenes, in order. */
export function sceneNames(script) {
  return /\bVideo\(\s*(?:"(?:[^"\\]|\\.)*"|[^,]+),\s*\[([^\]]*)\]/.exec(script)?.[1].split(",").map((part) => part.trim()).filter(Boolean) ?? [];
}

/**
 * The script without the other scenes: what the film shares (root, the $variables, shared
 * statements) and scene `name` with its own `name_…` statements. A model that works on
 * one scene needs no more, and the rest is most of the script. Statements of other scenes
 * are known by their names, so a script that does not name them `scene_…` keeps them.
 */
export function sceneExcerpt(script, name) {
  const others = sceneNames(script).filter((scene) => scene !== name);
  const foreign = (statement) => others.some((scene) => statement === scene || (statement.startsWith(`${scene}_`) && !statement.startsWith(`${name}_`)));
  let keep = true;
  return script
    .split("\n")
    .filter((line) => {
      // A line that does not start a statement continues the one before it.
      const statement = /^([$\w]+)\s*=/.exec(line)?.[1];
      if (statement) keep = !foreign(statement);
      return keep;
    })
    .join("\n");
}

/** The variables a panel binds to. */
export const panelVariables = (body) => [...new Set(body.match(/\$[A-Za-z_]\w*/g) ?? [])];

/** What every scene of a video shares: the look of its pictures, its canvas and its captions. */
export function lookOf(root) {
  const props = root?.props ?? {};
  return {
    title: String(props.title ?? ""),
    style: typeof props.style === "string" ? props.style.trim() : "",
    format: ["portrait", "square"].includes(props.format) ? props.format : "landscape",
    captions: props.captions,
  };
}
