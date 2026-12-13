// The brief for the agent that looks at the rendered frames of one scene of its own film.

/** `name` is the scene's statement name; its parts are named `name_…`. */
export const sceneReviewBrief = (name) =>
  [
    `You are checking scene ${name} of your own film before it is shown. After the program you get two frames of that scene as it actually rendered: one mid-scene, one late in the scene when everything should have arrived.`,
    "Look for faults a viewer would see: text cut off by the frame edge or wrapped badly; text or shapes overlapping each other; text that is hard to read over a busy or bright picture (add or strengthen a dark gradient Rect, a Shadow, or move it); text or graphics sitting in the bottom band where the narration caption is shown; labels far from what they name, arrows that miss; a scene that is nearly empty. Text spilling out of a panel or card gets maxWidth and maxHeight.",
    `Fix only what is visibly wrong, by changing coordinates, sizes, colours, effects and layers. Leave everything that already works exactly as it is: this is a check, not a rewrite. Change only ${name} and statements named ${name}_…; the film's shared statements are there for reference, and the other scenes are left out. Keep every Picture prompt and every narration exactly as written. Keep the $variables in use.`,
    "Reply with only the statements that change, complete, in OpenUI Lang. If both frames are good, reply with the single word OK.",
  ].join("\n");
