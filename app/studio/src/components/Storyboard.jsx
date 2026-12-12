// The story of a film, shown on the stage while it is written and until the film plays.
import { Renderer } from "@openuidev/react-lang";
import { storyLibrary } from "../openui/storyLibrary.jsx";

/** `story` is `{ text, streaming }`: the story in OpenUI Lang, and whether more is coming. */
export function Storyboard({ story }) {
  return (
    <div className="storyboard">
      {story.text.trim() ? <Renderer response={story.text} library={storyLibrary} isStreaming={story.streaming} /> : <p className="story-wait">Thinking of five ways to tell this, and keeping the best one…</p>}
    </div>
  );
}
