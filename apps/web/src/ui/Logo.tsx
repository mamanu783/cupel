/** The mark: a cupel, the small vessel used to assay metal, with a bead resting in it. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true" className={className}>
      <rect x="1" y="1" width="34" height="34" rx="10" fill="#b9ff66" stroke="#191a23" strokeWidth="2" />
      <path d="M7 14h22l-4 13H11L7 14Z" fill="#191a23" />
      <circle cx="18" cy="11" r="3.5" fill="#191a23" />
      <path d="M12 18h12" stroke="#b9ff66" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
