// The first page: one box to ask in, ideas to start from, and the films made so far.
import { useEffect, useRef, useState } from "react";
import { loadChat } from "../lib/chatHistory.js";
import { CAPTIONS, FORMATS, IDEAS } from "../lib/constants.js";
import { clock } from "../lib/format.js";
import { Logo } from "./Logo.jsx";
import { Setup } from "./Setup.jsx";

/** One of `lines`, typed out and wiped, then the next: what the empty box suggests. */
function useTyped(lines, active) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!active) return;
    let line = 0;
    let length = 0;
    let wiping = false;
    let timer;
    const tick = () => {
      const whole = lines[line];
      length += wiping ? -2 : 1;
      setText(whole.slice(0, Math.max(0, length)));
      let wait = wiping ? 18 : 42;
      if (!wiping && length >= whole.length) {
        wiping = true;
        wait = 1800;
      } else if (wiping && length <= 0) {
        wiping = false;
        line = (line + 1) % lines.length;
        wait = 350;
      }
      timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, 600);
    return () => clearTimeout(timer);
  }, [lines, active]);
  return text;
}

/** A film made earlier: its first frame, and the film itself, silent, while pointed at. */
function Film({ film, onOpen }) {
  const player = useRef(null);
  const [over, setOver] = useState(false);
  const thumb = film.timeline?.scenes?.[0]?.thumb;
  return (
    <button
      type="button"
      className="film"
      onClick={() => onOpen(film, loadChat(film.name) ?? [{ role: "assistant", text: `Opened “${film.title}”. Say what to change, or use the controls.` }])}
      onMouseEnter={() => setOver(true)}
      onMouseLeave={() => setOver(false)}
    >
      <span className="film-picture">
        {thumb && <img src={thumb} alt="" loading="lazy" />}
        {over && film.video && <video ref={player} src={film.video} muted autoPlay loop playsInline />}
        {film.timeline && <i>{clock(film.timeline.seconds)}</i>}
      </span>
      <strong>{film.title}</strong>
      <small>
        {film.timeline?.scenes?.length ?? 0} scenes · OpenUI Lang, {film.source.split("\n").filter((line) => /^[$\w]+\s*=/.test(line)).length} statements
      </small>
    </button>
  );
}

export function Home({ projects, setup, onCheckSetup, format, setFormat, captions, setCaptions, input, setInput, send, onOpen }) {
  const typed = useTyped(IDEAS, !input);
  const blocked = setup && !setup.ready;
  return (
    <main className="home">
      <div className="aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <section className="hero">
        <p className="hero-tag">
          <Logo size={16} /> Written in OpenUI Lang · rendered natively in Rust
        </p>
        <h1>
          Ask why. <em>Watch the answer.</em>
        </h1>
        <p className="hero-sub">Type a question. A story streams in, then a narrated film is written and rendered scene by scene while you watch.</p>

        {blocked ? (
          <div className="ask ask-setup">
            <Setup setup={setup} onCheck={onCheckSetup} />
          </div>
        ) : (
          <form
            className="ask"
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
          >
            <textarea
              rows={2}
              autoFocus
              value={input}
              aria-label="What should the video explain?"
              placeholder={typed || " "}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send(input);
                }
              }}
            />
            <div className="ask-row">
              <div className="segment" role="group" aria-label="Format">
                {FORMATS.map((item) => (
                  <button key={item.id} type="button" title={item.hint} className={format === item.id ? "on" : ""} onClick={() => setFormat(item.id)}>
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="ask-captions">
                Captions
                <select value={captions} onChange={(event) => setCaptions(event.target.value)}>
                  {CAPTIONS.map((item) => (
                    <option key={item.id} value={item.id} title={item.hint}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <span className="grow" />
              <button type="submit" className="ask-go" disabled={!input.trim()} aria-label="Write the story">
                ↑
              </button>
            </div>
          </form>
        )}

        {!blocked && (
          <div className="hero-ideas">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" onClick={() => send(idea)}>
                {idea}
              </button>
            ))}
          </div>
        )}
      </section>

      <ol className="steps-row">
        <li>
          <b>1</b>
          <strong>A story, streamed</strong>
          <span>Hook, idea and every scene appear as a storyboard you can edit by clicking.</span>
        </li>
        <li>
          <b>2</b>
          <strong>A film, written as a program</strong>
          <span>The video is OpenUI Lang. Watch its statements arrive; each scene is drawn the moment its line is complete.</span>
        </li>
        <li>
          <b>3</b>
          <strong>Controls made for it</strong>
          <span>Sliders, colours and text written for this one film, bound to its variables, with a live preview.</span>
        </li>
      </ol>

      {projects.length > 0 && (
        <section className="films">
          <h2>Your films</h2>
          <div className="film-grid">
            {projects.slice(0, 12).map((film) => (
              <Film key={film.name} film={film} onOpen={onOpen} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
