// The libraries the browser draws with: the controls of a panel and the story of a film,
// each built once and shared by the agents that write them.
//
// OpenUI Lang for the video is done in Rust (`openui-fframes openui ...`, the openui-lang crate).
// Only the control panel, which the browser draws with OpenUI's React renderer, uses the
// JavaScript package: its library is defined once and shared with the browser.
import * as studioOpenUI from "../../studio/node_modules/@openuidev/lang-core/dist/index.mjs";
import { buildLibrary as buildControls } from "../../studio/src/controls.js";
import { buildStoryLibrary } from "../../studio/src/story.js";

export { studioOpenUI };

export const controlsLibrary = buildControls(studioOpenUI);
export const storyLibrary = buildStoryLibrary(studioOpenUI);
