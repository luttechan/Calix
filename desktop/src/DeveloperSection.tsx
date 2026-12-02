import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import "./developer-sections.css";

export function DeveloperSection({ title, icon: Icon, children }: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  const titleId = useId();
  return <section className="glass developer-section" aria-labelledby={titleId}>
    <header className="developer-section-heading">
      <span><Icon size={18} aria-hidden="true" /></span>
      <h2 id={titleId}>{title}</h2>
    </header>
    <div className="developer-section-rows">{children}</div>
  </section>;
}

export function DeveloperRow({ title, icon: Icon, action, children }: {
  title: string;
  icon: LucideIcon;
  action: ReactNode;
  children?: ReactNode;
}) {
  return <div className="developer-row">
    <Icon size={17} className="developer-row-icon" aria-hidden="true" />
    <div className="developer-row-content">
      <h3>{title}</h3>
      {children}
    </div>
    <div className="developer-row-action">{action}</div>
  </div>;
}
