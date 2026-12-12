// Facts read out of a script or its element tree: the names of its scenes, the
// variables a panel binds to, and the look every scene shares.

/** The statement names of a video's scenes, in order. */
export function sceneNames(script) {
  return /\bVideo\(\s*(?:"(?:[^"\\]|\\.)*"|[^,]+),\s*\[([^\]]*)\]/.exec(script)?.[1].split(",").map((part) => part.trim()).filter(Boolean) ?? [];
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
