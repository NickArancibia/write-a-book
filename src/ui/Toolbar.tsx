import type { ReactNode } from "react";
import { Tooltip } from "./Tooltip";

/** Compact action bar (editor floating menu, search bar…). */
export function Toolbar({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`ui-toolbar ${className}`} role="toolbar">{children}</div>;
}

export function ToolbarDivider() {
  return <span className="ui-toolbar__divider" aria-hidden="true" />;
}

interface ToolbarButtonProps {
  label: string;
  shortcut?: string;
  icon?: ReactNode;
  children?: ReactNode;
  active?: boolean;
  tone?: "default" | "amber";
  disabled?: boolean;
  onClick: () => void;
}

export function ToolbarButton({ label, shortcut, icon, children, active, tone = "default", disabled, onClick }: ToolbarButtonProps) {
  return (
    <Tooltip label={shortcut ? `${label} · ${shortcut}` : label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        className={`ui-toolbar__btn ui-toolbar__btn--${tone} ${active ? "is-active" : ""} ${children ? "has-text" : ""}`}
        // mousedown instead of click: doesn't steal focus/selection from the editor
        onMouseDown={(e) => { e.preventDefault(); if (!disabled) onClick(); }}
      >
        {icon}
        {children && <span>{children}</span>}
      </button>
    </Tooltip>
  );
}
