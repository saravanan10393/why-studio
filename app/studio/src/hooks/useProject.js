// The video being worked on: its state, the conversation about it, and opening, clearing and resetting it.
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchSetup, fetchVideos } from "../api/studio.js";
import { saveChat } from "../lib/chatHistory.js";

export function useProject() {
  const [projects, setProjects] = useState([]);
  // What is missing before a film can be made: null until known, then { ready, checks }.
  const [setup, setSetup] = useState(null);
  const checkSetup = useCallback(() => fetchSetup().then(setSetup).catch(() => {}), []);
  const [project, setProject] = useState(null);
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [panel, setPanel] = useState({ text: "", streaming: false, key: 0 });
  const [scenes, setScenes] = useState([]);
  const [clip, setClip] = useState(null);
  // The story of a film that is not made yet: { question, text, streaming }.
  const [story, setStory] = useState(null);
  // What the agents are doing right now, step by step: [{ text, done }]. Empty when idle.
  const [activity, setActivity] = useState([]);
  const [tweak, setTweak] = useState(null); // { state, frame, pending, hidden, range }
  // Which panel is open: the whole film's, or one scene's (its index).
  const [scope, setScope] = useState("film");
  // The scene whose panel is being written now, and what has arrived of it.
  const [designing, setDesigning] = useState(null); // { index, text }
  // Values the controls were moved to, across all panels, not rendered yet.
  const edits = useRef({});

  const refresh = useCallback(async () => {
    const videos = await fetchVideos();
    setProjects(videos);
    return videos;
  }, []);

  useEffect(() => {
    refresh().catch(() => setStatus("The studio's server is not answering."));
    checkSetup();
  }, [refresh, checkSetup]);

  useEffect(() => {
    if (project && messages.length) saveChat(project.name, messages);
  }, [project, messages]);

  const say = (role, text) => setMessages((list) => [...list, { role, text }]);

  function open(next, chat) {
    setProject(next);
    setSource(next.source);
    setPanel((current) => ({ text: next.controls, streaming: false, key: current.key + 1 }));
    setScenes([]);
    setClip(null);
    setTweak(null);
    edits.current = {};
    setScope("film");
    setStory(null);
    if (chat) setMessages(chat);
  }

  function startNew() {
    if (busy) return;
    setProject(null);
    setSource("");
    setPanel((current) => ({ text: "", streaming: false, key: current.key + 1 }));
    setScenes([]);
    setClip(null);
    setTweak(null);
    edits.current = {};
    setScope("film");
    setMessages([]);
    setStatus("");
    setStory(null);
  }

  /** Puts the controls back to what the video file has. */
  function reset() {
    edits.current = {};
    setTweak(null);
    setPanel((current) => ({ ...current, key: current.key + 1 }));
  }

  return {
    projects,
    setup,
    checkSetup,
    project,
    setProject,
    messages,
    say,
    busy,
    setBusy,
    status,
    setStatus,
    source,
    setSource,
    panel,
    setPanel,
    scenes,
    setScenes,
    clip,
    setClip,
    story,
    setStory,
    activity,
    setActivity,
    tweak,
    setTweak,
    scope,
    setScope,
    designing,
    setDesigning,
    edits,
    refresh,
    open,
    startNew,
    reset,
  };
}
