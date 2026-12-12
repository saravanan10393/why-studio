// The story of a film, shown on the stage while it is written and until the film plays.
import { Renderer } from "@openuidev/react-lang";
import { useMemo } from "react";
import { StoryEditing, storyLibrary } from "../openui/storyLibrary.jsx";

/**
 * `story` is `{ text, streaming }`: the story in OpenUI Lang, and whether more is coming.
 * With `onChange(source)` and `onAsk(words)` and nothing else going on, the story can be
 * changed in place.
 */
export function Storyboard({ story, busy, onChange, onAsk }) {
  const editing = useMemo(() => ({ editable: Boolean(onChange) && !busy && !story.streaming, streaming: story.streaming, onChange, onAsk }), [onChange, onAsk, busy, story.streaming]);
  return (
    <div className="storyboard">
      <StoryEditing.Provider value={editing}>
        {story.text.trim() ? <Renderer response={story.text} library={storyLibrary} isStreaming={story.streaming} /> : <p className="story-wait">Thinking of five ways to tell this, and keeping the best one…</p>}
      </StoryEditing.Provider>
    </div>
  );
}
