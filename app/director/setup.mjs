// Checks that this machine can make a film, installs ffmpeg if it is missing, and says
// how to fix whatever else is:
//   node app/director/setup.mjs               check, and install ffmpeg if needed
//   node app/director/setup.mjs --no-install  check only
import "./src/env.mjs";
import { checkSetup, installFfmpeg, setupReport } from "./src/setup.mjs";

if (!process.argv.includes("--no-install")) installFfmpeg();
const setup = checkSetup();
console.log(setupReport(setup));
process.exit(setup.ready ? 0 : 1);
