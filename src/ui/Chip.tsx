import type { ButtonHTMLAttributes, ReactNode } from "react";

interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "add";
  icon?: ReactNode;
}

/** Clickable pill (related entities, tags, quick actions). */
export function Chip({ variant = "default", icon, className = "", children, ...rest }: ChipProps) {
  return (
    <button type="button" className={`ui-chip ui-chip--${variant} ${className}`} {...rest}>
      {icon}
      <span>{children}</span>
    </button>
  );
}

/** Non-interactive label (entity type, status…). */
export function Badge({ icon, children, tone = "accent" }: { icon?: ReactNode; children: ReactNode; tone?: "accent" | "amber" | "neutral" }) {
  return (
    <span className={`ui-badge ui-badge--${tone}`}>
      {icon}
      {children}
    </span>
  );
}
