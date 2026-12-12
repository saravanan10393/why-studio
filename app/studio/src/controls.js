// The control panel's component library, described once. The browser builds it with React
// components attached (openui/library.jsx); the server builds it without, to tell the model what
// it may write (app/director/src/agents/controls.mjs).
import { reactive } from "@openuidev/lang-core/runtime";
import { z } from "zod";

export const ROOT = "Studio";

/**
 * `defineComponent` and `createLibrary` come from the caller's OpenUI package; `renderers`
 * maps a component name to what draws it (nothing on the server).
 */
export function buildLibrary({ defineComponent, createLibrary }, renderers = {}) {
  const define = (name, description, props) => defineComponent({ name, description, props, component: renderers[name] ?? null });

  const Slider = define(
    "Slider",
    "A number the user drags. Pick min, max and step that suit the variable; unit is shown after the value (px, s, x, %).",
    z.object({
      label: z.string(),
      value: reactive(z.number()),
      min: z.number(),
      max: z.number(),
      step: z.number().optional(),
      unit: z.string().optional(),
    }),
  );
  const Color = define(
    "Color",
    "A colour. swatches are 4 to 6 colours that suit this video, as #rrggbb; the current value should be one of them.",
    z.object({ label: z.string(), value: reactive(z.string()), swatches: z.array(z.string()).optional() }),
  );
  const Choice = define(
    "Choice",
    "One of a few named options, for a variable that takes a fixed set of strings (a font, a transition kind, an easing).",
    z.object({ label: z.string(), value: reactive(z.string()), options: z.array(z.string()) }),
  );
  const Toggle = define("Toggle", "On or off, for a true/false variable.", z.object({ label: z.string(), value: reactive(z.boolean()) }));
  const TextInput = define(
    "TextInput",
    "Editable words: a title, a label, a line of narration. multiline for a sentence or more.",
    z.object({ label: z.string(), value: reactive(z.string()), multiline: z.boolean().optional() }),
  );
  const Group = define(
    "Group",
    "A titled set of related controls, such as Title, Colour, Camera, Pacing or Narration.",
    z.object({
      title: z.string(),
      controls: z.array(z.union([Slider.ref, Color.ref, Choice.ref, Toggle.ref, TextInput.ref])),
    }),
  );
  const Suggestion = define(
    "Suggestion",
    "A button for a change that needs the video rewritten, not just a variable changed. label is 2 to 5 words; instruction is the full request sent when tapped.",
    z.object({ label: z.string(), instruction: z.string() }),
  );
  const Studio = define(
    "Studio",
    "The whole panel shown beside the video. summary is one sentence saying what was made or what just changed. groups hold the controls. suggestions are 3 or 4 next steps the user can tap.",
    z.object({ summary: z.string(), groups: z.array(Group.ref), suggestions: z.array(Suggestion.ref).optional() }),
  );

  return createLibrary({ root: ROOT, components: [Studio, Group, Slider, Color, Choice, Toggle, TextInput, Suggestion] });
}
