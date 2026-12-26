// The mark: a sun setting over a bay, with a play button cut out of it.
// The waves take the text colour. app/icon.svg is the same drawing for browser tabs.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <mask id="logo-cut">
        <rect width="64" height="64" fill="#fff" />
        <path d="M26.5 17.2v18.6a1.8 1.8 0 0 0 2.75 1.53l14.9-9.3a1.8 1.8 0 0 0 0-3.06l-14.9-9.3a1.8 1.8 0 0 0-2.75 1.53z" fill="#000" />
        <path d="M0 43.5c8 0 8-5 16-5s8 5 16 5 8-5 16-5 8 5 16 5V64H0z" fill="#000" />
      </mask>
      <circle cx="32" cy="29" r="25" fill="#F2B33D" mask="url(#logo-cut)" />
      <g fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round">
        <path d="M4 49.5c7 0 7-5 14-5s7 5 14 5 7-5 14-5 7 5 14 5" />
        <path d="M14 59c4.5 0 4.5-3.6 9-3.6s4.5 3.6 9 3.6 4.5-3.6 9-3.6 4.5 3.6 9 3.6" />
      </g>
    </svg>
  );
}
