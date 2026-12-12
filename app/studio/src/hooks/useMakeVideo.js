// The long jobs the server does for a video, followed event by event: writing its story, making or changing it, and writing a scene's panel.
import { makeSceneControls, makeStory, makeVideo } from "../api/studio.js";
import { clock } from "../lib/format.js";

/** `studio` is what `useProject` returns. */
export function useMakeVideo(studio) {
  const { project, busy, edits, say, refresh } = studio;
  const { setBusy, setStatus, setProject, setSource, setPanel, setScenes, setClip, setTweak, setScope, setDesigning, setStory, setActivity } = studio;

  /**
   * The steps of one job, shown in the chat while it runs and kept there when it ends.
   * `note(text, key, done)` adds a step, or changes the one with that key; a step counts
   * as done once a later one exists, unless `done` says otherwise.
   */
  function steps() {
    const list = [];
    const show = () => setActivity(list.map((step, index) => ({ text: step.text, done: step.done ?? index < list.length - 1 })));
    return {
      note(text, key = text, done) {
        const at = list.findIndex((step) => step.key === key);
        if (at >= 0) list[at] = { key, text, done };
        else list.push({ key, text, done });
        show();
      },
      end() {
        if (list.length) say("steps", list.map((step) => step.text.replace(/…$/, "")).join("\n"));
        setActivity([]);
      },
    };
  }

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
    const log = steps();
    const states = new Map();
    const planned = (body.story?.match(/=\s*Beat\(/g) ?? []).length;
    // How many scenes the story promises, so progress reads "2 of 8" from the start.
    const total = () => Math.max(planned, states.size);
    // Every scene of the story has its place in the strip before a word is written.
    if (fresh && planned) setScenes(Array.from({ length: planned }, (_, index) => ({ id: `place-${index}`, state: "writing" })));
    log.note(fresh ? "Writing the film's opening: its look, fonts and shared pieces…" : "Working out what has to change…");
    try {
      await makeVideo(body, (event) => {
        if (event.text !== undefined) {
          setSource((written += event.text));
          log.note(`Writing the script in OpenUI Lang: ${written.split("\n").filter((line) => /^[$\w]+\s*=/.test(line)).length} statements so far…`, "script");
        }
        if (event.script !== undefined) setSource((written = event.script));
        if (event.status) {
          setStatus(event.status);
          const pictures = /^Pictures: (\d+) of (\d+)/.exec(event.status);
          if (pictures) log.note(event.status, "pictures", pictures[1] === pictures[2]);
          else log.note(event.status);
        }
        if (event.scenes) {
          for (const id of event.scenes) if (id && !states.has(id)) states.set(id, "writing");
          log.note(`Writing ${total()} scenes, all at once…`, "writing");
        }
        if (event.scene) {
          states.set(event.scene.id, event.scene.state);
          const count = (state) => [...states.values()].filter((value) => value === state).length;
          const ready = count("ready");
          const failedScenes = count("failed");
          log.note(`Scenes ready to watch: ${ready} of ${total()}${failedScenes ? ` (${failedScenes} need fixing)` : ""}`, "scenes", ready + failedScenes === total());
        }
        if (event.panel !== undefined) log.note("Designing a control panel for this video…", "panel");
        if (event.scenes) {
          // A scene the script has named but not written yet keeps its place.
          const count = Math.max(event.scenes.length, planned);
          setScenes((current) => Array.from({ length: count }, (_, index) => {
            const id = event.scenes[index];
            return id ? current.find((scene) => scene.id === id) ?? { id, state: "media" } : { id: `place-${index}`, state: "writing" };
          }));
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
    log.end();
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
    const log = steps();
    log.note(change ? "Reading the story and your change…" : "Thinking of five ways to tell this, and keeping the best one…");
    try {
      await makeStory({ question, format, story, change }, (event) => {
        if (event.story !== undefined) {
          setStory({ question, text: (written += event.story), streaming: true });
          log.note("Writing the hook, the idea and the reveal…", "plan");
          const scenes = (written.match(/=\s*Beat\(/g) ?? []).length;
          if (scenes) log.note(`Writing the scenes: ${scenes}…`, "beats");
        }
        if (event.error) failed = event.error;
      });
    } catch (error) {
      failed = error.message;
    }
    setBusy(false);
    setStatus("");
    log.end();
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
