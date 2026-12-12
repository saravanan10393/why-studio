// The fixed lists the page offers: starting ideas, formats, caption styles, and the names of a scene's states.

export const IDEAS = [
  "How do birds fly?",
  "Why is the ocean salty?",
  "A 30-second film about the first Moon landing",
  "How a volcano erupts, for curious adults",
  "The life of a honey bee",
  "Why do leaves change colour in autumn?",
];

export const FORMATS = [
  { id: "landscape", label: "16:9", hint: "Landscape, 1920x1080" },
  { id: "portrait", label: "9:16", hint: "Portrait, for phones" },
  { id: "square", label: "1:1", hint: "Square" },
];

export const CAPTIONS = [
  { id: "subtitle", label: "Subtitles", hint: "The sentence along the bottom" },
  { id: "kinetic", label: "Kinetic", hint: "Big words that pop in as they are spoken" },
  { id: "karaoke", label: "Karaoke", hint: "Each word fills with colour as it is said" },
  { id: "word", label: "One word", hint: "One big word at a time" },
];

export const SCENE_STATES = { writing: "Waiting to be written", media: "Pictures and voice", rendering: "Rendering", ready: "Ready · play", failed: "Failed" };
