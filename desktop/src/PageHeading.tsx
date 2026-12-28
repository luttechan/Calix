import type { ReactNode } from "react";
import { AuroraLine } from "./AuroraLine";

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-heading">
      <h1>{title}<AuroraLine /></h1>
      {children && <div className="page-heading-actions">{children}</div>}
    </header>
  );
}
