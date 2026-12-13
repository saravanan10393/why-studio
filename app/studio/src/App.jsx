// The studio's page: top-level state, the actions that tie chat, player, timeline and controls together, and the layout.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Home } from "./components/Home.jsx";
import { Chat } from "./components/Chat.jsx";
import { Inspector } from "./components/Inspector.jsx";
import { Stage } from "./components/Stage.jsx";
import { Timeline } from "./components/Timeline.jsx";
import { TopBar } from "./components/TopBar.jsx";
import { useLivePreview } from "./hooks/useLivePreview.js";
import { useMakeVideo } from "./hooks/useMakeVideo.js";
import { useProject } from "./hooks/useProject.js";
import { useTweak } from "./hooks/useTweak.js";
import { compose, declared } from "./lib/panel.js";

export function App() {
  const studio = useProject();
  const { projects, project, messages, busy, status, source, panel, scenes, clip, tweak, scope, designing, edits, story, setStory, activity, setup, checkSetup } = studio;
  const { setClip, setTweak, setScope, setStatus, say, open, startNew, reset } = studio;
  const { run, design, tell } = useMakeVideo(studio);
  const [input, setInput] = useState("");
  const [tab, setTab] = useState("controls");
  const [format, setFormat] = useState("landscape");
  const [captions, setCaptions] = useState("subtitle");
  const [time, setTime] = useState(0);
  const video = useRef(null);
  const preview = useLivePreview({ project, video, previewing: Boolean(tweak) });

  function openProject(next, chat) {
    open(next, chat);
    setTime(0);
  }

  function send(text) {
    const words = text.trim();
    if (!words || busy) return;
    setInput("");
    say("user", words);
    if (project) run({ name: project.name, source, edit: words, state: tweak?.state }, { fresh: false });
    // A new film starts with its story; words said while a story is on show change it.
    else if (story) tell({ question: story.question, format, story: story.text, change: words });
    else tell({ question: words, format });
  }

  /** Makes the film of the story on show. */
  function film() {
    if (!story || story.streaming || busy) return;
    say("assistant", "Making the video from this story…");
    // The film is an OpenUI Lang program: watch it being written.
    setTab("script");
    run({ question: story.question, format, captions, story: story.text }, { fresh: true });
  }

  function apply() {
    if (!project || !tweak || busy) return;
    say("assistant", "Rendering the video with your settings…");
    run({ name: project.name, source, state: tweak.state }, { fresh: false });
  }

  /** Opens a scene: goes to it, and shows its panel, written now if this is the first time. */
  function openScene(index, start) {
    const player = video.current;
    // A video that has not loaded yet cannot be moved; do it as soon as it can.
    if (player && player.readyState < 1) player.addEventListener("loadedmetadata", () => (player.currentTime = start + 0.05), { once: true });
    else if (player) player.currentTime = start + 0.05;
    setTime(start + 0.05);
    setScope(index);
    // A preview of another scene would cover this one.
    preview.stopLive();
    setTweak((current) => (current ? { ...current, hidden: true } : current));
    setTab("controls");
    if (!busy && !project?.sceneControls?.[project.sceneNames?.[index]]) design(index);
  }

  // A finished film opens on its controls.
  useEffect(() => {
    if (project) setTab("controls");
  }, [project?.name]);

  // The panel on show: the film's, a scene's, or the scene's as it is being written.
  const sceneName = scope === "film" ? null : project?.sceneNames?.[scope];
  const streaming = scope === "film" ? panel.streaming : designing?.index === scope;
  const shown = scope === "film" ? panel.text : designing?.index === scope ? designing.text : project?.sceneControls?.[sceneName] ?? "";
  const baseline = useMemo(() => declared(source), [source]);
  // Composed when the panel or the script changes, not while a control moves: the
  // renderer keeps the controls' values itself from then on.
  const response = useMemo(() => compose(shown, { ...declared(shown), ...baseline, ...edits.current }), [shown, baseline, panel.key, scope]);

  const onState = useTweak({ project, busy, streaming, baseline, edits, video, preview, setTweak, setStatus });
  const onAction = useCallback((event) => send(event.humanFriendlyMessage), [project, busy, source, tweak]);

  // While a film is being made, the player shows its finished scenes one by one.
  const playing = clip && !project ? clip : project?.video;

  // Before there is a script, the story has the whole width: no panel, no timeline.
  const storyMode = Boolean(story) && !playing && !project && !source && !scenes.length;
  // The film's program is arriving from the model right now.
  const writing = busy && !project && scenes.some((scene) => scene.state === "writing");

  // The title of the film whose story is on show or which is being made.
  const making = story?.text.match(/Story\(\s*"((?:[^"\\]|\\.)*)"/)?.[1] ?? null;

  // Nothing open and nothing said yet: the first page.
  const home = !project && !story && !busy && messages.length === 0;

  if (home) {
    return (
      <div className="studio at-home">
        <TopBar projects={projects} project={project} busy={busy} making={making} onOpen={openProject} onNew={startNew} />
        <Home projects={projects} setup={setup} onCheckSetup={checkSetup} format={format} setFormat={setFormat} captions={captions} setCaptions={setCaptions} input={input} setInput={setInput} send={send} onOpen={openProject} />
      </div>
    );
  }

  return (
    <div className={storyMode ? "studio story-mode" : "studio"}>
      <TopBar projects={projects} project={project} busy={busy} making={making} onOpen={openProject} onNew={startNew} />

      <Chat
        messages={messages}
        busy={busy}
        status={status}
        project={project}
        story={story}
        onFilm={film}
        activity={activity}
        setup={setup}
        onCheckSetup={checkSetup}
        format={format}
        setFormat={setFormat}
        captions={captions}
        setCaptions={setCaptions}
        input={input}
        setInput={setInput}
        send={send}
      />

      <Stage
        playing={playing}
        project={project}
        busy={busy}
        status={status}
        scenes={scenes}
        clip={clip}
        setClip={setClip}
        story={story}
        onFilm={film}
        onStoryChange={(text) => setStory({ ...story, text })}
        onStoryAsk={send}
        tweak={tweak}
        setTweak={setTweak}
        setTime={setTime}
        video={video}
        preview={preview}
        onReset={reset}
        onApply={apply}
      >
        {!storyMode && <Timeline timeline={project?.timeline} scenes={scenes} source={source} clip={clip} setClip={setClip} time={time} scope={scope} onOpenScene={openScene} />}
      </Stage>

{!storyMode && (
        <Inspector
          tab={tab}
          writing={writing}
          setTab={setTab}
          project={project}
          busy={busy}
          scope={scope}
          setScope={setScope}
          designing={designing}
          response={response}
          panelKey={panel.key}
          streaming={streaming}
          onState={onState}
          onAction={onAction}
          onDesign={design}
          source={source}
        />
      )}
    </div>
  );
}
