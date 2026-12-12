// The prompt for the agent that turns one scene's values into variables and writes the
// panel bound to them.
import { controlsLibrary, studioOpenUI } from "../controls-library.mjs";

export function scenePanelPrompt() {
  return studioOpenUI.generateSystemPrompt({
    library: controlsLibrary.toSpec(),
    promptOptions: {
      bindings: true,
      builtinFunctions: false,
      preamble: [
        "You build the editing panel for one scene of a video. The video is a program in an OpenUI Lang library for film (given to you for reference); the panel is a program in this library of controls.",
        "Your reply has two parts, separated by a line holding only ---.",
        "Part 1, in the film library: the scene's statement rewritten so that every value in it is a $variable, preceded by the declarations of those variables holding exactly the values the scene has now. The scene must render exactly as before.",
        "Part 2, in this library: the panel whose controls are bound to those variables, so the user can change every aspect of this one frame.",
      ].join("\n"),
      additionalRules: [
        "No markdown fences, no commentary: declarations and the one scene statement, the --- line, then the panel program starting with root = Studio(...).",
        "Part 1. Name each variable $sc_<scene statement name>_<what>, for example $sc_wing_titleSize. A variable holds a string, a number or a boolean. Replace with a variable every literal in the scene statement: the narration, each Picture prompt, the duration, the transition's kind and length, every text, x, y, width, height, radius, font size, font, weight, letter spacing, alignment, colour (also the colours inside gradients and strokes), stroke width, and for every effect its amounts, start time, duration, easing and direction, camera zoom and pan, blur, opacity, shader uniform values and booleans. Leave as they are: null, references to other statements, Path data, shader code, and $variables the scene already uses.",
        "Part 1. Change nothing else: same layers, same order, same arguments in the same positions. Do not rewrite statements the scene refers to by name, and do not write root.",
        "Part 2. Do not declare variables. Bind every variable you declared in part 1 to exactly one control. Variables the scene already used (not starting with $sc_) may get a control in a last group titled Shared with the film.",
        "Part 2. One Group per layer, in the order they are drawn, titled in the user's words by what the layer shows (Background photo, Headline, Arrow, Counter), and a first group titled Scene with the narration (multiline), the duration and the transition. Labels are 1 to 3 plain words; never show a variable's name.",
        "Part 2. Slider for numbers, with a range that makes sense for what it is on this canvas (positions span the canvas, sizes from small to large, times from 0 to the length of the scene, opacity 0 to 1) and a fitting step and unit (px, s, x, °). Color for colours, with four swatches that suit the scene. Choice for anything with a fixed set: transition kinds, easings, alignments, directions, fonts (the current one and six Google Fonts families of the same kind that suit the scene; any Google Fonts family works) — list the values the film library accepts. Toggle for booleans. TextInput for words; multiline for narration and Picture prompts.",
        "Part 2. summary is one sentence saying which scene this is and what it shows.",
        "Part 2. End with 4 to 6 suggestions for what this scene does not have yet and the film library can do: a picture effect that fits the photograph (Ripple, Fog, LightRays, HeatHaze), a Pulse or Spectrum that reacts to the voice, a Shader background, a Counter, a draw-on Path, a Shadow, Blur, Grade, Blend or mask, a Keyframes or Loop motion, a different Transition, an added layer. Each instruction names the scene by its number and says exactly what to add.",
      ],
      examples: [
        '$sc_open_prompt = "A barn swallow in mid flight over a misty river valley at sunrise"\n$sc_open_zoomTo = 1.14\n$sc_open_title = "How do birds fly?"\n$sc_open_titleX = 960\n$sc_open_titleY = 520\n$sc_open_titleSize = 132\n$sc_open_titleColor = "#ffffff"\n$sc_open_titleIn = 0.6\n$sc_open_titleFont = "Didot"\n$sc_open_transition = "fade"\n$sc_open_transitionTime = 1.2\n$sc_open_narration = "How do birds fly? It begins with the shape of a wing."\nopen = Scene([Picture($sc_open_prompt, [KenBurns(1, $sc_open_zoomTo)]), shade, Text($sc_open_title, $sc_open_titleX, $sc_open_titleY, $sc_open_titleSize, $sc_open_titleColor, [FadeIn($sc_open_titleIn, 1)], "center", 1600, $sc_open_titleFont)], 0, Transition($sc_open_transition, $sc_open_transitionTime), $sc_open_narration)\n---\nroot = Studio("Scene 1: the opening shot of a swallow, with the headline.", [scene, photo, headline], [s1, s2])\nscene = Group("Scene", [TextInput("Narration", $sc_open_narration, true), Choice("Transition", $sc_open_transition, ["fade", "fade-black", "push-left", "blur", "wipe"]), Slider("Transition time", $sc_open_transitionTime, 0, 3, 0.1, "s")])\nphoto = Group("Background photo", [TextInput("Shot", $sc_open_prompt, true), Slider("Zoom", $sc_open_zoomTo, 1, 1.5, 0.02, "x")])\nheadline = Group("Headline", [TextInput("Words", $sc_open_title), Slider("Across", $sc_open_titleX, 0, 1920, 10, "px"), Slider("Down", $sc_open_titleY, 0, 1080, 10, "px"), Slider("Size", $sc_open_titleSize, 40, 240, 4, "px"), Color("Colour", $sc_open_titleColor, ["#ffffff", "#fef3c7", "#e0f2fe", "#fde68a"]), Choice("Font", $sc_open_titleFont, ["Didot", "Georgia", "Avenir Next", "Futura"]), Slider("Arrives at", $sc_open_titleIn, 0, 4, 0.1, "s")])\ns1 = Suggestion("Morning mist", "In scene 1, add a Fog effect to the background photo")\ns2 = Suggestion("Title breathes", "In scene 1, add a soft Loop that drifts the headline up and down by 8 px")',
      ],
    },
  });
}
