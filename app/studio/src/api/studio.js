// Every request the page makes to the studio's server.
import { readEvents } from "./events.js";

const postJson = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** What the app needs and whether this machine has it: `{ ready, checks }`. */
export async function fetchSetup() {
  return (await fetch("/api/setup")).json();
}

/** The videos made so far. */
export async function fetchVideos() {
  const { videos } = await (await fetch("/api/videos")).json();
  return videos;
}

/** Makes or changes a video, calling `onEvent` with each thing the server reports. */
export async function makeVideo(body, onEvent) {
  const response = await postJson("/api/make", body);
  if (!response.ok) throw new Error((await response.json()).error);
  await readEvents(response, onEvent);
}

/** Has a film's story written or changed, calling `onEvent` with each thing the server reports. */
export async function makeStory(body, onEvent) {
  const response = await postJson("/api/story", body);
  if (!response.ok) throw new Error((await response.json()).error);
  await readEvents(response, onEvent);
}

/** Has the panel for one scene written, calling `onEvent` with each thing the server reports. */
export async function makeSceneControls(body, onEvent) {
  const response = await postJson("/api/scene-controls", body);
  await readEvents(response, onEvent);
}

/** A still of the video with the controls' values: `{ frame, time, scene, sound }`. */
export async function fetchStill(request) {
  const response = await postJson("/api/tweak", request);
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}

/** The stream of frames for seconds `range.start` to `range.end` of a video, as the controls have it. */
export function openLiveStream(name, range, signal) {
  return fetch(`/api/live?name=${encodeURIComponent(name)}&from=${range.start}&to=${range.end}`, { signal });
}
