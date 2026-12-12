// The mark: a question mark drawn as one line, with a play button in its bowl.

export function Logo({ size = 28 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="logo-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7c24b" />
          <stop offset="0.55" stopColor="#ff7d55" />
          <stop offset="1" stopColor="#8f6bff" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="#17181d" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="8.25" fill="none" stroke="url(#logo-fill)" strokeWidth="1.5" />
      <path d="M9.2 9.8A7.5 7.5 0 1 1 16 20.5V22" fill="none" stroke="url(#logo-fill)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="26.3" r="1.9" fill="url(#logo-fill)" />
      <path d="M13.9 9.7 19.6 13 13.9 16.3z" fill="url(#logo-fill)" />
    </svg>
  );
}
