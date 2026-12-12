// The top bar: the logo (home), what is open or being made, the films menu, New video and Export.
import { useEffect, useRef, useState } from "react";
import { loadChat } from "../lib/chatHistory.js";
import { clock } from "../lib/format.js";
import { Logo } from "./Logo.jsx";

/** The films made so far, in a menu with a search box. */
function Films({ projects, project, busy, onOpen }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const menu = useRef(null);
  // A click anywhere else, or Escape, closes the menu.
  useEffect(() => {
    if (!open) return;
    const away = (event) => !menu.current?.contains(event.target) && setOpen(false);
    const key = (event) => event.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const shown = projects.filter((film) => film.title.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="films-menu" ref={menu}>
      <button type="button" className="bar-button" aria-haspopup="true" aria-expanded={open} disabled={busy || !projects.length} onClick={() => setOpen(!open)}>
        Films <span className="count">{projects.length}</span>
      </button>
      {open && (
        <div className="films-list" role="menu">
          {projects.length > 6 && <input autoFocus type="search" placeholder="Find a film…" value={query} onChange={(event) => setQuery(event.target.value)} />}
          <ul>
            {shown.map((film) => (
              <li key={film.name}>
                <button
                  type="button"
                  role="menuitem"
                  className={film.name === project?.name ? "on" : ""}
                  onClick={() => {
                    setOpen(false);
                    onOpen(film, loadChat(film.name) ?? [{ role: "assistant", text: `Opened “${film.title}”. Say what to change, or use the controls.` }]);
                  }}
                >
                  <span className="films-thumb">{film.timeline?.scenes?.[0]?.thumb && <img src={film.timeline.scenes[0].thumb} alt="" loading="lazy" />}</span>
                  <span className="films-title">{film.title}</span>
                  <small>
                    {film.timeline?.scenes?.length ?? 0} scenes{film.timeline ? ` · ${clock(film.timeline.seconds)}` : ""}
                  </small>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="films-none">No film with that name.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

/** `making` is the title of the film being made right now, if one is. */
export function TopBar({ projects, project, busy, making, onOpen, onNew }) {
  return (
    <header className="bar">
      <button type="button" className="brand" onClick={onNew} disabled={busy} title="Home">
        <Logo />
        <span className="wordmark">
          why<b>studio</b>
        </span>
      </button>

      {(project || making) && (
        <div className="now">
          <span className="now-sep">/</span>
          <strong>{project?.title ?? making}</strong>
          {project?.timeline && (
            <small>
              {project.timeline.scenes.length} scenes · {clock(project.timeline.seconds)}
            </small>
          )}
          {!project && making && (
            <small className="now-live">
              <i className="live-dot" /> being made
            </small>
          )}
        </div>
      )}

      <span className="grow" />
      <Films projects={projects} project={project} busy={busy} onOpen={onOpen} />
      <button type="button" className="bar-button" onClick={onNew} disabled={busy}>
        <span className="plus">+</span> New video
      </button>
      {project?.video && (
        <a className="primary bar-export" href={project.video} download={`${project.name}.mp4`}>
          Export MP4
        </a>
      )}
    </header>
  );
}
