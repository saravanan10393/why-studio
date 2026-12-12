# Features

What the components and the studio do, group by group.

## Motion, sound and captions

- **Picture effects** — `Ripple`, `Fog`, `LightRays`, `HeatHaze`, `Glitch` go in a `Picture`'s
  or `Image`'s effect list and redraw it every frame through a built-in SkSL shader
  (`crates/openui-fframes/src/effects.rs` in the renderer), so a still photograph moves.
- **Shader** — `Shader(code, fx?, box?, uniforms?, image?, language?)`: your own values with
  `Uniform(name, value)`, a picture as `iChannel0`, Shadertoy GLSL or SkSL, and `iVoice` /
  `iMusic` for how loud the sound is.
- **Sound-reactive layers** — `Pulse(property, amount, source?)` moves any layer with the
  voice or music; `Spectrum(...)` draws bars from the sound's frequencies.
- **Captions** — sentences are timed exactly from the narration; words within a sentence
  are spread by their length. Modes: `subtitle`, `kinetic`, `karaoke`, `word`, `reveal`,
  `highlight`, `none`; the last four before `none` are drawn by fframes' captions component.
  Narration uses `say` on a Mac and `espeak-ng` elsewhere.
- **Audio** — narration goes through a highpass, a compressor and loudness normalisation
  (-16 LUFS) unless `voiceEffects` says otherwise. `Audio` and `Music` take `effects`
  (`Normalize`, `Highpass`, `Lowpass`, `LowShelf`, `HighShelf`, `Peak`, `Compress`, `Width`);
  `Audio` also takes `pan` and `rate`.
- **Skew** — `Skew(x, y?)` slants a layer.

## The review pass

After writing or rewriting a script, the model is shown two rendered frames of every scene
and corrects what only shows once drawn: text that overflows or overlaps, words over faces
or busy pictures, empty scenes, labels that miss. It answers in OpenUI's edit mode (only
the statements that change), which the Rust `merge` applies before the final render. It
adds about 20 to 30 seconds; set `WHY_VIDEOS_REVIEW=0` to skip it.

## Controls for every scene

Click a scene under the video and its own panel opens. The first time, the model reads
that scene and does two things in one reply: it rewrites the scene's statement so that
every value in it (words, positions, sizes, colours, fonts, timings, effect amounts,
picture prompt, narration, transition) is a `$sc_<scene>_<what>` variable holding its
current value, and it writes an OpenUI panel in the browser's control library bound to
those variables, one group per layer, plus suggestions for what the scene could gain. The
rewrite is accepted only if the script still evaluates to exactly the same scene (checked
with the Rust parser), so nothing changes until a control is moved. Panels are kept in
`scripts/<name>.scenes.json` and dropped when a later edit removes their variables.

## 3D, Lottie and GPU shaders

- **Scene3D** — `Scene3D(objects, camera?, fx?, box?, lights?, floor?, bloom?, …)` with
  `Object3D` (box, sphere, cylinder, cone, capsule, torus, ring, plane, gem, extruded text),
  `Material3D` (standard, metal, glow, glass, unlit), `Camera3D` (orbit, push in, depth of
  field) and `Light3D`. Drawn by fframes' 3D renderer, on the GPU where there is one
  (`crates/openui-fframes/src/three/`).
- **Lottie** — `Lottie(file, fx?, box?, start?, speed?, loop?)` plays a Lottie file from
  `assets/`, or one of three animations made by `app/director/src/media/lottie.mjs`: `confetti`, `check`,
  `rings`.
- **GpuShader** — `GpuShader(code, fx?, box?, params?)` runs a WGSL fragment shader with
  wgpu (`crates/openui-fframes/src/gpu.rs`). It opens its own device and copies the pixels
  into the frame, so it works with the Metal renderer; fframes' zero-copy shared-GPU path
  exists only on its Vulkan backend and is not used.
- **CaptionStyle**, **Duck**, and `Uniform(name, value, "int")` cover caption styling,
  ducking depth and timing, and integer shader uniforms.

## Fonts

Any family on Google Fonts can be named in a `font` argument (text, counters, captions).
The director asks Google Fonts for the family and weight the first time a video uses it
(`app/director/src/media/fonts.mjs`), keeps the file in `assets/generated/fonts`, and copies it into the
video's media folder, where the renderer loads it. A family Google does not have is taken
to be a system font. Only the family name and weight are sent. `WHY_VIDEOS_FONTS=0` turns
this off.

## More in 3D, glass, fitted text and clips

- `Material3D(…, texture)` wraps a `Picture`, `Image`, `VideoClip` or any drawn layer or
  `Group` round an object: a planet with its map, a card, a screen that plays.
- `Model3D(file)` loads a `.glb` from `assets/`, sized to fit, and loops its animation.
- `Particles3D` (drift, rise, fall, orbit, burst), `Repeat3D` (line, grid, wall, stack,
  ring, scatter, with `stagger` to count copies in) and `Move3D` keyframes on an object.
- `Scene3D(…, motionBlur, environment, environmentIntensity)`: motion blur, and a panorama
  from `assets/` (`.hdr`, `.jpg`, `.png`) to light and reflect in place of the studio.
- `Glass` and `Lens` redraw what is beneath them (frosted panel, magnifier). A `Shader` in
  `sksl` can do the same by declaring `uniform shader uBackdrop;`. While a scene fades,
  zooms or blurs in they wait until it has arrived, because a scene in transition is
  drawn apart from what is under it.
- `Text(…, maxHeight, fit)`: with `maxWidth` and `maxHeight` the size comes down until the
  lines fit; `fit` `shrink` keeps one line, `ellipsis` cuts it short.
- `VideoClip(…, reverse)`; picture effects work on clips; a clip can feed a `Shader`.

`examples/layers-test-3d.openui` in the renderer repository uses every one of these (it needs `assets/test-fox.glb`, the Fox
sample model from Khronos' glTF sample assets, and `assets/test-clip.mp4`, an ffmpeg test
pattern).

## The live preview

When a control moves, the studio first shows a still and then plays the scene with the new
values, in a loop, without rendering the video. `openui-fframes live --script x.json --from 3
--to 9` draws the frames with fframes' `Previewer` on the GPU at half size and writes them
to stdout in real time (each frame: its number and length as big-endian u32, then a JPEG);
the server passes the stream on at `/api/live` and the page paints it on a canvas. Sound
is the rendered film's own, kept in step, and is offered only while no scene has changed
length.
