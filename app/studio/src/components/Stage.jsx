// The stage: the player (or the film's story before there is a film), the preview still and live canvas over it, the preview badge and the apply bar; the timeline goes in as children.
import { Storyboard } from "./Storyboard.jsx";

/** `video` is the player's ref, `preview` what `useLivePreview` returns, `playing` the file the player shows. */
export function Stage({ playing, project, busy, status, scenes, clip, setClip, story, onFilm, onStoryChange, onStoryAsk, tweak, setTweak, setTime, video, preview, onReset, onApply, children }) {
  const { canvas, live, playingLive, sound, toggleSound, playLive, stopLive } = preview;
  return (
    <main className="stage">
      <div className="screen">
        {playing ? (
          <video
            ref={video}
            key={playing}
            src={playing}
            controls
            preload="auto"
            poster={project ? project.timeline?.scenes[0]?.thumb ?? undefined : undefined}
            autoPlay={!project}
            onTimeUpdate={(event) => setTime(event.target.currentTime)}
            onPlay={() => {
              // Played by hand: the film as rendered takes over from the preview.
              if (live.current.sounding || !tweak) return;
              stopLive();
              setTweak((value) => (value ? { ...value, hidden: true } : value));
            }}
            onEnded={() => {
              // While the film is being made, play the next finished scene.
              if (project) return;
              const ready = scenes.filter((scene) => scene.video);
              const next = ready[ready.findIndex((scene) => scene.video === clip) + 1];
              if (next) setClip(next.video);
            }}
          />
        ) : story ? (
          <Storyboard story={story} busy={busy} onChange={onStoryChange} onAsk={onStoryAsk} />
        ) : (
          <div className="blank">{busy ? status : "Your video appears here"}</div>
        )}
        {tweak?.frame && !tweak.hidden && <img className="still" src={tweak.frame} alt="Preview with your settings" />}
        <canvas className="still live" ref={canvas} hidden={!tweak || tweak.hidden || !playingLive} />
        {tweak && !tweak.hidden && (
          <span className="badge">
            {tweak.pending ? "Updating preview…" : playingLive ? "Live preview · not rendered yet" : "Preview · not rendered yet"}
            {tweak.range && !tweak.pending && (
              <button type="button" onClick={() => (playingLive ? stopLive() : playLive(tweak.range))} title={playingLive ? "Pause the preview" : "Play the scene with your settings"}>
                {playingLive ? "Pause" : "Play"}
              </button>
            )}
            {tweak.range?.sound && playingLive && (
              <button type="button" onClick={toggleSound} title="The sound of the film as it was last rendered">
                {sound ? "Sound on" : "Sound off"}
              </button>
            )}
          </span>
        )}
      </div>

      {story && !playing && (
        <div className="storybar">
          <span>{busy ? status : "This is the film's story. Click anything to change it, or make the video."}</span>
          <button type="button" className="primary" onClick={onFilm} disabled={busy || story.streaming}>
            Make the video
          </button>
        </div>
      )}

      {tweak && (
        <div className="applybar">
          <span>The controls changed. The video file still has the old look.</span>
          <button type="button" className="ghost" onClick={onReset} disabled={busy}>
            Reset
          </button>
          <button type="button" className="primary" onClick={onApply} disabled={busy}>
            Render video
          </button>
        </div>
      )}

      {children}
    </main>
  );
}
