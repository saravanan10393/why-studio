// The inspector column: the Controls tab (film/scene chips and the generated panel) and the Script tab.
import { Renderer } from "@openuidev/react-lang";
import { useEffect, useRef } from "react";
import { library } from "../openui/library.jsx";

/**
 * `response` is the panel on show, composed for the renderer; `panelKey` changes when the
 * panel must start again from its declared values, which remounts it.
 */
export function Inspector({ tab, setTab, project, busy, scope, setScope, designing, response, panelKey, streaming, onState, onAction, onDesign, source, writing }) {
  const statements = source.split("\n").filter((line) => /^\s*[$\w]+\s*=/.test(line)).length;
  // While the program is being written, the newest statement stays in view.
  const code = useRef(null);
  useEffect(() => {
    if (writing && code.current) code.current.scrollTop = code.current.scrollHeight;
  }, [source, writing, tab]);
  return (
    <aside className="inspector">
      <div className="tabs">
        <button type="button" className={tab === "controls" ? "on" : ""} onClick={() => setTab("controls")}>
          Controls
        </button>
        <button type="button" className={tab === "script" ? "on" : ""} onClick={() => setTab("script")}>
          Script
          {writing && <i className="live-dot" title="Being written now" />}
        </button>
      </div>
      <div className="inspector-body" hidden={tab !== "controls"}>
        {project && (
          <div className="scope" role="group" aria-label="What the controls change">
            <button type="button" className={scope === "film" ? "on" : ""} onClick={() => setScope("film")}>
              Whole film
            </button>
            {scope !== "film" && (
              <button type="button" className="on">
                Scene {scope + 1}
              </button>
            )}
            {scope === "film" && <span>Click a scene below the video to edit everything in it</span>}
          </div>
        )}
        {response.trim() ? (
          <Renderer key={`${panelKey}:${scope}`} response={response} library={library} isStreaming={streaming} onStateUpdate={onState} onAction={onAction} />
        ) : scope !== "film" ? (
          <div className="hint">
            {designing?.index === scope ? (
              `Reading scene ${scope + 1} and writing a control for every value in it…`
            ) : (
              <>
                <p>This scene has no controls yet, or it was rewritten since they were made.</p>
                <button type="button" className="primary" disabled={busy} onClick={() => onDesign(scope)}>
                  Make controls for scene {scope + 1}
                </button>
              </>
            )}
          </div>
        ) : (
          <p className="hint">
            {busy ? "The controls for this video are being designed…" : "Controls made for your video appear here: sliders, colours and text written for it by the model, in OpenUI Lang."}
          </p>
        )}
      </div>
      <div className="inspector-body" hidden={tab !== "script"}>
        {writing && (
          <p className="streaming">
            <i className="live-dot" />
            Streaming OpenUI Lang · {statements} {statements === 1 ? "statement" : "statements"}
            <small>Each scene is drawn the moment its statement arrives.</small>
          </p>
        )}
        {source ? (
          <>
            {!writing && <p className="hint">OpenUI Lang · {statements} statements. This is the whole video.</p>}
            <pre className={writing ? "source writing" : "source"} ref={code}>
              {source}
              {writing && <span className="caret" />}
            </pre>
          </>
        ) : (
          <p className="hint">{writing ? "The model is planning the film's look. The first statements arrive in a moment…" : "The video's program appears here as it is written."}</p>
        )}
      </div>
    </aside>
  );
}
