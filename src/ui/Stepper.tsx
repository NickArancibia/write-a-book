import { Minus, Plus } from "lucide-react";

interface Props {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  /** How much each button adds or subtracts (default 1) */
  step?: number;
}

/** Number with − / + (replaces the native number input). */
export function Stepper({ value, min, max, onChange, ariaLabel, step = 1 }: Props) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
  return (
    <div className="ui-stepper" role="group" aria-label={ariaLabel}>
      <button type="button" aria-label="−" onClick={() => set(value - step)} disabled={value <= min}><Minus size={14} /></button>
      <input
        inputMode="numeric"
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => {
          const raw = e.target.value.trim();
          const n = parseInt((raw.startsWith("-") && min < 0 ? "-" : "") + raw.replace(/\D/g, ""), 10);
          if (!Number.isNaN(n)) set(n);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") { e.preventDefault(); set(value + step); }
          if (e.key === "ArrowDown") { e.preventDefault(); set(value - step); }
        }}
      />
      <button type="button" aria-label="+" onClick={() => set(value + step)} disabled={value >= max}><Plus size={14} /></button>
    </div>
  );
}
