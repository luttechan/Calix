import mark from "./assets/calix-developer-mark.svg";

export function QaTesterBadge() {
  return <span className="calix-role-badge calix-qa-badge" dir="ltr" lang="en">
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"
      fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 4.8a10 10 0 1 0 .2 14.1" strokeWidth="2.5" />
      <path d="m9.2 12.2 3.4 3.4 8.1-8.1" strokeWidth="2.3" />
    </svg>
    <strong>Calix <span>QA Tester</span></strong>
  </span>;
}

export function DeveloperBadge() {
  return <span className="calix-role-badge calix-developer-badge" dir="ltr" lang="en">
    <img src={mark} alt="" width={20} height={20} />
    <strong>Calix <span>Developer</span></strong>
  </span>;
}
