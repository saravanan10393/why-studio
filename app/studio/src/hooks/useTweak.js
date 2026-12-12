// What happens when a control moves: a still of the video with the new values, then the live preview.
import { useCallback, useRef } from "react";
import { fetchStill } from "../api/studio.js";

/**
 * Returns the renderer's `onStateUpdate`. `baseline` is the values the video file has, `edits`
 * the ref holding what differs from them, `preview` what `useLivePreview` returns.
 */
export function useTweak({ project, busy, streaming, baseline, edits, video, preview, setTweak, setStatus }) {
  const { live, playLive, stopLive } = preview;
  const tweaking = useRef({ running: false, next: null });

  /** A control moved: show a still of the video with the new values. One request at a time; the latest wins. */
  return useCallback(
    (snapshot) => {
      if (!project || busy || streaming) return;
      const state = { ...edits.current };
      for (const [name, value] of Object.entries(snapshot)) {
        if (!(name in baseline)) continue;
        if (value === baseline[name] || value === undefined) delete state[name];
        else state[name] = value;
      }
      const same = Object.keys(state).length === Object.keys(edits.current).length && Object.keys(state).every((name) => state[name] === edits.current[name]);
      if (same) return;
      edits.current = state;
      if (!Object.keys(state).length) {
        stopLive();
        return setTweak(null);
      }
      if (!live.current.sounding) video.current?.pause();
      setTweak((current) => ({ state, frame: current?.frame ?? null, pending: true }));
      const queue = tweaking.current;
      queue.next = { name: project.name, state, time: video.current?.currentTime ?? 0 };
      if (queue.running) return;
      queue.running = true;
      (async () => {
        while (queue.next) {
          const request = queue.next;
          queue.next = null;
          try {
            const answer = await fetchStill(request);
            if (video.current && !live.current.sounding && Math.abs(video.current.currentTime - answer.time) > 0.1) video.current.currentTime = answer.time;
            setTweak((current) => (current ? { ...current, frame: answer.frame, pending: Boolean(queue.next), hidden: false, range: { ...answer.scene, sound: answer.sound } } : current));
            // The still shows at once; then the scene plays with the new values.
            if (!queue.next) playLive({ ...answer.scene, sound: answer.sound });
          } catch (error) {
            setStatus(`Preview failed: ${error.message}`);
          }
        }
        queue.running = false;
      })();
    },
    [project, busy, streaming, baseline],
  );
}
