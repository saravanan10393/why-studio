// The library of controls the browser draws panels with, built once and shared by the
// two agents that write panels.
//
// OpenUI Lang for the video is done in Rust (`why-videos openui ...`, the openui-lang crate).
// Only the control panel, which the browser draws with OpenUI's React renderer, uses the
// JavaScript package: its library is defined once and shared with the browser.
import * as studioOpenUI from "../../studio/node_modules/@openuidev/lang-core/dist/index.mjs";
import { buildLibrary as buildControls } from "../../studio/src/controls.js";

export { studioOpenUI };

export const controlsLibrary = buildControls(studioOpenUI);
