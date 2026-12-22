import mark from "./assets/calix-developer-mark.svg";

export function DeveloperBadge() {
  return <span className="calix-developer-badge">
    <img src={mark} alt="" width={25} height={25} />
    <strong>Calix <span>Developer</span></strong>
  </span>;
}
