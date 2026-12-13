import assert from "node:assert/strict";
import { test } from "node:test";
import { ownStatements } from "../src/agents/review.mjs";

test("a scene's check may only change that scene's statements", () => {
  const patch = ['s2 = Scene([s2_title], "…")', 's2_title = Text("Hi")', 's1 = Scene([], "…")', 's20_x = Rect()', '$tint = "#fff"', "OK"].join("\n");
  assert.deepEqual(ownStatements(patch, "s2"), ['s2 = Scene([s2_title], "…")', 's2_title = Text("Hi")']);
});

test("an OK answer changes nothing", () => {
  assert.deepEqual(ownStatements("OK", "s1"), []);
});

test("a scene's excerpt keeps what the film shares and leaves the other scenes out", async () => {
  const { sceneExcerpt } = await import("../src/script.mjs");
  const script = ['root = Video("T", [s1, s2, s10])', '$accent = "#fff"', "vignette = Rect(0, 0, 10, 10)", "s1_a = Text(\"one\",", "  [FadeIn(0, 1)])", "s1 = Scene([s1_a, vignette])", "s2_a = Text(\"two\")", "s2 = Scene([s2_a])", "s10_a = Text(\"ten\")", "s10 = Scene([s10_a])"].join("\n");
  assert.equal(sceneExcerpt(script, "s1"), ['root = Video("T", [s1, s2, s10])', '$accent = "#fff"', "vignette = Rect(0, 0, 10, 10)", "s1_a = Text(\"one\",", "  [FadeIn(0, 1)])", "s1 = Scene([s1_a, vignette])"].join("\n"));
  // s1 is not taken for a part of s10, nor s10 for a part of s1.
  assert.match(sceneExcerpt(script, "s10"), /s10_a = /);
  assert.doesNotMatch(sceneExcerpt(script, "s10"), /s1_a|s2_a/);
});
