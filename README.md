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
| The video | `Video`, `Scene`, `Picture`, `Text`, `Path`, `Shader`, `Animate`, `KenBurns`, `Transition`, `Audio` and about 50 more | [`openui-fframes`](https://github.com/saravanan10393/openui-renderer-rs): OpenUI elements to fframes scenes, in Rust |
| The control panel | `Studio`, `Group`, `Slider`, `Color`, `Choice`, `Toggle`, `TextInput`, `Suggestion` | `@openuidev/react-lang` in the browser |

Everything about the video's OpenUI Lang runs in Rust, through `openui-fframes openui`
(`prompt`, `parse`, `stream`, `merge`): the system prompt, the streaming parse while the
model writes, evaluation of `$variables`, and merging an edit. The director has no
JavaScript OpenUI parser. Only the control panel, which is a web page, uses OpenUI's
JavaScript packages.

The two programs share state: the video declares `$titleSize = 132`, the panel contains
`Slider("Size", $titleSize, 80, 200, 4, "px")`.

## Repository layout

```
app/
  director/             Node backend.
    server.mjs, make.mjs    Entry points: the studio's HTTP server and the command line.
    src/prompts/            What each agent is told, and the worked examples it is shown.
    src/agents/             Story, writer, editor, reviewer, control-panel writers.
    src/media/              Pictures, narration, fonts, music, Lottie.
    src/render.mjs, film.mjs  Running the renderer; making a film end to end.
  studio/               React web app.
    src/components/         Chat, stage, storyboard, timeline, inspector.
    src/hooks/              Project state, making a video, tweak queue, live preview.
    src/openui/             The OpenUI component libraries the page draws: control panels
                            and the storyboard.
assets/                 Your own files a script can name (see assets/README.md).
docs/                   What each group of components does, and how the studio works.
```

`scripts/` (films and their media) and `out/` (rendered videos) are made when the app runs.

The renderer is a separate repository, [openui-renderer-rs](https://github.com/saravanan10393/openui-renderer-rs): OpenUI
Lang in Rust (parser, streaming parser, evaluator, prompt generator, merge), the video
components drawn with fframes, and the `openui-fframes` binary this app runs.

## Run it

Needs macOS (narration uses `say`; the renderer uses Metal), Rust, Node 22+, ffmpeg, the
`claude` CLI (or `ANTHROPIC_API_KEY`) to write scripts and the `codex` CLI to make pictures.

```sh
# The renderer, checked out next to this repository
git clone https://github.com/saravanan10393/openui-renderer-rs ../openui-renderer-rs
cargo build --release --manifest-path ../openui-renderer-rs/Cargo.toml

npm --prefix app/director install
npm --prefix app/studio install && npm --prefix app/studio run build
node app/director/server.mjs          # http://localhost:5190
```

The app looks for the binary at `../openui-renderer-rs/target/release/openui-fframes`; set
`OPENUI_FFRAMES_BIN` if it is somewhere else.

From the command line:

```sh
node app/director/make.mjs "How do birds fly?"                  # write and render a video
node app/director/make.mjs --from scripts/how-do-birds-fly.openui   # render a script as it is
npm --prefix app/director test
```

More: [docs/features.md](docs/features.md).

## Not covered yet

Subtitle files from disk, the mixer's master limiter settings, loudness analysis, and narration voices other than the system voice.
