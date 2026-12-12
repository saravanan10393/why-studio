// The top bar: the brand, the list of videos to open, New video and Export.
import { loadChat } from "../lib/chatHistory.js";

export function TopBar({ projects, project, busy, onOpen, onNew }) {
  return (
    <header className="bar">
      <div className="brand">
        <span className="mark" />
        Why Studio
      </div>
      <select
        className="projects"
        value={project?.name ?? ""}
        disabled={busy}
        aria-label="Open a video"
        onChange={(event) => {
          const next = projects.find((item) => item.name === event.target.value);
          if (next) onOpen(next, loadChat(next.name) ?? [{ role: "assistant", text: `Opened “${next.title}”. Say what to change, or use the controls.` }]);
        }}
      >
        <option value="" disabled>
          {projects.length ? "Open a video…" : "No videos yet"}
        </option>
        {projects.map((item) => (
          <option key={item.name} value={item.name}>
            {item.title}
          </option>
        ))}
      </select>
      <span className="grow" />
      <button type="button" className="ghost" onClick={onNew} disabled={busy}>
        New video
      </button>
      {project?.video && (
        <a className="primary" href={project.video} download={`${project.name}.mp4`}>
          Export MP4
        </a>
      )}
    </header>
  );
}
