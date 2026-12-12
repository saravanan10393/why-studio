# Why Studio

Make and edit videos by chatting. The video is an OpenUI Lang program, and so are the
controls you tweak it with.

- **Story first.** Say what you want. Within seconds the film's story streams onto the
  stage as a storyboard, written in OpenUI Lang: one scene in a large frame, the whole
  film as a strip underneath, and a Play button that steps through it like an animatic.
  Click any text to change it, pick how a scene is shown, reorder, remove or add scenes,
  or tap "Simpler" / "More vivid" / "Shorter" to have one scene rewritten.
- **Create.** Press "Make the video". The film is written in OpenUI Lang, all scenes at
  once: the Script tab shows the program streaming in, every scene has a place in the
  strip from the first second with its progress (written, pictures and voice, rendered),
  and each scene plays in the player the moment it is rendered. The chat lists what the
  agents are doing, step by step.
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
| The storyboard | `Story`, `Beat` | `@openuidev/react-lang` in the browser, editable in place |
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

Needs a Mac (the renderer uses Metal), Rust and Node 22+. ffmpeg is installed by the setup
check in step 4 if it is missing (with Homebrew).

**1. Build the renderer**, checked out next to this repository:

```sh
git clone https://github.com/saravanan10393/openui-renderer-rs ../openui-renderer-rs
cargo build --release --manifest-path ../openui-renderer-rs/Cargo.toml
```

**2. Install the app:**

```sh
npm --prefix app/director install
npm --prefix app/studio install && npm --prefix app/studio run build
```

**3. Give it something to write and draw with.** Either of these works:

- **The CLIs you already use.** If the `claude` CLI and the `codex` CLI are installed and
  signed in, the app writes with the first and makes pictures with the second. Nothing to
  configure.
- **An OpenRouter key.** Create a file named `.env` in this folder with one line:

  ```
  OPENROUTER_API_KEY=your-key-from-https://openrouter.ai/keys
  ```

  That one key covers writing and pictures. `.env` is ignored by git.

**4. Check, then start:**

```sh
npm --prefix app/director run setup     # installs ffmpeg if missing; says how to fix the rest
node app/director/server.mjs            # http://localhost:5190
```

If something is missing, the studio's first screen says the same as the check.

### Settings

| Setting | What it does |
| --- | --- |
| `OPENROUTER_API_KEY` | Use [OpenRouter](https://openrouter.ai) for writing and pictures. Takes precedence over the CLIs. |
| `WHY_VIDEOS_MODEL` | The writing model on OpenRouter (default `anthropic/claude-opus-5.5`). |
| `WHY_VIDEOS_IMAGE_MODEL` | The picture model on OpenRouter (default `openai/gpt-image-2.5-flare`). |
| `WHY_VIDEOS_TTS_MODEL`, `WHY_VIDEOS_VOICE` | A voice model and voice on OpenRouter for narration. Without them the voice is the Mac's own. |
| `ANTHROPIC_API_KEY` | Without an OpenRouter key: write with the Claude API instead of the CLI. |
| `OPENUI_FFRAMES_BIN` | Where the renderer's binary is, if not in `../openui-renderer-rs`. |

From the command line:

```sh
node app/director/make.mjs "How do birds fly?"                  # write and render a video
node app/director/make.mjs --from scripts/how-do-birds-fly.openui   # render a script as it is
npm --prefix app/director test
```

More: [docs/features.md](docs/features.md).

## Not covered yet

Subtitle files from disk, the mixer's master limiter settings, loudness analysis, and narration voices other than the system voice.
