import { Check } from "lucide-react";
import { Tooltip } from "./Tooltip";

interface Props {
  value: string;
  /** swatch = color to display if it differs from the value (e.g. "" = theme ink) */
  colors: { value: string; label: string; swatch?: string }[];
  onChange: (value: string) => void;
  ariaLabel: string;
}

/** Color picker using swatches (fixed palette, no native picker). */
export function Swatches({ value, colors, onChange, ariaLabel }: Props) {
  return (
    <div className="ui-swatches" role="radiogroup" aria-label={ariaLabel}>
      {colors.map((c) => (
        <Tooltip key={c.value} label={c.label}>
          <button
            type="button"
            role="radio"
            aria-checked={c.value === value}
            aria-label={c.label}
            className={`ui-swatch ${c.value === value ? "is-selected" : ""}`}
            style={{ ["--swatch" as string]: c.swatch ?? c.value }}
            onClick={() => onChange(c.value)}
          >
            {c.value === value && <Check size={13} strokeWidth={3} />}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}
