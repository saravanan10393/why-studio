// The live preview: a scene playing with the controls' values, drawn frame by frame on a canvas over the player.
import { useEffect, useRef, useState } from "react";
import { liveFrames } from "../api/liveStream.js";
import { openLiveStream } from "../api/studio.js";

/** `video` is the player's ref; `previewing` says whether there is anything to preview. */
export function useLivePreview({ project, video, previewing }) {
  const canvas = useRef(null);
  // `stop` ends the stream being played; `sounding` is true while the preview itself has the player playing for its sound.
  const live = useRef({ stop: null, sounding: false });
  const [playingLive, setPlayingLive] = useState(false);
  const [sound, setSound] = useState(false);
  // The same as `sound`, readable from inside a stream that started before it changed.
  const soundOn = useRef(false);

  // Nothing left to preview (rendered, reset, another video): the live player stops.
  useEffect(() => {
    if (!previewing) stopLive();
    return () => live.current.stop?.();
  }, [previewing, project?.name]);

  function stopLive() {
    live.current.stop?.();
    live.current.stop = null;
    if (live.current.sounding) video.current?.pause();
    live.current.sounding = false;
    setPlayingLive(false);
  }

  /** Plays seconds from..to of the video as the controls have it, in a loop, over the player. */
  function playLive(range) {
    stopLive();
    if (!project) return;
    const control = new AbortController();
    live.current.stop = () => control.abort();
    setPlayingLive(true);
    (async () => {
      const response = await openLiveStream(project.name, range, control.signal);
      let last = -1;
      for await (const { number, picture } of liveFrames(response)) {
        const bitmap = await createImageBitmap(new Blob([picture], { type: "image/jpeg" }));
        const target = canvas.current;
        if (!target || control.signal.aborted) {
          bitmap.close();
          break;
        }
        if (target.width !== bitmap.width || target.height !== bitmap.height) {
          target.width = bitmap.width;
          target.height = bitmap.height;
        }
        target.getContext("2d").drawImage(bitmap, 0, 0);
        bitmap.close();
        target.dataset.frame = String(number);
        // The rendered film's sound, kept in step with the frames.
        const player = video.current;
        if (player && range.sound && soundOn.current) {
          const at = number / 30;
          if (number < last || Math.abs(player.currentTime - at) > 0.3) player.currentTime = at;
          if (player.paused) {
            live.current.sounding = true;
            player.play().catch(() => {});
          }
        } else if (player && live.current.sounding) {
          live.current.sounding = false;
          player.pause();
        }
        last = number;
      }
    })()
      .catch(() => {})
      .finally(() => {
        if (live.current.stop && !control.signal.aborted) stopLive();
      });
  }

  function toggleSound() {
    soundOn.current = !soundOn.current;
    setSound(soundOn.current);
  }

  return { canvas, live, playingLive, sound, toggleSound, playLive, stopLive };
}
