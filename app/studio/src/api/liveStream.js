// The reader for the live preview's stream of frames.

/**
 * Yields the frames of a live stream as `{ number, picture }`, the picture being JPEG bytes.
 * Each frame arrives as its number and its length (both big-endian u32) and then the JPEG;
 * of the whole frames in one read, only the newest is yielded.
 */
export async function* liveFrames(response) {
  const reader = response.body.getReader();
  let waiting = new Uint8Array(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const joined = new Uint8Array(waiting.length + value.length);
    joined.set(waiting);
    joined.set(value, waiting.length);
    waiting = joined;
    let picture = null;
    let number = 0;
    while (waiting.length >= 8) {
      const view = new DataView(waiting.buffer, waiting.byteOffset, 8);
      const length = view.getUint32(4);
      if (waiting.length < 8 + length) break;
      number = view.getUint32(0);
      picture = waiting.slice(8, 8 + length);
      waiting = waiting.subarray(8 + length);
    }
    if (picture) yield { number, picture };
  }
}
