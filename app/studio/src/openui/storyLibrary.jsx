// What draws the storyboard. The model writes the story in OpenUI Lang; OpenUI's renderer
// calls these as the text arrives, so the story fills in while it is being thought of.
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { buildStoryLibrary } from "../story.js";

const KINDS = { photo: "Photograph", "3d": "3D scene", diagram: "Diagram", number: "Number", type: "Big type" };

function Story({ props, renderNode }) {
  const facts = [
    ["Hook", props.hook],
    ["Idea", props.idea],
    ["Motif", props.motif],
    ["Reveal", props.reveal],
  ].filter(([, text]) => text);
  return (
    <article className="story">
      <h2>{props.title || "Finding the story…"}</h2>
      {facts.length > 0 && (
        <dl className="story-facts">
          {facts.map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {props.beats?.length > 0 && <ol className="beats">{renderNode(props.beats)}</ol>}
      {props.lastImage && (
        <p className="story-last">
          <span>Last image</span>
          {props.lastImage}
        </p>
      )}
    </article>
  );
}

function Beat({ props }) {
  return (
    <li className="beat">
      <span className={`beat-kind kind-${props.kind}`}>{KINDS[props.kind] ?? props.kind}</span>
      <p className="beat-seen">{props.seen}</p>
      {props.narration && <p className="beat-line">“{props.narration}”</p>}
    </li>
  );
}

export const storyLibrary = buildStoryLibrary({ defineComponent, createLibrary }, { Story, Beat });
