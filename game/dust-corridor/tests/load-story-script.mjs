import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
globalThis.OUR_STORY_SCRIPT_DATA = require(path.join(projectRoot, "script/our-story.script.js"));
require(path.join(projectRoot, "shared/script-loader.js"));