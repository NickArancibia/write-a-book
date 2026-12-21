import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Tooltip } from "./Tooltip";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "quiet-danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, className = "", children, type = "button", ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={`ui-btn ui-btn--${variant} ui-btn--${size} ${className}`} {...rest}>
      {icon && <span className="ui-btn__icon">{icon}</span>}
      {children && <span>{children}</span>}
    </button>
  );
});

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** Tooltip and accessibility text (required) */
  label: string;
  icon: ReactNode;
  tone?: "default" | "danger";
  tooltipSide?: "top" | "bottom";
}

export function IconButton({ label, icon, tone = "default", tooltipSide, className = "", ...rest }: IconButtonProps) {
  return (
    <Tooltip label={label} side={tooltipSide}>
      <button type="button" aria-label={label} className={`ui-icon-btn ui-icon-btn--${tone} ${className}`} {...rest}>
        {icon}
      </button>
    </Tooltip>
  );
}
