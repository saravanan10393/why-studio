// Settings from a `.env` file at the repository's root, if there is one (keys such as
// OPENROUTER_API_KEY; the file is ignored by git). Imported first by the entry points.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
