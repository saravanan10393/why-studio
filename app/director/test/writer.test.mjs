// The scene-by-scene writer with a stand-in for the model: a scene whose call fails, or
// ends without its Scene, is written again, and the film is lost only after three tries.
import assert from "node:assert/strict";
import { test } from "node:test";
import { generateScript } from "../src/agents/writer.mjs";

const STORY = `root = Story("Title", "Hook", "Idea", "Motif", "Reveal", [b1, b2])
b1 = Beat("type", "Big words.", "One.")
b2 = Beat("diagram", "A drawing.", "Two.")
`;

/** A model that writes the opening and each scene, failing scene 2 as `fail(attempt)` says. */
function model(fail) {
  const calls = { opening: 0, s1: 0, s2: 0 };
  const write = async function* (system, user) {
    const scene = /Write scene (\d+) of/.exec(user)?.[1];
    if (!scene) {
      calls.opening++;
      yield 'root = Video("Title", [s1, s2])\n$accent = "#fff"\n';
      return;
    }
    const name = `s${scene}`;
    const attempt = ++calls[name];
    yield `${name}_title = Text("Hello")\n`;
    const failure = name === "s2" ? fail(attempt) : null;
    if (failure === "throws") throw new Error("overloaded");
    if (failure === "stops") return;
    yield `${name} = Scene([${name}_title], 3)\n`;
  };
  return { write, calls };
}

const script = async (write) => {
  let text = "";
  for await (const chunk of generateScript("A test", "", { story: STORY, write })) text += chunk;
  return text;
};

test("a scene whose call fails is written again and the film is whole", async () => {
  const { write, calls } = model((attempt) => (attempt === 1 ? "throws" : null));
  const text = await script(write);
  assert.equal(calls.s2, 2);
  assert.equal(calls.s1, 1);
  assert.match(text, /^s1 = Scene/m);
  assert.match(text, /^s2 = Scene/m);
});

test("a scene whose call ends without its Scene is written again", async () => {
  const { write, calls } = model((attempt) => (attempt < 3 ? "stops" : null));
  assert.match(await script(write), /^s2 = Scene/m);
  assert.equal(calls.s2, 3);
});

test("after three tries the film fails and says which scene", async () => {
  const { write, calls } = model(() => "throws");
  await assert.rejects(script(write), /Scene 2 could not be written after 3 tries: overloaded/);
  assert.equal(calls.s2, 3);
});
