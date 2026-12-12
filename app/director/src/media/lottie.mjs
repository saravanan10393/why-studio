// Lottie animations made here, so a video can use them without any file: a burst of
// confetti, a tick that lands in a circle, rings that spread like a ripple.
import { writeFileSync } from "node:fs";

const FPS = 30;
const still = (k) => ({ a: 0, k });
const ease = { i: { x: [0.3], y: [1] }, o: { x: [0.4], y: [0] } };
/** A value that changes: [[frame, value], ...]. */
const moving = (keys) => ({ a: 1, k: keys.map(([t, s], i) => (i < keys.length - 1 ? { t, s: [].concat(s), ...ease } : { t, s: [].concat(s) })) });
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).concat(1);
const transform = { ty: "tr", p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) };
const fill = (hex) => ({ ty: "fl", c: still(rgb(hex)), o: still(100), r: 1 });
const stroke = (hex, width) => ({ ty: "st", c: still(rgb(hex)), o: still(100), w: still(width), lc: 2, lj: 2 });

function layer(index, frames, { position, scale = still([100, 100, 100]), rotation = still(0), opacity = still(100) }, shapes) {
  return { ddd: 0, ind: index, ty: 4, nm: `layer ${index}`, sr: 1, ks: { o: opacity, r: rotation, p: position, a: still([0, 0, 0]), s: scale }, ao: 0, shapes: [{ ty: "gr", it: [...shapes, transform] }], ip: 0, op: frames, st: 0, bm: 0 };
}

const file = (width, height, frames, layers) => ({ v: "5.7.4", fr: FPS, ip: 0, op: frames, w: width, h: height, nm: "made by why-videos", ddd: 0, assets: [], layers });

/** A repeatable random number source, so a video renders the same every time. */
function random(seed) {
  let state = seed;
  return () => ((state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function confetti() {
  const frames = 90;
  const next = random(7);
  const colors = ["#ff4d6d", "#ffd84a", "#4cc9f0", "#80ed99", "#c77dff", "#ff9e00"];
  const layers = [];
  for (let i = 0; i < 70; i++) {
    const angle = -Math.PI / 2 + (next() - 0.5) * 2.2;
    const speed = 500 + next() * 700;
    // Thrown from the bottom centre, slowed by the air, pulled down.
    const at = (seconds) => [600 + Math.cos(angle) * speed * (1 - Math.exp(-1.6 * seconds)) * 0.8, 900 + Math.sin(angle) * speed * (1 - Math.exp(-1.6 * seconds)) * 0.8 + 260 * seconds * seconds, 0];
    const turn = (next() - 0.5) * 1400;
    const size = 14 + next() * 16;
    layers.push(
      layer(i + 1, frames, {
        position: moving([0, 12, 28, 50, 90].map((t) => [t, at(t / FPS)])),
        rotation: moving([[0, 0], [90, turn]]),
        opacity: moving([[0, 100], [60, 100], [90, 0]]),
      }, [{ ty: "rc", d: 1, s: still([size, size * (0.4 + next() * 0.4)]), p: still([0, 0]), r: still(2) }, fill(colors[i % colors.length])]),
    );
  }
  return file(1200, 1000, frames, layers);
}

function check() {
  const frames = 45;
  const pop = moving([[0, [0, 0, 100]], [14, [112, 112, 100]], [22, [100, 100, 100]]]);
  const tick = { ty: "sh", ks: still({ i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]], v: [[-70, 5], [-22, 52], [76, -48]], c: false }) };
  return file(400, 400, frames, [
    layer(1, frames, { position: still([200, 200, 0]), scale: moving([[8, [0, 0, 100]], [22, [115, 115, 100]], [30, [100, 100, 100]]]) }, [tick, stroke("#ffffff", 26)]),
    layer(2, frames, { position: still([200, 200, 0]), scale: pop }, [{ ty: "el", d: 1, s: still([300, 300]), p: still([0, 0]) }, fill("#22c55e")]),
  ]);
}

function rings() {
  const frames = 60;
  const layers = [0, 1, 2].map((i) =>
    layer(i + 1, frames, {
      position: still([300, 300, 0]),
      scale: moving([[i * 12, [10, 10, 100]], [i * 12 + 36, [100, 100, 100]]]),
      opacity: moving([[i * 12, 90], [i * 12 + 36, 0]]),
    }, [{ ty: "el", d: 1, s: still([540, 540]), p: still([0, 0]) }, stroke("#ffffff", 10)]),
  );
  return file(600, 600, frames, layers);
}

export const BUILT_IN = { confetti, check, rings };

/** Writes the built-in animation `name` to `target`. */
export function writeLottie(name, target) {
  writeFileSync(target, JSON.stringify(BUILT_IN[name]()));
}
