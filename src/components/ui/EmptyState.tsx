import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className = "" }: EmptyStateProps) {
  return <section className={`ass-ui-empty-state ${className}`.trim()}>
    {icon && <div className="ass-ui-empty-icon" aria-hidden="true">{icon}</div>}
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    {action && <div className="ass-ui-empty-action">{action}</div>}
  </section>;
}
