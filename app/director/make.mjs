#!/usr/bin/env node
// Command line for the director: writes a video's script and renders it (see src/).
//
//   node app/director/make.mjs "How do birds fly?" [--for "curious adults"] [--draft] [--no-voice]
//   node app/director/make.mjs --from scripts/birds.openui      # re-render an edited script
import "./src/env.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { generateScript } from "./src/agents/writer.mjs";
import { renderScript } from "./src/film.mjs";
import { generatorName } from "./src/llm.mjs";
import { slugify } from "./src/paths.mjs";

const args = { audience: "", draft: false, voice: true, from: null, question: null };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--for") args.audience = argv[++i];
  else if (argv[i] === "--no-voice") args.voice = false;
  else if (argv[i] === "--from") args.from = argv[++i];
  else if (argv[i] === "--draft") args.draft = true;
  else args.question = argv[i];
}
if (!args.question && !args.from) {
  console.error('Usage: node app/director/make.mjs "How do birds fly?" [--for "curious adults"] [--draft] [--no-voice]\n       node app/director/make.mjs --from scripts/birds.openui');
  process.exit(2);
}

let name;
let source = "";
if (args.from) {
  name = path.basename(args.from).replace(/\.openui$/, "");
  source = readFileSync(path.resolve(args.from), "utf8");
} else {
  name = slugify(args.question);
  console.error(`Writing the script with ${generatorName()}...\n`);
  for await (const chunk of generateScript(args.question, args.audience, { onStory: (text) => console.error(`${text}\n`) })) {
    source += chunk;
    process.stderr.write(chunk);
  }
  process.stderr.write("\n\n");
}

try {
  const result = await renderScript({ name, source, draft: args.draft, voice: args.voice, inherit: true, onStatus: (status) => console.error(status) });
  for (const problem of result.problems) console.error(`Script problem: ${problem}`);
  console.error(`Video: ${result.output} (${result.scenes} scenes, rendered in ${result.seconds.toFixed(1)}s)`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
