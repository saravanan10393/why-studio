// The strip of scenes under the player: the finished film's scenes, or the scenes of a film as they are made.
import { SCENE_STATES } from "../lib/constants.js";
import { clock } from "../lib/format.js";

/** `timeline` is the finished film's; `scenes` are the ones being made; `time` is where the player is. */
export function Timeline({ timeline, scenes, source = "", clip, setClip, time, scope, onOpenScene }) {
  // How many statements of scene N have arrived: its own are named sN_...
  const written = (index) => (source.match(new RegExp(`^s${index + 1}(_\\w+)?\\s*=`, "gm")) ?? []).length;
  const current = timeline ? timeline.scenes.findLastIndex((scene) => scene.start <= time + 0.01) : -1;
  return (
    <div className="timeline">
      {timeline && !scenes.length
        ? timeline.scenes.map((scene, i) => (
            <button
              key={i}
              type="button"
              className={`shot${i === current ? " on" : ""}${i === scope ? " open" : ""}`}
              style={{ flexGrow: Math.max(1, scene.end - scene.start) }}
              title="Open this scene and its controls"
              onClick={() => onOpenScene(i, scene.start)}
            >
              {scene.thumb && <img src={scene.thumb} alt="" />}
              <span>
                {i + 1} · {clock(scene.start)}
              </span>
            </button>
          ))
        : scenes.map((scene, i) => (
            <button key={scene.id} type="button" className={`shot making ${scene.state}${scene.video === clip ? " on" : ""}`} disabled={!scene.video} onClick={() => setClip(scene.video)}>
              <b>{i + 1}</b>
              <span>
                {scene.state === "writing" && written(i) > 0 ? `Writing · ${written(i)} ${written(i) === 1 ? "statement" : "statements"}` : SCENE_STATES[scene.state] ?? scene.state}
              </span>
              <i className="shot-steps" aria-hidden="true">
                <u />
                <u />
                <u />
                <u />
              </i>
            </button>
          ))}
      {!timeline && !scenes.length && <div className="timeline-empty">Scenes line up here as they are written</div>}
    </div>
  );
}
