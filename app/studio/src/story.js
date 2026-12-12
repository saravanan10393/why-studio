// The storyboard's component library, described once. The browser builds it with React
// components attached (openui/storyLibrary.jsx); the server builds it without, to tell
// the model what it may write (app/director/src/agents/story.mjs).
import { z } from "zod";

export const STORY_ROOT = "Story";
export const BEAT_KINDS = ["photo", "3d", "diagram", "number", "type"];

/** `defineComponent` and `createLibrary` come from the caller's OpenUI package. */
export function buildStoryLibrary({ defineComponent, createLibrary }, renderers = {}) {
  const define = (name, description, props) => defineComponent({ name, description, props, component: renderers[name] ?? null });

  const Beat = define(
    "Beat",
    "One scene of the film. kind is how it is shown. seen is what is on screen and how it moves, in one or two sentences. narration is the line the voice says.",
    z.object({ kind: z.enum(BEAT_KINDS), seen: z.string(), narration: z.string() }),
  );
  const Story = define(
    "Story",
    "The film's story, shown to its maker before the film is made. title is the film's title. hook is the first three seconds: what is seen and said. idea is the angle, in one sentence. motif is the image that returns, with the accent colour and mood. reveal is the moment the picture delivers the surprise. beats are the scenes in order. lastImage is the closing shot and line.",
    z.object({
      title: z.string(),
      hook: z.string(),
      idea: z.string(),
      motif: z.string(),
      reveal: z.string(),
      beats: z.array(Beat.ref),
      lastImage: z.string().optional(),
    }),
  );
  return createLibrary({ root: STORY_ROOT, components: [Story, Beat] });
}
