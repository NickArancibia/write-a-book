import { useState } from "react";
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
  /** Typed number while it's out of range: the "2" of "20" isn't turned into the minimum until the field is left */
  const [typed, setTyped] = useState<string | null>(null);
  const set = (v: number) => { setTyped(null); onChange(Math.max(min, Math.min(max, v))); };
  const numberIn = (raw: string) => parseInt((raw.startsWith("-") && min < 0 ? "-" : "") + raw.replace(/\D/g, ""), 10);
  const finish = () => {
    if (typed === null) return;
    const n = numberIn(typed);
    if (Number.isNaN(n)) setTyped(null); else set(n);
  };
  return (
    <div className="ui-stepper" role="group" aria-label={ariaLabel}>
      <button type="button" aria-label="−" onClick={() => set(value - step)} disabled={value <= min}><Minus size={14} /></button>
      <input
        inputMode="numeric"
        value={typed ?? value}
        aria-label={ariaLabel}
        onChange={(e) => {
          const raw = e.target.value.trim();
          const n = numberIn(raw);
          if (n >= min && n <= max) set(n); else setTyped(raw);
        }}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === "Enter") finish();
          if (e.key === "ArrowUp") { e.preventDefault(); set(value + step); }
          if (e.key === "ArrowDown") { e.preventDefault(); set(value - step); }
        }}
      />
      <button type="button" aria-label="+" onClick={() => set(value + step)} disabled={value >= max}><Plus size={14} /></button>
    </div>
  );
}
