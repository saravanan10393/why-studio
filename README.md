# Why Studio

Make and edit videos by chatting. The video is an OpenUI Lang program, and so are the
controls you tweak it with.

- **Create.** Say what you want. The model writes the film in OpenUI Lang, scene by
  scene. Each scene gets its pictures and narration and plays as soon as it is written,
  while later scenes are still streaming.
- **Edit.** Say what to change. The model returns only the statements that change, and
  they are merged into the program.
- **Tweak.** The model also writes a control panel for *this* video (sliders, colour
  swatches, font choices, text boxes, next-step buttons), again in OpenUI Lang. The panel
  is bound to the video's own `$variables`, so dragging a slider shows the new frame in a
  fraction of a second, with no model call.

A film mixes four kinds of scene: generated photographs with a camera move, diagrams that
draw themselves, numbers that count up, and big type over gradients or GLSL shaders. It
has spoken narration, background music made to its exact length (`Music("calm" | "wonder"
| "upbeat" | "dramatic")`, synthesised locally), subtitles or kinetic captions, and comes
in landscape (1920x1080), portrait (1080x1920) or square (1080x1080).

Videos are rendered natively in Rust with [fframes](https://fframes.studio), not in a
browser.

## How OpenUI is used

| Where | Library | Renderer |
| --- | --- | --- |
| The video | `Video`, `Scene`, `Picture`, `Text`, `Path`, `Shader`, `Animate`, `KenBurns`, `Transition`, `Audio` and about 50 more | `components/` (`openui-fframes`): OpenUI elements to fframes scenes, in Rust |
| The control panel | `Studio`, `Group`, `Slider`, `Color`, `Choice`, `Toggle`, `TextInput`, `Suggestion` | `@openuidev/react-lang` in the browser |

Everything about the video's OpenUI Lang runs in Rust, through `why-videos openui`
(`prompt`, `parse`, `stream`, `merge`): the system prompt, the streaming parse while the
model writes, evaluation of `$variables`, and merging an edit. The director has no
JavaScript OpenUI parser. Only the control panel, which is a web page, uses OpenUI's
JavaScript packages.

The two programs share state: the video declares `$titleSize = 132`, the panel contains
`Slider("Size", $titleSize, 80, 200, 4, "px")`.

## Repository layout

```
components/             Rust crate `openui-fframes`: the video component library.
  src/script.rs           The components as an OpenUI library (what the model is told).
  src/canvas/             Scenes, layers, effects, text, sound, captions, drawn with fframes.
  src/three/              3D scenes: objects, materials, models, particles, copies.
  src/effects.rs, gpu.rs  Picture and glass shaders (SkSL); custom GPU layers (WGSL).
renderer/               Rust binary `why-videos`: render, frame, timeline, live preview,
                        and `why-videos openui` (prompt, parse, stream, merge).
app/
  director/             Node backend.
    server.mjs, make.mjs    Entry points: the studio's HTTP server and the command line.
    src/prompts/            What each agent is told.
    src/agents/             Writer, editor, reviewer, control-panel writers.
    src/media/              Pictures, narration, fonts, music, Lottie.
    src/render.mjs, film.mjs  Running the renderer; making a film end to end.
  studio/               React web app.
    src/components/         Chat, stage, timeline, inspector.
    src/hooks/              Project state, making a video, tweak queue, live preview.
    src/openui/             The control panel's OpenUI component library.
examples/               Films written by hand: the model's worked examples and layer tests.
assets/                 Your own files a script can name (see assets/README.md).
docs/                   What each group of components does, and how the studio works.
```

`scripts/` (films and their media) and `out/` (rendered videos) are made when the app runs.

OpenUI Lang itself (parser, streaming parser, evaluator, prompt generator, merge) is a
separate crate, [openui-lang-rs](https://github.com/saravanan10393/openui-lang-rs), checked
against `@openuidev/lang-core` 1.3.0.

## Run it

Needs macOS (narration uses `say`; the renderer uses Metal), Rust, Node 22+, ffmpeg, the
`claude` CLI (or `ANTHROPIC_API_KEY`) to write scripts and the `codex` CLI to make pictures.

```sh
cargo build --release
npm --prefix app/director install
npm --prefix app/studio install && npm --prefix app/studio run build
node app/director/server.mjs          # http://localhost:5190
```

From the command line:

```sh
node app/director/make.mjs "How do birds fly?"                  # write and render a video
node app/director/make.mjs --from examples/example-3d.openui    # render a script as it is
./target/release/why-videos frame 3s -o frames --script scripts/example-3d.json
cargo test -p openui-fframes --release
```

To work on `openui-lang` at the same time, check it out next to this repository and add
`.cargo/config.toml` (ignored by git):

```toml
[patch."https://github.com/saravanan10393/openui-lang-rs"]
openui-lang = { path = "../openui-lang-rs" }
```

More: [docs/features.md](docs/features.md).

## Not covered yet

Subtitle files from disk, the mixer's master limiter settings, loudness analysis, and narration voices other than the system voice.
