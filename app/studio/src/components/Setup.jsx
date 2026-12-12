// Shown in place of the welcome when this machine cannot make a film yet: what is missing and how to fix each thing.

/** `setup` is `{ ready, checks: [{ id, label, ok, using, fix }] }` from the server. */
export function Setup({ setup, onCheck }) {
  return (
    <div className="setup">
      <h2>A few things to set up</h2>
      <p>The studio needs these before it can make a video.</p>
      <ul>
        {setup.checks.map((check) => (
          <li key={check.id} className={check.ok ? "ok" : "missing"}>
            <strong>{check.label}</strong>
            <span>{check.ok ? check.using : check.fix}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="ghost" onClick={onCheck}>
        Check again
      </button>
      <p className="setup-note">Signing in to a CLI takes effect at once. After changing .env, start the server again.</p>
    </div>
  );
}
