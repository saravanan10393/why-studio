// What draws the storyboard. The model writes the story in OpenUI Lang; OpenUI's renderer
// calls these as the text arrives, so the story fills in while it is being thought of.
// It is laid out like a storyboard tool: one scene in a large frame, its details beside
// it, and the whole film as a strip underneath whose blocks are as wide as the scenes are
// long. The story can be played through like an animatic, and once it is whole every
// part can be changed in place.
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { createContext, useContext, useEffect, useState } from "react";
import { BEAT_KINDS, buildStoryLibrary, storySource } from "../story.js";

const KINDS = { photo: "Photograph", "3d": "3D scene", diagram: "Diagram", number: "Number", type: "Big type" };

/**
 * What the storyboard may do, from Storyboard.jsx: `{ editable, onChange(source),
 * onAsk(words) }`. `onChange` takes the whole story in OpenUI Lang; `onAsk` has the model
 * change it.
 */
export const StoryEditing = createContext({ editable: false });
/** Where a scene is in the strip: `{ index, selected, seconds, select() }`. */
const BeatPlace = createContext(null);

/** Text that turns into a box to type in when clicked; saved on leaving it or Enter. */
function Editable({ value, onSave, className, label, quoted = false }) {
  const { editable } = useContext(StoryEditing);
  const [draft, setDraft] = useState(null);
  const shown = quoted ? `“${value}”` : value;
  if (!editable || !onSave) return <p className={className}>{shown}</p>;
  if (draft === null) {
    return (
      <p className={`${className} editable`} role="button" tabIndex={0} title={`Change ${label}`} onClick={() => setDraft(value)} onKeyDown={(event) => event.key === "Enter" && setDraft(value)}>
        {shown}
      </p>
    );
  }
  const done = () => {
    const words = draft.trim();
    setDraft(null);
    if (words && words !== value) onSave(words);
  };
  return (
    <textarea
      className={`${className} editing`}
      aria-label={label}
      autoFocus
      rows={Math.max(2, Math.ceil(draft.length / 70))}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={done}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          done();
        }
        if (event.key === "Escape") setDraft(null);
      }}
    />
  );
}

/** How long a line takes to say, in seconds: a calm narrator's pace, plus a breath. */
const seconds = (narration) => Math.max(3, Math.round(String(narration ?? "").trim().split(/\s+/).filter(Boolean).length / 2.4 + 1));
const clock = (total) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;

/** A small moving picture of how a scene is shown, drawn in CSS. */
function Emblem({ kind }) {
  return (
    <span className={`emblem emblem-${kind}`} aria-hidden="true">
      {kind === "3d" && (
        // A cube with six real faces, turning in 3D.
        <span className="cube">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      {kind === "number" && "123"}
      {kind === "type" && "Aa"}
      {kind === "diagram" && (
        <svg viewBox="0 0 80 40">
          <path d="M4 32 C 20 32, 22 8, 40 8 S 60 30, 76 12" />
          <circle cx="76" cy="12" r="3" />
        </svg>
      )}
    </span>
  );
}

const NOTES = [
  ["Hook", "hook", "The first three seconds"],
  ["Idea", "idea", "The angle"],
  ["Motif", "motif", "The image that returns"],
  ["Reveal", "reveal", "The moment it clicks"],
  ["Last image", "lastImage", "What stays on screen"],
];

function Story({ props, renderNode }) {
  const { editable, streaming, onChange, onAsk } = useContext(StoryEditing);
  const beats = props.beats ?? [];
  // The scene in the frame: the one picked, else the newest while the story is written.
  const [picked, setPicked] = useState(null);
  const [playing, setPlaying] = useState(false);
  const at = Math.min(picked ?? (streaming ? beats.length - 1 : 0), beats.length - 1);
  const beat = beats[at]?.props;
  const lengths = beats.map((item) => seconds(item?.props?.narration));
  const total = lengths.reduce((sum, value) => sum + value, 0);

  // Left and right step through the scenes, unless something is being typed.
  useEffect(() => {
    const onKey = (event) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || !beats.length) return;
      if (event.key === "ArrowRight") setPicked(Math.min(at + 1, beats.length - 1));
      if (event.key === "ArrowLeft") setPicked(Math.max(at - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, beats.length]);

  // The story as plain data, to write it again with one thing changed.
  const whole = () => ({ ...props, beats: beats.map((item) => ({ ...(item?.props ?? {}) })) });
  const save = (change) => {
    const next = whole();
    change(next);
    onChange?.(storySource(next));
  };
  const setBeat = (key) => (value) => save((story) => (story.beats[at][key] = value));
  const move = (by) => {
    save((story) => story.beats.splice(at + by, 0, ...story.beats.splice(at, 1)));
    setPicked(at + by);
  };
  const play = () => {
    if (!playing && at === beats.length - 1) setPicked(0);
    setPlaying(!playing);
  };
  // While playing, each scene stays for its length, then the next one; the last one stops.
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => (at < beats.length - 1 ? setPicked(at + 1) : setPlaying(false)), lengths[at] * 1000);
    return () => clearTimeout(timer);
  }, [playing, at, beats.length, lengths[at]]);
  const notes = NOTES.filter(([, key]) => props[key]);

  return (
    <article className="story">
      <header className="story-head">
        <div>
          {props.title ? <Editable className="story-title" label="the title" value={props.title} onSave={(title) => save((story) => (story.title = title))} /> : <p className="story-title">Finding the story…</p>}
          <p className="story-meta">{beats.length > 0 ? `${beats.length} ${beats.length === 1 ? "scene" : "scenes"} · about ${clock(total)}` : "The story appears here as it is written"}</p>
        </div>
        {beats.length > 1 && !streaming && (
          <button type="button" className="ghost story-play" onClick={play}>
            {playing ? "❚❚ Pause" : "▶ Play the story"}
          </button>
        )}
      </header>

      <div className="story-main">
        <div className="frame-wrap">
          {beat ? (
            <section className={`frame kind-${beat.kind}`} key={at} aria-label={`Scene ${at + 1}`}>
              <span className="frame-tag">
                Scene {at + 1} of {beats.length} · {KINDS[beat.kind] ?? beat.kind} · about {lengths[at]} s
              </span>
              <div className="frame-picture">
                <Emblem kind={beat.kind} />
                <Editable className="frame-seen" label="what is on screen" value={beat.seen ?? ""} onSave={setBeat("seen")} />
              </div>
              {beat.narration && <Editable className="frame-voice" label="what the voice says" value={beat.narration} onSave={setBeat("narration")} />}
              {playing && <span className="frame-progress" style={{ animationDuration: `${lengths[at]}s` }} />}
              <button type="button" className="frame-step back" aria-label="Scene before" disabled={at === 0} onClick={() => setPicked(at - 1)}>
                ‹
              </button>
              <button type="button" className="frame-step" aria-label="Scene after" disabled={at === beats.length - 1} onClick={() => setPicked(at + 1)}>
                ›
              </button>
            </section>
          ) : (
            <section className="frame frame-empty">
              <p className="frame-seen">{props.hook || "Thinking of five ways to tell this, and keeping the best one…"}</p>
            </section>
          )}
        </div>

        <aside className="story-side">
          {beat && (
            <section className={`story-panel kind-${beat.kind}`}>
              <h3>Scene {at + 1}</h3>
              <label className="side-label">Shown as</label>
              <div className="kind-choice" role="group" aria-label="How this scene is shown">
                {BEAT_KINDS.map((kind) => (
                  <button key={kind} type="button" className={`kind-${kind} ${beat.kind === kind ? "on" : ""}`} disabled={!editable} onClick={() => setBeat("kind")(kind)}>
                    {KINDS[kind]}
                  </button>
                ))}
              </div>
              {editable && (
                <>
                  <label className="side-label">Have it rewritten</label>
                  <div className="side-row">
                    <button type="button" className="ghost" onClick={() => onAsk(`Rewrite scene ${at + 1} so it is simpler and clearer. Keep the other scenes as they are.`)}>
                      Simpler
                    </button>
                    <button type="button" className="ghost" onClick={() => onAsk(`Rewrite scene ${at + 1} so what is on screen is more surprising and vivid. Keep the other scenes as they are.`)}>
                      More vivid
                    </button>
                    <button type="button" className="ghost" onClick={() => onAsk(`Make scene ${at + 1} shorter: fewer words for the voice. Keep the other scenes as they are.`)}>
                      Shorter
                    </button>
                  </div>
                  <label className="side-label">Place</label>
                  <div className="side-row">
                    <button type="button" className="ghost" disabled={at === 0} onClick={() => move(-1)}>
                      ← Earlier
                    </button>
                    <button type="button" className="ghost" disabled={at === beats.length - 1} onClick={() => move(1)}>
                      Later →
                    </button>
                    <button
                      type="button"
                      className="ghost danger"
                      disabled={beats.length < 2}
                      onClick={() => {
                        save((story) => story.beats.splice(at, 1));
                        setPicked(Math.max(0, at - 1));
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
          <section className="story-panel story-notes">
            <h3>The story</h3>
            {notes.length === 0 && <p className="side-text">The hook, the idea and the reveal appear here.</p>}
            {notes.map(([label, key, hint]) => (
              <div key={key}>
                <label className="side-label">
                  {label} <small>{hint}</small>
                </label>
                <Editable className="side-text" label={`the ${label.toLowerCase()}`} value={props[key]} onSave={(text) => save((story) => (story[key] = text))} />
              </div>
            ))}
          </section>
        </aside>
      </div>

      {beats.length > 0 && (
        // The film at a glance: one block per scene, as wide as the scene is long.
        <ol className="strip" aria-label="The scenes, in order">
          {beats.map((item, index) => (
            <BeatPlace.Provider
              key={index}
              value={{
                index,
                selected: index === at,
                seconds: lengths[index],
                select: () => setPicked(index),
              }}
            >
              {renderNode(item)}
            </BeatPlace.Provider>
          ))}
          {editable && (
            <li className="strip-add">
              <button
                type="button"
                title="Add a scene at the end"
                onClick={() => {
                  save((story) => story.beats.push({ kind: "diagram", seen: "What is on screen in this scene.", narration: "What the voice says." }));
                  setPicked(beats.length);
                }}
              >
                +
              </button>
            </li>
          )}
        </ol>
      )}
    </article>
  );
}

/** One scene, as its block in the strip; the frame above shows the one that is selected. */
function Beat({ props }) {
  const place = useContext(BeatPlace);
  if (!place) return null;
  return (
    <li className={`strip-part kind-${props.kind} ${place.selected ? "on" : ""}`} style={{ flexGrow: place.seconds }}>
      <button type="button" onClick={place.select} aria-current={place.selected} title={`Scene ${place.index + 1}: ${KINDS[props.kind] ?? props.kind}, about ${place.seconds} s`}>
        <b>{place.index + 1}</b>
        <span>{props.narration || props.seen}</span>
      </button>
    </li>
  );
}

export const storyLibrary = buildStoryLibrary({ defineComponent, createLibrary }, { Story, Beat });
