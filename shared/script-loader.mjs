/**
 * ESM / Node 入口。浏览器页面请用 script-loader.js（经典脚本）。
 * 本文件会载入唯一台词源 script/our-story.script.js。
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const data = require(path.join(here, "../script/our-story.script.js"));
globalThis.OUR_STORY_SCRIPT_DATA = data;
require(path.join(here, "./script-loader.js"));

export const OurStory = globalThis.OurStory;
export default OurStory;
