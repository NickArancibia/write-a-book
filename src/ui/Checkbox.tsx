import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";

interface Props {
  checked: boolean;
  onChange: (checked: boolean) => void;
  indeterminate?: boolean;
  label?: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
}

/** Custom checkbox (replaces the native checkbox). */
export function Checkbox({ checked, onChange, indeterminate, label, ariaLabel, disabled }: Props) {
  const state = checked ? "checked" : indeterminate ? "mixed" : "off";
  return (
    <label className={`ui-checkbox ${disabled ? "is-disabled" : ""}`}>
      <input
        type="checkbox"
        className="ui-checkbox__input"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-checked={indeterminate && !checked ? "mixed" : checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className={`ui-checkbox__box is-${state}`} aria-hidden="true">
        {checked ? <Check size={12} strokeWidth={3} /> : indeterminate ? <Minus size={12} strokeWidth={3} /> : null}
      </span>
      {label && <span className="ui-checkbox__label">{label}</span>}
    </label>
  );
}
