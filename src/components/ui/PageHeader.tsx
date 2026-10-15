import type { ReactNode } from "react";

export interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, eyebrow, actions, className = "" }: PageHeaderProps) {
  return <header className={`ass-ui-page-header ${className}`.trim()}>
    <div>
      {eyebrow && <p className="ass-ui-page-eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {subtitle && <p className="ass-ui-page-subtitle">{subtitle}</p>}
    </div>
    {actions && <div className="ass-ui-page-actions">{actions}</div>}
  </header>;
}
