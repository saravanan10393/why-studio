// The chat column: the conversation, starting ideas, format and caption options for a new video, and the composer.
import { useEffect, useRef } from "react";
import { CAPTIONS, FORMATS, IDEAS } from "../lib/constants.js";
import { Setup } from "./Setup.jsx";

/** What the agents did or are doing, one line a step: `[{ text, done }]`. */
function Steps({ steps }) {
  return (
    <ul className="steps">
      {steps.map((step, i) => (
        <li key={i} className={step.done ? "done" : "doing"}>
          {step.text}
        </li>
      ))}
    </ul>
  );
}

/** The story is written: what it holds, and the button that films it. */
function StoryReady({ story, onFilm }) {
  const title = story.text.match(/Story\(\s*"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\(.)/g, "$1");
  const scenes = (story.text.match(/^\w+\s*=\s*Beat\(/gm) ?? []).length;
  return (
    <div className="story-ready">
      <strong>{title || "The story is ready"}</strong>
      <span>
        {scenes ? `${scenes} scenes. ` : ""}Step through it on the right, or ask for a change below. When it reads right, film it.
      </span>
      <button type="button" className="primary" onClick={onFilm}>
        ▶ Make the video
      </button>
    </div>
  );
}

export function Chat({ messages, busy, status, project, story, onFilm, activity, setup, onCheckSetup, format, setFormat, captions, setCaptions, input, setInput, send }) {
  const chatEnd = useRef(null);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "end" });
  }, [messages, status, activity, story?.streaming]);

  return (
    <aside className="chat">
      <div className="messages">
        {messages.length === 0 && setup && !setup.ready && <Setup setup={setup} onCheck={onCheckSetup} />}
        {messages.length === 0 && (!setup || setup.ready) && (
          <div className="welcome">
            <h2>What should we make?</h2>
            <p>Describe a video. It is written scene by scene, and each scene plays as soon as it is ready.</p>
            <div className="ideas">
              {IDEAS.map((idea) => (
                <button key={idea} type="button" disabled={busy} onClick={() => send(idea)}>
                  {idea}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message, i) =>
          message.role === "steps" ? (
            <Steps key={i} steps={message.text.split("\n").map((text) => ({ text, done: true }))} />
          ) : (
            <div key={i} className={`message ${message.role}`}>
              {message.text}
            </div>
          ),
        )}
        {busy && activity?.length > 0 && <Steps steps={activity} />}
        {busy && !activity?.length && (
          <div className="message assistant working">
            <span className="dots" />
            {status}
          </div>
        )}
        {story && !story.streaming && !busy && !project && onFilm && <StoryReady story={story} onFilm={onFilm} />}
        <div ref={chatEnd} />
      </div>
      {!project && !busy && (
        <div className="options">
          <div className="segment" role="group" aria-label="Format">
            {FORMATS.map((item) => (
              <button key={item.id} type="button" title={item.hint} className={format === item.id ? "on" : ""} onClick={() => setFormat(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="segment" role="group" aria-label="Captions">
            {CAPTIONS.map((item) => (
              <button key={item.id} type="button" title={item.hint} className={captions === item.id ? "on" : ""} onClick={() => setCaptions(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
      >
        <textarea
          rows={2}
          value={input}
          placeholder={project ? "Say what to change…" : story ? "Say what to change in the story…" : "Describe the video you want…"}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send(input);
            }
          }}
        />
        <button type="submit" className="primary" disabled={busy || !input.trim() || (!project && setup && !setup.ready)}>
          {project || story ? "Change" : "Create"}
        </button>
      </form>
    </aside>
  );
}
