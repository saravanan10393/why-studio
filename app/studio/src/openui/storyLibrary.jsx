// What draws the storyboard. The model writes the story in OpenUI Lang; OpenUI's renderer
// calls these as the text arrives, so the story fills in while it is being thought of.
// Once it is whole, every part can be changed in place: text by clicking it, a scene's
// kind, order and presence with its buttons.
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { createContext, useContext, useState } from "react";
import { BEAT_KINDS, buildStoryLibrary, storySource } from "../story.js";

const KINDS = { photo: "Photograph", "3d": "3D scene", diagram: "Diagram", number: "Number", type: "Big type" };

/**
 * What the storyboard may do, from Storyboard.jsx: `{ editable, onChange(source),
 * onAsk(words) }`. `onChange` takes the whole story in OpenUI Lang; `onAsk` has the model
 * change it.
 */
export const StoryEditing = createContext({ editable: false });
/** What a scene needs to change the story it is in: `{ index, count, edit(change) }`. */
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

function Story({ props, renderNode }) {
  const { editable, onChange } = useContext(StoryEditing);
  const beats = props.beats ?? [];
  // The story as plain data, to write it again with one thing changed.
  const whole = () => ({ ...props, beats: beats.map((beat) => ({ ...(beat?.props ?? {}) })) });
  const save = (change) => {
    const next = whole();
    change(next);
    onChange?.(storySource(next));
  };
  const facts = [
    ["Hook", "hook"],
    ["Idea", "idea"],
    ["Motif", "motif"],
    ["Reveal", "reveal"],
  ].filter(([, key]) => props[key]);
  return (
    <article className="story">
      {props.title ? <Editable className="story-title" label="the title" value={props.title} onSave={(title) => save((story) => (story.title = title))} /> : <p className="story-title">Finding the story…</p>}
      {facts.length > 0 && (
        <dl className="story-facts">
          {facts.map(([label, key]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                <Editable className="story-fact" label={`the ${label.toLowerCase()}`} value={props[key]} onSave={(text) => save((story) => (story[key] = text))} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      {beats.length > 0 && (
        <ol className="beats">
          {beats.map((beat, index) => (
            <BeatPlace.Provider key={index} value={{ index, count: beats.length, edit: (change) => save((story) => change(story.beats, index)) }}>
              {renderNode(beat)}
            </BeatPlace.Provider>
          ))}
        </ol>
      )}
      {editable && beats.length > 0 && (
        <button type="button" className="ghost beat-add" onClick={() => save((story) => story.beats.push({ kind: "diagram", seen: "What is on screen in this scene.", narration: "What the voice says." }))}>
          + Add a scene
        </button>
      )}
      {props.lastImage && (
        <div className="story-last">
          <span>Last image</span>
          <Editable className="story-fact" label="the last image" value={props.lastImage} onSave={(text) => save((story) => (story.lastImage = text))} />
        </div>
      )}
    </article>
  );
}

function Beat({ props }) {
  const { editable, onAsk } = useContext(StoryEditing);
  const place = useContext(BeatPlace);
  const can = editable && place;
  const set = (key) => (value) => place.edit((beats, index) => (beats[index][key] = value));
  const move = (by) => place.edit((beats, index) => beats.splice(index + by, 0, ...beats.splice(index, 1)));
  return (
    <li className="beat">
      <div className="beat-top">
        {can ? (
          <select className={`beat-kind kind-${props.kind}`} aria-label="How this scene is shown" value={props.kind} onChange={(event) => set("kind")(event.target.value)}>
            {BEAT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {KINDS[kind]}
              </option>
            ))}
          </select>
        ) : (
          <span className={`beat-kind kind-${props.kind}`}>{KINDS[props.kind] ?? props.kind}</span>
        )}
        {can && (
          <span className="beat-tools">
            <button type="button" title="Have this scene rewritten more simply" onClick={() => onAsk(`Rewrite scene ${place.index + 1} so it is simpler and clearer. Keep the other scenes as they are.`)}>
              Simpler
            </button>
            <button type="button" title="Have this scene rewritten to surprise" onClick={() => onAsk(`Rewrite scene ${place.index + 1} so what is on screen is more surprising and vivid. Keep the other scenes as they are.`)}>
              More vivid
            </button>
            <button type="button" title="Move this scene earlier" aria-label="Move earlier" disabled={place.index === 0} onClick={() => move(-1)}>
              ↑
            </button>
            <button type="button" title="Move this scene later" aria-label="Move later" disabled={place.index === place.count - 1} onClick={() => move(1)}>
              ↓
            </button>
            <button type="button" title="Remove this scene" aria-label="Remove" disabled={place.count < 2} onClick={() => place.edit((beats, index) => beats.splice(index, 1))}>
              ✕
            </button>
          </span>
        )}
      </div>
      <Editable className="beat-seen" label="what is on screen" value={props.seen ?? ""} onSave={can ? set("seen") : null} />
      {props.narration && <Editable className="beat-line" label="what the voice says" quoted value={props.narration} onSave={can ? set("narration") : null} />}
    </li>
  );
}

export const storyLibrary = buildStoryLibrary({ defineComponent, createLibrary }, { Story, Beat });
