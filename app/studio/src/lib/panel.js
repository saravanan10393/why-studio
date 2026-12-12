// Pure helpers that turn a video's program and a panel's text into what OpenUI's renderer is given.

/** The `$name = value` lines of a program, as an object. */
export function declared(text) {
  const values = {};
  for (const line of text.split("\n")) {
    const match = /^\s*(\$[A-Za-z_]\w*)\s*=\s*(.+)$/.exec(line);
    if (!match) continue;
    try {
      values[match[1]] = JSON.parse(match[2]);
    } catch {
      // Not a plain value: the panel has no control for it.
    }
  }
  return values;
}

/**
 * A panel as the renderer needs it: the controls, preceded by the declarations of the
 * variables they bind to, holding the values the controls should start at.
 */
export function compose(text, values) {
  const body = text.split("\n").filter((line) => !line.trim().startsWith("$")).join("\n");
  if (!body.trim()) return "";
  const names = [...new Set(body.match(/\$[A-Za-z_]\w*/g) ?? [])].filter((name) => values[name] !== undefined);
  return `${names.map((name) => `${name} = ${JSON.stringify(values[name])}`).join("\n")}\n${body}`;
}
