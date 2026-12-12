// The long jobs the server does for a video, followed event by event: writing its story, making or changing it, and writing a scene's panel.
import { makeSceneControls, makeStory, makeVideo } from "../api/studio.js";
import { clock } from "../lib/format.js";

/** `studio` is what `useProject` returns. */
export function useMakeVideo(studio) {
  const { project, busy, edits, say, refresh } = studio;
  const { setBusy, setStatus, setProject, setSource, setPanel, setScenes, setClip, setTweak, setScope, setDesigning, setStory } = studio;

  /** Makes or changes a video and follows what the server reports. */
  async function run(body, { fresh }) {
    setBusy(true);
    setStatus(fresh ? "Writing the film…" : "Working…");
    setTweak(null);
    edits.current = {};
    if (fresh) setScope("film");
    if (fresh) {
      setProject(null);
      setSource("");
      setScenes([]);
      setClip(null);
      setPanel((current) => ({ text: "", streaming: false, key: current.key + 1 }));
    }
    const began = Date.now();
    let written = "";
    let failed = null;
    let result = null;
    try {
      await makeVideo(body, (event) => {
        if (event.text !== undefined) setSource((written += event.text));
        if (event.script !== undefined) setSource((written = event.script));
        if (event.status) setStatus(event.status);
        if (event.scenes) {
          setScenes((current) => event.scenes.map((id) => current.find((scene) => scene.id === id) ?? { id, state: "writing" }));
        }
        if (event.scene) {
          setScenes((current) => current.map((scene) => (scene.id === event.scene.id ? { ...scene, ...event.scene } : scene)));
          if (event.scene.video) setClip((current) => current ?? event.scene.video);
        }
        if (event.panel !== undefined) setPanel((current) => ({ text: event.panel, streaming: true, key: current.key + 1 }));
        if (event.controls !== undefined) setPanel((current) => ({ ...current, text: current.text + event.controls }));
        if (event.error) failed = event.error;
        if (event.done) result = event.done;
      });
      if (failed) throw new Error(failed);
    } catch (error) {
      failed = error.message;
    }
    setBusy(false);
    setStatus("");
    setPanel((current) => ({ ...current, streaming: false }));
    if (failed || !result) {
      say("assistant", `That did not work: ${failed ?? "the server stopped early."}`);
      return;
    }
    setProject(result);
    setStory(null);
    setSource(result.source);
    setPanel((current) => ({ text: result.controls, streaming: false, key: current.key + 1 }));
    setScenes([]);
    setClip(null);
    const length = result.timeline ? `${clock(result.timeline.seconds)} long` : "";
    say("assistant", `${fresh ? `“${result.title}” is ready` : "Done"}: ${result.scenes} scenes, ${length}, made in ${Math.round((Date.now() - began) / 1000)} s.${result.problems.length ? ` ${result.problems.length} thing(s) to check: ${result.problems[0]}` : ""}`);
    refresh().catch(() => {});
  }

  /** Has the panel for one scene written: every value of the scene becomes a control. */
  async function design(index) {
    if (!project || busy) return;
    setBusy(true);
    setStatus(`Designing the controls for scene ${index + 1}…`);
    setDesigning({ index, text: "" });
    let failed = null;
    try {
      await makeSceneControls({ name: project.name, scene: index, state: edits.current }, (event) => {
        if (event.status) setStatus(event.status);
        if (event.script !== undefined) setSource(event.script);
        if (event.controls !== undefined) setDesigning((current) => (current ? { ...current, text: current.text + event.controls } : current));
        if (event.error) failed = event.error;
        if (event.done) {
          const { scene, body, source: script } = event.done;
          setSource(script);
          setProject((current) => (current ? { ...current, source: script, sceneControls: { ...current.sceneControls, [scene]: body } } : current));
        }
      });
    } catch (error) {
      failed = error.message;
    }
    setDesigning(null);
    setBusy(false);
    setStatus("");
    if (failed) say("assistant", `The controls for scene ${index + 1} could not be made: ${failed}`);
  }

  /** Has the story of a new film written, or the one on show changed as `change` says. */
  async function tell({ question, format, story, change }) {
    setBusy(true);
    setStatus(change ? "Changing the story…" : "Finding the story…");
    setStory({ question, text: "", streaming: true });
    let failed = null;
    let written = "";
    try {
      await makeStory({ question, format, story, change }, (event) => {
        if (event.story !== undefined) setStory({ question, text: (written += event.story), streaming: true });
        if (event.error) failed = event.error;
      });
    } catch (error) {
      failed = error.message;
    }
    setBusy(false);
    setStatus("");
    if (failed || !written.trim()) {
      // A change that failed leaves the story as it was.
      setStory(story ? { question, text: story, streaming: false } : null);
      say("assistant", `The story could not be written: ${failed ?? "the server stopped early."}`);
      return;
    }
    setStory({ question, text: written, streaming: false });
    say("assistant", change ? "The story is changed. Say what else to change, or make the video." : "Here is the story. Say what to change, or make the video.");
  }

  return { run, design, tell };
}
