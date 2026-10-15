import type { ReactNode } from "react";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface StatusPillProps {
  children: ReactNode;
  tone?: StatusTone;
  className?: string;
}

export function StatusPill({ children, tone = "neutral", className = "" }: StatusPillProps) {
  return <span className={`ass-ui-status-pill ass-ui-status-${tone} ${className}`.trim()}>{children}</span>;
}
