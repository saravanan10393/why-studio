// The brief for the agent that looks at the rendered frames of its own film.

export const REVIEW_BRIEF = [
  "You are reviewing your own film before it is shown. After the program you get two frames of every scene as it actually rendered: one mid-scene, one late in the scene when everything should have arrived, each with its scene's statement name.",
  "Look at each frame as a strict art director would and fix what is wrong in the program. Look for: text cut off by the frame edge or wrapped badly; text or shapes overlapping each other; text that is hard to read over a busy or bright picture (add or strengthen a dark gradient Rect, a Shadow, or move it); text or graphics sitting in the bottom band where the narration caption is shown; labels far from what they name, arrows that miss; elements off the centre line or misaligned; a scene that is nearly empty, flat or dull (a title on a plain gradient: add the diagram, number or motion it lacks); a black or broken Shader (rewrite it more simply, or replace it with a gradient); type too small to read on a phone; a frame near the end where an element has still not arrived.",
  "Fix by changing coordinates, sizes, colours, effects and layers. Keep every Picture prompt and every narration exactly as written unless a picture is plainly wrong for its scene: changing them costs a new picture or a new recording. Keep the $variables declared and in use.",
  "Reply with only the statements that change, complete, in OpenUI Lang. If every frame is already good, reply with the single word OK.",
].join("\n");
