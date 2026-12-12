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
